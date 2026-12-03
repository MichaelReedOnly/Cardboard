# Cardboard MCP session handoff

Prepared December 3, 2026 from the local Cardboard checkout and the [Greeting exchange conversation](chatgpt-conversation://6b103b3b-d95c-83ea-895b-07d5db0ac9e7).

Phase One is at local authentication verification. The backend OAuth read path is implemented, and Clerk granted `cardboard:read` in a successful exchange. The live local API check stopped before reaching the workspace endpoint. The local backend and the OAuth helper are configured for different Clerk issuers. The MCP server still uses a manually supplied browser session token.

1. Check the working tree and continue on `dev`. The last verified pushed tip for both branches was `7d97a9e`.
2. Configure the local backend with credentials for the OAuth app's Clerk instance and set `CARDBOARD_OAUTH_CLIENT_ID`. Follow the [local API check](AUTHENTICATION.md#next-local-api-check). Success means HTTP `200` and the expected sandbox card is present.
3. Verify callback state rejection and normal runtime TLS trust. After the API check passes, wire automated sign-in and secure token renewal into the MCP tools.
4. Finish `list_boards` and the read-only regression cases in [Development status](DEVELOPMENT-STATUS.md). Resume Azure and ChatGPT validation after local integration works.

[Architecture and scope](ARCHITECTURE.md) · [Development status](DEVELOPMENT-STATUS.md) · [Authentication](AUTHENTICATION.md) · [Sanitized chat summary](CHAT-TRANSCRIPT.md) · [Asset inventory](assets/INVENTORY.md)

## Exact Codex launch command

From the VS Code PowerShell terminal:

```powershell
cd C:\save\Cardboard
codex "Read AGENTS.md and docs/handoff/SESSION-HANDOFF.md. Continue from the Clerk issuer mismatch and verify delegated OAuth access to the saved sandbox card through the local Cardboard API."
```
