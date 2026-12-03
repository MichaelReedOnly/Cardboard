from mcp.server import MCPServer

mcp = MCPServer(name="Cardboard MCP Server")


@mcp.tool()
def hello_world() -> str:
    """Return a simple test message."""
    return "Hello World!"

@mcp.tool()
def echo(message: str) -> str:
    """Return the message provided by the client."""
    return message    

if __name__ == "__main__":
    mcp.run(transport="stdio")

