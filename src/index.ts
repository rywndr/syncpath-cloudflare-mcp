import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { McpAgent } from "agents/mcp";
import { createDb } from "./db";
import { registerSyncPathTools } from "./tools";
import type { SyncPathEnv } from "./types";

export class MyMCP extends McpAgent<SyncPathEnv> {
	server = new McpServer({
		name: "SyncPath MCP",
		version: "1.0.0",
	});

	async init() {
		registerSyncPathTools(this.server, () => createDb(this.env));
	}
}

export default {
	fetch(request: Request, env: Env, ctx: ExecutionContext) {
		const url = new URL(request.url);

		if (url.pathname === "/mcp") {
			return MyMCP.serve("/mcp").fetch(request, env, ctx);
		}

		return new Response("Not found", { status: 404 });
	},
};
