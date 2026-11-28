# figma-make-app

React + Next.js + Tailwind CSS project.

This file is supplied as project instructions at the start of each task. Do not
reread it before opening source. Load `nextjs-docs` when the task involves
routing, pages, components, caching, images, or metadata, not for schema-only,
data-only, or style-only changes.

For frontend work, keep a **Verify production delivery** todo pending until all
of these are done:

- Preview every requested route and fix every runtime or build error. Server
  Components cannot contain event handlers; use CSS interaction or a Client
  Component boundary.
- When a Client Component calls a Server Action inside `useTransition`, keep
  `revalidatePath` out of the action. Return a serializable result and call
  `router.refresh()` in the client after success.
- Keep fixed pages static. Choose one content lifecycle before implementing
  dynamic routes; do not combine these contracts:
  - For an intentional build-time snapshot, use build-time reads without
    on-write revalidation and warn that Admin edits require another **Publish**.
  - For content that must stay fresh after Publish, add cached list/detail reads
    and collection hooks immediately after the schema, before building UI.
    Invalidate the list plus both the previous and current route keys on every
    write (for example, `previousDoc.slug` and `doc.slug` after a slug change),
    and invalidate affected pages when related media changes. Then prove a
    unique published edit appears in a fresh production request. A revalidation
    interval is not a substitute for these hooks.

For page-level static generation or ISR, do not complete the final delivery
todo while `verify-deploy` marks a requested public route as `ƒ (Dynamic)`.
Repair the caching setup and rerun verification; a successful build or HTTP 200
does not override the route table.

## Project Structure

This project uses Next.js route groups to separate the frontend app from other
concerns:

- `src/app/(frontend)/` - Application pages
- `src/app/(frontend)/layout.tsx` - Root layout component
- `src/app/(frontend)/page.tsx` - Home page component
- `src/app/(frontend)/not-found.tsx` - Custom not-found page
- `src/app/(frontend)/styles.css` - Global styles and Tailwind CSS import
- `src/lib/` - Shared utilities and types
- `src/components/` - Reusable UI components
- `next.config.ts` - Next.js configuration
- `package.json` - Dependencies and scripts
- `.mise.toml` - Toolchain versions (Node.js, pnpm)

## Styling

This project uses **Tailwind CSS v4** for frontend styling. Tailwind and its
PostCSS plugin are already installed and configured, and Tailwind is loaded by
the `@import "tailwindcss"` directive in `src/app/(frontend)/styles.css`.

Use Tailwind utility classes directly in JSX for application UI. Keep
`styles.css` for the Tailwind import, shared theme tokens, and truly global base
styles; do not default to inline style objects, CSS-in-JS, or hand-written
component classes when Tailwind utilities express the same design.

## Data/Backend Decision

Use the lightest stack that satisfies the request:

- Static UI, local browser state, games, or offline tools: no backend.
- Server-side compute, secrets, OAuth, email, webhooks, or third-party API calls
  without durable local data: Next.js server components, server actions, or route
  handlers.
- Durable records, admin-managed content/data, uploads, users, bookings,
  inventory, saved preferences, or data that persists across devices/sessions:
  add a database and ORM.
- Explicit Supabase request: use the Supabase flow.
- Durable data plus integrations: database for records; Next.js server runtime and
  environment variables for the integration.

## Development Server

A Next.js development server is **always running** on `$PORT` (default 3000).
You don't need to start it manually.

- Preview URL: The user can access the running app through the preview panel
- Hot reload: Changes to source files are reflected immediately

## Environment Variables

These are injected by sboxd at runtime:

- `FIGMA` - Set to `"1"` when running inside sboxd
- `PORT` - The port to listen on (passed to `next dev` via the dev script)
- `FIGMA_PUBLIC_URL` - The public URL of the site
- `FIGMA_SITE_NAME` - The human-readable site name
- `FIGMA_SITE_DESCRIPTION` - Short site description
- `FIGMA_ASSETS_PATH` - Directory where exported Figma assets are written
- `FIGMA_FAVICON_PATH` - Path to the exported favicon
- `FIGMA_PREVIEW_IMAGE_PATH` - Path to the OG/social preview image

Do not add `FIGMA_OAUTH_CLIENT_SECRET`, `FIGMA_CONTENT_API_ACCESS_KEY`, or any
other credential to `env` in `next.config.ts`. Values placed in `env` are
inlined into the JavaScript bundle by Next.js at build time and become readable by
anyone who can load the app's client assets. Server-side code can read these
values from `process.env.*` without declaring them in `env`. Only public,
non-secret values that explicitly need to be available in browser code should be
added - and those should use the `NEXT_PUBLIC_*` naming convention.

## Secrets And Environment Variables

Do not ask users to paste secret values into ordinary chat, code, comments, or
docs. Do not print, log, summarize, or expose secret values. Treat saved
environment variable values as write-only: you can reference variable names in
code, but you should not try to reveal existing values. Add, replace, or delete
user-provided environment variables only when the user explicitly asks for
secret or integration setup.

Do not put private values in browser components or public client environment
variables. In Next.js, `NEXT_PUBLIC_*` values can be bundled into browser code;
in Vite, `VITE_*` values can be bundled into browser code. Use public prefixes
only for configuration that is intentionally public, and warn the user if a
sensitive key appears to use a public prefix.

## File Writing

When writing multiple files, parallelize independent Write calls in a single
response. Files are independent when none depends on another's output at write
time. Batch by dependency layer — don't write files one at a time.

## Important

- The dev server must listen on `$PORT` - do not hardcode a port
- Use `pnpm install` to add new dependencies
- Toolchain versions are managed by `.mise.toml`, not installed manually
- This template is Next.js App Router + React 19 + Tailwind CSS v4; check
  `package.json` before adding or using other dependencies.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
