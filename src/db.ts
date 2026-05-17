import { neon } from "@neondatabase/serverless";
import type { Sql, SqlValue, SyncPathEnv } from "./types";

export const projectColumns = `
	id,
	name,
	user_id AS "userId",
	owner,
	start_date AS "startDate",
	end_date AS "endDate",
	is_shared AS "isShared",
	share_permission AS "sharePermission",
	created_at AS "createdAt",
	updated_at AS "updatedAt"
`;

export const taskColumns = `
	id,
	project_id AS "projectId",
	parent_id AS "parentId",
	type,
	name,
	start_date AS "startDate",
	end_date AS "endDate",
	duration,
	assignee,
	percentage,
	status,
	cost,
	dependencies,
	created_at AS "createdAt",
	updated_at AS "updatedAt"
`;

export function createDb(env: SyncPathEnv): Sql {
	const databaseUrl = env.DATABASE_URL;
	if (!databaseUrl) {
		throw new Error(
			"DATABASE_URL is not configured. Set it with `wrangler secret put DATABASE_URL`.",
		);
	}
	return neon(databaseUrl);
}

export function buildUpdate(fields: Record<string, SqlValue | undefined>): {
	clause: string;
	values: SqlValue[];
} {
	const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
	if (entries.length === 0) {
		throw new Error("No fields were provided to update.");
	}

	const assignments = entries.map(([column], index) => `${column} = $${index + 1}`);
	return {
		clause: `${assignments.join(", ")}, updated_at = now()`,
		values: entries.map(([, value]) => value as SqlValue),
	};
}

export function requireOne<T>(rows: T[], entityName: string): T {
	const row = rows[0];
	if (!row) throw new Error(`${entityName} not found.`);
	return row;
}
