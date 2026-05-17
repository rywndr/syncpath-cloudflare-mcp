import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildUpdate, projectColumns, requireOne } from "../db";
import { jsonResult, runTool } from "../responses";
import {
	findUsersSchema,
	idSchema,
	listProjectsSchema,
	projectCreateSchema,
	projectUpdateSchema,
	reassignProjectSchema,
} from "../schemas";
import type { GetDb } from "../types";
import { findUsers, resolveUser } from "../users";
import { compactRecord, newId, toDate } from "../utils";

export function registerProjectTools(server: McpServer, getDb: GetDb): void {
	server.registerTool(
		"find_users",
		{
			description: "Find SyncPath users by id, display name, or email.",
			inputSchema: findUsersSchema,
		},
		async ({ query, limit }) =>
			runTool(async () => jsonResult(await findUsers(getDb(), query, limit))),
	);

	server.registerTool(
		"list_projects",
		{
			description:
				"List SyncPath projects, optionally filtered by owner user or sharing state.",
			inputSchema: listProjectsSchema,
		},
		async ({ userId, isShared, limit, offset }) =>
			runTool(async () => {
				const rows = await getDb().query(
					`SELECT ${projectColumns}
					FROM project
					WHERE ($1::text IS NULL OR user_id = $1)
						AND ($2::boolean IS NULL OR is_shared = $2)
					ORDER BY created_at DESC
					LIMIT $3 OFFSET $4`,
					[userId ?? null, isShared ?? null, limit, offset],
				);
				return jsonResult(rows);
			}),
	);

	server.registerTool(
		"get_project",
		{
			description: "Get one project by id.",
			inputSchema: { projectId: idSchema },
		},
		async ({ projectId }) =>
			runTool(async () => {
				const rows = await getDb().query(
					`SELECT ${projectColumns} FROM project WHERE id = $1 LIMIT 1`,
					[projectId],
				);
				return jsonResult(requireOne(rows, "Project"));
			}),
	);

	server.registerTool(
		"create_project",
		{
			description: "Create a SyncPath project.",
			inputSchema: projectCreateSchema,
		},
		async (input) =>
			runTool(async () => {
				const db = getDb();
				const user = await resolveUser(db, {
					userId: input.userId,
					userEmail: input.userEmail,
					userName: input.userName,
				});
				const payload = compactRecord({
					id: input.id ?? newId("project"),
					name: input.name,
					userId: user.id,
					owner: input.owner ?? user.name,
					startDate: toDate(input.startDate),
					endDate: toDate(input.endDate),
					isShared: input.isShared ?? false,
					sharePermission: input.sharePermission ?? "view",
				});
				const rows = await db.query(
					`INSERT INTO project (
						id, name, user_id, owner, start_date, end_date, is_shared, share_permission
					)
					VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
					RETURNING ${projectColumns}`,
					[
						payload.id,
						payload.name,
						payload.userId,
						payload.owner ?? null,
						payload.startDate ?? null,
						payload.endDate ?? null,
						payload.isShared,
						payload.sharePermission,
					],
				);
				return jsonResult(requireOne(rows, "Project"));
			}),
	);

	server.registerTool(
		"update_project",
		{
			description: "Update editable project fields.",
			inputSchema: projectUpdateSchema,
		},
		async ({ projectId, ...input }) =>
			runTool(async () => {
				const update = buildUpdate({
					name: input.name,
					owner: input.owner,
					start_date: toDate(input.startDate),
					end_date: toDate(input.endDate),
					is_shared: input.isShared,
					share_permission: input.sharePermission,
				});
				const rows = await getDb().query(
					`UPDATE project SET ${update.clause}
					WHERE id = $${update.values.length + 1}
					RETURNING ${projectColumns}`,
					[...update.values, projectId],
				);
				return jsonResult(requireOne(rows, "Project"));
			}),
	);

	server.registerTool(
		"reassign_project_user",
		{
			description:
				"Assign an existing project to a SyncPath user. Accepts user id, email, or exact display name and stores the real user.id.",
			inputSchema: reassignProjectSchema,
		},
		async ({ projectId, userId, userEmail, userName }) =>
			runTool(async () => {
				const db = getDb();
				const user = await resolveUser(db, { userId, userEmail, userName });
				const rows = await db.query(
					`UPDATE project
					SET user_id = $1, owner = $2, updated_at = now()
					WHERE id = $3
					RETURNING ${projectColumns}`,
					[user.id, user.name, projectId],
				);
				return jsonResult(requireOne(rows, "Project"));
			}),
	);

	server.registerTool(
		"delete_project",
		{
			description: "Delete a project and its tasks via cascade.",
			inputSchema: { projectId: idSchema },
		},
		async ({ projectId }) =>
			runTool(async () => {
				const rows = await getDb().query(
					`DELETE FROM project WHERE id = $1 RETURNING id, name`,
					[projectId],
				);
				return jsonResult(requireOne(rows, "Project"));
			}),
	);
}
