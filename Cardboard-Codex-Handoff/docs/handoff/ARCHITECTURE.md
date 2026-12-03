# Architecture and scope

The local Python MCP server lives in `cardboard-mcp/` and runs over stdio. `server.py` registers the MCP tools and fetches `GET /api/workspace` from the Cardboard API. `get_card` searches `snapshot.cards` by exact ID. The planned `list_boards` reads `snapshot.boards` and returns board IDs and names.

The Cardboard browser client uses Clerk session credentials. The Node backend exposes `/api/me` and `/api/workspace`. Backend authentication resolves the Clerk user, and workspace persistence selects rows by `clerk_user_id` in PostgreSQL. An absent snapshot represents a workspace without saved data. Keep API calls user-scoped and PostgreSQL behind the existing backend. Board and project membership inside a workspace provide organization, while authenticated ownership provides isolation.

There are two authentication boundaries. The local public-client OAuth prototype concerns Python MCP to Cardboard API. Future ChatGPT to remote MCP authentication requires its own supported connection and authorization design.

Azure Functions is the preferred hosting candidate for the Python deployment unit. Pending validation includes hosting plan, transport support, runtime dependencies, HTTPS, auth, and costs. The design keeps Namecheap as a hosting alternative. A local stdio pass establishes local MCP behavior. Remote discovery and invocation require a separate ChatGPT test.

The earlier [Phase One design](../MCP-Server-Phase-1-Design.md) includes search. The later chat handoff sets Phase One to read-only `get_card`, `list_boards`, and automated authentication, with `search_cards` deferred to Phase Two. Use the earlier design for architecture and fixture details and the later handoff for scope.
