# Pomodoro Card Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans or superpowers:subagent-driven-development to implement this plan task by task. Steps use checkbox syntax for tracking.

**Goal:** Add a native Pomodoro card that lets users start focus sessions and take breaks from their Cardboard board.

**Architecture:** Save the card's default focus duration through the existing workspace repository. Keep active sessions in browser storage scoped to the workspace account and card ID. Reconcile sessions against wall-clock deadlines and update the mounted timer displays separately from the board render.

**Tech stack:** Vanilla JavaScript modules, existing Cardboard CSS and workspace storage, Node's built-in test runner.

**Spec:** The Pomodoro card proposal from the preceding design discussion, summarized below. The supplied `pomo.html` is a reference for presets, deadline-based timing, and break choices.

## Global constraints

- Use the existing card shell, type picker, editor, and board controls. Use the type ID `pomodoro` and display name **Pomodoro**.
- Focus presets are 5, 10, 25, and 45 minutes, with 25 as the default. Breaks are 5 or 10 minutes and begin only on user action. Pause lasts until Resume or Reset.
- The card shows a phase label, countdown, slim progress bar, and controls. Keep the inline duration selection compact and allow action rows to wrap. Use a persistent completion message and an optional, default-off chime. Defer pop-out, system notifications, confetti, and statistics.
- Board snapshots and backups contain card settings. Active sessions stay on the browser and may fall back to memory if browser storage fails. Timer ticks never enter the workspace save queue.

## Review focus

- A hidden or sleeping tab returns after expiration and displays completion immediately.
- A failed local-storage read or write leaves the timer usable in the current page.
- Account transitions and later imports cannot inherit a timer from a different account or from a replaced snapshot.
- Changing filters, moving a card, or editing its defaults preserves the active session and never creates another ticking loop.
- Narrow columns and large board text settings leave controls readable and operable by keyboard.

## File map

| File | Responsibility |
| --- | --- |
| `src/model.js` | Accept the type, validate the optional duration, and estimate card height for automatic placement |
| `src/pomodoro.js` | Shared presets, timer transitions, and browser session storage |
| `src/pomodoro-view.js` | In-card rendering, control updates, completion announcements, and optional chime |
| `src/app.js` | Editor, mounted views, workspace lifecycle, and successful save/import cleanup |
| `src/styles.css` | Responsive timer layout, typography, and progress treatment |
| `tests/pomodoro.test.js`, `tests/storage.test.js`, `tests/layout.test.js` | Timer state, backup compatibility, and automatic placement |

### Task 1 — Card settings and backup format

- [ ] Add storage tests that round-trip a `pomodoro` card with `pomodoroMinutes: 45`, read 25 when the field is absent, and reject `"25"`, `0`, `30`, and `null` when explicitly supplied. Confirm a rejected import leaves the current workspace intact and an older backup still loads.
- [ ] Run `node --test tests/storage.test.js` and confirm a valid Pomodoro card currently fails validation.
- [ ] Export `FOCUS_MINUTES` and `DEFAULT_FOCUS_MINUTES` from `src/pomodoro.js`. Add the type and optional integer preset validation in `validateState`. Use the shared validator already called by local storage and database workspaces. Preserve the snapshot version and existing fields.
- [ ] Run `node --test tests/storage.test.js tests/workspaces.test.js`. Both suites should pass.

### Task 2 — Timer transitions and local storage

