# Clerk OAuth continuation

## Dedicated Clerk test fixture

| Field | Value |
| --- | --- |
| Email | `mrfuzzhead@gmail.com` |
| Board | **All** |
| Card ID | `4898c36f-3af6-4c70-ab37-dac2839503ff` |

The user supplied these fixture details. Card persistence and delegated API access remain to be verified.

## Local retest after the redirect was saved

- The user re-added `http://127.0.0.1:8765/callback` to the Clerk OAuth registration. A fresh local authorization reached the callback and passed its state check.
- The first token exchange failed with a TLS error. Python's system trust store validated TLS to the endpoint. A second authorization and exchange returned both access and refresh tokens using system certificate trust with verification enabled. System trust was enabled for that test process only.

## Local backend OAuth read

- `GET /api/workspace` accepts Clerk OAuth tokens when the server-only `CARDBOARD_OAUTH_CLIENT_ID` is set to the registered client ID. The token must carry `cardboard:read` and a Clerk-verified user ID. Browser sign-in and write authentication retain their existing session checks.
- A fresh exchange reported the `cardboard:read` grant. The local live check did not reach the workspace endpoint. The local environment is configured for a different Clerk issuer from the OAuth helper.

## Outstanding verification

- Repeat the local API test with backend Clerk credentials for the same instance as the OAuth registration. The user previously confirmed that the sandbox card is saved and reported HTTP `401` from the deployed API before the local backend change.

- Confirm the browser used the dedicated sandbox identity and verify the delegated credential at the Cardboard API against synthetic fixtures. Test callback state rejection separately.
- Verify token exchange under the normal runtime trust configuration. Token persistence, refresh integration, and `list_boards` remain pending.

## Original redirect failure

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
