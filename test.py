#!/usr/bin/env python3
"""test.py: build, install, grant permissions, launch, and capture evidence
for a Capacitor Android app on a USB-connected phone (or emulator).

Run from the Capacitor project root (the folder with package.json and android/).

Usage:
  python3 test.py                full run (web build, sync, install, launch, capture)
  python3 test.py --skip-web     skip the web build, still sync and install
  python3 test.py --skip-build   skip all builds; re-grant, relaunch, capture
  python3 test.py --fresh        uninstall the app first (clears its data and permissions)

Env overrides (all optional):
  WEB_BUILD_CMD   default "npm run build" (split with shlex, never run through a shell)
  ANDROID_DIR     default "android"
  APP_ID          default: auto-detected from the Gradle file
  LAUNCH_WAIT     seconds to let the app run before capturing (default 8)
  OUT_ROOT        where evidence goes (default "test-output")
  ANDROID_SERIAL  pick a device when more than one is connected

Exit codes: 0 = pass, 1 = setup or build problem, 2 = app crashed or not running.

Safety notes:
  * Standard library only; no third-party packages.
  * Every command is a list of arguments. shell=True is never used locally.
  * adb shell joins its arguments and re-parses them on the phone, so APP_ID and the
    device serial are validated against strict patterns before being used.
  * Permission tripwire: the first thing the script does with the phone (right after
    device discovery) is ask it for the installed package's manifest-declared
    permissions via `dumpsys package` and compare them to the hardcoded
    EXPECTED_PERMISSIONS set below. If they differ in any way (extra or missing
    permission), the script aborts before running any other adb command. The only
    adb commands that can ever run ahead of the check are `adb devices` (to find
    the phone) and the `dumpsys` read itself. The check runs again after install,
    so a first install is only allowed through if the installed copy matches too.
  * The only things this script runs on the phone: dumpsys package, pm list,
    appops set/get, am force-stop, monkey, input keyevent, wm dismiss-keyguard,
    pidof, ps, screencap, uiautomator dump, and logcat. It also deletes the one
    /sdcard UI dump it creates.
"""

from __future__ import annotations

import argparse
import os
import re
import shlex
import shutil
import stat
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any

TOTAL_STEPS = 11
ADB_TIMEOUT = 30  # seconds for any single adb call

# Android application IDs: dot-separated segments, each starting with a letter.
APP_ID_RE = re.compile(r"^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$")
# adb serials: letters, digits, dot, underscore, colon, hyphen (covers IP:port and emulator-5554).
SERIAL_RE = re.compile(r"^[A-Za-z0-9._:\-]+$")
PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
GRADLE_ID_RE = re.compile(r'applicationId\s*=?\s*"([^"]+)"')
JS_ISSUE_RE = re.compile(r"uncaught|unimplemented|not implemented|error", re.IGNORECASE)
WEB_LOG_RE = re.compile(r"Capacitor|chromium|Console")

# The exact permission surface the app's manifest declares (also what the
# package on the phone must report). If the installed package differs in any
# way, the script refuses to run any further adb commands: the package may have
# been rebuilt with different permissions, or another app may be using the same
# ID. Keep this in sync with android/app/src/main/AndroidManifest.xml.
EXPECTED_PERMISSIONS = frozenset({
    "android.permission.INTERNET",
    "android.permission.PACKAGE_USAGE_STATS",
    "android.permission.QUERY_ALL_PACKAGES",
    "android.permission.SYSTEM_ALERT_WINDOW",
    "android.permission.FOREGROUND_SERVICE",
    "android.permission.FOREGROUND_SERVICE_SPECIAL_USE",
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS",
    "android.permission.RECEIVE_BOOT_COMPLETED",
})

# Header line of the manifest-declared permissions block in `dumpsys package`.
PERM_HEADER_RE = re.compile(r"^requested\s*permissions:\s*$", re.IGNORECASE)


