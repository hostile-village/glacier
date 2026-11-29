"""Unit tests for the permission tripwire in test.py.

test.py is plain stdlib Python living at the repo root, so these tests are
plain unittest (no pytest / vitest involvement).

Run from the repo root:
    python3 -m unittest discover -s tests -p "test_*.py" -v
or directly:
    python3 tests/test_permissions.py
"""

import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import test as glacier_test  # noqa: E402
from test import EXPECTED_PERMISSIONS, Fail, Tester, parse_declared_permissions  # noqa: E402,E501

APP_ID = "com.example.hcigroupproject.glacier"


def dump_with(perms):
    """A realistic `dumpsys package <app>` snippet whose requested-permissions
    block contains exactly `perms`."""
    body = "\n    ".join(sorted(perms))
    return (
        f"Package [{APP_ID}] (4a2f0000):\n"
        "  userId=10123\n"
        "  versionCode=1 minSdk=34 targetSdk=35\n"
        "  requested permissions:\n"
        f"    {body}\n"
        "  install permissions:\n"
        "    android.permission.INTERNET: granted=true\n"
        "  runtime permissions:\n"
        "    android.permission.POST_NOTIFICATIONS: granted=false\n"
    )


DUMP_NOT_INSTALLED = f"Unable to find package: {APP_ID}"


class FakeProc:
    def __init__(self, stdout, returncode=0, stderr=""):
        self.stdout = stdout
        self.stderr = stderr
        self.returncode = returncode


def make_tester():
    args = mock.Mock(skip_web=False, skip_build=False, fresh=False)
    tester = Tester(args)
    tester.app_id = APP_ID
    tester.serial = ""
    return tester


class ParseDeclaredPermissionsTest(unittest.TestCase):
    def test_returns_the_declared_set(self):
        got = parse_declared_permissions(dump_with(EXPECTED_PERMISSIONS))
        self.assertEqual(got, EXPECTED_PERMISSIONS)

    def test_ignores_other_sections(self):
        got = parse_declared_permissions(dump_with({"android.permission.INTERNET"}))
        self.assertEqual(got, frozenset({"android.permission.INTERNET"}))

    def test_missing_package_returns_none(self):
        self.assertIsNone(parse_declared_permissions(DUMP_NOT_INSTALLED))

    def test_no_requested_block_yields_empty_set(self):
        got = parse_declared_permissions("Package [x]:\n  userId=1\n  install permissions:\n")
        self.assertEqual(got, frozenset())

    def test_camelcase_header_is_recognised(self):
        dump = dump_with({"android.permission.INTERNET"}).replace(
            "requested permissions:", "requestedPermissions:"
        )
        self.assertEqual(parse_declared_permissions(dump), frozenset({"android.permission.INTERNET"}))


class VerifyPermissionsTest(unittest.TestCase):
    def test_passes_when_permissions_match(self):
        tester = make_tester()
        with mock.patch.object(
            tester, "adb", return_value=FakeProc(dump_with(EXPECTED_PERMISSIONS))
        ) as adb:
            tester.verify_permissions("installed package", must_be_installed=False)
        adb.assert_called_once_with("shell", "dumpsys", "package", APP_ID, check=False)

    def test_aborts_on_extra_permission(self):
        tester = make_tester()
        extra = EXPECTED_PERMISSIONS | {"android.permission.READ_SMS"}
        with mock.patch.object(tester, "adb", return_value=FakeProc(dump_with(extra))) as adb:
            with self.assertRaises(Fail) as ctx:
                tester.verify_permissions("installed package", must_be_installed=False)
        self.assertIn("READ_SMS", str(ctx.exception))
        adb.assert_called_once_with("shell", "dumpsys", "package", APP_ID, check=False)

    def test_aborts_on_missing_permission(self):
        tester = make_tester()
        fewer = EXPECTED_PERMISSIONS - {"android.permission.INTERNET"}
        with mock.patch.object(tester, "adb", return_value=FakeProc(dump_with(fewer))):
            with self.assertRaises(Fail) as ctx:
                tester.verify_permissions("installed package", must_be_installed=False)
        self.assertIn("INTERNET", str(ctx.exception))

    def test_aborts_when_dumpsys_fails(self):
        tester = make_tester()
        with mock.patch.object(tester, "adb", return_value=FakeProc("", returncode=1)):
            with self.assertRaises(Fail):
                tester.verify_permissions("installed package", must_be_installed=False)

    def test_not_installed_allows_first_install(self):
        tester = make_tester()
        with mock.patch.object(tester, "adb", return_value=FakeProc(DUMP_NOT_INSTALLED)):
            tester.verify_permissions("installed package", must_be_installed=False)  # no raise

    def test_not_installed_is_fatal_after_install(self):
        tester = make_tester()
        with mock.patch.object(tester, "adb", return_value=FakeProc(DUMP_NOT_INSTALLED)):
            with self.assertRaises(Fail):
                tester.verify_permissions("installed package", must_be_installed=True)


if __name__ == "__main__":
    unittest.main()