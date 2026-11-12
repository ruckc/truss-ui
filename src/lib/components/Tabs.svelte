<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import ContextMenu from './ContextMenu.svelte';
	import MenuButton from './MenuButton.svelte';
	import { rovingTarget } from '../roving.js';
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
		label = 'Sections',
		variant = 'line',
		onclose,
		onreorder,
		tabExtra,
		tabExtraLabel,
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
	} = $props();

	const uid = $props.id();
	const tabId = (id: string) => tabIdOf?.(id) ?? `${uid}-tab-${id}`;
	const panelId = (id: string) => `${uid}-panel-${id}`;
	const ctl = (id: string) => (panel ? panelId(id) : controls?.(id));
	const doc = $derived(variant === 'document');
	const current = $derived(doc ? (tabs.some((t) => t.id === value) ? value : tabs.find((t) => !t.disabled)?.id) : (value ?? tabs.find((t) => !t.disabled)?.id));
	let list = $state<HTMLDivElement>();
	const rootClass = $derived('tabs ' + klass);
	/** A user selection: updates `value` and reports it when it changed. */
	function pick(id: string) {
		const changed = id !== current;
		value = id;
		if (changed) onchange?.(id);
	}

	function onKey(e: KeyboardEvent) {
		const btns = [...list!.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)')];
		const i = btns.indexOf(document.activeElement as HTMLButtonElement);
		const to = e.key === 'ArrowRight' ? (i + 1) % btns.length : e.key === 'ArrowLeft' ? (i - 1 + btns.length) % btns.length : e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : -1;
		if (to < 0) return;
		e.preventDefault();
		btns[to].focus();
		pick(btns[to].dataset.id!); // automatic activation
	}

	// ───────────── document variant
	let announcement = $state('');
	let overflowing = $state(false);
	let canLeft = $state(false);
	let canRight = $state(false);
	let drag = $state<{ id: string; ins: number } | null>(null);
	let press: { id: string; x: number; started: boolean } | null = null;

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
	const scrollBy = (dir: 1 | -1) => list?.scrollBy({ left: dir * Math.max(120, list.clientWidth * 0.6), behavior: 'smooth' });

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
		announcement = `${next[to].label}, moved to position ${to + 1} of ${next.length}`;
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
		if (e.button !== 0 || (e.target as HTMLElement).closest('.close')) return;
		press = { id, x: e.clientX, started: false };
	}
	function onPointerMove(e: PointerEvent) {
		if (!press || !list) return;
		if (!press.started) {
			if (Math.abs(e.clientX - press.x) < 5) return;
			press.started = true;
			list.setPointerCapture(e.pointerId);
		}
		const mids = [...list.querySelectorAll<HTMLElement>('.tab')].map((n) => { const r = n.getBoundingClientRect(); return r.left + r.width / 2; });
		drag = { id: press.id, ins: mids.filter((m) => m < e.clientX).length };
	}
	function endPointer() {
		if (press?.started && drag) {
			const from = tabs.findIndex((t) => t.id === drag!.id);
			move(drag.id, from < drag.ins ? drag.ins - 1 : drag.ins);
		}
		press = null;
		drag = null;
	}

	const menuFor = (id: string): MenuEntry[] => {
		const i = tabs.findIndex((t) => t.id === id);
		const closable = (xs: Tab[]) => xs.filter((t) => t.closable).map((t) => t.id);
		const others = closable(tabs.filter((t) => t.id !== id));
		const right = closable(tabs.slice(i + 1));
		return [
			{ label: 'Close', disabled: !tabs[i]?.closable, onselect: () => close(id) },
			{ label: 'Close others', disabled: !others.length, onselect: () => closeAll(others) },
			{ label: 'Close to the right', disabled: !right.length, onselect: () => closeAll(right) }
		];
	};
	const allTabs = $derived<MenuEntry[]>(
		tabs.map((t) => ({ label: t.dirty ? `${t.label} (unsaved)` : t.label, icon: t.icon, disabled: t.disabled, href: t.href, onselect: t.href ? undefined : () => { pick(t.id); tick().then(() => tabEl(t.id)?.focus()); } }))
	);
</script>

