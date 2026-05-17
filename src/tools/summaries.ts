import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { projectColumns, requireOne } from "../db";
import { jsonResult, runTool } from "../responses";
import { idSchema } from "../schemas";
import type { GetDb } from "../types";

export function registerSummaryTools(server: McpServer, getDb: GetDb): void {
	server.registerTool(
		"project_schedule_summary",
		{
			description:
				"Summarize a project's Gantt schedule, status counts, dates, cost, and average progress.",
			inputSchema: { projectId: idSchema },
		},
		async ({ projectId }) =>
			runTool(async () => {
				const projectRows = await getDb().query(
					`SELECT ${projectColumns} FROM project WHERE id = $1 LIMIT 1`,
					[projectId],
				);
				const project = requireOne(projectRows, "Project");
				const taskRows = await getDb().query(
					`SELECT
						COUNT(*)::int AS "taskCount",
						COUNT(*) FILTER (WHERE type = 'group')::int AS "groupCount",
						COUNT(*) FILTER (WHERE type = 'milestone')::int AS "milestoneCount",
						COUNT(*) FILTER (WHERE status = 'pending')::int AS "pendingCount",
						COUNT(*) FILTER (WHERE status = 'in-progress')::int AS "inProgressCount",
						COUNT(*) FILTER (WHERE status = 'completed')::int AS "completedCount",
						COUNT(*) FILTER (WHERE status = 'blocked')::int AS "blockedCount",
						MIN(start_date) AS "earliestStart",
						MAX(end_date) AS "latestEnd",
						COALESCE(SUM(cost), 0)::int AS "totalCost",
						COALESCE(ROUND(AVG(percentage)), 0)::int AS "averageProgress"
					FROM task
					WHERE project_id = $1`,
					[projectId],
				);
				return jsonResult({ project, summary: taskRows[0] });
			}),
	);
}
