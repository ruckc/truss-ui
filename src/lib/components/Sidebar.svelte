<script module lang="ts">
	export type SidebarLabels = {
		/** Accessible name of the navigation landmark. */
		primary: string;
		/** Accessible name of the button that expands a collapsed sidebar. */
		expand: string;
		/** Accessible name of the button that collapses the sidebar. */
		collapseSidebar: string;
		/** Visible text of the collapse button. */
		collapse: string;
		/** Screen-reader description of an item's shortcut; `keys` is the spoken combination. */
		shortcut: (keys: string) => string;
		/** Word between the steps of a key sequence, in that spoken combination. */
		then: string;
	};
	const DEFAULTS: SidebarLabels = {
		primary: 'Primary',
		expand: 'Expand sidebar',
		collapseSidebar: 'Collapse sidebar',
		collapse: 'Collapse',
		shortcut: (keys) => `Shortcut: ${keys}`,
		then: 'then'
	};
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { getContext } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import Tooltip from './Tooltip.svelte';
	import Badge from './Badge.svelte';
	import { ariaKeyShortcuts, formatShortcut, isApple } from '../keys.js';
	import type { HTMLAttributes } from 'svelte/elements';
	import type { IconSource } from '../types.js';

	type Entry =
		| { heading: string }
		| {
				id: string;
				label: string;
				/** A built-in glyph name, a `{ path, viewBox? }` definition or a snippet. */
				icon?: IconSource;
				href?: string;
				badge?: string | number;
				/** A key combination (`mod+k`, `g h`; a sequence is not exposed as aria-keyshortcuts) shown in a tooltip beside the label (expanded and collapsed), never inline, and exposed as `aria-keyshortcuts`. Display only: bind the key with `registerCommand` or `hotkeys`. */
				shortcut?: string;
				/** Extra attributes (`data-testid`, `title`, ...) spread onto the item's link or button. */
				attrs?: Record<string, string>;
				children?: { id: string; label: string; href?: string; attrs?: Record<string, string> }[];
		  };

	let {
		items,
		active = $bindable(),
		collapsed = $bindable(false),
		label,
		collapsible = true,
		labels,
		class: klass,
		...rest
	}: { items: Entry[]; active?: string; collapsed?: boolean;
		/** Accessible name of the navigation landmark (default “Primary”). Wins over `labels.primary`. */
		label?: string;
		/** Show the collapse button at the bottom. `false` hides it (the `collapsed` state still applies, so a fixed icon rail is possible). Inside a Shell's narrow-layout drawer it is hidden automatically: the drawer is always expanded. */
		collapsible?: boolean;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<SidebarLabels>;
	} & Omit<HTMLAttributes<HTMLElement>, 'children'> = $props();

	const L = useLabels('Sidebar', DEFAULTS, () => labels);

	// Shell shares whether the sidebar is currently in its narrow-layout drawer
	const shell = getContext<{ readonly drawer: boolean } | undefined>('tr-shell');
	const showToggle = $derived(collapsible && !shell?.drawer);

	let expanded = $state<string[]>([]);
	const uid = $props.id();
	/** Plain-text shortcut for the hidden description (the tooltip only exists while shown). */
	const spoken = (sc: string) => formatShortcut(sc, isApple() ? 'apple' : 'other').map((c) => c.join(' ')).join(`, ${L.then} `);
	const toggle = (id: string) => (expanded = expanded.includes(id) ? expanded.filter((x) => x !== id) : [...expanded, id]);
	const holdsActive = (e: Entry) => 'children' in e && !!e.children?.some((c) => c.id === active);
</script>

