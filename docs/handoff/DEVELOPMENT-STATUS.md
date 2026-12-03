# Development status

## Observed locally on December 3, 2026

- Local and GitHub `dev` and `main` were verified at `7d97a9e`. The MCP card lookup, backend OAuth read path, OAuth helper, and handoff are committed.
- The user confirmed the sandbox card is saved. A fresh Clerk exchange granted `cardboard:read`. The local live API test stopped before reaching the workspace endpoint, and the configured local Clerk issuer differs from the OAuth helper's issuer.
- `server.py` registers `hello_world`, `echo`, and `get_card` with stdio transport. It uses `CARDBOARD_SESSION_TOKEN` from the environment. `clerk_auth.py` is a separate browser authorization prototype. The MCP requirements file lists `mcp==2.3.0`; the OAuth helper also imports `requests`, so verify dependency declaration before relying on a fresh environment.
- The backend implementation passed 167 Node tests and syntax checks. The first merge into `main` passed 172 Node tests and syntax checks. The later commit that added the OAuth helper passed Python syntax and staged diff checks.

## Historical evidence

- The chat reports that local MCP `hello_world` and `echo` passed and that `get_card` passed with manual authentication. Raw MCP test output was unavailable.
- The user's reported OAuth attempt returned `invalid_request` for a redirect URI mismatch. The transcript contains expected success output only.
- [Cardboard verification](../verification.md) records 145/145 Node tests on November 20, 2026 and a user-reported production ownership and persistence check. Those results cover the earlier web app verification.

## Pending

- Match the local backend's Clerk instance to the OAuth registration and verify HTTP `200` plus the expected sandbox card. See the [local API check](AUTHENTICATION.md#next-local-api-check).
- Wire secure token storage, expiry handling, refresh and reauthorization into normal MCP calls after the token flow is verified.
- Implement `list_boards`. Use synthetic data to check exact card lookup, missing ID, empty workspace, board IDs and names, invalid credentials, API timeout/malformed response and cross-account isolation. Schedule `search_cards` for Phase Two.
- Validate Azure transport and plan, remote authentication, ChatGPT tool discovery and invocation, and repeat the sandbox regression checks.
- Keep work on `dev` and check for local changes before any branch operation. Preserve existing work in place. Commit, push, deployment and Clerk changes require separate authorization.
