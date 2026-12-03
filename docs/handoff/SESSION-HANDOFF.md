# Cardboard MCP session handoff

Prepared December 3, 2026 from the local Cardboard checkout and the [Greeting exchange conversation](chatgpt-conversation://6b103b3b-d95c-83ea-895b-07d5db0ac9e7).

Continue on `dev` from the successful local Clerk callback and token exchange after the redirect registration was saved. The exchange required system certificate trust in the test process. The MCP server still uses a manually supplied browser session token. See [Authentication](AUTHENTICATION.md) for observed results and outstanding checks.

1. Check `git branch --show-current` and `git status --short --branch`. Preserve work in `cardboard-mcp/server.py` and the local `cardboard-mcp/clerk_auth.py`.
2. Verify token exchange under the normal runtime trust configuration and check that the callback rejects mismatched state.
3. Use the [designated Clerk test fixture](AUTHENTICATION.md#dedicated-clerk-test-fixture) to verify delegated API access before adding secure persistence and renewal to the tool's normal call path.
4. Finish `list_boards` and the read-only regression cases in [Development status](DEVELOPMENT-STATUS.md). Resume Azure and ChatGPT validation after local integration works.

[Architecture and scope](ARCHITECTURE.md) · [Development status](DEVELOPMENT-STATUS.md) · [Authentication](AUTHENTICATION.md) · [Sanitized chat summary](CHAT-TRANSCRIPT.md) · [Asset inventory](assets/INVENTORY.md)

## Exact Codex launch command

From the VS Code PowerShell terminal:

```powershell
cd C:\save\Cardboard
codex "Read AGENTS.md and docs/handoff/SESSION-HANDOFF.md. Review the current implementation and continue from the Clerk OAuth redirect URI mismatch."
```
