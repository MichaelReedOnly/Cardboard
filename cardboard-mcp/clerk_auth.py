import base64
import hashlib
import os
import secrets
import time
import webbrowser
import requests
import keyring

from urllib.parse import urlencode, urlparse, parse_qs
from http.server import HTTPServer, BaseHTTPRequestHandler


CLERK_BASE_URL = "https://clerk.cardboard.fuzzhead.net"

CLIENT_ID = os.environ.get("CARDBOARD_OAUTH_CLIENT_ID", "").strip()

REDIRECT_URI = "http://127.0.0.1:8765/callback"

AUTHORIZE_URL = f"{CLERK_BASE_URL}/oauth/authorize"
TOKEN_URL = f"{CLERK_BASE_URL}/oauth/token"

SCOPES = "openid offline_access cardboard:read"

KEYRING_SERVICE = "CardboardMCP"

def generate_pkce() -> tuple[str, str]:
    verifier = secrets.token_urlsafe(64)

    digest = hashlib.sha256(
        verifier.encode("ascii")
    ).digest()

    challenge = base64.urlsafe_b64encode(
        digest
    ).decode("ascii").rstrip("=")

    return verifier, challenge

class OAuthCallbackHandler(BaseHTTPRequestHandler):

    def do_GET(self):
        parsed = urlparse(self.path)

        if parsed.path != "/callback":
            self.send_error(404)
            return

        params = parse_qs(parsed.query)

        received_state = params.get("state", [""])[0]

        if not secrets.compare_digest(
            received_state,
            self.server.expected_state
        ):
            self.send_error(400, "Invalid OAuth state")
            return

        self.server.oauth_error = params.get(
            "error", [None]
        )[0]

        self.server.authorization_code = params.get(
            "code", [None]
        )[0]

        success = (
            self.server.authorization_code
            and not self.server.oauth_error
        )

        self.send_response(200 if success else 400)
        self.send_header("Content-Type", "text/plain")
        self.end_headers()

        if success:
            self.wfile.write(
                b"Authorization successful. You may close this window."
            )
        else:
            self.wfile.write(b"Authorization failed.")

    def log_message(self, format, *args):
        pass

def authorize() -> tuple[str, str]:
    if not CLIENT_ID:
        raise RuntimeError("Set CARDBOARD_OAUTH_CLIENT_ID before running Clerk OAuth.")

    verifier, challenge = generate_pkce()
    state = secrets.token_urlsafe(32)

    params = {
        "client_id": CLIENT_ID,
        "redirect_uri": REDIRECT_URI,
        "response_type": "code",
        "scope": SCOPES,
        "state": state,
        "code_challenge": challenge,
        "code_challenge_method": "S256"
    }

    authorization_url = (
        f"{AUTHORIZE_URL}?{urlencode(params)}"
    )

    with HTTPServer(
        ("127.0.0.1", 8765),
        OAuthCallbackHandler
    ) as server:

        server.expected_state = state
        server.authorization_code = None
        server.oauth_error = None
        server.timeout = 1

        webbrowser.open(authorization_url)

        deadline = time.monotonic() + 180

        while (
            not server.authorization_code
            and not server.oauth_error
            and time.monotonic() < deadline
        ):
            server.handle_request()

        if server.oauth_error:
            raise RuntimeError(
                f"OAuth authorization failed: {server.oauth_error}"
            )

        if not server.authorization_code:
            raise TimeoutError(
                "OAuth authorization timed out."
            )

        return server.authorization_code, verifier

def exchange_code(code: str, verifier: str) -> dict:
    if not CLIENT_ID:
        raise RuntimeError("Set CARDBOARD_OAUTH_CLIENT_ID before running Clerk OAuth.")

    response = requests.post(
        TOKEN_URL,
        data={
            "grant_type": "authorization_code",
            "client_id": CLIENT_ID,
            "code": code,
            "redirect_uri": REDIRECT_URI,
            "code_verifier": verifier
        },
        timeout=15
    )

    response.raise_for_status()

    tokens = response.json()

    if not tokens.get("access_token"):
        raise RuntimeError("No access token returned.")

    if not tokens.get("refresh_token"):
        raise RuntimeError("No refresh token returned.")

    return tokens

if __name__ == "__main__":

    print("Starting Clerk OAuth authorization...")

    code, verifier = authorize()

    print("Authorization code received.")

    tokens = exchange_code(code, verifier)

    print("Access token received:", bool(tokens.get("access_token")))
    print("Refresh token received:", bool(tokens.get("refresh_token")))
    print("Token type:", tokens.get("token_type"))
    print("Expires in:", tokens.get("expires_in"), "seconds")
    print("Granted scopes:", tokens.get("scope"))
