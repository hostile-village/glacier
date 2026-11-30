# Server-approved penguin rewards and 3D island count

## Goal

Replace the task reward wheel with one server-approved penguin reward. Persist
the new penguin in the existing collection, and make the 3D glacier render the
same number of penguins as that collection. There should be no manual control
for changing the 3D penguin count.

## Current state verified

- The Home task checklist has five slots. Its reward wheel appears only when
  all five are complete, randomly reports either a penguin spawn or a theft,
  and does not currently change the penguin collection.
- Focus-page task completions also update those same five completion slots.
  Completion state is persisted in the local profile.
- `GlacierApp` loads the collection through `loadPenguinCollection` and
  refreshes it when the native app returns to the foreground. The shared
  storage layer uses `@capacitor/preferences` on native and localStorage in
  the browser.
- `ThreeGlacierScene` currently creates five wandering penguins in code and
  does not accept a collection/count prop. It has rotate and maximize
  interactions; no user-facing penguin-count setting was found.
- `IcebergFullscreen` receives the saved collection and displays it as a 2D
  collection, with the first 20 shown on the iceberg and remaining entries
  available in a list.
- The existing approval client posts to `http://localhost:8000` and checks
  `/status`. There is no approval server implementation in this repository;
  the app is a static export.

## Decisions selected during grilling

The user was unavailable to answer the questions, so the recommended choices
were selected as pragmatic defaults:

1. Preserve the current reward trigger: one approval/reward after all five
   task slots are complete. Focus-page completions continue to feed those
   slots.
2. Extend the existing approval protocol with a distinct `task_reward`
   request type. The approval service must be deployed separately; do not add
   a backend to this static app.
3. Use the persisted penguin collection as the only count source. The 3D
   scene should render exactly that many models, reuse visual presets as
   needed, and offer no count override.
4. Keep tasks checked while approval is pending or rejected. Grant no penguin
   before an exact matching approval. Show the status and permit an explicit
   retry without requiring the tasks to be redone.
5. Award at most one penguin per distinct transition from fewer than five
   completed slots to all five completed. Unchecking a slot and completing
   the set again starts a new reward cycle. A refresh or repeated status poll
   must never award twice for the same cycle.

## Implementation plan

1. **Add an idempotent task-reward approval flow**
   - Extend `src/lib/app-limit-accountability.ts` with typed task-reward
     requests, pending-state parsing/persistence, submission, and status
     checks. Reuse its existing base URL and fetch/error conventions.
   - Give each completion cycle a stable cycle/claim identifier and each
     submission attempt an identifier. Send the `task_reward` request type
     and the completed task context. Match status responses against the
     request type and identifiers; ignore stale or mismatched responses.
   - Persist pending/rejected state so it survives app restarts. On approval,
     append a penguin whose stable ID is derived from the cycle ID, then mark
     the cycle rewarded. If the app stops between those writes, check for that
     stable penguin ID before appending again and repair the claim state.
     On rejection, keep the tasks complete and expose a retry; a retry uses a
     new attempt ID but cannot issue a second reward for an already-approved
     cycle. Network/submission errors grant nothing and remain visible.
   - Trigger submission from the completion transition, not from a render
     effect that could submit again after hydration. Existing all-complete
     legacy task state without a saved reward cycle must not grant a
     retrospective reward on launch.
   - The deployed approval service must accept `task_reward` submissions and
     return matching request identifiers plus `pending`, `approved`, or
     `rejected` status. No server implementation is in scope. The current
     `localhost` URL is not generally reachable as a server from an Android
     device, so the real test environment must provide a reachable approval
     service URL before end-to-end approval can work.

2. **Replace the wheel with a penguin reward**
   - In `src/components/GlacierApp.tsx`, remove the wheel animation, random
     spawn/theft outcome, and associated copy. Keep the existing progress
     display before completion.
   - Show pending, rejected/retry, and approved states clearly. After matching
     approval, show “You got a penguin!”.
   - Create a valid `CollectionPenguin` with a unique ID and name and simple
     existing-style appearance defaults. Do not add a theft outcome or change
     the existing Pengies/income calculation as part of this change.
   - Append it to the latest collection and persist via
     `savePenguinCollection` in `src/lib/penguins.ts` / `src/lib/storage.ts`.
     Update React state only after persistence succeeds, so an error is
     surfaced rather than shown as a successful reward. The current browser
     storage wrapper suppresses localStorage write errors; make collection
     write failures observable without broadening unrelated storage behavior.

3. **Drive the 3D population from the saved collection**
   - Keep collection loading in `GlacierApp`, where it already uses the
     Preferences-backed helper, and pass the current collection count to
     `ThreeGlacierScene`. Avoid a second independent Preferences read in the
     renderer.
   - In `src/components/ThreeGlacierScene.tsx`, create/remove wandering models
     as the count changes. Reuse the current preset cycle for appearance and
     preserve the existing movement, rotation, and maximize behavior.
   - Render zero penguins for an empty collection and the exact saved count
     for larger collections. Remove any manual count editing if one is found
     during implementation; none exists in the inspected scene/UI today.
   - Since the saved collection is already refreshed on native foreground,
     keep the 3D scene synchronized when that refresh or a newly approved
     reward changes its count.

## Focused verification

- Approval tests: no penguin before approval; matching approval grants exactly
  one; pending/rejected/network failure grant none; retry and repeated
  polling do not duplicate; a new completion cycle can earn a new penguin.
- Storage tests: appending a valid penguin persists through the existing
  Preferences/localStorage abstraction and collection parsing retains it.
- UI tests: the wheel and theft outcome are gone; pending/rejected/retry and
  approved reward copy are correct.
- 3D scene tests: zero, one, existing collection size, and counts beyond the
  preset list render the requested number; count updates after collection
  refresh; there is no manual count control.
- Run the focused Vitest tests and `pnpm run build`. Do not run `python3
  test.py` unless explicitly needed for an on-device check; if it fails, stop
  immediately as required by `AGENTS.md`.

## Likely files

- `src/components/GlacierApp.tsx`
- `src/components/ThreeGlacierScene.tsx`
- `src/components/IcebergFullscreen.tsx` (only if shared collection types or
  reward defaults need adjustment)
- `src/lib/penguins.ts`
- `src/lib/storage.ts`
- `src/lib/app-limit-accountability.ts`
- Focused tests in `tests/`

Keep the existing uppercase `PLAN.md` unchanged; this feature plan is the
separate lowercase `plan.md`.
