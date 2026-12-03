# Clerk OAuth continuation

## Current blocker

The user reported `invalid_request`: “The 'redirect_uri' parameter does not match any of the OAuth 2.0 Client's pre-registered redirect urls.”

The on-disk redirect is `http://127.0.0.1:8765/callback`. The chat identifies the intended OAuth app as **Production → Cardboard MCP Local**, reported as created and configured as a public client with PKCE. Dashboard state and the client-to-registration pairing remain unverified. An unsaved registration or a development/production client mismatch were hypotheses.

Compare the decoded outgoing `redirect_uri` and saved registration for the very same configured client and Clerk instance. Compare scheme, host, port, path and trailing slash. Compare config values in place, and keep live client identifiers and URL query strings out of the evidence. If the resolution requires a dashboard update, document the needed change for approval. The reported rejection occurred at authorization, before callback and code exchange.

## Implementation steps present in local source

| Step | Current implementation |
| --- | --- |
| A4.1–A4.2 | OAuth constants and PKCE generation. Requested scopes are `openid offline_access cardboard:read`. Actual grants remain unverified. |
| A4.3 | Loopback HTTP callback handler for `/callback`, with state comparison and request logging suppressed. |
| A4.4 | Start listener on `127.0.0.1:8765`, open authorize URL with random state and S256 challenge, and wait for the callback. |
| A4.5 | POST authorization code, original redirect, client identifier and PKCE verifier to token endpoint. Public-client request omits a client secret. Current helper requires access and refresh tokens in the response. |
| A4.6–A4.7 | Script harness reports token presence and metadata. The recorded run stopped at the redirect error. |

Once the configuration matches, run `python clerk_auth.py` from `cardboard-mcp` with its local virtual environment active. Verify browser authorization and consent, successful loopback callback, state validation, code exchange, and access/refresh token presence. Capture outcomes and sanitized errors only. Check state rejection using a synthetic callback in a test.

The current backend uses Clerk request authentication for the web session. Verify the supported delegated credential contract and owner/scoping behavior with the backend before connecting it to the MCP server. Keep secure persistence and renewal pending until the credential flow and API acceptance are both demonstrated. See [Clerk's MCP authentication guide](https://clerk.com/docs/guides/ai/mcp/build-mcp-server).
