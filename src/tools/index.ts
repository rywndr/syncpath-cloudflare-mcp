import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { GetDb } from "../types";
import { registerProjectTools } from "./projects";
import { registerSummaryTools } from "./summaries";
import { registerTaskTools } from "./tasks";

export function registerSyncPathTools(server: McpServer, getDb: GetDb): void {
	registerProjectTools(server, getDb);
	registerTaskTools(server, getDb);
	registerSummaryTools(server, getDb);
}
