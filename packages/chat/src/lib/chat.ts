/**
 * Turns a raw tool identifier into a readable name: drops an `mcp__server__` prefix and replaces underscores with spaces.
 * `mcp__github__create_issue` becomes `create issue`. Pass it as `ToolCall`'s `formatName`.
 */
export function formatToolName(name: string): string {
	return name.replace(/^mcp__.+?__/, '').replace(/_+/g, ' ').trim();
}
