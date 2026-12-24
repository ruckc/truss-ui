<script lang="ts">
	import { setContext, type Snippet } from 'svelte';
	import { roving } from '../roving.js';
	import MenuButton from './MenuButton.svelte';
	import type { MenuEntry } from '../types.js';

	let {
		label,
		orientation = 'horizontal',
		overflow = 'wrap',
		moreLabel = 'More',
		children
	}: {
		/** Accessible name (required: a page can hold several toolbars). */
		label: string;
		orientation?: 'horizontal' | 'vertical';
		/**
		 * What a horizontal toolbar does when its items do not fit.
		 * - `wrap` (default): the items wrap onto more rows.
		 * - `scroll`: one row that scrolls sideways; arrow-key focus scrolls the focused item into view.
		 * - `menu`: items that do not fit move, in order, into a trailing "more" menu button (priority-plus), measured with a `ResizeObserver`.
		 *   Every direct child is one item. A child with a `data-menu-label="Cut"` attribute, or a plain button or link (`<Button>`, `<a href>`)
		 *   with an `aria-label` or text, can move into the menu under that name; choosing the entry clicks the original control, so its
		 *   `onclick` runs as usual and `aria-pressed` shows as a checked entry. A separator becomes a divider. Any other child (an input,
		 *   a select, a segmented control) or one with `data-menu-pin` always stays in the bar.
		 *
		 * Vertical toolbars always wrap (they do not overflow sideways).
		 */
		overflow?: 'wrap' | 'scroll' | 'menu';
		/** `overflow="menu"`: accessible name of the menu button. */
		moreLabel?: string;
		children: Snippet;
	} = $props();

	setContext('tr-toolbar', () => orientation);

	const mode = $derived(orientation === 'vertical' ? 'wrap' : overflow);
	let root = $state<HTMLDivElement>();
	let more = $state<HTMLDivElement>();
	let entries = $state<MenuEntry[]>([]);

	const CLICKABLE = 'button, a[href], [role="button"]';
	const targetOf = (el: HTMLElement) => (el.matches(CLICKABLE) ? el : el.querySelector<HTMLElement>(CLICKABLE));
	const nameOf = (el: HTMLElement) => el.dataset.menuLabel ?? (el.matches(CLICKABLE) ? el.getAttribute('aria-label') || el.textContent?.trim() : undefined) ?? '';
	const isSeparator = (el: HTMLElement) => el.matches('[role="separator"]');
	const movable = (el: HTMLElement) => !('menuPin' in el.dataset) && (isSeparator(el) || (!!nameOf(el) && !!targetOf(el)));

	// elements this component hid, so a child the app hid itself is left alone
	let ours: HTMLElement[] = [];

	function layout() {
		// only runs from the effect below, once both elements are bound
		const bar = root!, menu = more!;
		for (const el of ours) el.hidden = false;
		ours = [];
		const kids = [...bar.children].filter((c): c is HTMLElement => c !== menu && !(c as HTMLElement).hidden) as HTMLElement[];
		const gap = parseFloat(getComputedStyle(bar).columnGap);
		// outer width: a separator carries side margins
		const width = (el: HTMLElement) => { const c = getComputedStyle(el); return el.getBoundingClientRect().width + parseFloat(c.marginLeft) + parseFloat(c.marginRight); };
		const room = bar.clientWidth + 0.5;
		const total = kids.reduce((n, el) => n + width(el), 0) + gap * Math.max(0, kids.length - 1);
		const next: MenuEntry[] = [];
		if (total > room) {
			menu.hidden = false; // measure the button the menu needs
			let used = width(menu) + gap + kids.filter((el) => !movable(el)).reduce((n, el) => n + width(el) + gap, 0);
			let cut = false;
			const moved: HTMLElement[] = [];
			for (const el of kids) {
				if (!movable(el)) continue;
				if (!cut && used + width(el) + gap <= room) used += width(el) + gap;
				else { cut = true; moved.push(el); }
			}
			// a separator left dangling at the end of the bar goes too
			const last = kids.filter((el) => !moved.includes(el)).at(-1);
			if (last && moved.length && isSeparator(last)) moved.unshift(last);
			for (const el of moved) { el.hidden = true; ours.push(el); }
			for (const el of moved.sort((a, b) => kids.indexOf(a) - kids.indexOf(b))) {
				if (isSeparator(el)) { if (next.length) next.push({ divider: true }); continue; }
				const btn = targetOf(el)!;
				const pressed = btn.getAttribute('aria-pressed');
				next.push({ label: nameOf(el), disabled: (btn as HTMLButtonElement).disabled || btn.getAttribute('aria-disabled') === 'true', checked: pressed == null ? undefined : pressed === 'true', onselect: () => btn.click() });
			}
			while (next.length && 'divider' in next[next.length - 1]) next.pop();
		}
		menu.hidden = !next.length;
		entries = next;
	}

	$effect(() => {
		if (mode !== 'menu') return;
		layout();
		const ro = new ResizeObserver(layout);
		ro.observe(root!);
		// items added, removed, relabelled or (dis)abled: measure again (our own hiding changes none of these)
		const mo = new MutationObserver((rs) => { if (rs.some((r) => !more?.contains(r.target))) layout(); });
		mo.observe(root!, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'aria-disabled', 'aria-pressed', 'aria-label', 'data-menu-label', 'data-menu-pin'] });
		return () => {
			ro.disconnect();
			mo.disconnect();
			for (const el of ours) el.hidden = false;
			ours = [];
			entries = [];
		};
	});
</script>

<!-- One tab stop for the whole bar; arrow keys move between its controls (roving tabindex). -->
<div bind:this={root} class="tb" role="toolbar" aria-label={label} aria-orientation={orientation} data-orientation={orientation} data-overflow={mode} {@attach roving(() => ({ orientation }))}>
	{@render children()}
	{#if mode === 'menu'}
		<div class="more" bind:this={more} hidden><MenuButton label={moreLabel} tabindex={-1} iconOnly variant="minimal" align="end" items={entries} /></div>
	{/if}
</div>

<style>
	.tb { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
	.tb[data-orientation='vertical'] { display: inline-flex; flex-direction: column; flex-wrap: nowrap; align-items: stretch; }
	.tb[data-overflow='scroll'], .tb[data-overflow='menu'] { flex-wrap: nowrap; min-width: 0; }
	.tb[data-overflow='scroll'] { overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: thin; }
	.tb[data-overflow='scroll'] > :global(*), .tb[data-overflow='menu'] > :global(*) { flex: none; }
	/* !important is required: a child's own display (a button's inline-flex) would otherwise beat the user-agent [hidden] rule */
	.tb > :global([hidden]) { display: none !important; }
</style>
