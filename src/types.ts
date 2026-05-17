import type { NeonQueryFunction } from "@neondatabase/serverless";

export type SyncPathEnv = Env & {
	DATABASE_URL?: string;
};

export type Sql = NeonQueryFunction<false, false>;
export type SqlValue = string | number | boolean | null | Date | unknown[];
export type GetDb = () => Sql;

export type ToolResult = {
	content: Array<{ type: "text"; text: string }>;
};
