from mcp.server import MCPServer
import json
import os
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError

BASE_URL = "https://cardboard.fuzzhead.net"

def api_get(endpoint: str) -> dict:
    token = os.environ.get("CARDBOARD_SESSION_TOKEN")

    if not token:
        raise RuntimeError("Cardboard session token is missing.")

    request = Request(
        f"{BASE_URL}{endpoint}",
        headers={
            "Authorization": f"Bearer {token}",
            "Accept": "application/json"
        },
        method="GET"
    )

    with urlopen(request, timeout=10) as response:
        return json.loads(response.read().decode("utf-8"))

mcp = MCPServer(name="Cardboard MCP Server")

@mcp.tool()
def hello_world() -> str:
    """Return a simple test message."""
    return "Hello World!"

@mcp.tool()
def echo(message: str) -> str:
    """Return the message provided by the client."""
    return message    

@mcp.tool()
def get_card(card_id: str) -> dict:
    """Retrieve a Cardboard card by its unique ID."""

    workspace = api_get("/api/workspace")
    snapshot = workspace.get("snapshot") or {}
    cards = snapshot.get("cards") or []

    for card in cards:
        if card.get("id") == card_id:
            return card

    raise ValueError("Card not found in the authenticated workspace.")


if __name__ == "__main__":
    mcp.run(transport="stdio")

# f36296fa-2cf8-4dfa-943b-7fc8afa2be8e
