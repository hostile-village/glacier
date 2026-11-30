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
- `IcebergFullscreen` has one render call in `GlacierApp`, opened from a
  hardcoded penguin-theft notification. It displays the first 20 collection
  entries and puts any remainder in a list. Removing that notification path
  also removes the only callsite of the 2D island.
- The existing approval client posts to `http://localhost:8000` and checks
  `/status`. There is no approval server implementation in this repository;
  the app is a static export.

## Agreed direction and defaults

1. Preserve the current reward trigger: one approval/reward after all five
   task slots are complete. Focus-page completions continue to feed those
   slots.
2. The task-reward approval service is still being implemented separately.
   Extend the existing client protocol with a distinct `task_reward` request
   type; do not add a backend to this static app.
3. Remove the bird-stealing notification and the function/callback path it
   invokes. This is slide/demo proof-of-concept, not part of the one-user
   evaluation. Remove the `IcebergFullscreen` render call and its
   `icebergOpen` navigation path; the 2D island then has no UI callsite.
4. Read the persisted penguin collection through the existing
   Preferences-backed storage helper, count its entries, and inject that count
   into the 3D scene. The scene must render that exact count, reuse visual
   presets as needed, and offer no manual count override.
5. Keep tasks checked while approval is pending or rejected. Grant no penguin
   before an exact matching approval. Show the status and permit an explicit
   retry without requiring the tasks to be redone.
6. Award at most one penguin per distinct transition from fewer than five
   completed slots to all five completed. Unchecking a slot and completing
   the set again starts a new reward cycle. A refresh or repeated status poll
   must never award twice for the same cycle.

The reward-trigger and retry choices above remain defaults rather than
explicitly confirmed product decisions. See **Open decision** below.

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

3. **Remove the bird-stealing notification and 2D island navigation**
   - Remove the seeded `stole` notification, its notification rendering and
     selection callback, and the `pendingTheft`/`icebergOpen` state and
     conditional `IcebergFullscreen` render in `GlacierApp`.
   - Remove the corresponding `stole` notification variant and callback
     contract from `NotificationsPopover`, plus theft-only notification
     animation/props that become unused.
   - The existing `IcebergFullscreen` module also exports collection types,
     default collection data, and `StaticPenguin2D` used by tests and paused
     flows. Move those shared exports to suitable model/component modules
     before deleting the now-unrendered island view; keep those non-friend
     uses working. Do not remove unrelated UI unless it is part of this
     stealing-notification path.

4. **Drive the 3D population from Preferences-backed collection state**
   - Keep the collection read in `GlacierApp` through
     `loadPenguinCollection`; its storage key is read from
     `@capacitor/preferences` on native and localStorage in the browser.
     Derive `penguinCount` from the loaded collection and pass it to
     `ThreeGlacierScene`; do not add a second storage read in the renderer.
   - In `src/components/ThreeGlacierScene.tsx`, create/remove wandering models
     as the injected count changes instead of looping to the hardcoded `5`.
     Reuse the current preset cycle for appearance and preserve movement,
     rotation, and maximize behavior.
   - Render zero penguins for an empty collection and the exact saved count
     for larger collections. Do not introduce a manual count editor.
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
  approved reward copy are correct. The seeded bird-stealing notification and
  its navigation callback are absent, and no `IcebergFullscreen` render call
  remains. Shared penguin data/rendering needed by paused flows still works.
- 3D scene tests: zero, one, existing collection size, and counts beyond the
  preset list render the requested number; count updates after collection
  refresh; there is no manual count control.
- Run the focused Vitest tests and `pnpm run build`. Do not run `python3
  test.py` unless explicitly needed for an on-device check; if it fails, stop
  immediately as required by `AGENTS.md`.

## Likely files

- `src/components/GlacierApp.tsx`
- `src/components/ThreeGlacierScene.tsx`
- `src/components/NotificationsPopover.tsx`
- `src/components/IcebergFullscreen.tsx` and replacement model/renderer
  modules for any exports still used after removing its render call
- `src/lib/penguins.ts`
- `src/lib/storage.ts`
- `src/lib/app-limit-accountability.ts`
- Focused tests in `tests/`

Keep the existing uppercase `PLAN.md` unchanged; this feature plan is the
separate lowercase `plan.md`.

## Open decision

The plan currently assumes one reward after all five task slots are complete,
not one reward per individual task. This preserves the current wheel trigger,
but the original request could also mean a reward for each task. Confirm which
behavior the evaluation should use before implementation.

Two scope/flow assumptions are also recorded for the handoff:

- The friends-related removal is scoped to the bird-stealing notification,
  its navigation callback, and the 2D island callsite. Other friend or
  verification UI is left alone unless the evaluation should exclude all of
  those features too.
- A rejected reward request may be retried with a new attempt ID for the same
  completion cycle. If a rejection must be final, revise that behavior to
  require a new completion cycle instead.

The server implementation and its reachable Android URL remain an external
dependency, not an in-repository implementation task.
