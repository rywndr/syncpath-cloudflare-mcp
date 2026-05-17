import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { buildUpdate, requireOne, taskColumns } from "../db";
import { jsonResult, runTool } from "../responses";
import {
	bulkCreateTasksSchema,
	idSchema,
	listTasksSchema,
	taskCreateSchema,
	taskUpdateSchema,
} from "../schemas";
import type { GetDb } from "../types";
import { addDays, compactRecord, dateOnly, newId, toDate } from "../utils";

type TaskInput = {
	id?: string;
	projectId: string;
	parentId?: string | null;
	type?: "task" | "group" | "milestone";
	name: string;
	startDate?: string | null;
	endDate?: string | null;
	duration?: number | null;
	assignee?: string | null;
	percentage?: number;
	status?: "pending" | "in-progress" | "completed" | "blocked";
	cost?: number | null;
	dependencies?: Array<{ taskId: string; type: "FS" | "FF" | "SS" | "SF" }>;
};

type TaskPayload = {
	id: string;
	projectId: string;
	parentId?: string | null;
	type: "task" | "group" | "milestone";
	name: string;
	startDate?: Date | null;
	endDate?: Date | null;
	duration?: number | null;
	assignee?: string | null;
	percentage: number;
	status: "pending" | "in-progress" | "completed" | "blocked";
	cost: number | null;
	dependencies: Array<{ taskId: string; type: "FS" | "FF" | "SS" | "SF" }>;
};

function inferTaskDates(
	startDate: Date | null | undefined,
	endDate: Date | null | undefined,
	duration: number | null | undefined,
	fallbackStartDate?: Date,
): { startDate?: Date | null; endDate?: Date | null } {
	const normalizedStart = startDate ? dateOnly(startDate) : startDate;
	const normalizedEnd = endDate ? dateOnly(endDate) : endDate;

	if (normalizedStart && normalizedEnd) {
		return { startDate: normalizedStart, endDate: normalizedEnd };
	}

	if (normalizedStart && duration !== undefined && duration !== null) {
		return {
			startDate: normalizedStart,
			endDate: addDays(normalizedStart, Math.max(duration - 1, 0)),
		};
	}

	if (normalizedEnd && duration !== undefined && duration !== null) {
		return {
			startDate: addDays(normalizedEnd, -Math.max(duration - 1, 0)),
			endDate: normalizedEnd,
		};
	}

	if (fallbackStartDate && duration !== undefined && duration !== null) {
		const start = dateOnly(fallbackStartDate);
		return { startDate: start, endDate: addDays(start, Math.max(duration - 1, 0)) };
	}

	return { startDate: normalizedStart, endDate: normalizedEnd };
}

function buildTaskPayload(
	input: TaskInput,
	options: {
		fallbackStartDate?: Date;
		defaultAssignee?: string | null;
		defaultCost?: number;
		costPerDay?: number;
	},
): TaskPayload {
	const duration = input.duration ?? null;
	const type = input.type ?? "task";
	const dates = inferTaskDates(
		toDate(input.startDate),
		toDate(input.endDate),
		duration,
		options.fallbackStartDate,
	);
	const estimatedCost =
		type === "task" && duration !== null ? duration * (options.costPerDay ?? 500_000) : 0;

	return compactRecord({
		id: input.id ?? newId("task"),
		projectId: input.projectId,
		parentId: input.parentId,
		type,
		name: input.name,
		startDate: dates.startDate,
		endDate: dates.endDate,
		duration,
		assignee: input.assignee ?? options.defaultAssignee ?? null,
		percentage: input.percentage ?? 0,
		status: input.status ?? "pending",
		cost: input.cost ?? options.defaultCost ?? estimatedCost,
		dependencies: input.dependencies ?? [],
	}) as TaskPayload;
}

async function insertTask(db: ReturnType<GetDb>, payload: TaskPayload): Promise<unknown> {
	const rows = await db.query(
		`INSERT INTO task (
			id, project_id, parent_id, type, name, start_date, end_date,
			duration, assignee, percentage, status, cost, dependencies
		)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb)
		RETURNING ${taskColumns}`,
		[
			payload.id,
			payload.projectId,
			payload.parentId ?? null,
			payload.type,
			payload.name,
			payload.startDate ?? null,
			payload.endDate ?? null,
			payload.duration ?? null,
			payload.assignee ?? null,
			payload.percentage,
			payload.status,
			payload.cost,
			JSON.stringify(payload.dependencies),
		],
	);
	return requireOne(rows, "Task");
}

