<script module lang="ts">
	import type { ComponentProps } from 'svelte';
	import type Markdown_ from './Markdown.svelte';
	import type { MarkdownCommand } from './edit.js';

	/** What the preview hands to `Markdown`: every option but the text. */
	export type MarkdownPreviewOptions = Omit<ComponentProps<typeof Markdown_>, 'text'>;
	/** The key of each command (`'mod+shift+x'`: `mod` is Cmd on Apple platforms and Ctrl elsewhere), or `false` for none. */
	export type MarkdownEditorShortcuts = Partial<Record<MarkdownCommand, string | false>>;
	export type MarkdownEditorLabels = {
		/** Accessible name of the toolbar, followed by the field's label. */
		toolbar: string;
		/** Accessible name of the Write / Preview tabs, followed by the field's label. */
		view: string;
		/** Text of the tab with the text field. */
		write: string;
		/** Text of the preview tab, and the preview's accessible name side by side. */
		preview: string;
		/** Shown in the preview while there is no text. */
		empty: string;
		bold: string;
		italic: string;
		heading: string;
		link: string;
		list: string;
		code: string;
		quote: string;
		/** The address a new link starts with, selected so typing replaces it. */
		linkAddress: string;
	};
	const DEFAULTS: MarkdownEditorLabels = {
		toolbar: 'Formatting',
		view: 'View',
		write: 'Write',
		preview: 'Preview',
		empty: 'Nothing to preview',
		bold: 'Bold',
		italic: 'Italic',
		heading: 'Heading',
		link: 'Link',
		list: 'List',
		code: 'Code',
		quote: 'Quote',
		linkAddress: 'url'
	};
</script>

