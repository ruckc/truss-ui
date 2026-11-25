<script lang="ts">
	// a nested subtree with its own setLabels (merges over the parent's)
	import { Dialog, Pagination, setLabels, type LabelOverrides } from '#lib';

	let { inner }: { inner?: LabelOverrides } = $props();
	// svelte-ignore state_referenced_locally
	if (inner) setLabels(inner);
</script>

<div data-testid="inner"><Pagination total={25} label="Inner pages" /><Dialog open={false} title="T">x</Dialog></div>
