<script lang="ts">
	// Drives the whole labels API in the browser: configureLabels (app-wide, cleared again on destroy), setLabels in an outer and a
	// nested subtree (an object, or a function for the outer one), the non-component readers, and the labels prop of a component.
	import { onDestroy } from 'svelte';
	import { configureLabels, labelFor, Pagination, resetLabels, resolveLabels, setLabels, type LabelOverrides } from '#lib';
	import Inner from './LabelsLabInner.svelte';

	let { config, outer, inner, reactive = false, prop }: { config?: LabelOverrides; outer?: LabelOverrides; inner?: LabelOverrides; reactive?: boolean; prop?: { next: string } } = $props();
	let pick = $state(0);
	// svelte-ignore state_referenced_locally
	if (config) configureLabels(config);
	// svelte-ignore state_referenced_locally
	const outerMap = outer;
	// svelte-ignore state_referenced_locally
	if (reactive) setLabels(() => (pick ? { Pagination: { next: 'Reactive B' } } : { Pagination: { next: 'Reactive A' } }));
	else if (outerMap) setLabels(outerMap);
	onDestroy(resetLabels);
	const defaults = { a: 'Alpha', b: (n: number) => `${n} beta` };
</script>

<button type="button" onclick={() => (pick = 1)}>switch</button>
<output data-testid="for">{labelFor('Lab', 'x', 'dflt')}</output>
<output data-testid="resolve">{resolveLabels('Lab', defaults).a}|{resolveLabels('Lab', defaults, { a: 'Prop' }).a}|{resolveLabels('Lab', defaults).b(2)}</output>
<Pagination total={25} labels={prop} />
<Inner {inner} />
