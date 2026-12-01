# Quiet account checks implementation plan

**Goal** — Keep Cardboard usable when people switch apps or tabs, while verifying sign-in when they return to a hidden tab after 15 minutes.

**Scope** — Signed-in board. The proposed 15-minute window limits Cardboard's extra account checks. It is measured from successful verification and held in memory for the current session in each tab. Clerk's background token refresh and the server's authorization of each account request continue independently.

## Design references

- Clerk already refreshes its short-lived session tokens in the background. Cardboard can run its additional account check quietly and reserve the sign-in screen for confirmed session loss. [Clerk session docs](https://clerk.com/docs/guides/how-clerk-works/overview)
- Trello shows a visible status when its connection drops. Cardboard should offer Retry in the current view and preserve edits in the open tab. A failed account check can occur even when the network is connected. [Trello connection help](https://support.atlassian.com/trello/docs/losing-connection-to-trello-servers/)
- Notion uses live updates and history for simultaneous edits. Cardboard's save-time revision check and conflict recovery continue to handle simultaneous edits under this plan. [Notion collaboration help](https://www.notion.com/help/collaborate-with-people)

## 1. Change when verification runs

- [ ] In `src/auth.js`, expose the time of the last successful verification on verified auth state using the existing injected clock. Set it after successful initial verification and every successful recheck. New sessions earn their own timestamp. Failed checks, saves, and ordinary user activity leave the timestamp alone. Keep the existing timeout, identity validation, and stale-response guards.
- [ ] In `src/session-lifecycle.js`, remove the window-focus listener and the action that covers the board when the tab becomes hidden. Detect a hidden-to-visible transition. At that point, recheck a verified session if its last successful verification was at least 15 minutes ago. Use an injectable clock for tests. Grace-period expiry itself schedules no check.
- [ ] Keep a shared in-flight check for the same session. Expose an explicit verification method for Retry and backup import that bypasses the grace period. A forced import check may join an in-flight fresh check for the same session and must receive its outcome. Ignore results after disposal or a session change.
- [ ] Extend `tests/session-transitions.test.js` to cover focus with a continuously visible tab, return at 14:59 and 15:00, one check per transition, successful timestamp renewal, and a delayed result after sign-out or account switch.

## 2. Make routine checks nonblocking

- [ ] In `src/app.js`, remove the foreground lifecycle's use of the account-check modal and its workspace-hiding class. Retain the modal and related styles only for the explicit backup import verification flow. Keep editor and Pomodoro behavior independent of a routine check.
- [ ] Add an accessible status with Retry for temporary verification failures. Put it inside the active modal when a card editor or recovery dialog is open so it is reachable by keyboard. Preserve focus when the status appears or clears. Use copy such as “Cardboard couldn’t check your session. Your edits are still in this tab. Retry to resume saving.” Clear the status on successful verification or teardown.
- [ ] While a routine check is pending, keep the board and open editors visible and allow normal authorized saves. After a temporary failure, keep local form input editable and pause actions that require new account requests, including drag-and-drop that saves immediately. Leave the board consistent and surface Retry when such an action is attempted. Reuse the existing suspension guards and distinguish a temporary failure from confirmed session rejection in save feedback.
- [ ] Preserve the normal response and recovery handling for a save already sent when verification fails. If its response is lost, keep the existing unknown-outcome flow.
- [ ] Preserve immediate workspace teardown on confirmed expiry, server authentication rejection, sign-out, or account/session change. Keep repository ownership checks and the existing save-conflict flow. Confirm a late result cannot restore a prior account or clear a newer account's status.
- [ ] Update the session tests for a pending check, temporary failure, Retry success, and confirmed rejection. Verify that a save during a pending check still takes the normal authorization and conflict path, and that a save attempted after suspension leaves edits intact.

## 3. Verify import and everyday use

- [ ] Route **Import a backup** and **Import local cards into my account** through explicit verification in `src/app.js`. Proceed to import preview only after success for the same current session and import attempt. Cover an import attempted during the grace period, one that joins a pending check, and one interrupted by an account change. Existing import confirmation and revision checks still apply.
- [ ] Update the session documentation in `README.md` and the verification scenarios in `docs/verification.md`. Run `node --test tests/session-transitions.test.js` and `npm test`.
- [ ] In a signed-in browser, keep Cardboard visible on a second monitor and switch away and back. Confirm there is no popup. Repeat by switching browser tabs before and after the grace period with unsaved edits in a card editor. Simulate a failed check and verify you can keep typing, reach Retry by keyboard, and save after verification succeeds. Use a second signed-in instance to confirm that a conflicting save still opens recovery.