{#snippet tabBody(t: Tab)}
	{#if t.icon}<Icon name={t.icon} />{/if}{t.label}{#if t.dirty}<span class="dot" aria-hidden="true"></span><span class="tr-visually-hidden">, unsaved changes</span>{/if}
	{#if doc && tabExtra}<span class="extra" aria-hidden="true" inert>{@render tabExtra(t)}</span>{/if}
	{@const extra = tabExtraLabel?.(t)}{#if extra}<span class="tr-visually-hidden">{`, ${extra}`}</span>{/if}
{/snippet}

{#snippet panelView()}
	{#if current && panel}
		<div class="panel" role="tabpanel" id={panelId(current)} aria-labelledby={tabId(current)} tabindex="0">
			{@render panel(current)}
		</div>
	{/if}
{/snippet}

{#if doc}
	<div {...rest} class={rootClass} data-variant="document" data-fill={fill && !!panel}>
		<div class="strip">
			{#if overflowing}
				<button type="button" class="scroll" aria-label="Scroll tabs left" tabindex="-1" disabled={!canLeft} onclick={() => scrollBy(-1)}><Icon name="chevron-left" /></button>
			{/if}
			<!-- svelte-ignore a11y_interactive_supports_focus -->
			<div
				class="list" role="tablist" aria-label={label} bind:this={list} onkeydown={onDocKey} onscroll={measure}
				onpointermove={onPointerMove} onpointerup={endPointer} onpointercancel={endPointer}
			>
				{#each tabs as t, i (t.id)}
					<ContextMenu items={menuFor(t.id)} label="{t.label} actions">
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
								aria-selected={t.id === current} aria-controls={ctl(t.id)} tabindex={t.id === current ? 0 : -1}
								onclick={(e: MouseEvent) => { if (!(e.ctrlKey || e.metaKey || e.shiftKey)) pick(t.id); }}
							>{@render tabBody(t)}</svelte:element>
							{#if t.closable}
								<button type="button" class="close" tabindex="-1" aria-label={`Close ${t.label}`} onclick={() => close(t.id)}><Icon name="cross" /></button>
							{/if}
						</div>
					</ContextMenu>
				{/each}
			</div>
			{#if overflowing}
				<button type="button" class="scroll" aria-label="Scroll tabs right" tabindex="-1" disabled={!canRight} onclick={() => scrollBy(1)}><Icon name="chevron-right" /></button>
				<MenuButton label="All tabs" icon="chevron-down" iconOnly variant="minimal" size="sm" align="end" items={allTabs} />
			{/if}
		</div>
		<div class="tr-visually-hidden" role="status" aria-live="polite">{announcement}</div>
		{@render panelView()}
	</div>
{:else}
	<div {...rest} class={rootClass} data-variant={variant} data-fill={fill && !!panel}>
		<!-- svelte-ignore a11y_interactive_supports_focus -->
		<div class="list" role="tablist" aria-label={label} bind:this={list} onkeydown={onKey}>
			{#each tabs as t (t.id)}
				<button
					type="button" role="tab" id={tabId(t.id)} data-id={t.id} disabled={t.disabled}
					aria-selected={t.id === current} aria-controls={ctl(t.id)} tabindex={t.id === current ? 0 : -1}
					onclick={() => pick(t.id)}
				>
					{#if t.icon}<Icon name={t.icon} />{/if}{t.label}
				</button>
			{/each}
		</div>
		{@render panelView()}
	</div>
{/if}

<style>
	/* the rule is an inset shadow over a 1px bottom padding, so the selected underline (bottom: -1px) ends on the padding edge instead of overflowing the scroller */
	.list { display: flex; gap: 2px; padding-bottom: 1px; box-shadow: inset 0 -1px 0 var(--tr-outline-variant); overflow-x: auto; }
	[role='tab'] {
		position: relative; display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 14px; border: 0; background: none;
		color: var(--tr-on-surface-variant); font: 600 var(--tr-text-md) var(--tr-font-sans); white-space: nowrap; cursor: pointer; text-decoration: none;
		border-radius: var(--tr-radius-sm) var(--tr-radius-sm) 0 0; transition: background-color var(--tr-dur) var(--tr-ease), color var(--tr-dur) var(--tr-ease);
	}
	[role='tab']:hover:not(:disabled) { background: var(--tr-surface-container-high); color: var(--tr-on-surface); }
	[role='tab']:disabled { opacity: 0.45; cursor: not-allowed; }
	[role='tab']:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--tr-primary); }
	[role='tab'][aria-selected='true'] { color: var(--tr-primary-text, var(--tr-primary)); }
	[role='tab'][aria-selected='true']::after { content: ''; position: absolute; left: 8px; right: 8px; bottom: -1px; height: 3px; border-radius: 3px 3px 0 0; background: var(--tr-primary); }
	.panel { padding: 16px 4px; outline: none; }
	.tabs[data-fill='true'] { display: flex; flex-direction: column; height: 100%; min-height: 0; }
	.tabs[data-fill='true'] > :not(.panel) { flex: none; }
	.tabs[data-fill='true'] > .panel { flex: 1; min-height: 0; padding: 0; overflow: auto; }
	.panel:focus-visible { box-shadow: var(--tr-focus-ring); border-radius: var(--tr-radius-sm); }
	[data-variant='pill'] .list { padding-bottom: 0; box-shadow: none; gap: 4px; }
	[data-variant='pill'] [role='tab'] { height: var(--tr-control-h); border-radius: var(--tr-radius-pill); }
	[data-variant='pill'] [role='tab'][aria-selected='true'] { background: var(--tr-primary-container); color: var(--tr-on-primary-container); }
	[data-variant='pill'] [role='tab'][aria-selected='true']::after { display: none; }

	/* document variant */
	.strip { display: flex; align-items: stretch; gap: 2px; border-bottom: 1px solid var(--tr-outline-variant); }
	[data-variant='document'] .list { flex: 1; min-width: 0; padding-bottom: 0; box-shadow: none; gap: 0; scrollbar-width: none; user-select: none; }
	[data-variant='document'] .list::-webkit-scrollbar { display: none; }
	.tab { position: relative; display: inline-flex; flex: none; align-items: center; border: 1px solid transparent; border-bottom: 0; border-radius: var(--tr-radius-sm) var(--tr-radius-sm) 0 0; margin-bottom: -1px; }
	.tab:hover { background: var(--tr-surface-container-high); }
	.tab[data-active='true'] { background: var(--tr-surface); border-color: var(--tr-outline-variant); }
	.tab[data-active='true']::before { content: ''; position: absolute; left: -1px; right: -1px; top: -1px; height: 2px; border-radius: 2px 2px 0 0; background: var(--tr-primary); }
	.tab[data-dragging='true'] { opacity: 0.55; }
	.tab[data-drop='before'] { box-shadow: inset 2px 0 0 var(--tr-primary); }
	.tab[data-drop='after'] { box-shadow: inset -2px 0 0 var(--tr-primary); }
	[data-variant='document'] .main { height: 34px; padding: 0 8px 0 12px; border-radius: 0; background: none; max-width: 240px; }
	[data-variant='document'] .tab:not(:has(.close)) .main { padding-right: 12px; }
	[data-variant='document'] .main:hover:not(:disabled) { background: none; }
	[data-variant='document'] .main[aria-selected='true']::after { display: none; }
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
