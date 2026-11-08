<script lang="ts">
	import { onMount } from 'svelte';
	import { CodeEditor } from '@ruckc/truss-code';

	/** Two files in one editor: switching `active` swaps `path` and the bound text together, like tabs do. */
	let { onsave, onrun, markers }: { onsave?: (v: string) => void; onrun?: (v: string) => void; markers?: any[] } = $props();
	let files = $state<Record<string, string>>({ 'a.ts': 'const a = 1;\n', 'b.sql': 'select 1;\n' });
	let active = $state('a.ts');
	let last = $state('');
	// tests read and drive the tabs through this handle
	onMount(() => {
		(window as any).__tabs = { get files() { return $state.snapshot(files); }, get active() { return active; }, set active(v: string) { active = v; }, get last() { return last; } };
		return () => { delete (window as any).__tabs; };
	});
</script>

<div style="height: 200px">
	<CodeEditor bind:value={files[active]} path={active} height="fill" {onsave} {onrun} {markers} onchange={(v) => (last = v)} />
</div>
