import { z } from "zod";

export const taskTypes = ["task", "group", "milestone"] as const;
export const taskStatuses = ["pending", "in-progress", "completed", "blocked"] as const;
export const dependencyTypes = ["FS", "FF", "SS", "SF"] as const;
export const sharePermissions = ["view", "edit"] as const;

export const idSchema = z.string().trim().min(1);
export const nullableDateSchema = z.string().datetime({ offset: true }).nullable().optional();
export const optionalNullableStringSchema = z.string().trim().min(1).nullable().optional();

export const listProjectsSchema = {
	userId: idSchema.optional(),
	isShared: z.boolean().optional(),
	limit: z.number().int().min(1).max(100).default(25),
	offset: z.number().int().min(0).default(0),
};

export const findUsersSchema = {
	query: z.string().trim().min(1),
	limit: z.number().int().min(1).max(25).default(10),
};

export const projectCreateSchema = {
	id: idSchema.optional(),
	name: z.string().trim().min(1),
	userId: idSchema
		.optional()
		.describe("User id, email, or exact display name. The real user.id is stored."),
	userEmail: z.string().trim().email().optional(),
	userName: z.string().trim().min(1).optional(),
	owner: optionalNullableStringSchema,
	startDate: nullableDateSchema,
	endDate: nullableDateSchema,
	isShared: z.boolean().optional(),
	sharePermission: z.enum(sharePermissions).optional(),
};

export const projectUpdateSchema = {
	projectId: idSchema,
	name: z.string().trim().min(1).optional(),
	owner: optionalNullableStringSchema,
	startDate: nullableDateSchema,
	endDate: nullableDateSchema,
	isShared: z.boolean().optional(),
	sharePermission: z.enum(sharePermissions).nullable().optional(),
};

export const reassignProjectSchema = {
	projectId: idSchema,
	userId: idSchema
		.optional()
		.describe("User id, email, or exact display name. The real user.id is stored."),
	userEmail: z.string().trim().email().optional(),
	userName: z.string().trim().min(1).optional(),
};

export const dependencySchema = z.object({
	taskId: idSchema,
	type: z.enum(dependencyTypes),
});

export const listTasksSchema = {
	projectId: idSchema,
	parentId: optionalNullableStringSchema,
	status: z.enum(taskStatuses).optional(),
	assignee: z.string().trim().min(1).optional(),
	limit: z.number().int().min(1).max(250).default(100),
	offset: z.number().int().min(0).default(0),
};

export const taskCreateSchema = {
	id: idSchema.optional(),
	projectId: idSchema,
	parentId: optionalNullableStringSchema,
	type: z.enum(taskTypes).optional(),
	name: z.string().trim().min(1),
	startDate: nullableDateSchema,
	endDate: nullableDateSchema,
	duration: z
		.number()
		.int()
		.nonnegative()
		.nullable()
		.optional()
		.describe("Duration in days. If dates are omitted, dates are inferred from duration."),
	assignee: optionalNullableStringSchema,
	percentage: z.number().int().min(0).max(100).optional(),
	status: z.enum(taskStatuses).optional(),
	cost: z
		.number()
		.int()
		.nonnegative()
		.nullable()
		.optional()
		.describe("Cost in Rupiah. If omitted for a task, the server estimates it from duration."),
	dependencies: z.array(dependencySchema).optional(),
};

export const taskUpdateSchema = {
	taskId: idSchema,
	parentId: optionalNullableStringSchema,
	type: z.enum(taskTypes).optional(),
	name: z.string().trim().min(1).optional(),
	startDate: nullableDateSchema,
	endDate: nullableDateSchema,
	duration: z.number().int().nonnegative().nullable().optional(),
	assignee: optionalNullableStringSchema,
	percentage: z.number().int().min(0).max(100).optional(),
	status: z.enum(taskStatuses).optional(),
	cost: z.number().int().nonnegative().nullable().optional(),
	dependencies: z.array(dependencySchema).optional(),
};

export const timelineTaskSchema = z.object({
	id: idSchema.optional(),
	parentId: optionalNullableStringSchema,
	type: z.enum(taskTypes).optional(),
	name: z.string().trim().min(1),
	startDate: nullableDateSchema,
	endDate: nullableDateSchema,
	duration: z.number().int().nonnegative().nullable().optional(),
	assignee: optionalNullableStringSchema,
	percentage: z.number().int().min(0).max(100).optional(),
	status: z.enum(taskStatuses).optional(),
	cost: z.number().int().nonnegative().nullable().optional(),
	dependencies: z.array(dependencySchema).optional(),
});

export const bulkCreateTasksSchema = {
	projectId: idSchema,
	defaultStartDate: nullableDateSchema,
	defaultAssignee: optionalNullableStringSchema,
	defaultCost: z
		.number()
		.int()
		.nonnegative()
		.optional()
		.describe("Fallback total cost in Rupiah for tasks without cost."),
	costPerDay: z
		.number()
		.int()
		.nonnegative()
		.default(500000)
		.describe("Used to estimate task cost when cost and defaultCost are omitted."),
	sequential: z.boolean().default(true),
	tasks: z.array(timelineTaskSchema).min(1).max(100),
};
