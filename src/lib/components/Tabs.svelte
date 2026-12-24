<script module lang="ts">
	export type TabsLabels = {
		/** Accessible name of the tab list. */
		sections: string;
		/** Accessible name of the menu button that holds the tabs that do not fit (`overflow="menu"`). */
		moreTabs: string;
		/** Accessible name of the menu button that lists every tab (`variant="document"`). */
		allTabs: string;
		/** Accessible name of the button that scrolls the tab strip left. */
		scrollLeft: string;
		/** Accessible name of the button that scrolls the tab strip right. */
		scrollRight: string;
		/** Screen-reader text after the label of a tab with unsaved changes. */
		unsavedChanges: string;
		/** Label of a tab with unsaved changes in the menu of all tabs. */
		unsaved: (tab: string) => string;
		/** Accessible name of a tab's context menu. */
		actions: (tab: string) => string;
		/** Context menu item: close this tab. */
		close: string;
		/** Context menu item: close the other tabs. */
		closeOthers: string;
		/** Context menu item: close the tabs to the right. */
		closeRight: string;
		/** Accessible name of a tab's close button. */
		closeTab: (tab: string) => string;
		/** Announcement after a tab was moved; `position` is 1-based. */
		moved: (tab: string, position: number, total: number) => string;
	};
	const DEFAULTS: TabsLabels = {
		sections: 'Sections',
		moreTabs: 'More tabs',
		allTabs: 'All tabs',
		scrollLeft: 'Scroll tabs left',
		scrollRight: 'Scroll tabs right',
		unsavedChanges: ', unsaved changes',
		unsaved: (tab) => `${tab} (unsaved)`,
		actions: (tab) => `${tab} actions`,
		close: 'Close',
		closeOthers: 'Close others',
		closeRight: 'Close to the right',
		closeTab: (tab) => `Close ${tab}`,
		moved: (tab, position, total) => `${tab}, moved to position ${position} of ${total}`
	};
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { scrollBehavior } from '../env.js';
	import GeneratedStyle from './GeneratedStyle.svelte';
	import SsrStyle from './SsrStyle.svelte';
	import { cssvars } from '../cssvars.js';
	import { slideIndicator } from '../slide.js';
	import { tick, type Snippet } from 'svelte';
	import { startDrag } from '../drag.js';
	import Icon from '../icons/Icon.svelte';
	import ContextMenu from './ContextMenu.svelte';
	import MenuButton from './MenuButton.svelte';
	import { rovingTarget } from '../roving.js';
	import { attachTip } from '../tip.js';
	import { fromAction } from 'svelte/attachments';
	import { NARROW_BREAKPOINT } from '../breakpoints.js';
	import type { HTMLAttributes } from 'svelte/elements';
	import type { MenuEntry, IconSource } from '../types.js';

	type Tab = {
		id: string;
		label: string;
		icon?: IconSource;
		disabled?: boolean;
		/** Document variant: shows a close button (and enables Delete / Ctrl+W, middle-click and the context-menu entries). */
		closable?: boolean;
		/** Document variant: unsaved changes (a dot, plus "unsaved changes" in the accessible name). */
		dirty?: boolean;
		/** Document variant: renders the tab as a real link (client routing, open in new tab). */
		href?: string;
	};

	let {
		tabs = $bindable(),
		value = $bindable(),
		panel,
		fill = false,
		controls,
		tabId: tabIdOf,
		label,
		variant = 'line',
		onclose,
		onreorder,
		tabExtra,
		tabExtraLabel,
		iconOnly = false,
		collapseLabelBelow,
		overflow = 'scroll',
		moreLabel,
		maxTabWidth,
		labels,
		onchange,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onchange' | 'onclose' | 'class'> & {
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<div>`. `class` is added to it. */
		class?: string;
		/** Called with the new tab id after the user selects a tab (click, arrow / Home / End keys, the document variant's "All tabs" menu). Not called for programmatic changes to `value`, when the tab is already selected, or when closing a tab moves the selection (that is a result of `onclose`, which you handle). */
		onchange?: (value: string) => void;
		/** In the document variant the list is reordered in place (and `onreorder` fires), so bind it or apply `onreorder` yourself. */
		tabs: Tab[];
		value?: string;
		/**
		 * Rendered for the active tab only (lazy). Omit it (or pass `false`) for a headless strip: only the tabs render, and your app shows the content for `value`
		 * wherever it likes. Use `controls` so each tab's `aria-controls` points at that content.
		 */
		panel?: Snippet<[id: string]> | false;
		/** The panel is a flex child with no padding that fills the height of the parent (give the parent a height). Has no effect without a panel. */
		fill?: boolean;
		/** Headless only: the id of the element you render for a tab, used for its `aria-controls`. Give that element `role="tabpanel"` and `aria-labelledby` the tab's id. */
		controls?: (id: string) => string | undefined;
		/** The DOM id of each tab button, so your own panel (headless mode) can set `aria-labelledby` to it. Default: a generated, unique id. Return an id that is unique on the page. */
		tabId?: (id: string) => string | undefined;
		label?: string;
		variant?: 'line' | 'pill' | 'document';
		/** Document variant: a closable tab was asked to close (button, middle-click, Delete / Ctrl+W, context menu). Remove it from `tabs` in response. */
		onclose?: (id: string) => void;
		/** Document variant: the new order of tab ids after a drag or Ctrl+Shift+Arrow. */
		onreorder?: (ids: string[]) => void;
		/**
		 * Document variant only: decorative content (presence avatars, a status dot, a count badge) rendered between the label and the close button.
		 * It is `aria-hidden` and `inert`, so it is never focusable, never part of the tab's accessible name, and never intercepts clicks or drags;
		 * put interactive content elsewhere. Expose its meaning with `tabExtraLabel`.
		 */
		tabExtra?: Snippet<[tab: Tab]>;
		/** Document variant: text appended to the tab's accessible name (visually hidden), e.g. `3 collaborators`. Empty or undefined adds nothing. */
		tabExtraLabel?: (tab: Tab) => string | undefined;
		/**
		 * Tabs that have an `icon` show only the icon; the label stays as the tab's accessible name (visually hidden) and appears in a tooltip on hover and focus.
		 * Tabs without an icon keep their label.
		 */
		iconOnly?: boolean;
		/** Icon-only below this viewport width in px (`true` = 640), like `iconOnly` but responsive: plain CSS, so server rendering has no layout shift. Needs `icon` on the tab. */
		collapseLabelBelow?: number | true;
		/**
		 * What the line and pill variants do when the tabs do not fit. `scroll` (default): the list scrolls sideways. `menu`: the tabs that do not fit
		 * (the selected tab always stays) move into a "more" menu button after the tab list, measured with a `ResizeObserver`; choosing an entry selects that tab.
		 * The menu button sits outside the `tablist`, so the tab pattern stays valid. The document variant has its own scroll buttons and "All tabs" menu and ignores this.
		 */
		overflow?: 'scroll' | 'menu';
		/** `overflow="menu"`: accessible name of the menu button. */
		/** Accessible name of the overflow menu button (default “More tabs”). Wins over `labels.moreTabs`. */
		moreLabel?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<TabsLabels>;
		/**
		 * The widest a tab may grow, a number (px) or any CSS length. A longer label is cut with an ellipsis and its full text shows in a tooltip (only when it is actually cut);
		 * the accessible name stays the full label. Default: 20rem (line, pill) and 15rem (document). Also settable with the `--tr-tab-max-width` custom property.
		 */
		maxTabWidth?: number | string;
	} = $props();

	const L = useLabels('Tabs', DEFAULTS, () => labels);
	const uid = $props.id();
	const tabId = (id: string) => tabIdOf?.(id) ?? `${uid}-tab-${id}`;
	const panelId = (id: string) => `${uid}-panel-${id}`;
	const ctl = (id: string) => (panel ? panelId(id) : controls?.(id));
	const doc = $derived(variant === 'document');
	const current = $derived(doc ? (tabs.some((t) => t.id === value) ? value : tabs.find((t) => !t.disabled)?.id) : (value ?? tabs.find((t) => !t.disabled)?.id));
	let list = $state<HTMLDivElement>();
	const rootClass = $derived('tabs ' + klass);
	const rootVars = () => ({ '--tr-tab-max-width': maxTabWidth === undefined ? undefined : typeof maxTabWidth === 'number' ? maxTabWidth + 'px' : maxTabWidth });
	const collapse = $derived(collapseLabelBelow ? Math.floor(collapseLabelBelow === true ? NARROW_BREAKPOINT : collapseLabelBelow) : 0);
	const collapseCss = $derived(
		`@media (max-width: ${collapse - 1}px) { .tabs[data-collapse=${uid}][data-collapse=${uid}] > :not(.panel) [role=tab][data-icon] .lbl { position: absolute; top: 0; left: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; } .tabs[data-collapse=${uid}][data-collapse=${uid}] > :not(.panel) [role=tab][data-icon] { gap: 0; padding-inline: 10px; } }`
	);
	// whether the labels are hidden right now (the tooltip stands in for them): always, or below the viewport width
	let narrow = $state(false);
	$effect(() => {
		if (!collapse) { narrow = false; return; }
		const mq = matchMedia(`(max-width: ${collapse - 1}px)`);
		const sync = () => (narrow = mq.matches);
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});
	const labelsHidden = $derived(iconOnly || narrow);
	/**
	 * A tooltip with the tab's name while its label is hidden (`on`), otherwise with the full label, but only while the label is cut by the ellipsis
	 * (checked each time the tooltip would open, so it follows resizes and content changes).
	 */
	function tabTip(node: HTMLElement, p: { on: boolean; id: string; label: string }) {
		let off: (() => void) | undefined;
		const cut = (q: { label: string }) => () => {
			const l = node.querySelector<HTMLElement>('.lbl');
			return l && l.scrollWidth > l.clientWidth ? q.label : '';
		};
		const set = (q: { on: boolean; id: string; label: string }) => { off?.(); off = attachTip(node, q.on ? { id: q.id, keepEscape: true } : { id: q.id, keepEscape: true, text: cut(q) }); };
		set(p);
		return { update: set, destroy: () => off?.() };
	}
	/** A user selection: updates `value` and reports it when it changed. */
	function pick(id: string) {
		const changed = id !== current;
		value = id;
		if (changed) onchange?.(id);
	}

	function onKey(e: KeyboardEvent) {
		const btns = [...list!.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled):not([hidden])')];
		const i = btns.indexOf(document.activeElement as HTMLButtonElement);
		const to = e.key === 'ArrowRight' ? (i + 1) % btns.length : e.key === 'ArrowLeft' ? (i - 1 + btns.length) % btns.length : e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : -1;
		if (to < 0) return;
		e.preventDefault();
		btns[to].focus();
		pick(btns[to].dataset.id!); // automatic activation
	}

	// ───────────── overflow="menu" (line and pill): tabs that do not fit move into a menu button after the tab list
	const menuMode = $derived(overflow === 'menu' && !doc);
	let bar = $state<HTMLDivElement>();
	let more = $state<HTMLDivElement>();
	let moved = $state<Tab[]>([]);
	let hiddenTabs: HTMLElement[] = [];
	function layout() {
		// only runs from the effect below, once the elements are bound
		const bar_ = bar!, more_ = more!, list_ = list!;
		for (const el of hiddenTabs) el.hidden = false;
		hiddenTabs = [];
		const els = [...list_.querySelectorAll<HTMLElement>('[role="tab"]')];
		const gap = parseFloat(getComputedStyle(list_).columnGap);
		const w = els.map((el) => el.getBoundingClientRect().width);
		const room = bar_.clientWidth + 0.5;
		const total = w.reduce((n, x) => n + x, 0) + gap * Math.max(0, els.length - 1);
		let out: Tab[] = [];
		if (total > room) {
			more_.hidden = false; // measure the button the menu needs
			const cur = els.findIndex((el) => el.dataset.id === current);
			let used = more_.getBoundingClientRect().width + gap + (cur >= 0 ? w[cur] + gap : 0); // the selected tab always stays
			let cut = false;
			els.forEach((el, i) => {
				if (i === cur) return;
				if (!cut && used + w[i] + gap <= room) used += w[i] + gap;
				else { cut = true; el.hidden = true; hiddenTabs.push(el); }
			});
			out = hiddenTabs.map((el) => tabs.find((t) => t.id === el.dataset.id)!);
		}
		more_.hidden = !out.length;
		moved = out;
	}
	$effect(() => {
		if (!menuMode || !bar) return;
		void tabs.map((t) => t.label + (t.icon ? '+' : '') + (t.disabled ? '-' : '')).join();
		void current;
		void labelsHidden;
		layout();
		const ro = new ResizeObserver(layout);
		ro.observe(bar);
		return () => {
			ro.disconnect();
			for (const el of hiddenTabs) el.hidden = false;
			hiddenTabs = [];
			moved = [];
		};
	});
	const moreItems = $derived<MenuEntry[]>(
		moved.map((t) => ({ label: t.label, icon: t.icon, disabled: t.disabled, onselect: () => { pick(t.id); tick().then(() => tabEl(t.id)?.focus()); } }))
	);

	// ───────────── document variant
	let announcement = $state('');
	let overflowing = $state(false);
	let canLeft = $state(false);
	let canRight = $state(false);
	let drag = $state<{ id: string; ins: number } | null>(null);

	const tabEl = (id: string) => list?.querySelector<HTMLElement>(`[role="tab"][data-id="${CSS.escape(id)}"]`);

	function measure() {
		if (!list) return;
		overflowing = list.scrollWidth > list.clientWidth + 1;
		canLeft = list.scrollLeft > 0;
		canRight = list.scrollLeft + list.clientWidth < list.scrollWidth - 1;
	}
	$effect(() => {
		if (!doc || !list) return;
		void tabs.map((t) => t.label + (t.dirty ? '*' : '') + (t.closable ? 'x' : '')).join();
		measure();
		const ro = new ResizeObserver(measure);
		ro.observe(list);
		return () => ro.disconnect();
	});
	// keep the active tab in view
	$effect(() => {
		if (!doc || !current) return;
		const id = current;
		tick().then(() => tabEl(id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
	});
	const scrollBy = (dir: 1 | -1) => list?.scrollBy({ left: dir * Math.max(120, list.clientWidth * 0.6), behavior: scrollBehavior() });

	function close(id: string) {
		const i = tabs.findIndex((t) => t.id === id);
		if (i < 0 || !tabs[i].closable) return;
		const focused = tabEl(id)?.matches(':focus');
		const neighbour = (tabs[i + 1] ?? tabs[i - 1])?.id;
		onclose?.(id);
		if (focused && neighbour) tick().then(() => !tabs.some((t) => t.id === id) && tabEl(neighbour)?.focus());
	}
	const closeAll = (ids: string[]) => ids.forEach(close);

	function move(id: string, to: number) {
		const from = tabs.findIndex((t) => t.id === id);
		to = Math.max(0, Math.min(tabs.length - 1, to));
		if (from < 0 || from === to) return;
		const refocus = tabEl(id)?.matches(':focus');
		const next = [...tabs];
		next.splice(to, 0, ...next.splice(from, 1));
		tabs = next;
		announcement = L.moved(next[to].label, to + 1, next.length);
		onreorder?.(next.map((t) => t.id));
		if (refocus) tick().then(() => tabEl(id)?.focus());
	}

	function onDocKey(e: KeyboardEvent) {
		const el = (e.target as HTMLElement).closest<HTMLElement>('[role="tab"]');
		if (!el) return;
		const id = el.dataset.id!;
		const mod = e.ctrlKey || e.metaKey;
		const i = tabs.findIndex((t) => t.id === id);
		if (mod && e.shiftKey && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
			e.preventDefault();
			move(id, e.key === 'ArrowLeft' ? i - 1 : e.key === 'ArrowRight' ? i + 1 : e.key === 'Home' ? 0 : tabs.length - 1);
		} else if (e.key === 'Delete' || (mod && !e.shiftKey && e.key.toLowerCase() === 'w')) {
			if (!tabs[i]?.closable) return;
			e.preventDefault();
			close(id);
		} else {
			const to = rovingTarget(e, list!, { selector: '[role="tab"]' });
			if (!to) return;
			e.preventDefault();
			to.focus();
			if (to.tagName !== 'A') pick(to.dataset.id!); // link tabs navigate on Enter instead
		}
	}

	function onPointerDown(e: PointerEvent, id: string) {
		if ((e.target as HTMLElement).closest('.close')) return;
		stop = startDrag(e, { threshold: 5, cursor: 'grabbing', move: (ev) => onPointerMove(ev, id), end: endPointer });
	}
	let stop: (() => void) | undefined;
	$effect(() => () => stop?.());
	function onPointerMove(e: PointerEvent, id: string) {
		const mids = [...list!.querySelectorAll<HTMLElement>('.tab')].map((n) => { const r = n.getBoundingClientRect(); return r.left + r.width / 2; });
		drag = { id, ins: mids.filter((m) => m < e.clientX).length };
	}
	function endPointer(_: PointerEvent, cancelled: boolean) {
		stop = undefined;
		if (!cancelled && drag) {
			const from = tabs.findIndex((t) => t.id === drag!.id);
			move(drag.id, from < drag.ins ? drag.ins - 1 : drag.ins);
		}
		drag = null;
	}

	const menuFor = (id: string): MenuEntry[] => {
		const i = tabs.findIndex((t) => t.id === id);
		const closable = (xs: Tab[]) => xs.filter((t) => t.closable).map((t) => t.id);
		const others = closable(tabs.filter((t) => t.id !== id));
		const right = closable(tabs.slice(i + 1));
		return [
			{ label: L.close, disabled: !tabs[i]?.closable, onselect: () => close(id) },
			{ label: L.closeOthers, disabled: !others.length, onselect: () => closeAll(others) },
			{ label: L.closeRight, disabled: !right.length, onselect: () => closeAll(right) }
		];
	};
	const allTabs = $derived<MenuEntry[]>(
		tabs.map((t) => ({ label: t.dirty ? L.unsaved(t.label) : t.label, icon: t.icon, disabled: t.disabled, href: t.href, onselect: t.href ? undefined : () => { pick(t.id); tick().then(() => tabEl(t.id)?.focus()); } }))
	);
</script>

<SsrStyle {uid} rules={{ '': rootVars() }} />
<svelte:head>
	{#if collapse}
		<GeneratedStyle css={collapseCss} />
	{/if}
</svelte:head>

{#snippet tabBody(t: Tab)}
	{#if t.icon}<Icon name={t.icon} />{/if}<span class={['lbl', iconOnly && t.icon && 'tr-visually-hidden']}>{t.label}</span>{#if t.dirty}<span class="dot" aria-hidden="true"></span><span class="tr-visually-hidden">{L.unsavedChanges}</span>{/if}
	{#if doc && tabExtra}<span class="extra" aria-hidden="true" inert>{@render tabExtra(t)}</span>{/if}
	{const extra = $derived(tabExtraLabel?.(t))}{#if extra}<span class="tr-visually-hidden">{`, ${extra}`}</span>{/if}
{/snippet}

{#snippet panelView()}
	{#if current && panel}
		<div class="panel" role="tabpanel" id={panelId(current)} aria-labelledby={tabId(current)} tabindex="0">
			{@render panel(current)}
		</div>
	{/if}
{/snippet}

{#if doc}
	<div {...rest} data-sv={uid} {@attach cssvars(rootVars)} class={rootClass} data-variant="document" data-fill={fill && !!panel} data-collapse={collapse ? uid : undefined} data-icon-only={iconOnly}>
		<div class="strip">
			{#if overflowing}
				<button type="button" class="scroll" aria-label={L.scrollLeft} tabindex="-1" disabled={!canLeft} onclick={() => scrollBy(-1)}><Icon name="chevron-left" /></button>
			{/if}
			<!-- svelte-ignore a11y_interactive_supports_focus -->
			<div
				class="list" role="tablist" aria-label={label ?? L.sections} bind:this={list} onkeydown={onDocKey} onscroll={measure}
			>
				{#each tabs as t, i (t.id)}
					<ContextMenu items={menuFor(t.id)} label={L.actions(t.label)}>
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div
							class="tab" role="presentation" data-id={t.id} data-active={t.id === current} data-dragging={drag?.id === t.id}
							data-drop={drag && drag.ins === i ? 'before' : drag && drag.ins === tabs.length && i === tabs.length - 1 ? 'after' : undefined}
							onpointerdown={(e) => onPointerDown(e, t.id)}
							onmousedown={(e) => { if (e.button === 1) e.preventDefault(); }}
							onauxclick={(e) => { if (e.button === 1 && t.closable) { e.preventDefault(); close(t.id); } }}
						>
							<svelte:element
								this={t.href && !t.disabled ? 'a' : 'button'} class="main" role="tab" id={tabId(t.id)} data-id={t.id}
								type={t.href && !t.disabled ? undefined : 'button'} href={t.href && !t.disabled ? t.href : undefined} disabled={t.disabled || undefined}
								aria-selected={t.id === current} aria-controls={ctl(t.id)} tabindex={t.id === current ? 0 : -1} data-icon={t.icon ? '' : undefined}
								{@attach fromAction(tabTip, () => ({ on: labelsHidden && !!t.icon, id: `${uid}-tip-${t.id}`, label: t.label }))}
								onclick={(e: MouseEvent) => { if (!(e.ctrlKey || e.metaKey || e.shiftKey)) pick(t.id); }}
							>{@render tabBody(t)}</svelte:element>
							{#if t.closable}
								<button type="button" class="close" tabindex="-1" aria-label={L.closeTab(t.label)} onclick={() => close(t.id)}><Icon name="cross" /></button>
							{/if}
						</div>
					</ContextMenu>
				{/each}
			</div>
			{#if overflowing}
				<button type="button" class="scroll" aria-label={L.scrollRight} tabindex="-1" disabled={!canRight} onclick={() => scrollBy(1)}><Icon name="chevron-right" /></button>
				<MenuButton label={L.allTabs} icon="chevron-down" iconOnly variant="minimal" size="sm" align="end" items={allTabs} />
			{/if}
		</div>
		<div class="tr-visually-hidden" role="status" aria-live="polite">{announcement}</div>
		{@render panelView()}
	</div>
{:else}
	<div {...rest} data-sv={uid} {@attach cssvars(rootVars)} class={rootClass} data-variant={variant} data-fill={fill && !!panel} data-collapse={collapse ? uid : undefined} data-icon-only={iconOnly}>
		{#snippet tabList()}
			<!-- svelte-ignore a11y_interactive_supports_focus -->
			<div class="list" role="tablist" aria-label={label ?? L.sections} bind:this={list} onkeydown={onKey} {@attach slideIndicator('[role="tab"][aria-selected="true"]', () => [current, tabs.length], () => variant === 'line')}>
				{#each tabs as t (t.id)}
					<button
						type="button" role="tab" id={tabId(t.id)} data-id={t.id} disabled={t.disabled} data-icon={t.icon ? '' : undefined}
						aria-selected={t.id === current} aria-controls={ctl(t.id)} tabindex={t.id === current ? 0 : -1}
						{@attach fromAction(tabTip, () => ({ on: labelsHidden && !!t.icon, id: `${uid}-tip-${t.id}`, label: t.label }))}
						onclick={() => pick(t.id)}
					>
						{#if t.icon}<Icon name={t.icon} />{/if}<span class={['lbl', iconOnly && t.icon && 'tr-visually-hidden']}>{t.label}</span>
					</button>
				{/each}
			</div>
		{/snippet}
		{#if menuMode}
			<div class="bar" bind:this={bar}>
				{@render tabList()}
				<div class="more" bind:this={more} hidden><MenuButton label={moreLabel ?? L.moreTabs} iconOnly variant="minimal" size="sm" align="end" items={moreItems} /></div>
			</div>
		{:else}
			{@render tabList()}
		{/if}
		{@render panelView()}
	</div>
{/if}

<style>
	/* the rule is an inset shadow over a 1px bottom padding, so the selected underline (bottom: -1px) ends on the padding edge instead of overflowing the scroller */
	.list { position: relative; display: flex; gap: 2px; width: var(--tr-tabs-track-width, auto); max-width: 100%; box-sizing: border-box; padding: var(--tr-tabs-track-padding, 0 0 1px); border-radius: var(--tr-tabs-track-radius, 0); background: var(--tr-tabs-track-bg, none); box-shadow: var(--tr-tabs-track-shadow, inset 0 -1px 0 var(--tr-tabs-rule-color, var(--tr-outline-variant))); overflow-x: auto; }
	[role='tab'] {
		position: relative; display: inline-flex; align-items: center; gap: 6px; height: var(--tr-tab-h); padding: 0 14px; border: 0; background: none;
		color: var(--tr-on-surface-variant); font: 600 var(--tr-text-md) var(--tr-font-sans); white-space: nowrap; cursor: pointer; text-decoration: none;
		max-width: min(var(--tr-tab-max-width, 20rem), 100%);
		border-radius: var(--tr-radius-tab, var(--tr-radius-sm) var(--tr-radius-sm) 0 0); transition: background-color var(--tr-dur) var(--tr-ease), color var(--tr-dur) var(--tr-ease);
	}
	/* a long label is cut with an ellipsis; icons stay whole */
	.lbl { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
	[role='tab'] > :not(.lbl) { flex: none; }
	[role='tab']:hover:not(:disabled) { background: var(--tr-tab-hover-bg, var(--tr-surface-container-high)); color: var(--tr-on-surface); }
	[role='tab']:disabled { opacity: 0.45; cursor: not-allowed; }
	[role='tab']:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--tr-primary); }
	[role='tab'][aria-selected='true'] { color: var(--tr-tab-selected-color, var(--tr-primary-text, var(--tr-primary))); }
	/* the selected fill and shadow: on the tab until the line variant's indicator is measured, then on the indicator, which slides between tabs (--tr-indicator-slide) */
	:where(.list:not(:global([data-slid]))) [role='tab'][aria-selected='true'] { background: var(--tr-tab-selected-bg, none); }
	:where(.list:not(:global([data-slid]))) [role='tab'][aria-selected='true']:not(:focus-visible) { box-shadow: var(--tr-tab-selected-shadow, none); }
	.list::before { content: none; position: absolute; left: var(--slide-x); top: var(--slide-y); width: var(--slide-w); height: var(--slide-h); border-radius: var(--tr-radius-tab, var(--tr-radius-sm) var(--tr-radius-sm) 0 0); background: var(--tr-tab-selected-bg, none); box-shadow: var(--tr-tab-selected-shadow, none); pointer-events: none; }
	.list:global([data-slid])::before { content: ''; transition-property: left, top, width, height; transition-duration: calc(var(--tr-dur-move) * var(--tr-indicator-slide, 0)); transition-timing-function: var(--tr-ease-spring, var(--tr-ease)); }
	.list:has(> [aria-selected='true']:focus-visible)::before { box-shadow: none; }
	[role='tab'][aria-selected='true']::after { content: ''; position: absolute; left: 8px; right: 8px; bottom: -1px; height: var(--tr-tab-indicator-height, 3px); border-radius: 3px 3px 0 0; background: var(--tr-tab-indicator-color, var(--tr-primary)); }
	.bar { display: flex; align-items: stretch; box-shadow: inset 0 -1px 0 var(--tr-tabs-rule-color, var(--tr-outline-variant)); }
	.bar .list { flex: 1; min-width: 0; box-shadow: none; overflow: hidden; }
	.bar > .more { flex: none; align-self: center; margin-bottom: 1px; }
	.bar > .more[hidden], [role='tab'][hidden] { display: none; }
	/* the rules of a variant or an option stop at this Tabs' own tabs (child combinators, `> :not(.panel)`): a Tabs in the panel shares the svelte hash and must keep its own look */
	[data-variant='pill'] > .bar { box-shadow: none; }
	[data-variant='pill'] > .bar > .more { margin-bottom: 0; }
	.tabs[data-icon-only='true'] > :not(.panel) [role='tab'][data-icon] { padding-inline: 10px; gap: 0; }
	.panel { padding: 16px 4px; outline: none; }
	.tabs[data-fill='true'] { display: flex; flex-direction: column; height: 100%; min-height: 0; }
	.tabs[data-fill='true'] > :not(.panel) { flex: none; }
	.tabs[data-fill='true'] > .panel { flex: 1; min-height: 0; padding: 0; overflow: auto; }
	.panel:focus-visible { box-shadow: var(--tr-focus-ring); border-radius: var(--tr-radius-sm); }
	[data-variant='pill'] > .list, [data-variant='pill'] > .bar > .list { padding-bottom: 0; box-shadow: none; gap: 4px; }
	[data-variant='pill'] > :not(.panel) [role='tab'] { height: var(--tr-control-h); border-radius: var(--tr-radius-pill); }
	[data-variant='pill'] > :not(.panel) [role='tab'][aria-selected='true'] { background: var(--tr-primary-container); color: var(--tr-on-primary-container); }
	[data-variant='pill'] > :not(.panel) [role='tab'][aria-selected='true']::after { display: none; }

	/* document variant */
	.strip { display: flex; align-items: stretch; gap: 2px; border-bottom: 1px solid var(--tr-outline-variant); }
	[data-variant='document'] > .strip > .list { flex: 1; width: auto; min-width: 0; padding: 0; border-radius: 0; background: none; box-shadow: none; gap: 0; scrollbar-width: none; user-select: none; }
	[data-variant='document'] > .strip > .list::-webkit-scrollbar { display: none; }
	.tab { position: relative; display: inline-flex; flex: none; max-width: min(var(--tr-tab-max-width, 15rem), 100%); align-items: center; border: 1px solid transparent; border-bottom: 0; border-radius: var(--tr-radius-sm) var(--tr-radius-sm) 0 0; margin-bottom: -1px; }
	.tab:hover { background: var(--tr-surface-container-high); }
	.tab[data-active='true'] { background: var(--tr-surface); border-color: var(--tr-outline-variant); }
	.tab[data-active='true']::before { content: ''; position: absolute; left: -1px; right: -1px; top: -1px; height: 2px; border-radius: 2px 2px 0 0; background: var(--tr-tab-indicator-color, var(--tr-primary)); }
	.tab[data-dragging='true'] { opacity: 0.55; }
	.tab[data-drop='before'] { box-shadow: inset 2px 0 0 var(--tr-primary); }
	.tab[data-drop='after'] { box-shadow: inset -2px 0 0 var(--tr-primary); }
	[data-variant='document'] > .strip .main { height: calc(var(--tr-tab-h) - 2px); padding: 0 8px 0 12px; border-radius: 0; background: none; max-width: none; min-width: 0; }
	[data-variant='document'] > .strip .tab:not(:has(.close)) .main { padding-right: 12px; }
	[data-variant='document'] > .strip .main:hover:not(:disabled) { background: none; }
	[data-variant='document'] > .strip .main[aria-selected='true']::after { display: none; }
	/* #367 the selected document tab is the sheet (.tab's --tr-surface): a theme's line/pill selected label, fill and shadow (and its track) are not for it */
	[data-variant='document'] > .strip .main[aria-selected='true'] { color: var(--tr-tab-document-selected-color, var(--tr-primary-text, var(--tr-primary))); background: none; }
	[data-variant='document'] > .strip .main[aria-selected='true']:not(:focus-visible) { box-shadow: none; }
	.extra { display: inline-flex; align-items: center; gap: 4px; flex: none; }
	.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--tr-warning); flex: none; }
	.close, .scroll {
		display: inline-flex; align-items: center; justify-content: center; flex: none; width: 20px; height: 20px; padding: 0; border: 0; border-radius: var(--tr-radius-sm);
		background: none; color: var(--tr-on-surface-variant); cursor: pointer; font-size: 12px;
	}
	.close { margin-right: 6px; opacity: 0; }
	.tab:hover .close, .tab[data-active='true'] .close, .close:focus-visible { opacity: 1; }
	@media (hover: none) { .close { opacity: 1; } }
	.close:hover, .scroll:hover:not(:disabled) { background: var(--tr-surface-container-highest); color: var(--tr-on-surface); }
	.close:focus-visible, .scroll:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.scroll { width: 28px; height: auto; align-self: center; min-height: 28px; }
	.scroll:disabled { opacity: 0.35; cursor: default; }
</style>
