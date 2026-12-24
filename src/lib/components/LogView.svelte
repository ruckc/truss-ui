<script module lang="ts">
	export type LogViewLabels = {
		/** Accessible name of the log's scrolling area when it has no `title`. */
		log: string;
		/** Visually hidden prefix of a line highlighted as an error, read before its text. */
		error: string;
		/** Visually hidden prefix of a line highlighted as a warning, read before its text. */
		warning: string;
		/** Name and tooltip of the copy button. */
		copy: string;
		/** What the copy button says, and announces, after a successful copy. */
		copied: string;
		/** Tail mode: the button that reveals up to `n` more earlier lines. */
		showMore: (n: number) => string;
		/** Tail mode: the button that reveals every line (`total` of them). */
		showAll: (total: number) => string;
		/** Tail mode: how many earlier lines are hidden, read before the buttons. */
		hidden: (n: number) => string;
	};
	const DEFAULTS: LogViewLabels = {
		log: 'Log',
		error: 'Error:',
		warning: 'Warning:',
		copy: 'Copy log',
		copied: 'Copied',
		showMore: (n) => `Show ${n} more`,
		showAll: () => 'Show all',
		hidden: (n) => `${n} earlier ${n === 1 ? 'line' : 'lines'} hidden`
	};
	/** The default error pattern of `LogView`. */
	export const LOG_ERROR = /error|fail|✘|panic/i;
	/** The default warning pattern of `LogView`. */
	export const LOG_WARNING = /warn/i;
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import { scrollFocus } from '../scrollfocus.js';
	import { parseLog, lineLevel, isStyled, type LogSegment, type LogLevel } from '../log.js';
	import SsrStyle from './SsrStyle.svelte';
	import Button from './Button.svelte';
	import CopyButton from './CopyButton.svelte';
	import VirtualList from './VirtualList.svelte';

	/**
	 * A compact viewer for log and command output (CI jobs, build steps, a terminal session): monospace lines with no header by default,
	 * optional line numbers, error and warning lines tinted with a marker in the gutter, ANSI colours mapped to theme tokens (or stripped),
	 * wrapping or horizontal scrolling, a tail of the last lines with Show more / Show all, a copy button, and windowed rendering for long logs.
	 *
	 * Text only: escape sequences are parsed into styled runs rendered as elements, never as HTML. A highlighted line starts with a visually
	 * hidden "Error:" or "Warning:" so a screen reader hears why it stands out. The scrolling area becomes a named, focusable region while it
	 * scrolls (keyboard scrolling); past `virtualizeAbove` lines it is a windowed list whose rows announce their position.
	 */
	let {
		text,
		title,
		lineNumbers = false,
		wrap = $bindable(false),
		ansi = 'render',
		errorPattern = LOG_ERROR,
		warningPattern = LOG_WARNING,
		tail,
		maxHeight = '24rem',
		virtualizeAbove = 1000,
		copy = true,
		labels,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'title'> & {
		/** The log: lines separated by `\n` or `\r\n` (one trailing newline is ignored). It may hold ANSI escape sequences. */
		text: string;
		/** A heading line above the log, which also names its scrolling area. Without it there is no header. */
		title?: string;
		/** Shows each line's number (its position in the whole log, also in tail mode) in a gutter. */
		lineNumbers?: boolean;
		/** Wraps long lines instead of scrolling sideways. Bindable. */
		wrap?: boolean;
		/** ANSI escape sequences: `render` maps the 16 basic SGR colours, bold, dim, italic and underline to theme tokens; `strip` removes them. Other sequences are always removed. */
		ansi?: 'render' | 'strip';
		/** Lines whose text (without escape sequences) matches are errors: tinted, marked in the gutter and announced. `false` turns it off. Default `/error|fail|✘|panic/i`. */
		errorPattern?: RegExp | false;
		/** Lines that match (and are not errors) are warnings. `false` turns it off. Default `/warn/i`. */
		warningPattern?: RegExp | false;
		/** Shows only the last `tail` lines, scrolled to the end, with buttons that reveal `tail` more earlier lines or all of them. */
		tail?: number;
		/** The height cap of the scrolling area: a number (px) or a CSS length; `'none'` lets a short log grow (a windowed log keeps the default). */
		maxHeight?: number | string;
		/** Past this many shown lines only the lines in view are rendered (a `VirtualList`). */
		virtualizeAbove?: number;
		/** Shows a button that copies the whole log as plain text. */
		copy?: boolean;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<LogViewLabels>;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<div>`. `class` is added to it. */
		class?: string;
	} = $props();

	const L = useLabels('LogView', DEFAULTS, () => labels);
	const uid = $props.id();
	const DEFAULT_MAX = '24rem';

	const lines = $derived(parseLog(text, ansi === 'render'));
	const levels = $derived(lines.map((l) => lineLevel(l.text, errorPattern, warningPattern)));
	const plain = () => lines.map((l) => l.text).join('\n');

	// tail mode: how many lines are revealed (starts at `tail`, reset when `tail` changes)
	let revealed = $derived(tail ?? 0);
	const first = $derived(tail ? Math.max(0, lines.length - revealed) : 0);
	const shown = $derived(first ? lines.slice(first) : lines);
	const step = $derived(Math.min(tail ?? 0, first));

	const virtual = $derived(shown.length > virtualizeAbove);
	const css = (v: number | string) => (typeof v === 'number' ? `${v}px` : v);
	const cap = $derived(css(maxHeight));
	const digits = $derived(String(lines.length).length);

	let body = $state<HTMLElement>();
	let list = $state<VirtualList<number>>();
	let scroller = $state<HTMLElement>();
	const scrollArea = () => (virtual ? scroller : body);

	// tail mode opens at the end of the log, where a failure usually is
	$effect(() => {
		if (tail) untrack(() => (virtual ? list!.scrollToIndex(shown.length - 1, { align: 'end' }) : (body!.scrollTop = body!.scrollHeight)));
	});

	async function reveal(all: boolean) {
		const added = all ? first : step;
		revealed += added;
		await tick();
		// a windowed list keeps the lines that were in view where they were (a plain one has the browser's scroll anchoring)
		if (virtual) await list!.scrollToIndex(added, { align: 'start' });
		// the buttons are gone once everything shows: keep focus in the log
		if (all) scrollArea()!.focus({ preventScroll: true });
	}

	const rowIndices = $derived(shown.map((_, i) => first + i));
	const segClass = (s: LogSegment) => [s.fg !== undefined && `fg${s.fg}`, s.bg !== undefined && `bg${s.bg}`, s.bold && 'b', s.dim && 'd', s.italic && 'i', s.underline && 'u'];
	const prefix = (lv: LogLevel) => (lv === 'error' ? L.error : L.warning);
</script>

{#snippet line(i: number)}
	{const lv = $derived(levels[i])}
	<div class="line" data-level={lv}>
		{#if lineNumbers}<span class="num" aria-hidden="true">{i + 1}</span>{/if}<span class="txt"
			>{#if lv}<span class="tr-visually-hidden pre">{`${prefix(lv)} `}</span>{/if}{#each lines[i].segments as s}{#if isStyled(s)}<span class={segClass(s)}>{s.text}</span>{:else}{s.text}{/if}{/each}</span
		>
	</div>
{/snippet}

<div {...rest} class={['tr-log', klass]} data-wrap={wrap || undefined} data-titled={title ? true : undefined} data-digits={lineNumbers ? digits : undefined}>
	{#if title}
		<div class="head">
			<span class="title" id="{uid}-title">{title}</span>
			{#if copy}<CopyButton text={plain} iconOnly label={L.copy} copiedLabel={L.copied} />{/if}
		</div>
	{:else if copy}
		<div class="float"><CopyButton text={plain} iconOnly label={L.copy} copiedLabel={L.copied} /></div>
	{/if}
	{#if first > 0}
		<div class="more">
			<span class="tr-visually-hidden">{L.hidden(first)}</span>
			<Button variant="minimal" size="sm" onclick={() => reveal(false)}>{L.showMore(step)}</Button>
			<Button variant="minimal" size="sm" onclick={() => reveal(true)}>{L.showAll(lines.length)}</Button>
		</div>
	{/if}
	{#if virtual}
		<VirtualList
			bind:this={list}
			bind:scroller
			class="body"
			items={rowIndices}
			estimatedHeight={20}
			maxHeight={cap === 'none' ? DEFAULT_MAX : cap}
			aria-label={title ? undefined : L.log}
			aria-labelledby={title ? `${uid}-title` : undefined}
		>
			{#snippet row(i)}{@render line(i)}{/snippet}
		</VirtualList>
	{:else}
		<SsrStyle {uid} rules={{ '': { '--tr-log-max': cap } }} />
		<div
			class="body"
			tabindex="-1"
			data-sv={uid}
			bind:this={body}
			{@attach cssvars(() => ({ '--tr-log-max': cap }))}
			{@attach scrollFocus(() => (title ? { labelledby: `${uid}-title` } : { label: L.log }))}
		>
			<div class="lines">{#each shown as _, k (first + k)}{@render line(first + k)}{/each}</div>
		</div>
	{/if}
</div>

<style>
	.tr-log { position: relative; min-width: 0; max-width: 100%; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container-low); color: var(--tr-on-surface); font-family: var(--tr-font-mono); font-size: 0.8125rem; line-height: 1.5; overflow: hidden; }
	.head { display: flex; align-items: center; justify-content: space-between; gap: var(--tr-space-2); min-height: 28px; padding: 0 var(--tr-space-1) 0 var(--tr-space-3); border-bottom: 1px solid var(--tr-outline-variant); color: var(--tr-on-surface-variant); font-family: var(--tr-font-sans); font-size: var(--tr-text-xs); }
	.title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
	.float { position: absolute; z-index: 1; top: 2px; inset-inline-end: 2px; border-radius: var(--tr-radius-sm); background: var(--tr-surface-container-low); }
	.more { display: flex; align-items: center; gap: var(--tr-space-1); padding: 2px var(--tr-space-2); border-bottom: 1px dashed var(--tr-outline-variant); font-family: var(--tr-font-sans); }
	.tr-log:not([data-titled]):has(.float) .more { padding-inline-end: 40px; }

	.body { max-height: var(--tr-log-max, 24rem); overflow: auto; overscroll-behavior: contain; padding-block: var(--tr-space-1); }
	.body:focus-visible, .tr-log :global(.body.tr-vlist:focus-visible) { outline: none; box-shadow: var(--tr-focus-ring-inset); }
	.lines { width: max-content; min-width: 100%; }
	.tr-log :global(.tr-vlist) { overflow-x: auto; }
	.tr-log:not([data-wrap]) :global(.tr-vrow) { inset-inline-end: auto; width: max-content; min-width: 100%; }

	.line { display: flex; padding-inline: var(--tr-space-2) var(--tr-space-3); border-inline-start: 3px solid transparent; white-space: pre; tab-size: 4; }
	.tr-log:not([data-titled]):has(.float) .line:first-child { padding-inline-end: 40px; }
	[data-wrap] .lines { width: auto; }
	[data-wrap] .line { white-space: pre-wrap; overflow-wrap: anywhere; }
	.txt { flex: 1 1 auto; min-width: 0; }
	.pre { user-select: none; }
	.num { flex: none; min-width: 2ch; margin-inline-end: var(--tr-space-3); color: var(--tr-on-surface-variant); text-align: end; user-select: none; }
	[data-digits='3'] .num { min-width: 3ch; }
	[data-digits='4'] .num { min-width: 4ch; }
	[data-digits='5'] .num { min-width: 5ch; }
	[data-digits='6'] .num { min-width: 6ch; }
	[data-digits='7'] .num { min-width: 7ch; }
	.line[data-level='error'] { border-inline-start-color: var(--tr-danger); background: color-mix(in srgb, var(--tr-danger-container) 55%, transparent); }
	.line[data-level='warning'] { border-inline-start-color: var(--tr-warning); background: color-mix(in srgb, var(--tr-warning-container) 55%, transparent); }

	.d { color: var(--tr-on-surface-variant); }
	/* the 16 basic ANSI colours, on theme tokens (bright = normal: themes pick one readable shade per hue) */
	.fg0 { color: var(--tr-on-surface); }
	.fg1, .fg9 { color: var(--tr-danger-text, var(--tr-danger)); }
	.fg2, .fg10 { color: var(--tr-success-text, var(--tr-success)); }
	.fg3, .fg11 { color: var(--tr-warning-text, var(--tr-warning)); }
	.fg4, .fg12 { color: var(--tr-syntax-function); }
	.fg5, .fg13 { color: var(--tr-syntax-keyword); }
	.fg6, .fg14 { color: var(--tr-syntax-type); }
	.fg7 { color: var(--tr-on-surface-variant); }
	.fg8 { color: var(--tr-syntax-comment); }
	.fg15 { color: var(--tr-on-surface); }
	.bg0, .bg8 { background: var(--tr-on-surface); color: var(--tr-surface); }
	.bg1, .bg9 { background: var(--tr-danger-container); color: var(--tr-on-danger-container); }
	.bg2, .bg10 { background: var(--tr-success-container); color: var(--tr-on-success-container); }
	.bg3, .bg11 { background: var(--tr-warning-container); color: var(--tr-on-warning-container); }
	.bg4, .bg12, .bg5, .bg13, .bg6, .bg14 { background: var(--tr-primary-container); color: var(--tr-on-primary-container); }
	.bg7, .bg15 { background: var(--tr-surface-container-highest); color: var(--tr-on-surface); }
	.b { font-weight: 700; }
	.i { font-style: italic; }
	.u { text-decoration: underline; }
</style>
