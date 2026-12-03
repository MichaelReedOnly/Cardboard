# Asset and evidence inventory

| Asset | Location or disposition |
| --- | --- |
| Phase One design and fixture specification | Existing checkout, `docs/MCP-Server-Phase-1-Design.md` |
| Local MCP source and dependencies | Existing checkout, `cardboard-mcp/server.py`, `cardboard-mcp/clerk_auth.py`, `cardboard-mcp/requirements.txt`, `cardboard-mcp/.gitignore` |
| Local Python environment | Existing checkout, `cardboard-mcp/.venv/`. Recreate locally if needed. |
| Backend and app | Existing checkout, `backend/`, `server.js`, `src/` |
| Web app tests and historical evidence | Existing checkout, `tests/`, `docs/verification.md`, `docs/release-readiness.md` |
| Chat context | [Sanitized summary](../CHAT-TRANSCRIPT.md). The retrieved chat listed no attachments. |
| OAuth test outcome | User-reported redirect error, preserved in [Authentication](../AUTHENTICATION.md). Raw OAuth and MCP logs were unavailable for the handoff. |
| Sandbox fixture | The [authentication handoff](../AUTHENTICATION.md#dedicated-clerk-test-fixture) records the supplied test account, board, and card ID. Card persistence still needs verification. |

The package contains handoff documentation and installation files. Keep the original checkout for working source and Git history. Excluded material includes local environment files, credentials, logs, private card content, local dependencies, and unrelated preview assets.
