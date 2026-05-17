import { requireOne } from "./db";
import type { Sql } from "./types";

export type UserLookup = {
	userId?: string;
	userEmail?: string;
	userName?: string;
};

type UserRow = {
	id: string;
	name: string;
	email: string;
};

export async function findUsers(db: Sql, query: string, limit: number): Promise<UserRow[]> {
	const rows = await db.query(
		`SELECT id, name, email
		FROM "user"
		WHERE id = $1
			OR email ILIKE $2
			OR name ILIKE $2
		ORDER BY
			CASE
				WHEN id = $1 THEN 0
				WHEN email = $1 THEN 1
				WHEN name = $1 THEN 2
				ELSE 3
			END,
			name
		LIMIT $3`,
		[query, `%${query}%`, limit],
	);
	return rows as UserRow[];
}

export async function resolveUser(db: Sql, lookup: UserLookup): Promise<UserRow> {
	const query = lookup.userId ?? lookup.userEmail ?? lookup.userName;
	if (!query) {
		throw new Error("Provide userId, userEmail, or userName.");
	}

	const rows = (await db.query(
		`SELECT id, name, email
		FROM "user"
		WHERE id = $1
			OR lower(email) = lower($1)
			OR lower(name) = lower($1)
		ORDER BY
			CASE
				WHEN id = $1 THEN 0
				WHEN lower(email) = lower($1) THEN 1
				WHEN lower(name) = lower($1) THEN 2
				ELSE 3
			END
		LIMIT 2`,
		[query],
	)) as UserRow[];

	if (rows.length > 1) {
		throw new Error(`Multiple users match "${query}". Use userEmail or the exact user id.`);
	}

	return requireOne(rows, "User");
}