- [ ] Add clock-injected tests in `tests/pomodoro.test.js`. Start at time 0 with 5 minutes and assert a 300,000 ms deadline. Pause at 60,000 ms and assert 240,000 ms remains even at 1,000,000 ms. Resume at 1,000,000 ms and assert a 1,240,000 ms deadline. At the deadline, assert completion with zero remaining, and confirm repeated reads leave it complete. Test both break lengths, skipping, resetting, and a pause requested after the deadline.
- [ ] Add storage tests in the same file for restoring running, paused, and completed records, isolating the same card ID under two owners, removing one card or clearing one owner, and falling back to memory for malformed records or storage exceptions.
- [ ] Run `node --test tests/pomodoro.test.js` and confirm the new behavior is missing.
- [ ] In `src/pomodoro.js`, implement `transitionTimer(session, action, now)` and `getTimerDisplay(session, now)`. Use `null` for idle. A session has `phase` (focus or break), `status` (running, paused, or complete), and `durationMs`; running records carry `endsAt`, paused records carry `remainingMs`. Actions are `{type: 'start-focus' | 'start-break', minutes}` and `{type: 'pause' | 'resume' | 'reset' | 'skip-break' | 'tick'}`. Reconcile an expired deadline before handling an action. Display seconds rounded up with remaining time clamped to the phase duration.
- [ ] Implement `createPomodoroStore(storage, ownerKey)` exposing `read(cardId)`, `write(cardId, session)`, `remove(cardId)`, and `clear()`. Use a versioned workspace namespace, validate records on load, and keep a usable in-memory copy if storage is blocked. Persist transitions only. Independent browser tabs need no live synchronization in this release; scope that behavior explicitly in the browser verification notes.
- [ ] Run `node --test tests/pomodoro.test.js`. All transition and storage cases should pass.

### Task 3 — Card editor, display, and lifecycle

- [ ] In `openEditor`, add Pomodoro and a **Default focus duration** select with the four presets. Use 25 when absent. Save through the existing card update and strip the timer setting when converting away. Keep title, project, date, pin, and existing body data. Apply changes to the next session. Cancel leaves settings and session intact.
- [ ] Create `createPomodoroView({onAction, onToggleChime})` in `src/pomodoro-view.js`, returning `{element, update}`. Have `update` take the current display state and chime preference. Idle shows the preset selector and **Start focus**. Running shows **Pause** and **Reset**. Paused shows **Resume** and **Reset**. Focus completion shows **5 min break**, **10 min break**, and **Skip**. Break completion offers **New focus session**, returning to idle. Keep the per-session selection separate from the saved default.
- [ ] Give controls accessible names, visible focus, and native keyboard operation. Update the countdown text and progress without replacing focused controls on ticks. Announce phase changes and completion once through a polite status region. Allow a chime only if enabled through a user gesture and the app observes the transition while visible. Restoring a completed session displays its status silently.
- [ ] Mount the view in `renderCard`. In `render`, unregister detached views and reuse one scheduler for visible running timers. Reconcile on mount and visibility return. Keep sessions independent of filtered DOM and use the existing session gate for updates and interactions. Prevent timer inputs and buttons from initiating card edits or drags.
- [ ] Use separate owner scopes for local mode and the verified database account's stable user ID. Clear mounted views and stop ticking on session suspension or teardown. Remove sessions only after successful card deletion or conversion. After a successful full backup replacement, clear the active owner's timer data even if imported card IDs match. Retain sessions through failed saves and merges that keep existing cards.
- [ ] In `src/styles.css`, use tabular numerals, a slim progress track, and wrapping controls that fit below the board's 210 px compact-column threshold. Keep phase meaning visible in text. Use the board's text size and current card colors.
- [ ] Add a mixed-card case in `tests/layout.test.js` for automatic placement. In `balanceColumns`, add a Pomodoro height allowance calibrated to the rendered card, including the wrapped completion row. Leave saved manual positions intact. Run `node --test tests/layout.test.js`.

### Task 4 — End-to-end verification

- [ ] Run `npm test` and `npm run check`. Add both new modules to the syntax-check script.
- [ ] In a browser, create a Pomodoro with default 45, change it to 5 in the editor, and confirm Cancel preserves 45. Override the next session inline, start, pause, resume, reset, complete focus, and exercise both break presets and Skip. Test chime off and on. Use a controlled clock or a short seeded deadline to verify completion.
- [ ] Start two cards, then filter, drag, switch boards, refresh, and return after a hidden-tab deadline. Verify independent countdowns, restored pause, one completion announcement per transition, and no timer-driven workspace writes.
- [ ] Verify both storage modes, sign-out/account switch, backup export and import, and conversion or deletion after both successful and failed saves. Confirm session state is absent from the backup JSON. Reopen an older backup and verify existing cards still work.
- [ ] Check keyboard-only operation, narrow columns below 210 px, the largest board text setting, and card dragging around timer controls. Record browser and test results and any unverified cases in the implementation handoff.
