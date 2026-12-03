# Cardboard MCP Server — Phase One: End-to-End Read-Only Integration

**Status:** Planning / not yet implemented  
**Date:** 2026-12-02  
**Repository:** MichaelReedOnly/Cardboard  
**Target branch:** `dev`  
**Owner:** Cardboard project

## 1. Objective

Build an independently deployable Python MCP server that enables ChatGPT to read Cardboard information through Cardboard's existing authenticated REST API. Prove the complete integration using a dedicated test user and known note card before introducing any write operations.

**Phase One scope:** `get_card`, `search_cards`, and `list_boards`. No create, update, or delete MCP tools.

## 2. Proposed architecture

```text
User -> ChatGPT -> remote MCP endpoint (Azure Functions)
                         |
                         | authenticated HTTPS request
                         v
                  Cardboard REST API (Namecheap)
                         |
                         | Clerk identity / workspace authorization
                         v
                  PostgreSQL (workspace snapshots)
```

- Develop one Python codebase locally in **VS Code**; deploy that same code to Azure Functions.
- Use **Azure Functions** as preferred hosting candidate, subject to verification of MCP transport, authentication, hosting-plan compatibility, and costs. Existing Namecheap hosting remains an alternative.
- MCP tools translate validated, user-scoped requests into Cardboard API calls. They must not access PostgreSQL directly or duplicate Cardboard business rules.
- The production remote MCP endpoint must use HTTPS and a ChatGPT-compatible connection/authentication flow. Local MCP-client tests alone do not prove ChatGPT connectivity.
- A separate `cardboard-mcp` Python project/deployment unit is preferred. Its final repository location remains to be decided.

## 3. Verified current Cardboard behavior (GitHub main, inspected 2026-12-02)

Relevant source files:
- `server.js`: `GET /api/me`, `GET /api/workspace`, `PUT /api/workspace`.
- `src/auth.js`: Clerk session verification through `/api/me`; token acquisition from active Clerk session.
- `backend/workspace-route.js`: authenticated workspace API; Clerk-derived user ID passed to storage operations.
- `backend/workspaces.js`: PostgreSQL lookup by `clerk_user_id`; absent workspace returns `{snapshot:null,revision:"0",updatedAt:null}`; first save inserts a workspace row.
- `src/workspace-session.js`: when no snapshot exists, UI constructs `{version:1,boards:[{id:crypto.randomUUID(),name:"All"}],projects:[],cards:[]}`.
- `src/api-storage.js`: Bearer-token API calls, workspace revision handling, and optimistic concurrency.
- `src/model.js`: card model and validation.

**First sign-in:** Following Clerk authentication, Cardboard verifies the session and requests the user's workspace. If the database has no row, the UI displays an unsaved empty workspace with one `All` board. A successful first save persists the workspace. Thus, create **and save** a test note before MCP reads. These findings reflect inspected GitHub source; deployed production parity is not yet verified.

**Data shape:** A workspace snapshot contains `boards`, `projects`, and `cards`. Card IDs are strings; tools must treat IDs as opaque rather than assume a UUID or a fixed length.

## 4. Milestone Zero — dedicated MCP development sandbox

