<script lang="ts">
	// What a root layout does per request: `setLabels(...)` during initialisation, then every truss component below it follows.
	import { Breadcrumbs, Dialog, Pagination, setLabels, type LabelOverrides } from '#lib';
	import { ToolCall } from '@ruckc/truss-chat';
	import { FR } from '../../harness/french';

	let { lang, dialogLabels }: { lang: 'fr' | 'en' | 'none'; dialogLabels?: { close: string } } = $props();
	// svelte-ignore state_referenced_locally
	if (lang === 'fr') setLabels(FR as unknown as LabelOverrides);
	// svelte-ignore state_referenced_locally
	else if (lang === 'en') setLabels({});
</script>

<section data-lang={lang}>
	<Breadcrumbs items={[{ label: 'A', href: '#a' }, { label: 'B', href: '#b' }, { label: 'C', href: '#c' }, { label: 'D', href: '#d' }, { label: 'E' }]} max={3} />
	<Pagination total={95} page={2} pageSize={10} />
	<Dialog open={false} title="T" labels={dialogLabels}>Body</Dialog>
	<ToolCall name="read" status="completed" summary="ok" />
</section>