<nav {...rest} class={['sb', klass]} aria-label={label ?? L.primary} data-collapsed={collapsed}>
	<ul>
		{#each items as e, i}
			{#if 'heading' in e}
				<li class="head">{#if !collapsed}{e.heading}{:else}<span class="rule"></span>{/if}</li>
			{:else}
				{@const open = expanded.includes(e.id) || holdsActive(e)}
				<li>
					{#snippet row()}
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<svelte:element
							{...e.attrs}
							this={e.href && !e.children ? 'a' : 'button'} class="item"
							href={e.href && !e.children ? e.href : undefined} type={e.href && !e.children ? undefined : 'button'}
							aria-describedby={e.shortcut ? `${uid}-${e.id}-sc` : undefined} aria-keyshortcuts={e.shortcut ? ariaKeyShortcuts(e.shortcut) : undefined} aria-current={active === e.id ? 'page' : undefined} aria-expanded={e.children ? open : undefined} aria-label={collapsed ? e.label : undefined}
							onclick={() => (e.children ? toggle(e.id) : (active = e.id))}
						>
							{#if e.icon}<Icon name={e.icon} size={20} />{/if}
							{#if !collapsed}
								<span class="lbl">{e.label}</span>
								{#if e.badge != null}<Badge dot={false} intent="primary">{String(e.badge)}</Badge>{/if}
								{#if e.children}<Icon name={open ? 'chevron-down' : 'chevron-right'} />{/if}
							{/if}
						</svelte:element>
					{/snippet}
					{#if e.shortcut}<span id="{uid}-{e.id}-sc" class="tr-visually-hidden">{L.shortcut(spoken(e.shortcut))}</span>{/if}
					{#if collapsed || e.shortcut}<Tooltip text={e.label} shortcut={e.shortcut} placement="right">{@render row()}</Tooltip>{:else}{@render row()}{/if}
					{#if e.children && open && !collapsed}
						<ul class="sub">
							{#each e.children as c}
								<!-- svelte-ignore a11y_no_static_element_interactions -->
								<li><svelte:element {...c.attrs} this={c.href ? 'a' : 'button'} class="item child" href={c.href} type={c.href ? undefined : 'button'} aria-current={active === c.id ? 'page' : undefined} onclick={() => (active = c.id)}><span class="lbl">{c.label}</span></svelte:element></li>
							{/each}
						</ul>
					{/if}
				</li>
			{/if}
		{/each}
	</ul>
	{#if showToggle}
		<button type="button" class="collapse" aria-label={collapsed ? L.expand : L.collapseSidebar} onclick={() => (collapsed = !collapsed)}>
			<Icon name={collapsed ? 'chevrons-right' : 'chevrons-left'} />{#if !collapsed}<span>{L.collapse}</span>{/if}
		</button>
	{/if}
</nav>

<style>
	.sb { display: flex; flex-direction: column; width: 232px; height: calc(100% - 2 * var(--tr-chrome-inset, 0px)); margin: var(--tr-chrome-inset, 0px); padding: 8px; border-radius: var(--tr-chrome-radius, 0); box-shadow: var(--tr-chrome-shadow, none); background: var(--tr-chrome-bg, var(--tr-surface-container-low)); -webkit-backdrop-filter: var(--tr-chrome-backdrop, none); backdrop-filter: var(--tr-chrome-backdrop, none); border-right: 1px solid var(--tr-chrome-border-color, var(--tr-outline-variant)); transition: width var(--tr-dur-move) var(--tr-ease); overflow: hidden; }
	/* a glass theme (--tr-chrome-bg translucent + --tr-chrome-backdrop) falls back to its opaque fill without backdrop-filter or under reduced transparency */
	@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
		.sb { background: var(--tr-chrome-bg-opaque, var(--tr-surface-container-low)); }
	}
	@media (prefers-reduced-transparency: reduce) {
		.sb { background: var(--tr-chrome-bg-opaque, var(--tr-surface-container-low)); -webkit-backdrop-filter: none; backdrop-filter: none; }
	}
	/* collapsed: 56px less a 1px border leaves 41px for the 40px items once the side padding is 7px */
	.sb[data-collapsed='true'] { width: 56px; padding-inline: 7px; }
	ul { margin: 0; padding: 0; list-style: none; }
	/* overflow-y: auto alone makes the browser compute overflow-x as auto too, so a 1px rounding overflow showed a scrollbar */
	.sb > ul { flex: 1; overflow-x: hidden; overflow-y: auto; }
	.head { padding: 12px 10px 4px; font-family: var(--tr-heading-label-font, var(--tr-label-font, inherit)); font-size: var(--tr-heading-label-size, var(--tr-label-size, var(--tr-text-xs))); font-weight: 700; letter-spacing: var(--tr-heading-label-tracking, var(--tr-label-tracking, 0.06em)); text-transform: uppercase; color: var(--tr-on-surface-variant); }
	.rule { display: block; height: 1px; background: var(--tr-outline-variant); margin: 4px 4px; }
	.item { display: flex; align-items: center; gap: 10px; width: 100%; height: calc(var(--tr-control-h) + 4px); padding: 0 10px; border: 0; border-radius: var(--tr-radius-nav, var(--tr-radius-pill)); background: none; color: var(--tr-on-surface-variant); font: 500 var(--tr-text-md) var(--tr-font-sans); text-decoration: none; text-align: left; cursor: pointer; }
	.sb[data-collapsed='true'] .item { justify-content: center; padding: 0; width: 40px; }
	.sb li > :global(.host) { display: flex; }
	.sb[data-collapsed='true'] li { display: flex; justify-content: center; }
	.item:hover { background: var(--tr-surface-container-high); color: var(--tr-on-surface); }
	.item[aria-current='page'] { background: var(--tr-nav-current-bg, var(--tr-primary-container)); color: var(--tr-nav-current-color, var(--tr-on-primary-container)); font-weight: var(--tr-nav-current-weight, 700); box-shadow: var(--tr-nav-current-shadow, none); }
	.item:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.lbl { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.sub { margin: 2px 0 2px 20px; padding-left: 8px; border-left: 1px solid var(--tr-outline-variant); }
	.child { height: 30px; font-size: var(--tr-text-sm); }
	.collapse { display: flex; align-items: center; gap: 10px; height: calc(var(--tr-control-h) + 4px); padding: 0 10px; border: 0; border-top: 1px solid var(--tr-outline-variant); border-radius: 0; background: none; color: var(--tr-on-surface-variant); font: 500 var(--tr-text-sm) var(--tr-font-sans); cursor: pointer; }
	.collapse:hover { color: var(--tr-on-surface); }
	.collapse:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--tr-primary); }
</style>
