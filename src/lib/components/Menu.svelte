<script module lang="ts">
	export type MenuLabels = {
		/** Screen-reader hint added to the name of a link item that opens in a new tab (`target: '_blank'` or a named target). Keep the leading space out: it is added for you. */
		newTab: string;
	};
	const DEFAULTS: MenuLabels = { newTab: '(opens in new tab)' };
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import { useLabels } from '../labels.js';
	import { scrollIntoViewIfPossible } from '../env.js';
	import { MENU_MARGIN, naturalHeight, viewBottom, viewTop, onViewportResize, typeahead as typeaheadMs, menuAim, inTriangle } from '../menu-fit.js';
	import Icon from '../icons/Icon.svelte';
	import MenuItemBody, { itemAria } from './MenuItemBody.svelte';
	import Menu from './Menu.svelte';
	import Tooltip from './Tooltip.svelte';
	import Avatar from './Avatar.svelte';
	import type { MenuEntry, MenuHeader, MenuItem, MenuItemAction } from '../types.js';

	let {
		items,
		label = 'Menu',
		autofocus = false,
		onclose,
		onback,
		owner,
		labels
	}: {
		items: MenuEntry[];
		label?: string;
		/** Focus the first item on mount (set when opened from a trigger). */
		autofocus?: boolean;
		/** Called after an item is chosen, so the owner can close the surface. */
		onclose?: () => void;
		/** Submenus: called on ArrowLeft to return focus to the parent. */
		onback?: () => void;
		/** `id` of the element that owns this menu (written to `data-tr-owner`); inside a Popover the Popover's owner applies. */
		owner?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<MenuLabels>;
	} = $props();
	const L = useLabels('Menu', DEFAULTS, () => labels);

	const uid = $props.id();
	let root: HTMLUListElement;
	let openSub = $state<number | null>(null);

	// a tooltip wraps its item in a host <span>
	const buttons = () => (root ? [...root.querySelectorAll<HTMLElement>(':scope > li > :is(button:not(:disabled):not(.act), a[href]), :scope > li > span > :is(button:not(:disabled):not(.act), a[href])')] : []);
	$effect(() => { if (autofocus) tick().then(() => buttons()[0]?.focus()); });

	/** The row's secondary action (see `MenuItemAction`): not on a disabled item or a submenu. */
	const actionOf = (it: MenuItem) => (it.disabled || it.items ? undefined : it.action);
	const actEl = (idx: number) => root?.querySelector<HTMLButtonElement>(`:scope > li > [data-act="${idx}"]`);
	async function runAction(a: MenuItemAction, idx: number) {
		const pos = Math.max(0, buttons().findIndex((b) => b.dataset.i === String(idx)));
		const name = actEl(idx)?.getAttribute('aria-label');
		a.onselect();
		if (a.keepOpen === false) return onclose?.();
		await tick();
		// the row left `items` (archived): focus fell to <body>, or stayed on the action of whichever row now sits in its place (an unkeyed list reuses the element), so move it to that row
		const at = document.activeElement as HTMLElement | null;
		if (root?.contains(at) && (at!.dataset.act === undefined || at!.getAttribute('aria-label') === name)) return;
		const rest = buttons();
		if (rest.length) rest[Math.min(pos, rest.length - 1)].focus(); else onclose?.();
	}

	const isHeader = (e: MenuEntry): e is MenuHeader => 'type' in e;
	const isItem = (e: MenuEntry): e is MenuItem => 'label' in e && !('type' in e);

	async function openSubmenu(i: number) {
		openSub = i;
		await tick();
		root?.querySelector<HTMLButtonElement>(`:scope > li:nth-child(${i + 1}) .sub [role^='menuitem']:not(:disabled)`)?.focus();
	}
	/** Focuses a menu item and scrolls it into view within a menu that scrolls (#455), without the browser's own focus scrolling. */
	const focusItem = (el: HTMLElement | null | undefined) => {
		el?.focus({ preventScroll: true });
		scrollIntoViewIfPossible(el, { block: 'nearest' });
	};
	/**
	 * A submenu is `position: fixed` beside its item, so that a parent menu that scrolls (#455) does not clip it. It opens to the right of its item,
	 * top-aligned; one that would leave the viewport opens on the other side when there is room there (and grows upward from its item's bottom), else it
	 * is shifted inside the viewport (a phone: it then overlaps its parent rather than leaving the screen). A side that would cover an ancestor menu
	 * (a third level flipping back over the first) gives way to one that covers none, or else to whichever covers the least (#463). One taller than
	 * the viewport less a margin at each end fills that height and scrolls. Placed as it opens, and again when the viewport is resized. The position is set through the CSSOM
	 * (`style.setProperty`, allowed by a CSP without `'unsafe-inline'`), as `cssvars` does.
	 */
	const M = 4;
	/**
	 * Closes the open submenu when what it sits beside moves (the parent menu or the page scrolled), as native menus do. Focus inside it returns to
	 * its item first, so it is not dropped to <body> (where Escape and the arrows would no longer reach the menu).
	 */
	function closeSub() {
		const sub = root?.querySelector<HTMLElement>(':scope > li > .sub');
		if (sub?.contains(document.activeElement)) sub.parentElement!.querySelector<HTMLElement>(':scope > button, :scope > span > button')!.focus({ preventScroll: true });
		openSub = null;
	}
	/**
	 * A mouse hovering a row opens its submenu, or closes the open one (focus inside it first returning to its item, as in `closeSub`). Touch and pen
	 * do not: their pointerenter comes with the tap, which would open the submenu under the finger and then choose from it in the same tap; the
	 * tap's click on the row opens it instead.
	 *
	 * It runs on pointerenter and on every mouse pointermove over a row, so a row that came under a still pointer (the menu was wheel-scrolled, which
	 * closes the open submenu) opens at the next move within it (#463).
	 *
	 * Aim (#463): a mouse moving from the open submenu's row towards that submenu crosses other rows on the way. While its last step points into the
	 * triangle between its previous position and the submenu's near edge, those rows wait: the change is applied `menuAim.idle` ms after the pointer
	 * stops (if it still rests on that row), or at the first move once `menuAim.grace` ms have passed since the wait began. Reaching the submenu (or
	 * returning to its row) cancels the wait.
	 */
	let last: { x: number; y: number } | null = null, aimSince = 0, aimTimer: ReturnType<typeof setTimeout> | undefined, pending: { next: number | null; li: HTMLElement } | null = null;
	const cancelAim = () => { clearTimeout(aimTimer); aimSince = 0; pending = null; };
	$effect(() => cancelAim);
	function aiming(x: number, y: number): boolean {
		const sub = openSub === null || !last ? null : root?.querySelector<HTMLElement>(':scope > li > .sub');
		if (!sub || !last) return false;
		const s = sub.getBoundingClientRect();
		const edge = s.left >= last.x ? s.left : s.right <= last.x ? s.right : null;
		return edge !== null && inTriangle({ x, y }, last, { x: edge, y: s.top }, { x: edge, y: s.bottom });
	}
	function apply(next: number | null) {
		cancelAim();
		if (next !== openSub) closeSub();
		openSub = next;
	}
	function hoverRow(e: PointerEvent, it: MenuItem, i: number) {
		if (e.pointerType !== 'mouse') return;
		const next = it.items && !it.disabled ? i : null;
		if (next === openSub) return cancelAim();
		if (aiming(e.clientX, e.clientY) && (!aimSince || e.timeStamp - aimSince < menuAim.grace)) {
			aimSince ||= e.timeStamp;
			pending = { next, li: e.currentTarget as HTMLElement };
			clearTimeout(aimTimer);
			aimTimer = setTimeout(() => { const p = pending; if (p?.li.matches(':hover')) apply(p.next); else cancelAim(); }, Math.max(0, Math.min(menuAim.idle, menuAim.grace - (e.timeStamp - aimSince))));
			return;
		}
		apply(next);
	}
	/** The mouse's previous position over this menu (aim above); a row's own handler runs first, so it still sees the one before. */
	const track = (e: PointerEvent) => { if (e.pointerType === 'mouse') last = { x: e.clientX, y: e.clientY }; };
	const fitSub = (node: HTMLElement) => {
		// every placement is measured from a neutral state: the node's own position is cleared first (CSS puts it at 0,0), and its flips and limit live on
		// the node itself (none is shared state, which once let one submenu measure with the previous one's flip applied and open off screen); the
		// vertical side comes from the row's rect and the submenu's own size only
		const set = (k: string, v: string | undefined) => (v == null ? node.style.removeProperty(k) : node.style.setProperty(k, v));
		const mark = (k: string, on: boolean) => (on ? node.setAttribute(k, 'true') : node.removeAttribute(k));
		const place = () => {
			set('left', undefined);
			set('top', undefined);
			// sideways it sits 2px inside the parent menu's edge (the item's edge plus the menu's padding, and past the scrollbar gutter of a parent that scrolls)
			const r = node.getBoundingClientRect(), li = node.parentElement!.getBoundingClientRect(), pm = root.getBoundingClientRect();
			// the visible viewport: below what iOS pans out of view, above the keyboard
			const w = r.width, h = naturalHeight(node), vt = viewTop(), vh = viewBottom(), room = vh - vt - 2 * MENU_MARGIN, tall = h > room;
			// a submenu of a submenu keeps its parent's direction while there is room that way (opening back over the first menu would cover its rows)
			const rightFits = pm.right - 2 + w <= innerWidth - M, leftFits = pm.left + 2 - w >= M;
			const prefer = root.parentElement!.hasAttribute('data-flip-x') ? leftFits || !rightFits : !rightFits && leftFits;
			const y = !tall && li.top - 5 + h > vh - M && li.bottom + 5 - h >= vt + M;
			const top = tall ? vt + MENU_MARGIN : Math.max(vt + M, Math.min(y ? li.bottom + 5 - h : li.top - 5, vh - M - h));
			// flipped sides are mirrored, then whatever still overhangs is shifted back (the left edge wins when it is wider than the viewport)
			const sideLeft = (flip: boolean) => Math.max(M, Math.min(flip ? pm.left + 2 - w : pm.right - 2, innerWidth - M - w));
			// #463: how much of the ancestor menus (this menu and every menu it is nested in) a submenu at `l` would cover, past the few px it always tucks in
			const bottom = top + Math.min(h, room), anc: DOMRect[] = [];
			for (let a: Element | null | undefined = root; a; a = a.parentElement?.closest('[role="menu"]')) anc.push(a.getBoundingClientRect());
			const covers = (l: number) => anc.reduce((sum, a) => sum + Math.max(0, Math.min(l + w, a.right) - Math.max(l, a.left) - 4) * Math.max(0, Math.min(bottom, a.bottom) - Math.max(top, a.top)), 0);
			// the preferred side when it fits and covers no ancestor (a third level opening back over the first does not count), else the other side when
			// that does; with neither, the side (shifted inside the viewport) that covers the least of the ancestors, the preferred one on a tie
			const clear = (flip: boolean) => (flip ? leftFits : rightFits) && covers(sideLeft(flip)) === 0;
			const x = clear(prefer) ? prefer : clear(!prefer) ? !prefer : covers(sideLeft(!prefer)) < covers(sideLeft(prefer)) ? !prefer : prefer;
			const left = sideLeft(x);
			// fixed is against the viewport, unless an ancestor's transform (the popover's opening animation) makes it the containing block
			const at = { left: Math.round(left - r.left), top: Math.round(top - r.top) };
			mark('data-flip-x', x);
			mark('data-flip-y', y);
			mark('data-tr-menu-fit', tall);
			set('left', `${at.left}px`);
			set('top', `${at.top}px`);
			set('--tr-menu-max-h', tall ? `${Math.max(0, room - (node.offsetHeight - node.clientHeight))}px` : undefined);
		};
		place();
		// an ancestor still animating in (the popover's rise) is the containing block only until it ends: place again then, against the viewport
		// (an endless animation on an ancestor never finishes: it is not waited for)
		let live = true;
		const moving: Animation[] = [];
		for (let a = node.parentElement; a; a = a.parentElement) moving.push(...a.getAnimations().filter((an) => an.effect?.getTiming().iterations !== Infinity));
		Promise.allSettled(moving.map((a) => a.finished)).then(() => live && place());
		const stop = onViewportResize(() => place());
		// the page (or any other scroller but the submenu itself) scrolling moves its item away from it: it closes
		const scrolled = (e: Event) => { if (!node.contains(e.target as Node)) closeSub(); };
		addEventListener('scroll', scrolled, true);
		return () => { live = false; stop(); removeEventListener('scroll', scrolled, true); };
	};
	/** A link's `rel`: as given, else `noopener noreferrer` for a new tab. */
	/** Any target but the current browsing context (`_self`, `_parent`, `_top`) opens a new tab the first time, named targets included (#317). */
	const opensTab = (t?: string) => !!t && !['_self', '_parent', '_top'].includes(t);
	const relOf = (it: MenuItem) => it.rel ?? (it.target === '_blank' ? 'noopener noreferrer' : undefined);

	function choose(it: MenuItem, i: number) {
		if (it.disabled) return; // a disabled item with a tooltip stays focusable
		if (it.items) return openSubmenu(i);
		it.onselect?.();
		if (!it.keepOpen) onclose?.();
	}
	function follow(e: MouseEvent, it: MenuItem) {
		// a handler claims plain clicks (client routing); modified / middle clicks keep the native link behaviour
		if (it.onselect && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) { e.preventDefault(); it.onselect(); }
		// close after the browser (or router) has handled the click, so the anchor is still in the DOM for it
		setTimeout(() => onclose?.(), 0);
	}
	/**
	 * Type-ahead: printable keys typed within half a second of each other (`typeahead.ms`) move to the next item whose label starts with them; one letter
	 * repeated cycles through the items starting with it. Space with nothing typed activates the item; typed after other keys it extends the search (APG).
	 */
	let typed = '', typedAt = 0;
	function typeahead(e: KeyboardEvent, els: HTMLElement[], i: number): boolean {
		if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return false;
		if (e.timeStamp - typedAt > typeaheadMs.ms) typed = '';
		if (e.key === ' ' && !typed) return false; // Space activates the item
		typedAt = e.timeStamp;
		typed += e.key.toLocaleLowerCase();
		e.preventDefault();
		const q = [...typed].every((c) => c === typed[0]) ? typed[0] : typed;
		for (let k = q.length > 1 ? 0 : 1; k <= els.length; k++) {
			const b = els[(i + k) % els.length];
			if ((items[Number(b.dataset.i)] as MenuItem).label.trimStart().toLocaleLowerCase().startsWith(q)) { openSub = null; focusItem(b); break; }
		}
		return true;
	}
	function onKey(e: KeyboardEvent) {
		const els = buttons();
		let cur = document.activeElement as HTMLElement;
		const onAct = cur.dataset.act !== undefined && cur.closest('ul') === root;
		if (onAct) { // the action belongs to its row: Up/Down leave from the row, ArrowLeft returns to it
			cur = els.find((b) => b.dataset.i === cur.dataset.act)!;
			if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); cur.focus(); return; }
			if (e.key === 'ArrowRight') { e.preventDefault(); return; }
		}
		const i = els.indexOf(cur);
		if (i < 0) return; // key came from a nested submenu
		const idx = Number(cur.dataset.i);
		const act = actionOf(items[idx] as MenuItem);
		if (act && !onAct && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); runAction(act, idx); return; }
		if (act && !onAct && e.key === 'ArrowRight') { e.preventDefault(); actEl(idx)?.focus(); return; }
		const to = e.key === 'ArrowDown' ? (i + 1) % els.length : e.key === 'ArrowUp' ? (i - 1 + els.length) % els.length : e.key === 'Home' ? 0 : e.key === 'End' ? els.length - 1 : -1;
		if (to >= 0) { e.preventDefault(); openSub = null; focusItem(els[to]); }
		else if (e.key === 'ArrowRight' && (items[idx] as MenuItem)?.items && !(items[idx] as MenuItem).disabled) { e.preventDefault(); openSubmenu(idx); }
		else if (e.key === 'ArrowLeft' && onback) { e.preventDefault(); e.stopPropagation(); onback(); } // the parent menu would take the same key and step back again
		else typeahead(e, els, i);
	}
