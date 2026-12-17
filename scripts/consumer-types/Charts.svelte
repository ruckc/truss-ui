<script lang="ts">
	// Type-level check only (never mounted), against the packaged @ruckc/truss-chart. #390: Histogram is generic over what its axis holds, and
	// `ComponentProps` of a generic component is `never`, so wrappers written for a chart of numbers must keep their type.
	import type { ComponentProps } from 'svelte';
	import { mount } from 'svelte';
	import { Histogram, type HistogramBin, type HistogramProps } from '@ruckc/truss-chart';

	type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
	const same: Same<ComponentProps<typeof Histogram>['range'], [number, number] | null | undefined> = true;

	// a wrapper from before dates were supported
	let { title, xFormat, range = $bindable(null), ...rest }: ComponentProps<typeof Histogram> & { note?: string } = $props();
	const onbrush: ComponentProps<typeof Histogram>['onbrush'] = (r) => r?.[0].toFixed(1);
	// and one for times
	const times: HistogramProps<string> = { bins: [{ x0: '2026-01-05 00:00:00+00', count: 1 }], binWidth: 'day', onbrush: (r) => r?.[0].slice(0, 10) };

	let days = $state<[Date, Date] | null>(null);
	let iso = $state<[string, string] | null>(null);
	const loaded: HistogramBin<string>[] | null = null;
	const start = (el: HTMLElement) => mount(Histogram, { target: el, props: { values: [1, 2, 3], xFormat: (n) => n.toFixed(1) } });
	// @ts-expect-error dates and numbers do not mix
	const mixed: HistogramProps = { values: [1, 2], domain: [new Date(), new Date()] };
</script>

<Histogram {...rest} {title} {xFormat} {onbrush} bind:range />
<Histogram values={[1, 2, 3]} bins={10} xFormat={(n) => n.toFixed(1)} tickFormat={(n, ctx) => `${n.toFixed(0)} ${ctx.interval.kind}`} onbrush={(r) => r?.[0].toFixed(1)} />
<Histogram values={[new Date()]} binWidth="month" bind:range={days} xFormat={(d) => d.toISOString()} onbrush={(r) => r?.[1].getTime()} />
<Histogram bins={loaded} bind:range={iso} xFormat={(d) => d.toISOString()} />
<Histogram {...times} />
<Histogram {...mixed} />
<button onclick={(e) => start(e.currentTarget)}>{same}</button>
