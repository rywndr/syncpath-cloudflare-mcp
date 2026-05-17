## Get started:

[![Deploy to Workers](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/cloudflare/ai/tree/main/demos/remote-mcp-authless)

This will deploy your MCP server to a URL like: `remote-mcp-server-authless.<your-account>.workers.dev/mcp`

Alternatively, you can use the command line below to get the remote MCP Server created on your local machine:

```bash
npm create cloudflare@latest -- my-mcp-server --template=cloudflare/ai/demos/remote-mcp-authless
```

## Customizing your MCP Server

To add your own [tools](https://developers.cloudflare.com/agents/model-context-protocol/tools/) to the MCP server, define each tool inside the `init()` method of `src/index.ts` using `this.server.tool(...)`.

## SyncPath tools

The server exposes tools for the core scheduling schema:

- `find_users`
- `list_projects`, `get_project`, `create_project`, `update_project`, `reassign_project_user`, `delete_project`
- `list_tasks`, `get_task`, `create_task`, `bulk_create_tasks`, `update_task`, `delete_task`
- `project_schedule_summary`

Task tools support SyncPath task types (`task`, `group`, `milestone`), statuses (`pending`, `in-progress`, `completed`, `blocked`), costs in Rupiah, assignees, and dependencies (`FS`, `FF`, `SS`, `SF`).

When creating a whole schedule, prefer `bulk_create_tasks`. It fills omitted dates from the project start date or `defaultStartDate`, can schedule tasks sequentially, and applies default assignee/cost values.

## Source layout

- `src/index.ts` - Worker entrypoint and MCP agent bootstrap.
- `src/tools/index.ts` - Registers all SyncPath tool groups.
- `src/tools/projects.ts` - Project CRUD tools.
- `src/tools/tasks.ts` - Task CRUD and scheduling tools.
- `src/tools/summaries.ts` - Project schedule summary tools.
- `src/schemas.ts` - Shared Zod input schemas and enum values.
- `src/db.ts` - Neon connection, selected columns, and SQL helpers.
- `src/responses.ts` - Shared MCP response/error helpers.
- `src/utils.ts` - Small value transformation utilities.
- `src/types.ts` - Shared TypeScript types.

## Database configuration

The Neon connection string is read from the `DATABASE_URL` Worker secret.

```bash
pnpm wrangler secret put DATABASE_URL
```

For local development, create `.dev.vars` with the same variable:

```bash
DATABASE_URL="postgresql://..."
```

Then run:

```bash
pnpm dev
```

## Deploy

```bash
pnpm install --store-dir D:\.pnpm-store
pnpm type-check
pnpm wrangler secret put DATABASE_URL
pnpm deploy
```

After deployment, your remote MCP endpoint will be:

```text
https://<your-worker-name>.<your-account>.workers.dev/mcp
```

## Test locally

Start the Worker:

```bash
pnpm dev
```

Connect an MCP client through `mcp-remote`:

```bash
npx mcp-remote http://localhost:8787/mcp
```

You can also use the Cloudflare AI Playground. Enter the local tunnel or deployed `/mcp` URL, then try tools such as `list_projects`, `create_project`, `create_task`, and `project_schedule_summary`.

## Connect Claude Desktop to your MCP server

You can also connect to your remote MCP server from local MCP clients, by using the [mcp-remote proxy](https://www.npmjs.com/package/mcp-remote).

To connect to your MCP server from Claude Desktop, follow [Anthropic's Quickstart](https://modelcontextprotocol.io/quickstart/user) and within Claude Desktop go to Settings > Developer > Edit Config.

Update with this configuration:

```json
{
	"mcpServers": {
		"syncpath": {
			"command": "npx",
			"args": [
				"mcp-remote",
				"http://localhost:8787/mcp" // or remote-mcp-server-authless.your-account.workers.dev/mcp
			]
		}
	}
}
```

Restart Claude and you should see the tools become available.
