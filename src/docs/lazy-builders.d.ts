/** scripts/lazy-builders.mjs: the builders of src/harness/components.ts, each loaded on its own. */
declare module '*/harness/components?lazy' {
	export const builders: Record<string, () => Promise<import('../harness/components').Builder>>;
}
