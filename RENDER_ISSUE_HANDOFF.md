# Handoff: why the web export (out/) "isn't rendering properly"

Repo: /home/april/glacier
Branch: android-deploy
Task owner: original agent investigating why the Next.js static export in `out/`
doesn't render properly, and whether it depends on a Node server.

## Findings so far (verified)

1. The app is a **fully static export**. `next.config.ts` sets `output: 'export'`
   with `images.unoptimized: true`, so `out/` is pure static HTML/JS/CSS. **It does
   NOT require a Node/Next server at runtime.** The `start` script (`next start`)
   is present but is incompatible with export and is not used by the static build.

2. **No server-only features exist** in the source (verified via gortex graph
   symbol search + grep of `src/`):
   - No `'use server'`, no `route.ts`, no `/api/`, no `next/server`,
     no `next/headers`, no `next/cookies`, no `getServerSideProps`,
     no `revalidatePath`, no `fetch()` anywhere in `src/`.
   - All interactive components are `'use client'` (GlacierApp, ThreeGlacierScene,
     SettingsPage, NotificationsPopover, FindFriendsForm, IcebergFullscreen,
     paused/page.tsx).

3. **The export renders correctly** when served from the root path. I started
   `python3 -m http.server 4173` from `out/` and loaded it in a real browser:
   - `/` (home) — renders fully; h1 present; long body text; ThreeJS canvas
     present and sized (648x193); WebGL available; theme-toggle button clickable
     (dark mode toggling works). Body text confirms the whole dashboard renders.
   - `/paused/`, `/onboarding-questions/`, `/onboarding-questions-cont/`,
     `/friend-list/` — all render, h1 present, no runtime errors.
   - Zero console errors / unhandled rejections captured on any route.
   - All asset paths (`/_next/static/chunks/*.js`, `/coin.svg`) return HTTP 200.
   - Also loaded fine under `file://` protocol (h1 present, img resolves).

4. **Storage layer**: `src/lib/storage.ts` uses `@capacitor/preferences` on
   native and in the browser. The browser plugin stores preferences through
   its own local storage implementation; no server is involved.
   All persistence is client-side (Preferences / SharedPreferences).

## Open question / what to figure out next

The "not rendering properly" symptom could NOT be reproduced against the plain
static export at the root path. So the reproduction is environment-specific.
Likely candidates to check next (in order):

1. **How is the user actually viewing/reproducing the failure?** Most important
   unknown. Ask: are they (a) opening the exported files directly, (b) pointing
   the dev/preview server at it, (c) running it inside the Android/Capacitor
   shell, or (d) deploying `out/` to some host? The answer changes the diagnosis.

2. **Absolute asset paths under a subpath.** The export uses root-absolute paths
   (`/coin.svg`, `/_next/static/...`). If deployed under a URL prefix (e.g.
   `https://host/glacier/`) the assets break. Fix: set `basePath` in
   `next.config.ts` and rebuild. (The `file://` and root-path tests did NOT fail,
   so this is only relevant if subpath hosting is the real scenario.)

3. **Capacitor `server.cleartext` / webview scheme.** If the failure is in the
   Android shell, check `capacitor.config.ts` server options and the webview's
   handling of absolute paths / localhost. `out/` is copied to
   `android/app/src/main/assets/public/` by `cap sync`.

4. **Three.js/WebGL in a constrained webview.** The ThreeGlacierScene needs
   WebGL; works in desktop Chrome but may fail on an emulator or software-GL
   device. If so it would degrade that one block, not the whole page.

Note: `NEXT_PUBLIC_SITE_URL: 'http://localhost:3000'` is baked into the build
env (next.config.ts) but grep found it unused in `src/` — likely harmless.

## Reproduction commands already proven to work

Start static server:
cd /home/april/glacier/out && python3 -m http.server 4173
Then load in browser: http://localhost:4173/

## The decisive next question for whoever picks this up

Ask the user HOW they reproduce the bad render (where they point their browser /
which shell / what URL), because the plain static export at root path renders and
interacts correctly. Without that, further investigation is guesswork.

Background server note: a `python3 -m http.server 4173` may still be running in
the original session (process started by original agent). Kill it if no longer
needed.
