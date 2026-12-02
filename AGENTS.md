# Glacier

Glacier is a prototype for a human-computer interaction (HCI) project: a
gamified anti-procrastination app with focus tasks, coins and penguins, a
pause-and-penalty flow that interposes a configurable delay on distracting
apps, a weekly leaderboard, and real phone-usage tracking (via a custom
Capacitor plugin in `src/lib/capacitor.ts`).

We are only turning it into an app to test it with one user, to see whether it
helps that user avoid procrastinating. Everything in this repo serves that
single-user test: no multi-user features or broad production concerns. The
approval workflow uses a separate Vercel service.

## Architecture

- The source is Next.js 16 App Router + React 19 + Tailwind CSS v4 in `src/`,
  but the app is a fully static export. `next.config.ts` sets
  `output: 'export'`, so `pnpm build` emits pure static HTML/CSS/JS into `out/`.
  The Next.js app has no server runtime: no server actions, route handlers,
  middleware, or Payload CMS. All interactive UI lives in `'use client'`
  components; pages are prerendered at build time. Approval requests are
  handled separately by the Vercel service described below.
- The static export is wrapped in a Capacitor 8 Android shell (`android/`),
  which is what actually ships to the test user's phone. After a build, sync
  the shell with `npx cap sync` and deploy with `npx cap run android`.
- App state is on-device, through `src/lib/storage.ts` and
  `@capacitor/preferences` on Android and in the browser. Approval requests
  use the live Vercel service at `https://app-limit-approval-server.vercel.app/`,
  whose deployed implementation is `app_limit_server.py`: POST to `/` and
  poll status at `/status`.
- The approval service stores requests in the process-local `_requests`
  dictionary. A status query returns HTTP 404 with `{"error":"request not found"}`
  when that process has no matching request; on Vercel, separate instances or
  restarts may therefore lose visibility of a successfully submitted request.

## Project Structure

- `src/app/(frontend)/` - Pages: home dashboard, paused flow
  (`paused/`, `paused/confirm`, `paused/penalty`), onboarding questions,
  friend list
- `src/components/` - Client components (GlacierApp, ThreeGlacierScene,
  SettingsPage, ...)
- `src/lib/` - Storage, usage tracking, local profile, Capacitor helpers
- `out/` - Static export output, served by the Android shell
- `android/` - Capacitor Android project
- `tests/` - Vitest tests (`tests/usage.test.ts`)
- `next.config.ts`, `package.json`, `.mise.toml`

## Styling

Tailwind CSS v4, loaded via `@import "tailwindcss"` in
`src/app/(frontend)/styles.css`. Use Tailwind utility classes in JSX; keep
`styles.css` for the Tailwind import and global base styles.

## Development Server

A Next.js dev server is always running on `$PORT` (default 3000) for preview,
and hot reloads source changes. It is only a preview — the shipped artifact is
the static export in `out/` (see Architecture).

## Verification

- `pnpm run test` - Vitest (`tests/usage.test.ts`)
- `python3 -m unittest discover -s tests -p "test_*.py"` - Python tests
  (`tests/test_permissions.py`, for `test.py`)
- `pnpm run build` - Static export into `out/`
- `pnpm run format` - oxfmt

Toolchain versions (Node, pnpm) are managed by `.mise.toml`; add dependencies
with `pnpm install`. For Next.js-specific work, consult the docs in
`node_modules/next/dist/docs/` first.

### test.py and the agent's duty to stop

`python3 test.py` builds, installs, grants permissions, launches, and captures
evidence on a USB-connected phone (see the script's docstring). It carries a
permission tripwire: it aborts if the installed package's declared permissions
differ from the hardcoded `EXPECTED_PERMISSIONS` in `test.py`, which must stay
in sync with `android/app/src/main/AndroidManifest.xml`.

Agent rule: when `test.py` fails (any non-zero exit — tripwire abort,
build/install failure, crash verdict, ...), the agent MUST abort its turn and
stop running any further tool calls. Do NOT keep diagnosing, do NOT re-run,
and above all do NOT modify the code to get around the restriction — changing
`test.py`, `EXPECTED_PERMISSIONS`, or anything else to bypass the tripwire is
exactly wrong. Stop, report the failure, and let the user decide.

## Secrets

This project has no backend and nothing to authenticate, so no credentials
belong here. Never put secret values in `next.config.ts` `env` — they are
inlined into the client bundle at build time.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
