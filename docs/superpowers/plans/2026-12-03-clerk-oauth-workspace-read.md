# Clerk OAuth Workspace Read Implementation Plan

**Goal** Enable a Clerk OAuth access token to read the authenticated user's workspace through the local Cardboard API.

**Design** Accept delegated credentials on `GET /api/workspace`. Preserve session-token authentication for browser reads, workspace writes, and `/api/me`. Use the verified Clerk user ID for the existing PostgreSQL ownership lookup.

**References** [Authentication handoff](../../handoff/AUTHENTICATION.md) and [Clerk token verification](https://clerk.com/docs/guides/configure/auth-strategies/oauth/verify-oauth-tokens).

## 1. Confirm the token contract

- [ ] Check the installed `@clerk/backend` version and confirm its OAuth authentication result exposes `tokenType`, `userId`, and granted `scopes`. Use the configured Clerk instance for verification.
- [ ] With the designated sandbox account, confirm Clerk actually grants `cardboard:read` to the MCP client. Record the scope match as a boolean. If absent, resolve the Clerk scope or resource registration before enabling access. Clerk configuration changes require separate authorization.
- [ ] Confirm how the configured resource or client binding is represented in Clerk's verified OAuth result. Enforce the applicable binding and check that it rejects a token for a different resource or client. Use trusted server configuration for expected values.

## 2. Implement the route policy

- [ ] In `backend/auth.js`, add an explicit read policy to the verifier while keeping session-only as the default. Under the read policy, pass `acceptsToken: ['session_token', 'oauth_token']` to Clerk. Preserve the existing browser authorized-party check. Require the verified read scope and resource or client binding for OAuth tokens, and require a nonempty verified `userId` before any database access.
- [ ] In `backend/workspace-route.js`, select the read policy only for `GET /api/workspace`. Keep `PUT` and `/api/me` on the existing session policy. Reuse `loadWorkspace` with the verified user ID.
- [ ] Return `401` for invalid or expired credentials and `403` for a verified OAuth token that lacks the required grant. Preserve the verifier-unavailable response and current sanitized logging.

## 3. Verify locally

- [ ] Extend the auth and workspace route tests for browser sessions, a valid OAuth read, missing scope, incorrect resource or client binding, missing verified identity, and OAuth rejection on `PUT` and `/api/me`. Assert that denied requests never reach storage and that a read can load only the verified user's workspace.
- [ ] Run `npm test` and `npm run check` on `dev`.
- [ ] Use a fresh sandbox OAuth access token and the configured local backend to call `GET /api/workspace`. Verify `200` and the expected card match. Record status and match only. Keep the token, response body, and authorization URL out of logs and handoff material.

Commit, push, deployment, and Clerk configuration changes require separate authorization. MCP token storage and refresh follow a successful local API check.
