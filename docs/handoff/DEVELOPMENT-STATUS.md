# Development status

## Observed locally on December 3, 2026

- The Git branch is `dev`. HEAD was `cafa8ea` (Add MCP hello_world and echo tools), following `114baff` (Phase One plan) and `eea3485` (card archive and restore).
- The Git index tracks `cardboard-mcp/server.py`, `requirements.txt`, and `.gitignore`. The working `server.py` includes `get_card` and differs from the index by Git blob hash. `clerk_auth.py` exists outside the index. Treat both as work to preserve. The restricted inspection could not obtain a complete `git status`.
- `server.py` registers `hello_world`, `echo`, and `get_card` with stdio transport. It uses `CARDBOARD_SESSION_TOKEN` from the environment. `clerk_auth.py` is a separate browser authorization prototype. The MCP requirements file lists `mcp==2.3.0`; the OAuth helper also imports `requests`, so verify dependency declaration before relying on a fresh environment.
- Python AST syntax checks passed for both files. The Cardboard Node suite reported 161 passed out of 164. The three `config-http.test.js` failures were local HTTP tests blocked by loopback connection access (`EACCES`). That run does not establish a passing full suite.

## Historical evidence

- The chat reports that local MCP `hello_world` and `echo` passed and that `get_card` passed with manual authentication. Raw MCP test output was unavailable.
- The user's reported OAuth attempt returned `invalid_request` for a redirect URI mismatch. The transcript contains expected success output only.
- [Cardboard verification](../verification.md) records 145/145 Node tests on November 20, 2026 and a user-reported production ownership and persistence check. Those results cover the earlier web app verification.

## Pending

- Verify token type, issuer, scopes and identity mapping at the Cardboard API with the [designated Clerk test fixture](AUTHENTICATION.md#dedicated-clerk-test-fixture). See [Authentication](AUTHENTICATION.md) for the observed OAuth retest.
- Wire secure token storage, expiry handling, refresh and reauthorization into normal MCP calls after the token flow is verified.
- Implement `list_boards`. Use synthetic data to check exact card lookup, missing ID, empty workspace, board IDs and names, invalid credentials, API timeout/malformed response and cross-account isolation. Confirm the dedicated fixture and its saved state before live tests.
- Validate Azure transport and plan, remote authentication, ChatGPT tool discovery and invocation, and repeat the sandbox regression checks.
- Keep work on `dev` and check for local changes before any branch operation. Preserve existing work in place. Commit, push, deployment and Clerk changes require separate authorization.
