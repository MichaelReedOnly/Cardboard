# Cardboard development guidance

- Read [the session handoff](docs/handoff/SESSION-HANDOFF.md) when continuing the MCP work.
- Use the existing `dev` branch. Check the branch and working tree before editing. Preserve uncommitted and untracked work. If the checkout is on another branch, inspect its changes before selecting a safe way to work on `dev`.
- Keep Phase One read-only and limited to `get_card`, `list_boards`, and automated authentication. Keep `hello_world` and `echo` as smoke tools. Schedule `search_cards` for Phase Two.
- Route MCP requests through the Cardboard API. Keep Clerk-derived ownership and PostgreSQL access in the backend. Test with the dedicated sandbox account and synthetic fixtures.
- Keep credentials, authorization URLs with query parameters, token responses, and private card data out of source, logs, test evidence, and handoff material.
- Obtain separate authorization for a commit, push, deployment, or Clerk configuration change. Compare the local redirect settings with the Clerk app registration before altering the callback or exchange implementation.
- Record observed results and outstanding checks separately.
