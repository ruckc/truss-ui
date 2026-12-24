<script lang="ts">
	import { mount, unmount, flushSync, untrack } from 'svelte';
	import { Switch, SegmentedControl, Select, Callout } from '@ruckc/truss-ui';
	import type { Builder } from '../harness/components';
	import { specs } from '../harness/specs';
	import { hs } from '../harness/state.svelte';

	let { name }: { name: string } = $props();

	const spec = $derived(specs[name]);
	/** The component's own builder, loaded in the browser (#362): the module with all of them pulls in every component and package. */
	let builder = $state.raw<Builder>();
	const entries = $derived(Object.entries(spec?.options ?? {}) as [string, readonly unknown[]][]);

	/**
	 * Options that read better switched off at first (errors, disabled states, loading…), and `labels`, the harness switch that
	 * swaps in the French test labels (src/harness/french.ts): the playground opens in English and it stays a toggle (#359). A spec
	 * whose option means something else says where it starts with `initial` (src/harness/combos.ts).
	 */
	const OFF = new Set(['labels', 'disabled', 'error', 'loading', 'href', 'async', 'remote', 'vertical', 'fill', 'iconOnly', 'narrow', 'alert', 'checked', 'indeterminate', 'nested', 'danger', 'negatives', 'nulls', 'range', 'animated', 'removable', 'clickable', 'onclose', 'virtual', 'infinite', 'tree', 'columnMenu', 'markers', 'geojson', 'upload', 'allowCustom', 'allowCreate', 'horizontal', 'showValues', 'area', 'zeroBaseline', 'optionDisabled', 'disabledOption', 'disabledItem', 'disabledTab', 'disabledNode', 'semicolon', 'validate', 'allowDuplicates', 'allowOvernight', 'minimap']);
	const initial = () =>
		Object.fromEntries(
			entries.map(([k, vals]) => {
				if (spec?.initial && k in spec.initial) return [k, spec.initial[k]];
				const bool = vals.length === 2 && vals[0] === false && vals[1] === true;
				// open on a populated example: skip an empty-ish first value (0 rows, none, [], {})
				const empty = (v: unknown) => v === 0 || v === null || v === '' || v === 'none' || (Array.isArray(v) && !v.length) || (!!v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length);
				return [k, bool ? !OFF.has(k) : vals.length > 1 && empty(vals[0]) ? vals[1] : vals[0]];
			})
		);
	let combo = $state<Record<string, unknown>>({});
	$effect(() => { name; combo = untrack(initial); });

	let host = $state<HTMLDivElement>();
	let inst: Record<string, unknown> | null = null;
	let failed = $state<string>();
	let code = $state('');

	$effect(() => {
		const n = name;
		if (!specs[n]) return;
		let current = true;
		import('../harness/components?lazy')
			.then((m) => m.builders[n]())
			.then((b) => { if (current) builder = b; })
			.catch((e) => { if (current) failed = e instanceof Error ? e.message : String(e); });
		return () => { current = false; builder = undefined; };
	});

	/** The real props the builder produced, as Svelte markup. */
	function usage(props: Record<string, unknown>): string {
		const attrs: string[] = [];
		const snippets: string[] = [];
		for (const k of Object.keys(props)) {
			const d = Object.getOwnPropertyDescriptor(props, k);
			if (d?.get) { attrs.push(`bind:${k}`); continue; }
			const v = props[k];
			if (v === undefined || v === false) continue;
			if (typeof v === 'function') { /^on[a-z]/.test(k) ? attrs.push(`${k}={handler}`) : snippets.push(k); continue; }
			if (v === true) attrs.push(k);
			else if (typeof v === 'string') attrs.push(`${k}="${v}"`);
			else attrs.push(`${k}={${JSON.stringify(v)}}`);
		}
		const head = attrs.length > 8 ? `<${name}\n\t${attrs.join('\n\t')}\n` : `<${name} ${attrs.join(' ')}`;
		return snippets.length
			? `${head}>\n${snippets.map((s) => `\t{#snippet ${s}()}…{/snippet}`).join('\n')}\n</${name}>`
			: `${head}${attrs.length > 8 ? '' : ' '}/>`;
	}

	$effect(() => {
		const c = $state.snapshot(combo), b = builder;
		if (!host || !b || !Object.keys(c).length) return;
		untrack(() => {
			if (inst) { try { unmount(inst); } catch { /* gone */ } inst = null; }
			host!.replaceChildren();
			hs.reset();
			failed = undefined;
			try {
				const props = b.props(c);
				code = usage(props);
				inst = mount(b.component, { target: host!, props });
				flushSync();
			} catch (e) {
				failed = e instanceof Error ? e.message : String(e);
			}
		});
		return () => { if (inst) { try { unmount(inst); } catch { /* gone */ } inst = null; } };
	});

	const label = (v: unknown) => (typeof v === 'object' && v !== null ? JSON.stringify(v).slice(0, 28) : String(v));
</script>

{#if !spec}
	<Callout intent="neutral" title="No interactive demo">This component is documented through its API reference below.</Callout>
{:else}
	<div class="pg">
		<div class="stage" role="region" aria-label="Live preview of {name}">
			<div class="canvas doc-live" bind:this={host}></div>
			{#if failed}<Callout intent="danger" title="Preview failed">{failed}</Callout>{/if}
		</div>

		<div class="controls" role="group" aria-label="Options for {name}">
			{#each entries as [key, vals] (key)}
				{const bool = $derived(vals.length === 2 && vals[0] === false && vals[1] === true)}
				<div class="ctl">
					{#if bool}
						<Switch bind:checked={() => !!combo[key], (v) => (combo[key] = v)}>{key}</Switch>
					{:else}
						<span class="k" id="opt-{key}">{key}</span>
						{#if vals.length <= 4 && vals.every((v) => typeof v !== 'object' || v === null)}
							<SegmentedControl size="sm" label={key} options={vals.map((v) => ({ value: String(v), label: label(v) }))}
								bind:value={() => String(combo[key]), (v) => (combo[key] = vals.find((x) => String(x) === v))} />
						{:else}
							<Select ariaLabel={key} size="sm" searchable={false} options={vals.map((v, i) => ({ value: String(i), label: label(v) }))}
								bind:value={() => String(vals.findIndex((v) => JSON.stringify(v) === JSON.stringify(combo[key]))), (i) => (combo[key] = vals[Number(i)])} />
						{/if}
					{/if}
				</div>
			{/each}
		</div>
	</div>

	<pre class="code" aria-label="Generated usage"><code>{code}</code></pre>
{/if}

<style>
	.pg { display: grid; grid-template-columns: minmax(0, 1fr) minmax(220px, 280px); gap: 16px; align-items: start; }
	.stage { min-height: 160px; padding: 24px; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); overflow: auto; }
	.canvas { width: min(100%, 720px); }
	.controls { display: grid; gap: 10px; max-height: 420px; overflow: auto; padding: 12px; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.ctl { display: grid; gap: 4px; }
	.k { font-size: var(--tr-text-xs); font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--tr-on-surface-variant); }
	.code { margin: 12px 0 0; padding: 12px 14px; overflow: auto; background: var(--tr-surface-container); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); font: var(--tr-text-sm) / 1.5 var(--tr-font-mono); }
	@media (max-width: 820px) { .pg { grid-template-columns: 1fr; } }
</style>
