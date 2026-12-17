#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerScopeChange } from "./tools/scope-change.js";
import { registerBlastRadius } from "./tools/blast-radius.js";

const server = new McpServer({
  name: "dotto-claude-code",
  version: "0.1.0",
});

registerScopeChange(server);
registerBlastRadius(server);

const transport = new StdioServerTransport();
await server.connect(transport);

process.stderr.write("[dotto-mcp] ready on stdio\n");