export function registerTaskTools(server: McpServer, getDb: GetDb): void {
	server.registerTool(
		"list_tasks",
		{
			description:
				"List tasks for a project, optionally filtered for a parent, status, or assignee.",
			inputSchema: listTasksSchema,
		},
		async ({ projectId, parentId, status, assignee, limit, offset }) =>
			runTool(async () => {
				const rows = await getDb().query(
					`SELECT ${taskColumns}
					FROM task
					WHERE project_id = $1
						AND ($2::text IS NULL OR parent_id = $2)
						AND ($3::task_status IS NULL OR status = $3)
						AND ($4::text IS NULL OR assignee = $4)
					ORDER BY COALESCE(start_date, created_at), created_at
					LIMIT $5 OFFSET $6`,
					[projectId, parentId ?? null, status ?? null, assignee ?? null, limit, offset],
				);
				return jsonResult(rows);
			}),
	);

	server.registerTool(
		"get_task",
		{
			description: "Get one task by id.",
			inputSchema: { taskId: idSchema },
		},
		async ({ taskId }) =>
			runTool(async () => {
				const rows = await getDb().query(
					`SELECT ${taskColumns} FROM task WHERE id = $1 LIMIT 1`,
					[taskId],
				);
				return jsonResult(requireOne(rows, "Task"));
			}),
	);

	server.registerTool(
		"create_task",
		{
			description: "Create a task, task group, or milestone in a SyncPath project.",
			inputSchema: taskCreateSchema,
		},
		async (input) =>
			runTool(async () => {
				const db = getDb();
				const projectRows = await db.query(
					`SELECT start_date AS "startDate" FROM project WHERE id = $1 LIMIT 1`,
					[input.projectId],
				);
				const project = requireOne(projectRows, "Project") as { startDate: Date | null };
				const payload = buildTaskPayload(input, {
					fallbackStartDate: project.startDate ?? undefined,
				});
				return jsonResult(await insertTask(db, payload));
			}),
	);

	server.registerTool(
		"bulk_create_tasks",
		{
			description:
				"Create a complete Gantt-ready task timeline. Use this instead of repeated create_task calls when making multiple tasks so dates, assignees, and costs are consistently populated. If sequential is true, tasks without explicit dates are scheduled one after another from defaultStartDate or the project start date.",
			inputSchema: bulkCreateTasksSchema,
		},
		async ({
			projectId,
			defaultStartDate,
			defaultAssignee,
			defaultCost,
			costPerDay,
			sequential,
			tasks,
		}) =>
			runTool(async () => {
				const db = getDb();
				const projectRows = await db.query(
					`SELECT start_date AS "startDate" FROM project WHERE id = $1 LIMIT 1`,
					[projectId],
				);
				const project = requireOne(projectRows, "Project") as { startDate: Date | null };
				let cursor = toDate(defaultStartDate) ?? project.startDate ?? dateOnly(new Date());
				const created: unknown[] = [];
				const parentIdsByName = new Map<string, string>();

				for (const task of tasks) {
					const parentId =
						task.parentId && parentIdsByName.has(task.parentId)
							? parentIdsByName.get(task.parentId)
							: task.parentId;
					const payload = buildTaskPayload(
						{ ...task, projectId, parentId },
						{
							fallbackStartDate: cursor,
							defaultAssignee,
							defaultCost,
							costPerDay,
						},
					);
					const row = await insertTask(db, payload);
					created.push(row);
					parentIdsByName.set(payload.name, payload.id);

					if (sequential && payload.endDate) {
						cursor = addDays(payload.endDate, 1);
					}
				}

				return jsonResult(created);
			}),
	);

	server.registerTool(
		"update_task",
		{
			description:
				"Update editable task scheduling, hierarchy, progress, and dependency fields.",
			inputSchema: taskUpdateSchema,
		},
		async ({ taskId, ...input }) =>
			runTool(async () => {
				const update = buildUpdate({
					parent_id: input.parentId,
					type: input.type,
					name: input.name,
					start_date: toDate(input.startDate),
					end_date: toDate(input.endDate),
					duration: input.duration,
					assignee: input.assignee,
					percentage: input.percentage,
					status: input.status,
					cost: input.cost,
					dependencies: input.dependencies
						? JSON.stringify(input.dependencies)
						: undefined,
				});
				const rows = await getDb().query(
					`UPDATE task SET ${update.clause}
					WHERE id = $${update.values.length + 1}
					RETURNING ${taskColumns}`,
					[...update.values, taskId],
				);
				return jsonResult(requireOne(rows, "Task"));
			}),
	);

	server.registerTool(
		"delete_task",
		{
			description: "Delete a task by id.",
			inputSchema: { taskId: idSchema },
		},
		async ({ taskId }) =>
			runTool(async () => {
				const rows = await getDb().query(
					`DELETE FROM task WHERE id = $1 RETURNING id, name, project_id AS "projectId"`,
					[taskId],
				);
				return jsonResult(requireOne(rows, "Task"));
			}),
	);
}
