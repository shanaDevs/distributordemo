/**
 * Global context for storing MCP instances
 * This is initialized when the server starts
 */
const globalContext = {
    mcp: {
        server: null,
        client: null,
        transporter: null,
    },
};

module.exports = globalContext;