def parse_declared_permissions(dump: str) -> frozenset[str] | None:
    """Extract the manifest-declared permissions from `dumpsys package <app>`.

    Returns the set of permission names the package asks for, or None when the
    package is not installed ("Unable to find package"). Fail-closed: any other
    unparseable input yields an empty set, which the caller treats as a changed
    package and aborts.
    """
    if "Unable to find package" in dump:
        return None
    perms: set[str] = set()
    in_block = False
    for line in dump.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        indent = len(line) - len(line.lstrip())
        if not in_block:
            if PERM_HEADER_RE.match(stripped):
                in_block = True
            continue
        # Inside the block: entries are indented bare permission names; the
        # next section header (e.g. "install permissions:") ends the block.
        if indent < 1 or stripped.endswith(":"):
            break
        perms.add(stripped)
    return frozenset(perms)


class Fail(Exception):
    """A problem we want to report cleanly, with the exit code to use."""

    def __init__(self, message: str, code: int = 1) -> None:
        super().__init__(message)
        self.code = code


class Tester:
    def __init__(self, args: argparse.Namespace) -> None:
        self.skip_web: bool = args.skip_web
        self.skip_build: bool = args.skip_build
        self.fresh: bool = args.fresh

        self.web_build_cmd: list[str] = shlex.split(os.environ.get("WEB_BUILD_CMD", "npm run build"))
        self.android_dir = Path(os.environ.get("ANDROID_DIR", "android"))
        self.out_root = Path(os.environ.get("OUT_ROOT", "test-output"))
        self.app_id: str = os.environ.get("APP_ID", "")
        self.serial: str = os.environ.get("ANDROID_SERIAL", "")

        raw_wait = os.environ.get("LAUNCH_WAIT", "8")
        try:
            self.launch_wait = float(raw_wait)
        except ValueError:
            raise Fail(f"LAUNCH_WAIT must be a number of seconds, got {raw_wait!r}") from None
        if not 0 <= self.launch_wait <= 300:
            raise Fail("LAUNCH_WAIT must be between 0 and 300 seconds")

        self.step_no = 0
        self.warnings = 0

    # ------------------------------------------------------------------ output
    def step(self, text: str) -> None:
        self.step_no += 1
        print(f"\n[{self.step_no}/{TOTAL_STEPS}] {text}", flush=True)

    @staticmethod
    def ok(text: str) -> None:
        print(f"   OK: {text}", flush=True)

    def warn(self, text: str) -> None:
        self.warnings += 1
        print(f"   WARN: {text}", flush=True)

    # ------------------------------------------------------------------ commands
    def adb(self, *args: str, check: bool = True, binary: bool = False,
            timeout: float = ADB_TIMEOUT) -> subprocess.CompletedProcess[Any]:
        cmd = ["adb"]
        if self.serial:
            cmd += ["-s", self.serial]
        cmd += list(args)
        text_kwargs: dict[str, Any] = {} if binary else {"text": True, "errors": "replace"}
        try:
            proc = subprocess.run(cmd, check=False, capture_output=True, timeout=timeout, **text_kwargs)
        except subprocess.TimeoutExpired:
            raise Fail(f"adb timed out after {timeout:.0f}s: {' '.join(args)}") from None
        if check and proc.returncode != 0:
            detail = proc.stderr.decode(errors="replace") if binary else proc.stderr
            raise Fail(f"adb {' '.join(args)} failed: {detail.strip() or 'no error text'}")
        return proc

    @staticmethod
    def run_local(cmd: list[str], *, cwd: Path | None = None, env: dict | None = None) -> int:
        """Run a local build command, streaming its output. Returns the exit code."""
        try:
            return subprocess.run(cmd, check=False, cwd=cwd, env=env).returncode
        except FileNotFoundError:
            raise Fail(f"Command not found: {cmd[0]}") from None

    # ------------------------------------------------------------------ steps
    def check_tools(self) -> None:
        self.step("Checking tools are installed")
        for tool in ("adb", "npx"):
            if not shutil.which(tool):
                hint = " Install it: sudo pacman -S android-tools" if tool == "adb" else " Install Node.js first."
                raise Fail(f"{tool} not found.{hint}")
        if not self.web_build_cmd:
            raise Fail("WEB_BUILD_CMD is empty.")
        if not self.android_dir.is_dir():
            raise Fail(f"No '{self.android_dir}' folder here. Run from the Capacitor project root, "
                       "or run: npx cap add android")
        self.ok(f"adb, npx and {self.android_dir}/ all present")

    def pick_device(self) -> None:
        self.step("Checking for a connected device")
        if self.serial and not SERIAL_RE.match(self.serial):
            raise Fail(f"ANDROID_SERIAL has unexpected characters: {self.serial!r}")

        listing = subprocess.run(["adb", "devices"], check=False, capture_output=True,
                                 text=True, errors="replace", timeout=ADB_TIMEOUT)
        ready: list[str] = []
        unauthorized = 0
        for line in listing.stdout.splitlines()[1:]:
            parts = line.split()
            if len(parts) >= 2:
                if parts[1] == "device":
                    ready.append(parts[0])
                elif parts[1] == "unauthorized":
                    unauthorized += 1

        if self.serial:
            if self.serial not in ready:
                raise Fail(f"ANDROID_SERIAL={self.serial} is not a ready device. Ready: {ready or 'none'}")
            self.ok(f"using ANDROID_SERIAL={self.serial}")
        elif len(ready) == 1:
            self.serial = ready[0]
            self.ok(f"using device {self.serial}")
        elif len(ready) > 1:
            raise Fail(f"More than one device: {', '.join(ready)}. "
                       "Re-run with ANDROID_SERIAL=<one of them>")
        elif unauthorized:
            raise Fail("Phone is 'unauthorized'. Unlock it, tap Allow on the USB debugging prompt, re-run.")
        else:
            raise Fail("No device found. Try: another cable (some are charge-only), another USB port, "
                       "'adb kill-server', USB debugging on, or the android-udev rules.")

    def resolve_app_id(self) -> None:
        self.step("Finding the app ID")
        if not self.app_id:
            for name in ("build.gradle", "build.gradle.kts"):
                gradle_file = self.android_dir / "app" / name
                if gradle_file.is_file():
                    match = GRADLE_ID_RE.search(gradle_file.read_text(errors="replace"))
                    if match:
                        self.app_id = match.group(1)
                    break
        if not self.app_id:
            raise Fail("Could not detect the app ID. Run with APP_ID=com.your.app")
        if not APP_ID_RE.match(self.app_id):
            raise Fail(f"App ID looks invalid or unsafe: {self.app_id!r}")
        self.ok(self.app_id)

    def verify_permissions(self, label: str, *, must_be_installed: bool) -> None:
        """Tripwire: abort unless the installed package's declared permissions
        are exactly EXPECTED_PERMISSIONS. Called before anything else touches
        the phone, so a changed package gets no further adb commands; called
        again after install so a fresh copy is verified too."""
        self.step(f"Verifying {label} permissions match the expected baseline")
        dump = self.adb("shell", "dumpsys", "package", self.app_id, check=False)
        if dump.returncode != 0:
            raise Fail(f"Could not read the permissions of {self.app_id} "
                       "(dumpsys failed). Refusing to run any further adb commands.")
        current = parse_declared_permissions(dump.stdout + dump.stderr)
        if current is None:
            if must_be_installed:
                raise Fail(f"{self.app_id} is not installed; cannot verify its permissions.")
            self.ok(f"{self.app_id} is not installed yet - nothing to verify; "
                    "will check again after the install step")
            return
        missing = sorted(EXPECTED_PERMISSIONS - current)
        extra = sorted(current - EXPECTED_PERMISSIONS)
        if missing or extra:
            detail: list[str] = []
            if extra:
                detail.append(f"   unexpected: {', '.join(extra)}")
            if missing:
                detail.append(f"   missing:    {', '.join(missing)}")
            raise Fail(
                f"STOP: the permissions of {self.app_id} have changed from the "
                f"expected baseline ({label}).\n"
                + "\n".join(detail)
                + "\nThe package may have been rebuilt with different permissions, or the app ID\n"
                "may now belong to a different app. No further adb commands will be run.\n"
                "If this change is intentional, update EXPECTED_PERMISSIONS in test.py\n"
                "to match android/app/src/main/AndroidManifest.xml."
            )
        self.ok(f"{label} permissions match the expected set ({len(current)} permissions)")

    def build_web(self) -> None:
        self.step("Building web assets")
        if self.skip_build or self.skip_web:
            self.ok("skipped")
            return
        if self.run_local(self.web_build_cmd) != 0:
            raise Fail(f"Web build failed ({shlex.join(self.web_build_cmd)}). Fix that error first.")
        self.ok("web build finished")

    def cap_sync(self) -> None:
        self.step("Syncing web assets into the Android project (npx cap sync)")
        if self.skip_build:
            self.ok("skipped")
            return
        if self.run_local(["npx", "cap", "sync", "android"]) != 0:
            raise Fail("cap sync failed. Check the error above.")
        self.ok("sync finished")

    def install(self) -> None:
        self.step(f"Building and installing the debug app ({self.app_id})")
        if self.skip_build:
            self.ok("skipped")
        else:
            if self.fresh:
                if self.adb("uninstall", self.app_id, check=False).returncode == 0:
                    self.ok("old copy uninstalled")
                else:
                    self.ok("nothing to uninstall")
            gradlew = (self.android_dir / "gradlew").resolve()
            if not gradlew.is_file():
                raise Fail(f"{gradlew} not found.")
            if not os.access(gradlew, os.X_OK):
                gradlew.chmod(gradlew.stat().st_mode | stat.S_IXUSR)
            env = {**os.environ, "ANDROID_SERIAL": self.serial}
            if self.run_local([str(gradlew), "installDebug"], cwd=self.android_dir, env=env) != 0:
                raise Fail("Gradle failed. Common causes: wrong JDK version for your Capacitor "
                           f"version, or missing sdk.dir in {self.android_dir}/local.properties.")
            self.ok("installed on device")

        packages = self.adb("shell", "pm", "list", "packages").stdout.split()
        if f"package:{self.app_id}" not in packages:
            raise Fail(f"{self.app_id} is not installed on the device. Run without --skip-build.")

    def grant_permissions(self) -> None:
        self.step("Granting usage access and display-over-other-apps")
        checks = (
            ("GET_USAGE_STATS", "usage access", "Settings > Apps > Special app access > Usage access"),
            ("SYSTEM_ALERT_WINDOW", "overlay", "Settings > Apps > Special app access > Display over other apps"),
        )
        for op, label, manual_path in checks:
            setter = self.adb("shell", "appops", "set", self.app_id, op, "allow", check=False)
            if setter.returncode != 0:
                self.warn(f"could not set {label} via adb")
            state = self.adb("shell", "appops", "get", self.app_id, op, check=False).stdout.strip()
            if "allow" in state.lower():
                self.ok(f"{label}: allowed")
            else:
                self.warn(f"{label} not confirmed (got: {state or 'nothing'}). Grant it by hand: {manual_path}")

    def get_pid(self) -> str | None:
        found = self.adb("shell", "pidof", self.app_id, check=False)
        tokens = found.stdout.split()
        if found.returncode == 0 and tokens and tokens[0].isdigit():
            return tokens[0]
        # Fallback for older Android versions without pidof.
        table = self.adb("shell", "ps", "-A", check=False).stdout
        for line in table.splitlines():
            cols = line.split()
            if len(cols) > 1 and cols[-1] == self.app_id and cols[1].isdigit():
                return cols[1]
        return None

    def launch(self) -> str | None:
        self.step(f"Launching the app and waiting {self.launch_wait:g}s")
        self.adb("shell", "input", "keyevent", "KEYCODE_WAKEUP", check=False)
        self.adb("shell", "wm", "dismiss-keyguard", check=False)
        self.adb("shell", "am", "force-stop", self.app_id)
        self.adb("logcat", "-c")
        launched = self.adb("shell", "monkey", "-p", self.app_id,
                            "-c", "android.intent.category.LAUNCHER", "1", check=False)
        if launched.returncode != 0:
            raise Fail(f"Could not launch {self.app_id}.")
        time.sleep(self.launch_wait)
        pid = self.get_pid()
        if pid:
            self.ok(f"app is running (pid {pid})")
        else:
            self.warn("app process not found after launch")
        return pid

    def capture(self, pid: str | None) -> Path:
        self.step("Capturing screenshot, UI tree and logs")
        out = self.out_root / datetime.now().strftime("%Y%m%d-%H%M%S")
        out.mkdir(parents=True, exist_ok=True)

        shot = self.adb("exec-out", "screencap", "-p", binary=True, check=False)
        if shot.returncode == 0 and shot.stdout.startswith(PNG_MAGIC):
            (out / "screenshot.png").write_bytes(shot.stdout)
        else:
            self.warn("screenshot failed or was not a valid PNG")

        remote_dump = "/sdcard/window_dump.xml"
        dumped = self.adb("shell", "uiautomator", "dump", remote_dump, check=False)
        if dumped.returncode == 0:
            pulled = self.adb("pull", remote_dump, str(out / "ui.xml"), check=False)
            if pulled.returncode != 0:
                self.warn("could not pull UI tree")
            self.adb("shell", "rm", remote_dump, check=False)
        else:
            self.warn("UI tree dump failed (screen may be locked or showing a secure window)")

        full = self.adb("logcat", "-d", "-v", "threadtime", check=False).stdout
        crash = self.adb("logcat", "-d", "-b", "crash", "-v", "threadtime", check=False).stdout
        (out / "full.log").write_text(full)
        (out / "crash.log").write_text(crash)
        if pid:
            app_log = self.adb("logcat", "-d", "-v", "threadtime", "--pid", pid, check=False).stdout
            (out / "app.log").write_text(app_log)
        web_lines = [ln for ln in full.splitlines() if WEB_LOG_RE.search(ln)]
        (out / "web-console.log").write_text("\n".join(web_lines) + ("\n" if web_lines else ""))

        latest = self.out_root / "latest"
        if latest.is_symlink() or latest.exists():
            latest.unlink()
        latest.symlink_to(out.name)
        self.ok(f"saved to {out} (also at {latest})")
        return out

    # ------------------------------------------------------------------ verdict
    def crashed(self, out: Path) -> bool:
        crash_text = (out / "crash.log").read_text(errors="replace")
        if self.app_id in crash_text:
            return True
        lines = (out / "full.log").read_text(errors="replace").splitlines()
        for i, line in enumerate(lines):
            if "FATAL EXCEPTION" in line and any(self.app_id in nxt for nxt in lines[i:i + 4]):
                return True
        return False

    def verdict(self, out: Path, pid: str | None) -> int:
        web_lines = (out / "web-console.log").read_text(errors="replace").splitlines()
        js_issues = sum(1 for ln in web_lines if JS_ISSUE_RE.search(ln))

        print("\n================ RESULT ================")
        if self.crashed(out):
            print(f"FAIL: the app crashed. Read {out / 'crash.log'} first.")
            return 2
        if not pid:
            print(f"FAIL: the app is not running after launch. Read {out / 'full.log'}.")
            return 2
        print("PASS: app launched and is still running.")
        print(f"Possible web/console errors: {js_issues} (see {out / 'web-console.log'})")
        print(f"Warnings: {self.warnings}")
        print(f"Look at: {out / 'screenshot.png'}")
        print("If the screenshot is the lock screen, unlock the phone and re-run with --skip-build.")
        print("========================================")
        return 0

    def run(self) -> int:
        self.check_tools()
        self.pick_device()
        self.resolve_app_id()
        self.verify_permissions("installed package", must_be_installed=False)
        self.build_web()
        self.cap_sync()
        self.install()
        self.verify_permissions("installed copy", must_be_installed=True)
        self.grant_permissions()
        pid = self.launch()
        out = self.capture(pid)
        return self.verdict(out, pid)


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Build, install, launch and capture evidence for a Capacitor Android app.",
        epilog="See the top of this file for environment variables and exit codes.",
    )
    parser.add_argument("--skip-web", action="store_true", help="skip the web build")
    parser.add_argument("--skip-build", action="store_true",
                        help="skip all builds; re-grant, relaunch, capture")
    parser.add_argument("--fresh", action="store_true", help="uninstall the app first")
    return parser.parse_args(argv)


def main() -> int:
    args = parse_args(sys.argv[1:])
    try:
        return Tester(args).run()
    except Fail as err:
        print(f"\n   FAIL: {err}", file=sys.stderr)
        return err.code
    except subprocess.TimeoutExpired as err:
        print(f"\n   FAIL: command timed out: {err.cmd}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nStopped by user.", file=sys.stderr)
        return 130


if __name__ == "__main__":
    sys.exit(main())