<script lang="ts">
	import { flushSync } from 'svelte';
	import type { HTMLAttributes, HTMLTextareaAttributes } from 'svelte/elements';
	import { Button, Tabs, Textarea, Toolbar, ToolbarSeparator, matches, type FieldIssue, type IconSource } from '@ruckc/truss-ui';
	import Markdown from './Markdown.svelte';
	import { editMarkdown, SHORTCUTS } from './edit.js';
	import { useLabels } from './labels.js';
	import { scrollFocus } from './scrollfocus.js';

	let {
		value = $bindable(''),
		label,
		hint,
		error,
		issues,
		preview = 'tabs',
		view = $bindable('write'),
		markdown,
		rows = 8,
		autosize = false,
		minRows,
		maxRows,
		mono = false,
		shortcuts,
		disabled,
		readonly,
		onkeydown,
		oninvalid,
		oncompositionstart,
		oncompositionend,
		fieldAttrs,
		labels,
		class: klass = '',
		...rest
	}: Omit<HTMLTextareaAttributes, 'value' | 'defaultValue' | 'children' | 'class'> & {
		/** The Markdown source. Bindable. */
		value?: string | number | null;
		/** Ignored: a SvelteKit `.as()` spread carries it, but `value` is the source of truth. */
		defaultValue?: string | number | null;
		/** Visible label of the field. Without it pass an `aria-label`. */
		label?: string;
		/** Help text under the field. */
		hint?: string;
		/** Error text under the field; marks it invalid. */
		error?: string;
		/** Validation issues (SvelteKit remote `form()`), shown as the error text like `Textarea`'s. `error` wins when both are set. */
		issues?: FieldIssue[];
		/** How the preview shows: behind a Write / Preview pair of tabs (`'tabs'`, the default), next to the field and updated as you type (`'split'`; under it where there is no room), or not at all (`false`). */
		preview?: 'tabs' | 'split' | false;
		/** With `preview="tabs"`: the open tab. Bindable. */
		view?: 'write' | 'preview';
		/** The preview's `Markdown` options, so it shows what your page will: `markdown={{ headingOffset: 1, allowRelative: true, math: TeX, link }}`. */
		markdown?: MarkdownPreviewOptions;
		/** Visible text rows (see `Textarea`). */
		rows?: number;
		/** Grow the field with its text, between `minRows` and `maxRows`. */
		autosize?: boolean;
		/** Minimum height in text rows. */
		minRows?: number;
		/** With `autosize`: the height stops growing at this many rows. */
		maxRows?: number;
		/** Monospace text, without spellcheck (see `Textarea`). */
		mono?: boolean;
		/** The keyboard shortcuts, also shown on the toolbar: `false` turns them all off, an object changes some (`{ link: 'mod+shift+k', code: false }`). Unset: mod+B, I, K, E, mod+Shift+H, 8 and `.`. A key the editor uses does not reach listeners on the document or the window, so an app-wide shortcut on the same key (a `CommandPalette` on mod+K) does not run while the field has focus; a native listener inside the app's root element still sees it. */
		shortcuts?: false | MarkdownEditorShortcuts;
		/** Attributes for the outer `<div>` (`data-testid`, `id`, ...). `class` goes there too; all other attributes (`name`, `required`, `placeholder`, `maxlength`, `dir`, ...) go to the `<textarea>`. */
		fieldAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'>;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<MarkdownEditorLabels>;
		/** Added to the outer `<div>`. */
		class?: HTMLAttributes<HTMLDivElement>['class'];
	} = $props();

	const L = useLabels('MarkdownEditor', DEFAULTS, () => labels);
	const uid = $props.id();
	const id = $derived(rest.id ?? uid);
	const message = $derived(error ?? (issues?.map((i) => i.message).filter(Boolean).join(' ') || undefined));
	const invalid = $derived(!!message || rest['aria-invalid'] === true || rest['aria-invalid'] === 'true');
	const describedby = $derived([rest['aria-describedby'], (message || hint) && `${uid}-msg`].filter(Boolean).join(' ') || undefined);
	/** A page can hold several editors: each toolbar, tab list and preview says whose it is. */
	const named = (what: string) => [what, label ?? rest['aria-label']].filter(Boolean).join(', ');
	const tabs = $derived(preview === 'tabs');
	const shown = $derived(tabs ? view : 'write');
	const source = $derived(value == null ? '' : String(value));

	let el: HTMLTextAreaElement | undefined;
	const grab = (node: Element) => {
		el = node as HTMLTextAreaElement;
		return () => void (el = undefined);
	};
	/** An input method is composing (Japanese, Chinese, a dead key): its text is not in place yet, so nothing is formatted. */
	let composing = false;

	// `code`, `link` and `list` are the core's own glyphs
	const ICONS: Record<MarkdownCommand, IconSource> = {
		bold: { path: '<path d="M4.5 2.75h4a2.5 2.5 0 010 5h-4zM4.5 7.75h4.75a2.75 2.75 0 010 5.5H4.5z" stroke-width="2"/>' },
		italic: { path: '<path d="M6.5 2.75h5M4.5 13.25h5M9.25 2.75l-2.5 10.5"/>' },
		heading: { path: '<path d="M4 2.5v11M12 2.5v11M4 8h8"/>' },
		quote: { path: '<path d="M6.5 4.5H3v4h3.5zM6.5 8.5c0 2-1 3-3 3.5M13 4.5H9.5v4H13zM13 8.5c0 2-1 3-3 3.5"/>' },
		link: 'link',
		list: 'list',
		code: 'code'
	};
	const GROUPS: MarkdownCommand[][] = [['bold', 'italic', 'heading'], ['link', 'code'], ['list', 'quote']];
	const COMMANDS = GROUPS.flat();
	const keyOf = (c: MarkdownCommand) => (shortcuts === false ? undefined : (shortcuts?.[c] ?? SHORTCUTS[c]) || undefined);

	/** Applies a formatting command to the selection, as the toolbar does (a second run removes it), and focuses the field. Does nothing while the field is disabled or read-only. */
	export function format(command: MarkdownCommand) {
		const t = el;
		if (!t || disabled || readonly || composing) return;
		if (shown === 'preview') flushSync(() => (view = 'write'));
		t.focus();
		const e = editMarkdown(command, t.value, t.selectionStart, t.selectionEnd, { address: L.linkAddress, math: !!markdown?.math });
		if (!e) return;
		const next = t.value.slice(0, e.from) + e.text + t.value.slice(e.to);
		// over `maxlength` the browser would cut the text in the middle of the markers: like typing at the limit, nothing happens. Text that is too
		// long already may still lose its markers
		const limit = t.getAttribute('maxlength');
		const over = t.maxLength >= 0 && next.length > t.maxLength;
		if (over && next.length >= t.value.length) return;
		t.setSelectionRange(e.from, e.to);
		if (over) t.removeAttribute('maxlength');
		// the (deprecated, but universal) editing command is the only edit by script that stays in the field's native undo history
		let done = false;
		try {
			done = document.execCommand(e.text ? 'insertText' : 'delete', false, e.text);
		} catch {
			/* not implemented here (jsdom) */
		}
		if (over) t.setAttribute('maxlength', limit!);
		if (!done) {
			t.setRangeText(e.text, e.from, e.to);
			t.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: e.text ? 'insertText' : 'deleteContent' }));
		}
		if (t.value === next) t.setSelectionRange(e.start, e.end);
	}
	/** Focuses the text field (opening the Write tab). */
	export function focus(options?: FocusOptions) {
		if (shown === 'preview') flushSync(() => (view = 'write'));
		el?.focus(options);
	}

	/**
	 * The key as a shortcut names it. The layout decides (on Dvorak, the key where V is types a `.`), except for what Shift makes of a digit or a
	 * full stop, and for a layout in another script (Cyrillic), where the place on a Latin keyboard counts.
	 */
	function latin(e: KeyboardEvent): string {
		const [, digit, stop, letter] = /^(?:Digit(\d)|(Period)|Key([A-Z]))$/.exec(e.code) ?? [];
		if (digit && e.shiftKey) return digit;
		if (e.key === '>' || (stop && e.key === ':')) return '.'; // `:` on a German keyboard
		return e.key.length === 1 && e.key > '\x7f' ? (letter ?? digit ?? (stop ? '.' : e.key)) : e.key;
	}
	function keydown(e: KeyboardEvent & { currentTarget: EventTarget & HTMLTextAreaElement }) {
		onkeydown?.(e);
		if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
		// as typed first: a shortcut may name a symbol (`mod+shift+>`)
		const find = (key: string) => COMMANDS.find((c) => keyOf(c) && matches({ key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, shiftKey: e.shiftKey }, keyOf(c)!));
		const command = find(e.key) ?? find(latin(e));
		if (!command || disabled || readonly) return;
		e.preventDefault();
		// the app's own shortcuts listen on the window, also in a field when they ask to: one press does one thing
		e.stopPropagation();
		format(command);
	}
	/** A submit with the preview open: the browser can only show its message on a field that is visible. */
	function invalidate(e: Event & { currentTarget: EventTarget & HTMLTextAreaElement }) {
		if (shown === 'preview') flushSync(() => (view = 'write'));
		oninvalid?.(e);
	}
