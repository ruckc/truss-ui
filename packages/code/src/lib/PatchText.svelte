<script module lang="ts">
	export type PatchTextLabels = {
		/** Accessible name of the scrollable region. */
		patchText: string;
		/** Screen-reader text before an added line (the line's `+` is hidden from readers). */
		added: string;
		/** Screen-reader text before a removed line. */
		removed: string;
	};
	const DEFAULTS: PatchTextLabels = { patchText: 'Patch text', added: 'added', removed: 'removed' };
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { csstext } from './cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	const uid = $props.id();
	import type { HTMLAttributes } from 'svelte/elements';
	import { markLines, type MarkKind } from './patch-text.js';

	let {
		text,
		label,
		maxHeight,
		wrap = false,
		lineNumbers = false,
		labels,
		...rest
	}: Omit<HTMLAttributes<HTMLPreElement>, 'children'> & {
		/** Unified-diff-like text. It does not have to be a valid patch: lines starting with `+`, `-`, `@@` or `#` are coloured, any other line is plain. */
		text: string;
		/** Accessible name of the scrollable region (default: "Patch text"). */
		label?: string;
		/** A CSS length; the view scrolls beyond it. */
		maxHeight?: string | number;
		/** Wrap long lines instead of scrolling sideways. */
		wrap?: boolean;
		lineNumbers?: boolean;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<PatchTextLabels>;
	} = $props();

	const L = useLabels('PatchText', DEFAULTS, () => labels);

	const MARK = $derived<Partial<Record<MarkKind, { sym: string; sr: string }>>>({ add: { sym: '+', sr: L.added }, del: { sym: '−', sr: L.removed } });
	const lines = $derived(markLines(text).map((l) => ({ ...l, mark: MARK[l.kind], body: MARK[l.kind] ? l.text.slice(1) : l.text })));
	const style = $derived(maxHeight != null ? `max-height:${typeof maxHeight === 'number' ? maxHeight + 'px' : maxHeight}` : undefined);
</script>

<SsrStyle {uid} rules={{ '': style ?? '' }} />
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<pre {...rest} data-sv={uid} role="region" class="pt" class:wrap class:nums={lineNumbers} {@attach csstext(() => style)} tabindex="0" aria-label={label ?? L.patchText}><code>{#each lines as l, i (i)}<span class={"ln " + l.kind} data-kind={l.kind}>{#if lineNumbers}<span class="no" aria-hidden="true">{i + 1}</span>{/if}<span class="sym">{#if l.mark}<span aria-hidden="true">{l.mark.sym}</span><span class="vh">{l.mark.sr + ": "}</span>{/if}</span><span class="tx">{l.body + '\n'}</span></span>{/each}</code></pre>

<style>
	.pt {
		--add: var(--code-added, color-mix(in srgb, var(--tr-success) 15%, var(--tr-surface)));
		--del: var(--code-removed, color-mix(in srgb, var(--tr-danger) 14%, var(--tr-surface)));
		margin: 0; padding: var(--tr-space-3) 0; overflow: auto; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md);
		background: var(--code-bg, var(--tr-surface)); color: var(--code-fg, var(--tr-on-surface)); font-family: var(--tr-font-mono); font-size: var(--tr-text-md); line-height: 1.5; tab-size: 4;
	}
	.pt:focus-visible { outline: none; border-color: var(--tr-primary); box-shadow: var(--tr-focus-ring); }
	code { font: inherit; }
	.ln { display: grid; grid-template-columns: 2ch 1fr; padding: 0 var(--tr-space-4) 0 var(--tr-space-2); }
	.nums .ln { grid-template-columns: 3ch 2ch 1fr; column-gap: var(--tr-space-2); }
	.no { text-align: right; color: var(--tr-on-surface-variant); user-select: none; }
	.sym { text-align: center; font-weight: 700; user-select: none; }
	.tx { white-space: pre; }
	.wrap .tx { white-space: pre-wrap; overflow-wrap: anywhere; }
	.add { background: var(--add); } .add .sym { color: var(--tr-success); }
	.del { background: var(--del); } .del .sym { color: var(--tr-danger); }
	.hunk { background: var(--tr-surface-container); color: var(--tr-primary); }
	.heading { font-weight: 700; }
	.meta { color: var(--tr-on-surface-variant); }
	.vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
