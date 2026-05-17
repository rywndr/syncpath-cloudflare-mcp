import type { ToolResult } from "./types";

export function jsonResult(data: unknown): ToolResult {
	return {
		content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
	};
}

export function textResult(text: string): ToolResult {
	return { content: [{ type: "text", text }] };
}

export async function runTool(operation: () => Promise<ToolResult>): Promise<ToolResult> {
	try {
		return await operation();
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		return textResult(`Error: ${message}`);
	}
}