</script>

{#snippet output()}
	{#if source.trim()}<Markdown {...markdown} text={source} />{:else}<p class="empty">{L.empty}</p>{/if}
{/snippet}

<div {...fieldAttrs} class={['tr-field', 'mde', klass, fieldAttrs?.class]}>
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	{#if tabs}
		<div class="views">
			<Tabs
				tabs={[{ id: 'write', label: L.write }, { id: 'preview', label: L.preview }]}
				bind:value={() => view, (v) => (view = v as 'write' | 'preview')}
				label={named(L.view)}
				tabId={(t) => `${uid}-tab-${t}`}
				controls={(t) => `${uid}-${t}`}
			/>
		</div>
	{/if}
	<div class="panes" data-preview={preview || 'none'}>
		<!-- it stays laid out (only invisible) behind the preview: the field keeps its undo history, its measured height and its place in the form -->
		<div class="write" id="{uid}-write" role={tabs ? 'tabpanel' : undefined} aria-labelledby={tabs ? `${uid}-tab-write` : undefined} data-hidden={shown === 'preview' || undefined}>
			<div class="tools">
				<Toolbar label={named(L.toolbar)}>
					{#each GROUPS as group, i}
						{#if i}<ToolbarSeparator />{/if}
						{#each group as c}
							<Button variant="minimal" intent="neutral" size="sm" icon={ICONS[c]} aria-label={L[c]} shortcut={keyOf(c)} disabled={!!disabled || !!readonly} onclick={() => format(c)} />
						{/each}
					{/each}
				</Toolbar>
			</div>
			<Textarea
				{...rest}
				{id}
				bind:value
				{rows}
				{autosize}
				{minRows}
				{maxRows}
				{mono}
				{disabled}
				{readonly}
				aria-invalid={invalid || undefined}
				aria-describedby={describedby}
				onkeydown={keydown}
				oninvalid={invalidate}
				oncompositionstart={(e) => { composing = true; oncompositionstart?.(e); }}
				oncompositionend={(e) => { composing = false; oncompositionend?.(e); }}
				{@attach grab}
			/>
		</div>
		{#if tabs}
			<!-- always there for the tab's aria-controls; its content only while it shows -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<div class="out" id="{uid}-preview" role="tabpanel" aria-labelledby="{uid}-tab-preview" tabindex="0" hidden={shown !== 'preview'}>{#if shown === 'preview'}{@render output()}{/if}</div>
		{:else if preview === 'split'}
			<div class="side"><div class="out" role="region" aria-label={named(L.preview)} {@attach scrollFocus(() => ({ role: false }))}>{@render output()}</div></div>
		{/if}
	</div>
	{#if message || hint}<div class="tr-hint" id="{uid}-msg" data-error={!!message}>{message ?? hint}</div>{/if}
</div>

<style>
	.mde { min-width: 0; }
	.views { margin-bottom: var(--tr-space-2); }
	.tools { margin-bottom: var(--tr-space-1); }
	.panes { display: grid; gap: var(--tr-space-3); }
	.panes[data-preview='tabs'] > * { grid-area: 1 / 1; min-width: 0; }
	/* two columns where both get a readable width, otherwise the preview goes under the field */
	.panes[data-preview='split'] { grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); }
	.write { min-width: 0; }
	.write[data-hidden] { visibility: hidden; }
	.out { box-sizing: border-box; min-width: 0; padding: var(--tr-space-2) var(--tr-space-3); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface); color: var(--tr-on-surface); }
	.out:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	/* the field decides the height (it can be resized); a long preview scrolls beside it */
	.side { position: relative; min-width: 0; min-height: 12rem; }
	.side > .out { position: absolute; inset: 0; overflow: auto; }
	.empty { margin: 0; color: var(--tr-on-surface-variant); }
</style>
