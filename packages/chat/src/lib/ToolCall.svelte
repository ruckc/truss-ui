<script module lang="ts">
	export type ToolCallLabels = {
		/** Status text: queued. */
		pending: string;
		/** Status text: waiting for the user to confirm or approve the call. */
		awaiting: string;
		/** Status text: running. */
		in_progress: string;
		/** Status text: finished. */
		completed: string;
		/** Status text: failed. */
		failed: string;
		/** Status text: not run. */
		skipped: string;
		/** Prefix of the status line in the details: `Status: Done`. */
		status: string;
		/** Prefix of the details line for a skipped call's `reason`. */
		reason: string;
		/** Prefix of the details line for a call's `summary`. */
		result: string;
		/** Title of the Input section. */
		input: string;
		/** Title of the Output section. */
		output: string;
		/** Title of the Error section. */
		error: string;
		/** Button that unfolds the Input section (`inputOpen={false}`). */
		showInput: string;
		/** Button that folds the Input section again. */
		hideInput: string;
		/** Accessible name of a section's copy button; `section` is that section's title. */
		copy: (section: string) => string;
		/** Button that unfolds the lines cut by `maxOutputLines`. */
		showAll: (hidden: number) => string;
		/** Button that folds them again. */
		showLess: string;
		/** Live-region text after a successful copy. */
		copied: string;
		/** Live-region text when copying failed. */
		copyFailed: string;
	};
	const DEFAULTS: ToolCallLabels = {
		pending: 'Pending',
		awaiting: 'Awaiting confirmation',
		in_progress: 'Running',
		completed: 'Done',
		failed: 'Failed',
		skipped: 'Not run',
		status: 'Status',
		reason: 'Reason',
		result: 'Result',
		input: 'Input',
		output: 'Output',
		error: 'Error',
		showInput: 'Show input',
		hideInput: 'Hide input',
		copy: (section) => `Copy ${section.toLowerCase()}`,
		showAll: (hidden) => `Show all (${hidden} more ${hidden === 1 ? 'line' : 'lines'})`,
		showLess: 'Show less',
		copied: 'Copied',
		copyFailed: 'Copy failed'
	};
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Button, Dialog, Icon, Tooltip } from '@ruckc/truss-ui';
	import { formatValue, previewInput } from './chat.js';

	type Status = 'pending' | 'awaiting' | 'in_progress' | 'completed' | 'failed' | 'skipped';

	let {
		name,
		status = 'pending',
		variant = 'row',
		formatName,
		labels,
		summary,
		reason,
		input,
		output,
		error,
		open = $bindable(false),
		details,
		leading,
		maxOutputLines,
		inputOpen = true,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class'> & {
		/** The tool's display name. Pass a raw identifier together with `formatName` to tidy it. */
		name: string;
		/** Where the call is: `pending` (queued), `awaiting` (waiting for the user to confirm or approve it), `in_progress`, `completed` `failed` or `skipped` (not run: nothing executed, so neither a failure nor still waiting; shown muted with a ban icon). Shown as an icon (a spinner while `in_progress`, a question mark while `awaiting`) and always as text (the row's label, the chip's accessible name and tooltip), never by colour alone. */
		status?: Status;
		/** `row` (default) is a full-width line with the status text, for a list of calls. `chip` is a compact pill coloured by status with a tooltip, for many calls side by side (wrap them in `ToolCalls`). */
		variant?: 'row' | 'chip';
		/** Turns `name` into what is displayed, e.g. `formatToolName`, which strips an `mcp__server__` prefix and replaces underscores with spaces (`mcp__github__create_issue` becomes `create issue`). */
		formatName?: (name: string) => string;
		/** Replaces the built-in texts (translation): the status texts (Pending, Awaiting confirmation, Running, Done, Failed, Not run), the section titles, the buttons and the copy announcements. Missing keys keep the defaults. */
		labels?: Partial<ToolCallLabels>;
		/** A one-line result for the row, e.g. "3 rows" or the error message: shown between the name and the status, muted and cut with an ellipsis (the full text is its tooltip and is repeated in the details). In a chip it is added to the tooltip and the accessible name. */
		summary?: string;
		/** Why the call did not run, for `status="skipped"`, e.g. "depends on a denied change". Takes the place of `summary`: shown in the row beside the status, added to the chip's tooltip and accessible name, and repeated as "Reason" in the details. */
		reason?: string;
		/** What the tool was called with: a string or any JSON-able value. Shown as a one-line preview in the chip's tooltip (see `previewInput`) and in full, pretty-printed, in the details. */
		input?: unknown;
		/** What the tool returned: a string or any JSON-able value. Pretty-printed in the details. */
		output?: unknown;
		/** Why the call failed. Shown in the details as an "Error" section. */
		error?: string;
		/** Whether the details are shown (the dialog is open, or the inline block is unfolded). Bindable. Only used when there is something to show: `input`, `output`, `error` or a `details` snippet. */
		open?: boolean;
		/**
		 * Either where the details appear, or a snippet that is the details.
		 * - `'dialog'` opens a modal `Dialog` (in the browser's top layer, so it stacks above a modal `Drawer`, sheet or bottom sheet). The default for `variant="chip"`.
		 * - `'inline'` unfolds them under the chip or row, which becomes a disclosure button with `aria-expanded`. The default for `variant="row"`.
		 * - A `Snippet` is a custom body (shown after the status line, before the Input, Output and Error sections) and uses the default mode for the variant.
		 */
		details?: 'dialog' | 'inline' | Snippet;
		/** Content shown before the name, e.g. an icon per tool kind. Sits beside the status icon (the status stays visible, it is not replaced). */
		leading?: Snippet;
		/** Show at most this many lines of the Output and the Input, with a "Show all (N more lines)" button that toggles the rest (`aria-expanded`, linked to the text). Unset shows everything. */
		maxOutputLines?: number;
		/** Whether the Input section starts unfolded. With `false` it is a "Show input" / "Hide input" disclosure. */
		inputOpen?: boolean;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<div>`. `class` is added to it. */
		class?: string;
	} = $props();

	const uid = $props.id();
	const L = useLabels('ToolCall', DEFAULTS, () => labels);
	const ICONS = { pending: 'clock', awaiting: 'help', in_progress: 'refresh', completed: 'success', failed: 'error', skipped: 'ban' } as const;
	const shown = $derived(formatName ? formatName(name) : name);
	const statusText = $derived(L[status]);

	const custom = $derived(typeof details === 'function' ? details : undefined);
	const mode = $derived(typeof details === 'string' ? details : variant === 'chip' ? 'dialog' : 'inline');
	const present = (v: unknown) => v !== undefined && v !== null;
	const sections = $derived(
		[
			present(input) && { key: 'input', title: L.input, text: formatValue(input) },
			present(output) && { key: 'output', title: L.output, text: formatValue(output) },
			!!error && { key: 'error', title: L.error, text: error }
		].filter((s) => !!s)
	);
	const limit = $derived(maxOutputLines !== undefined && maxOutputLines >= 1 ? Math.floor(maxOutputLines) : undefined);
	let expanded = $state<Record<string, boolean>>({});
	let inputShown = $state(untrack(() => inputOpen));
	const cut = (text: string, key: string) => {
		const lines = text.split('\n');
		if (limit === undefined || lines.length <= limit) return { text, hidden: 0, open: false };
		const open = !!expanded[key];
		return { text: open ? text : lines.slice(0, limit).join('\n'), hidden: lines.length - limit, open };
	};
	const hasBody = $derived(!!custom || sections.length > 0);
	const preview = $derived(previewInput(input));
	const line = $derived(reason || summary);
	const tip = $derived(line ? `${statusText}: ${line}` : preview ? `${statusText}: ${preview}` : statusText);
	const spoken = $derived(line ? `${shown}, ${statusText}, ${line}` : `${shown}, ${statusText}`);

	// the dialog is created on first use, so a long list of calls does not render every call's details up front
	let mounted = $state(false);
	$effect(() => {
		if (open) mounted = true;
	});

	let copied = $state<{ key: string; ok: boolean } | undefined>();
	let timer: ReturnType<typeof setTimeout>;
	onDestroy(() => clearTimeout(timer));
	async function copy(key: string, text: string) {
		let ok = true;
		try {
			await navigator.clipboard.writeText(text);
		} catch {
			ok = false;
		}
		copied = { key, ok };
		clearTimeout(timer);
		timer = setTimeout(() => (copied = undefined), 2000);
	}

	/** A scrolling region must be reachable by keyboard so it can be scrolled with the arrow keys. */
	const focusable = (node: HTMLElement) => void (node.tabIndex = 0);
</script>

{#snippet icon()}
	<span class="icon"><Icon name={ICONS[status]} spin={status === 'in_progress'} /></span>
{/snippet}

{#snippet lead()}
	{@render icon()}{#if leading}<span class="leading">{@render leading()}</span>{/if}
{/snippet}

{#snippet body()}
	<p class="line">{L.status}: <strong>{statusText}</strong></p>
	{#if line}<p class="line">{reason ? L.reason : L.result}: <strong>{line}</strong></p>{/if}
	{#if custom}{@render custom()}{/if}
	{#each sections as s (s.key)}
		{@const c = cut(s.text, s.key)}
		{@const folded = s.key === 'input' && !inputShown}
		<section class="sec" data-section={s.key}>
			<div class="sec-head">
				<span class="sec-title">{s.title}</span>
				<span class="sec-actions">
					{#if s.key === 'input' && !inputOpen}
						<Button variant="minimal" size="sm" aria-expanded={inputShown} aria-controls="{uid}-{s.key}" onclick={() => (inputShown = !inputShown)}>{inputShown ? L.hideInput : L.showInput}</Button>
					{/if}
					<Button variant="minimal" size="sm" icon={copied?.key === s.key && copied.ok ? 'tick' : 'copy'} aria-label={L.copy(s.title)} onclick={() => copy(s.key, s.text)} />
				</span>
			</div>
			{#if !folded}
				<pre id="{uid}-{s.key}" {@attach focusable} role="region" aria-label={s.title}>{c.text}</pre>
				{#if c.hidden}
					<Button variant="minimal" size="sm" aria-expanded={c.open} aria-controls="{uid}-{s.key}" onclick={() => (expanded[s.key] = !c.open)}>{c.open ? L.showLess : L.showAll(c.hidden)}</Button>
				{/if}
			{/if}
		</section>
	{/each}
	<span class="tr-visually-hidden" role="status" aria-live="polite">{copied ? (copied.ok ? L.copied : L.copyFailed) : ''}</span>
{/snippet}

<div {...rest} class={['tool', klass]} data-status={status} data-variant={variant} data-open={open && hasBody && mode === 'inline'}>
	{#if variant === 'chip'}
		<Tooltip text={tip}>
			{#if hasBody}
				<button
					type="button"
					class="chip"
					aria-label={spoken}
					aria-haspopup={mode === 'dialog' ? 'dialog' : undefined}
					aria-expanded={mode === 'inline' ? open : undefined}
					aria-controls={mode === 'inline' ? `${uid}-details` : undefined}
					onclick={() => (open = !open)}
				>
					{@render lead()}<span class="name">{shown}</span>
				</button>
			{:else}
				<span class="chip" role="group" aria-label={spoken}>{@render lead()}<span class="name">{shown}</span></span>
			{/if}
		</Tooltip>
	{:else if hasBody}
		<button
			type="button"
			class="row"
			aria-haspopup={mode === 'dialog' ? 'dialog' : undefined}
			aria-expanded={mode === 'inline' ? open : undefined}
			aria-controls={mode === 'inline' ? `${uid}-details` : undefined}
			onclick={() => (open = !open)}
		>
			{@render lead()}<span class="name">{shown}</span>{#if line}<span class="summary" title={line}>{line}</span>{/if}<span class="status">{statusText}</span>
			{#if mode === 'inline'}<span class="chev" data-open={open}><Icon name="chevron-down" /></span>{/if}
		</button>
	{:else}
		<div class="row">{@render lead()}<span class="name">{shown}</span>{#if line}<span class="summary" title={line}>{line}</span>{/if}<span class="status">{statusText}</span></div>
	{/if}
	{#if hasBody && mode === 'inline' && open}
		<div class="details" id="{uid}-details">{@render body()}</div>
	{/if}
</div>
{#if hasBody && mode === 'dialog' && mounted}
	<Dialog bind:open title={shown} size="lg" data-testid="tool-dialog">{@render body()}</Dialog>
{/if}

<style>
	.tool { max-width: 100%; min-width: 0; font-size: var(--tr-text-sm); }
	.tool[data-variant='row'] { border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container-low); }
	.tool[data-variant='chip'] { display: inline-flex; flex-direction: column; align-items: flex-start; }
	.tool[data-variant='chip'][data-open='true'] { flex: 1 1 100%; }
	/* the Tooltip's host span sits between the root and the chip: let it shrink so a long name is cut instead of overflowing */
	.tool[data-variant='chip'] > :global(span) { max-width: 100%; min-width: 0; }
	.row { display: flex; align-items: center; gap: var(--tr-space-2); width: 100%; min-height: var(--tr-control-h-sm); padding: 2px var(--tr-space-2); box-sizing: border-box; border: 0; background: none; color: var(--tr-on-surface); font: inherit; text-align: start; }
	button.row { cursor: pointer; border-radius: var(--tr-radius-md); }
	button.row:hover { background: var(--tr-surface-container); }
	button.row:focus-visible, button.chip:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.leading { display: inline-flex; flex: none; color: var(--tr-on-surface-variant); }
	.sec-actions { display: inline-flex; align-items: center; gap: var(--tr-space-1); }
	.icon { display: inline-flex; flex: none; color: var(--tr-on-surface-variant); }
	[data-status='completed'] .icon { color: var(--tr-success); }
	[data-status='failed'] .icon { color: var(--tr-danger); }
	[data-status='awaiting'] .icon { color: var(--tr-warning); }
	[data-status='in_progress'] .icon { color: var(--tr-primary); }
	.name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
	.row .name:has(+ .summary) { flex: 0 1 auto; }
	.summary { flex: 1 1 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--tr-on-surface-variant); }
	.status { flex: none; color: var(--tr-on-surface-variant); }
	[data-status='failed'] .status { color: var(--tr-danger); font-weight: 600; }
	.chev { display: inline-flex; flex: none; color: var(--tr-on-surface-variant); transition: transform var(--tr-dur-move) var(--tr-ease); }
	.chev[data-open='true'] { transform: rotate(180deg); }
	.details { width: 100%; box-sizing: border-box; padding: var(--tr-space-2) var(--tr-space-3) var(--tr-space-3); overflow-x: auto; overflow-wrap: anywhere; }
	.tool[data-variant='row'] .details { border-top: 1px solid var(--tr-outline-variant); }
	.tool[data-variant='chip'] .details { margin-top: var(--tr-space-1); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container-low); }

	/* chip: a pill tinted by status; the icon, the name and the accessible status text carry the meaning, the colour only reinforces it */
	.chip { display: inline-flex; align-items: center; gap: var(--tr-space-1); max-width: 100%; min-width: 0; box-sizing: border-box; min-height: var(--tr-control-h-sm); padding: 0 var(--tr-space-2); border: 1px solid var(--tr-outline-variant); border-radius: 999px; background: var(--tr-surface-container); color: var(--tr-on-surface); font: inherit; }
	button.chip { cursor: pointer; }
	button.chip:hover { filter: brightness(0.96); }
	.chip .name { flex: 0 1 auto; max-width: 24ch; font-weight: 500; }
	.chip .icon { color: inherit; }
	[data-status='in_progress'] .chip { background: var(--tr-primary-container); color: var(--tr-on-primary-container); border-color: transparent; }
	[data-status='completed'] .chip { background: var(--tr-success-container); color: var(--tr-on-success-container); border-color: transparent; }
	[data-status='failed'] .chip { background: var(--tr-danger-container); color: var(--tr-on-danger-container); border-color: transparent; }
	[data-status='awaiting'] .chip { background: var(--tr-warning-container); color: var(--tr-on-warning-container); border-color: transparent; }
	[data-status='skipped'] .chip { background: var(--tr-surface-container-high); color: var(--tr-on-surface-variant); border-color: transparent; }
	[data-status='pending'] .chip { color: var(--tr-on-surface-variant); border-style: dashed; }

	.line { margin: 0 0 var(--tr-space-2); color: var(--tr-on-surface-variant); }
	.line strong { color: var(--tr-on-surface); }
	.sec { margin-top: var(--tr-space-2); }
	.sec-head { display: flex; align-items: center; justify-content: space-between; gap: var(--tr-space-2); }
	.sec-title { font-weight: 600; font-size: var(--tr-text-sm); }
	pre { margin: 0; max-width: 100%; max-height: min(40vh, 320px); overflow: auto; box-sizing: border-box; padding: var(--tr-space-2) var(--tr-space-3); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container); color: var(--tr-on-surface); font-family: var(--tr-font-mono); font-size: var(--tr-text-sm); line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 2; }
	pre:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	[data-section='error'] pre { border-color: var(--tr-danger); }
</style>