</script>

<!-- a parent menu that scrolls leaves a submenu open beside nothing: it closes (closeSub) -->
<ul class="menu" role="menu" data-tr-popover data-tr-fit data-tr-owner={owner} aria-label={label} bind:this={root} onkeydown={onKey} onscroll={closeSub} onpointermove={track}>
	{#each items as it, i}
		{#if 'divider' in it}
			<li role="separator" class="sep"></li>
		{:else if 'heading' in it}
			<li role="presentation" class="heading">{it.heading}</li>
		{:else if isHeader(it)}
			<li role="presentation" class="hdr" data-header>
				{#if it.avatar}<span class="hav" aria-hidden="true">{#if typeof it.avatar === 'function'}{@render it.avatar()}{:else}<Avatar name={it.avatar.name} src={it.avatar.src} referrerpolicy={it.avatar.referrerpolicy} crossorigin={it.avatar.crossorigin} />{/if}</span>{/if}
				<span class="htext"><span class="hlbl">{it.label}</span>{#if it.description}<span class="hdesc">{it.description}</span>{/if}</span>
			</li>
		{:else if isItem(it)}
			<li role="none" data-has-act={actionOf(it) ? '' : undefined} onpointerenter={(e) => hoverRow(e, it, i)} onpointermove={(e) => hoverRow(e, it, i)}>
				{#snippet entry()}
				{#if it.href && !it.items && !it.disabled}
					<a href={it.href} target={it.target} rel={relOf(it)} data-i={i} role="menuitem" data-danger={it.danger} data-rich={it.description ? '' : undefined} {...itemAria(it, `${uid}-${i}`)} onclick={(e) => follow(e, it)}>
						<span class="lead">{#if it.icon}<Icon name={it.icon} />{/if}</span>
						<MenuItemBody item={it} id="{uid}-{i}" newTab={opensTab(it.target) ? L.newTab : undefined} />
					</a>
				{:else}
				<button
					type="button" data-i={i} role={it.checked != null ? 'menuitemcheckbox' : 'menuitem'} aria-checked={it.checked}
					aria-haspopup={it.items ? 'menu' : undefined} aria-expanded={it.items ? openSub === i : undefined}
					disabled={it.disabled && !it.tooltip} aria-disabled={it.disabled && it.tooltip ? true : undefined} data-danger={it.danger} data-rich={it.description ? '' : undefined} {...itemAria(it, `${uid}-${i}`)} onclick={() => choose(it, i)}
				>
					<span class="lead">{#if it.checked}<Icon name="tick" />{:else if it.icon}<Icon name={it.icon} />{/if}</span>
						<MenuItemBody item={it} id="{uid}-{i}" />
					{#if it.items}<Icon name="chevron-right" />{/if}
				</button>
				{/if}
				{/snippet}
				{#if it.tooltip}<Tooltip text={it.tooltip} block placement="right">{@render entry()}</Tooltip>{:else}{@render entry()}{/if}
				{#if actionOf(it)}
					{const a = $derived(actionOf(it)!)}
					<button type="button" class="act" role="menuitem" tabindex="-1" data-act={i} data-danger={a.danger} aria-label="{a.label}, {it.label}" onclick={() => runAction(a, i)}>
						<Icon name={a.icon} />
					</button>
				{/if}
				{#if it.items && openSub === i}
					<div class="sub" {@attach fitSub}>
						<Menu items={it.items} label={it.label} {onclose} onback={() => { openSub = null; focusItem(root?.querySelector<HTMLButtonElement>(`[data-i="${i}"]`)); }} />
					</div>
				{/if}
			</li>
		{/if}
	{/each}
</ul>

<style>
	.menu { margin: 0; padding: 4px; list-style: none; min-width: 180px; }
	/* #455: a menu directly inside a surface that limits its height (`data-tr-menu-fit`, `--tr-menu-max-h`: Popover, ContextMenu, a submenu) scrolls
	   within it, headers and dividers included; the gutter is kept so the scrollbar shifts nothing, and scrolling to its end does not scroll the page */
	:global([data-tr-menu-fit]) > .menu { max-height: calc(var(--tr-menu-max-h) - 8px); /* less the 4px padding at each end (.menu above), so the var is the surface's content height */ overflow: hidden auto; overscroll-behavior: contain; scrollbar-gutter: stable; }
	li { min-width: 0; }
	li { position: relative; }
	button, a { display: flex; align-items: center; gap: 8px; width: 100%; height: var(--tr-control-h); padding: 0 8px; border: 0; border-radius: var(--tr-radius-item, var(--tr-radius-sm)); background: none; color: var(--tr-on-surface); font: inherit; text-align: left; text-decoration: none; white-space: nowrap; cursor: pointer; box-sizing: border-box; }
	button:hover:not(:disabled):not([aria-disabled='true']), button:focus-visible, a:hover, a:focus-visible, button[aria-expanded='true'] { outline: none; background: var(--tr-item-hover-bg, var(--tr-surface-container-highest)); }
	/* the highlighted item's text (a theme pairs it with --tr-item-hover-bg); a danger item has its own fill and text, so a tinted highlight cannot swallow the red */
	:is(button:hover:not(:disabled):not([aria-disabled='true']), button:focus-visible, a:hover, a:focus-visible, button[aria-expanded='true']):not(.act):not([data-danger='true']) { color: var(--tr-item-hover-color, var(--tr-on-surface)); }
	:is(button:hover:not(:disabled):not([aria-disabled='true']), button:focus-visible, a:hover, a:focus-visible):not(.act)[data-danger='true'] { background: var(--tr-item-danger-hover-bg, var(--tr-item-hover-bg, var(--tr-surface-container-highest))); color: var(--tr-item-danger-hover-color, var(--tr-danger)); }
	/* the highlighted (hovered, or submenu-open) item: an edge bar or other shadow a theme sets; keyboard focus keeps the focus ring */
	button:hover:not(:disabled):not([aria-disabled='true']):not(:focus-visible), a:hover:not(:focus-visible), button[aria-expanded='true']:not(:focus-visible) { box-shadow: var(--tr-item-active-shadow, none); }
	button:focus-visible, a:focus-visible { box-shadow: var(--tr-focus-ring-inset); }
	button:disabled, button[aria-disabled='true'] { opacity: 0.45; cursor: not-allowed; }
	button[data-danger='true'], a[data-danger='true'] { color: var(--tr-danger); }
	/* the action sits in space reserved at the row's trailing edge, so revealing it never widens the row or moves the meta */
	li[data-has-act] > button:not(.act), li[data-has-act] > a, li[data-has-act] > :global(span) > :global(button), li[data-has-act] > :global(span) > :global(a) { padding-right: 36px; }
	.act { position: absolute; top: 50%; right: 4px; transform: translateY(-50%); width: 28px; height: 28px; padding: 0; justify-content: center; opacity: 0; color: var(--tr-on-surface-variant); }
	.act[data-danger='true'] { color: var(--tr-danger); }
	.act:hover:not(:disabled), .act:focus-visible { opacity: 1; background: var(--tr-surface-container-highest); }
	.act:focus-visible { box-shadow: var(--tr-focus-ring-inset); }
	li:hover > .act, li:focus-within > .act { opacity: 1; }
	@media (pointer: coarse) { .act { opacity: 1; width: 36px; height: 36px; right: 2px; } li[data-has-act] > button:not(.act), li[data-has-act] > a, li[data-has-act] > :global(span) > :global(button), li[data-has-act] > :global(span) > :global(a) { padding-right: 44px; } }
	.lead { display: inline-flex; width: 16px; flex: none; }
	button[data-rich], a[data-rich] { height: auto; min-height: var(--tr-control-h); padding-block: 4px; }
	.menu :global(.tr-kbd) { color: var(--tr-on-surface-variant); }
	.hdr { display: flex; align-items: center; gap: 10px; padding: 8px; }
	.hav { display: inline-flex; flex: none; }
	.htext { display: flex; flex-direction: column; min-width: 0; }
	.hlbl { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.hdesc { font-size: var(--tr-text-xs); color: var(--tr-on-surface-variant); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.sep { height: 1px; margin: 4px 0; background: var(--tr-outline-variant); }
	.heading { padding: 6px 8px 2px; font-family: var(--tr-heading-label-font, var(--tr-label-font, inherit)); font-size: var(--tr-heading-label-size, var(--tr-label-size, var(--tr-text-xs))); font-weight: 700; letter-spacing: var(--tr-heading-label-tracking, var(--tr-label-tracking, 0.06em)); text-transform: uppercase; color: var(--tr-on-surface-variant); }
	.sub { position: fixed; top: 0; left: 0; z-index: 60; background: var(--tr-overlay-bg, var(--tr-surface-container-low)); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-menu, var(--tr-radius-md)); box-shadow: var(--tr-elevation-2); }
</style>
