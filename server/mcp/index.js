/**
 * MCP (Model Context Protocol) integration.
 * Provides a no-op stub when full MCP implementation is not present.
 * Replace or extend this module to enable MCP features.
 */
async function initializeMCPInstance(app, server) {
    return {
        mcpServer: null,
        mcpClient: null,
        transporter: null,
    };
}

module.exports = initializeMCPInstance;