Use the [designated Clerk test fixture](handoff/AUTHENTICATION.md#dedicated-clerk-test-fixture) for live verification.

**Human setup:**
1. Create a separate Clerk test account for MCP integration testing.
2. Sign in to Cardboard as that user. Confirm the automatically displayed `All` board.
3. Create a project named **MCP Development Sandbox** and, optionally, a dedicated sandbox board (the default `All` board is sufficient for the first test).
4. Create a `note` card titled **MCP Integration Test Note**, with body text **Cardboard MCP integration test — December 2026.**
5. Save and reload; confirm the note persists. Record its actual ID, title, type, board ID, project ID (if applicable), and expected body in a **non-secret** test fixture.
6. Confirm the test account's workspace is separate from the owner's personal workspace.

**Security distinction:** A project or board is logical organization, **not** a security boundary. Isolation depends on authenticated Clerk user identity and server-side authorization. Never use the owner's personal token as a shared credential.

**Acceptance:** The test user can reload its saved note, and a different Clerk user cannot retrieve that workspace.

## 5. Phase One MCP tools

| Order | MCP tool | Inputs | Behavior | Output |
|---|---|---|---|---|
| 1 | `get_card` | required `card_id: string` | GET authenticated workspace; find exact `snapshot.cards[].id` | matching card or structured not-found |
| 2 | `search_cards` | optional title query, type, board ID; define filters/limits during implementation | GET workspace; filter authorized cards | bounded array of matches |
| 3 | `list_boards` | none | GET workspace; enumerate `snapshot.boards` | board IDs and names |

Implementation notes:
- Verify the precise card fields and optional values against `src/model.js` before writing serializers.
- Treat `snapshot:null` as an empty/not-yet-persisted workspace, not an authentication failure.
- Do not log bearer tokens, secrets, or full sensitive card bodies.
- Return useful structured errors for invalid input, 401/403, missing card, timeout, and API failure.
- Avoid automatically exposing every Cardboard API endpoint as a tool.

## 6. Authentication design and unresolved decision

Two trust boundaries must be designed separately:
1. **ChatGPT/MCP client -> MCP server:** establish a supported remote MCP authentication and authorization scheme before public Azure deployment.
2. **MCP server -> Cardboard API:** provide a valid Clerk-issued credential for the **same authorized test user** and let Cardboard enforce workspace isolation.

The browser currently obtains session tokens using Clerk. The exact supported non-browser/delegated token flow for a local Python MCP client **has not been selected or verified**. Do not hardcode, commit, share, or indefinitely reuse browser session tokens. Evaluate Clerk-supported token exchange/delegation or an appropriately scoped server-side integration before implementation. If a secure supported flow is unavailable, treat it as a blocker rather than bypass authentication.

Phase One supports one dedicated test account, but tool logic must not hardcode that user's identity. Multiuser OAuth, per-user token lifecycle, revocation, and broader authorization are later design work.

## 7. Local development

Planned prerequisites:
- VS Code and Python (already installed).
- VS Code Azure Functions extension.
- Azure Functions Core Tools v4.
- Compatible Python environment and Azure Functions MCP Tool trigger dependencies, versions to be verified against current Microsoft documentation.

Suggested separate project layout:

```text
cardboard-mcp/
  function_app.py
  cardboard_api/
    client.py
    auth.py
  tools/
    cards.py
    boards.py
  tests/
    test_get_card.py
    test_search_cards.py
    test_list_boards.py
    test_api_auth.py
  requirements.txt
  host.json
  local.settings.example.json
  README.md
```

Keep `local.settings.json`, credentials, and test-user secrets out of Git.

## 8. Delivery milestones and tests

### M0 — Sandbox fixture
Dedicated Clerk user, saved note, recorded expected fields, and verified user isolation.

### M1 — Local MCP Hello World
Create the Python Azure Functions project in VS Code. Run locally; demonstrate a discoverable Hello World MCP tool with a local MCP test client. No Cardboard authentication required at this step.

### M2 — Authenticated `get_card`
Resolve supported Clerk credential flow; call `GET /api/workspace`; return the saved sandbox note by actual ID. Test success, unknown ID, null workspace, invalid token, timeout, and malformed API response.

### M3 — Remaining read-only tools
Implement `search_cards` (title/type/board filters) and `list_boards`. Test correct results, empty results, invalid filters, and workspace isolation. Use unit tests with mocked API data plus integration tests against the test account.

### M4 — Azure deployment and ChatGPT integration
Validate Azure Functions MCP hosting-plan and transport support, configure Azure resources and secrets, deploy the same code, connect ChatGPT through a supported remote MCP integration, and verify actual tool discovery/invocation and results. Repeat sandbox regression tests after deployment.

**Definition of done:** A user can ask ChatGPT to retrieve/search the dedicated sandbox note and list its boards; ChatGPT invokes the Azure-hosted MCP tools; the tools authenticate to Cardboard and return accurate data without accessing another user's workspace.

## 9. Azure operations, security, and cost guardrails

- Prefer free/low-cost managed hosting, but **do not assume Azure Functions plus storage, logs, networking, or secrets are free**. Review estimated charges and free-tier eligibility before resource creation.
- Use HTTPS, least privilege, secret management, timeout/retry limits, bounded response sizes, and sanitized audit logs.
- Verify cold-start, HTTP streaming/MCP transport support, and any plan-specific limitations.
- Keep local and Azure configuration separate; use the same test user initially, not shared hardcoded credentials.
- Record deployment version, tool invocation failures, and Cardboard API response status without exposing card content unnecessarily.
- Keep database writes out of Phase One. Any later mutation tools require validation, user authorization, confirmation for consequential actions, idempotency/duplicate-request handling, and revision conflict protection.

## 10. Decisions and open questions

**Agreed:** VS Code, Python, local-first development, Azure Functions candidate, existing Cardboard API, separate Clerk test account, sandbox note fixture, three read-only tools, then Azure deployment and ChatGPT connection.

**To resolve before implementation:** supported Clerk-to-MCP token flow; exact Azure Functions MCP runtime/transport and hosting plan; repository location of `cardboard-mcp`; exact search behavior and result limits; production deployment parity with GitHub main; remote ChatGPT connection capabilities and authorization.

**Explicitly deferred to Phase Two:** create/update/delete cards, broader API coverage, full multiuser OAuth, and write conflict handling.
