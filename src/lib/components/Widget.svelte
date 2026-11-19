<script lang="ts">
	import type { Snippet } from 'svelte';
	import Alert from './Alert.svelte';
	import Button from './Button.svelte';
	import Drawer from './Drawer.svelte';
	import EmptyState from './EmptyState.svelte';
	import Icon from '../icons/Icon.svelte';
	import MenuButton from './MenuButton.svelte';
	import Popover from './Popover.svelte';
	import Spinner from './Spinner.svelte';
	import type { WidgetAction } from '../dashboard';
	import type { IconSource, MenuEntry } from '../types.js';

	/**
	 * A dashboard panel: a labelled region with a header (drag handle in edit mode, optional icon, title, subtitle and actions) and a body
	 * with loading, error and empty states. Built-in actions switch on with their props; they collapse into an overflow menu when the widget is narrow.
	 * It works on its own and inside `Dashboard`, which wires it up for every layout item.
	 */
	let {
		title,
		icon,
		subtitle,
		editing = false,
		draggable = true,
		collapsible = false,
		collapsed = $bindable(false),
		expandable = false,
		fullscreen = $bindable(false),
		settings,
		onsettings,
		settingsIn = 'popover',
		help,
		removable = false,
		onremove,
		confirmRemove = true,
		actions = [],
		extra,
		onmoveup,
		onmovedown,
		first = false,
		last = false,
		loading = false,
		error,
		onretry,
		empty = false,
		compactBelow = 260,
		level = 3,
		children
	}: {
		title: string;
		/** A glyph name, an icon definition or a snippet, shown before the title. */
		icon?: IconSource;
		subtitle?: string;
		/** Edit mode: shows the drag handle (the part of the header that starts a drag in a Dashboard) and the remove action. */
		editing?: boolean;
		/** Edit mode with a drag handle. Turn it off where dragging is not available (a single column) to keep the other edit actions. */
		draggable?: boolean;
		/** Show the collapse/expand action. A collapsed widget hides its body and shrinks to the header. */
		collapsible?: boolean;
		collapsed?: boolean;
		/** Show the fullscreen action: the widget fills the window until it is exited (the button or Escape). */
		expandable?: boolean;
		fullscreen?: boolean;
		/** The settings editor, shown in a popover or a drawer from the settings action. Settings need this or `onsettings`. */
		settings?: Snippet;
		/** Called by the settings action instead of opening `settings`. */
		onsettings?: () => void;
		settingsIn?: 'popover' | 'drawer';
		/** Help text, or a snippet, shown in a popover from the help action. */
		help?: string | Snippet;
		/** Show the remove action (in edit mode only). */
		removable?: boolean;
		onremove?: () => void;
		/** Ask for confirmation before removing: `true`, or the question to ask. `false` removes at once. */
		confirmRemove?: boolean | string;
		/** Custom header actions, as buttons (and overflow menu items). */
		actions?: WidgetAction[];
		/** Custom header content for anything an action cannot express; it never moves into the overflow menu. */
		extra?: Snippet;
		/** Shown in edit mode when set: buttons that move the widget one place earlier or later (the reorder control for a single-column layout). */
		onmoveup?: () => void;
		onmovedown?: () => void;
		/** The widget is already the first or last one, so the matching move button is disabled. */
		first?: boolean;
		last?: boolean;
		loading?: boolean;
		/** An error message (or `true` for a generic one); the body shows it with a Retry button when `onretry` is set. */
		error?: string | boolean;
		onretry?: () => void;
		/** Show the empty state instead of the body. A string is its description. */
		empty?: boolean | string;
		/** Below this widget width in px the actions move into one overflow menu. */
		compactBelow?: number;
		/** Heading level of the title. */
		level?: 2 | 3 | 4 | 5 | 6;
		children?: Snippet;
	} = $props();

	const uid = $props.id();
	let root: HTMLElement;
	let head = $state<HTMLElement>();
	let width = $state(Infinity);
	let helpOpen = $state(false);
	let settingsOpen = $state(false);
	let removeOpen = $state(false);
	/** Return focus to a header action (the overflow menu button when the actions are collapsed into it). */
	const refocus = (label: string) => (head?.querySelector<HTMLElement>(`[aria-label="${label}"], [aria-label="Widget actions"]`))?.focus();

	$effect(() => {
		const el = root;
		const ro = new ResizeObserver(() => (width = el.clientWidth));
		width = el.clientWidth;
		ro.observe(el);
		return () => ro.disconnect();
	});

	const narrow = $derived(width < compactBelow);
	const hasSettings = $derived(!!(settings || onsettings));
	const open = $derived(!collapsed || fullscreen);

	function openSettings() {
		if (onsettings) onsettings();
		else settingsOpen = !settingsOpen;
	}
	function askRemove() {
		if (confirmRemove) removeOpen = true;
		else onremove?.();
	}
	const toggleHelp = () => (helpOpen = !helpOpen);

	/** Every action as an overflow menu entry. */
	const entries = $derived<MenuEntry[]>([
		...actions.map((a) => ({ label: a.label, icon: a.icon, disabled: a.disabled, onselect: a.onselect })),
		...(help ? [{ label: 'Help', icon: 'help', onselect: toggleHelp }] : []),
		...(hasSettings ? [{ label: 'Settings', icon: 'cog', onselect: openSettings }] : []),
		...(expandable ? [{ label: fullscreen ? 'Exit fullscreen' : 'Fullscreen', icon: fullscreen ? 'minimize' : 'expand', onselect: () => (fullscreen = !fullscreen) }] : []),
		...(collapsible && !fullscreen ? [{ label: collapsed ? 'Expand' : 'Collapse', icon: collapsed ? 'chevron-down' : 'chevron-up', onselect: () => (collapsed = !collapsed) }] : []),
		...(editing && removable ? [{ label: 'Remove', icon: 'trash', danger: true, onselect: askRemove }] : [])
	]);

	const errorText = $derived(typeof error === 'string' ? error : 'Something went wrong.');
	const removeText = $derived(typeof confirmRemove === 'string' ? confirmRemove : `Remove ${title} from the dashboard?`);

	function key(e: KeyboardEvent) {
		if (e.key === 'Escape' && fullscreen && !e.defaultPrevented) {
			e.preventDefault();
			e.stopPropagation();
			fullscreen = false;
		}
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions: Escape leaves fullscreen from anywhere inside the region -->
<section
	bind:this={root} class="w" aria-labelledby="{uid}-t" data-collapsed={collapsed && !fullscreen ? '' : undefined} data-editing={editing || undefined}
	data-fullscreen={fullscreen || undefined} data-narrow={narrow || undefined} onkeydown={key}
>
	<header bind:this={head}>
		<div class="lead" data-widget-handle={editing && draggable ? '' : undefined}>
			{#if editing && draggable}<span class="grip" aria-hidden="true"><Icon name="grip" /></span>{/if}
			{#if icon}<span class="ic" aria-hidden="true"><Icon name={icon} size={18} /></span>{/if}
			<div class="tt">
				<svelte:element this={`h${level}`} id="{uid}-t" class="t">{title}</svelte:element>
				{#if subtitle}<span class="st">{subtitle}</span>{/if}
			</div>
		</div>
		<div class="acts">
			{#if extra}{@render extra()}{/if}
			{#if editing && onmoveup}<Button variant="minimal" intent="neutral" size="sm" icon="arrow-up" disabled={first} aria-label="Move up" onclick={onmoveup} />{/if}
			{#if editing && onmovedown}<Button variant="minimal" intent="neutral" size="sm" icon="arrow-down" disabled={last} aria-label="Move down" onclick={onmovedown} />{/if}
			{#if narrow}
				{#if entries.length}<MenuButton label="Widget actions" icon="more" iconOnly variant="minimal" size="sm" align="end" items={entries} />{/if}
			{:else}
				{#each actions as a (a.id)}
					{#if a.icon}
						<Button variant="minimal" intent="neutral" size="sm" icon={a.icon} disabled={a.disabled} aria-label={a.label} onclick={a.onselect} />
					{:else}
						<Button variant="minimal" intent="neutral" size="sm" disabled={a.disabled} onclick={a.onselect}>{a.label}</Button>
					{/if}
				{/each}
				{#if help}<Button variant="minimal" intent="neutral" size="sm" icon="help" aria-label="Help" aria-haspopup="dialog" aria-expanded={helpOpen} onclick={toggleHelp} />{/if}
				{#if hasSettings}<Button variant="minimal" intent="neutral" size="sm" icon="cog" aria-label="Settings" aria-haspopup={onsettings ? undefined : 'dialog'} aria-expanded={onsettings ? undefined : settingsOpen} onclick={openSettings} />{/if}
				{#if expandable}<Button variant="minimal" intent="neutral" size="sm" icon={fullscreen ? 'minimize' : 'expand'} aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'} onclick={() => (fullscreen = !fullscreen)} />{/if}
				{#if collapsible && !fullscreen}<Button variant="minimal" intent="neutral" size="sm" icon={collapsed ? 'chevron-down' : 'chevron-up'} aria-label={collapsed ? 'Expand' : 'Collapse'} aria-expanded={!collapsed} aria-controls="{uid}-b" onclick={() => (collapsed = !collapsed)} />{/if}
				{#if editing && removable}<Button variant="minimal" intent="danger" size="sm" icon="trash" aria-label="Remove" onclick={askRemove} />{/if}
			{/if}
		</div>
	</header>
	<div class="body" id="{uid}-b" hidden={!open} aria-busy={loading || undefined}>
		{#if loading}
			<div class="state" role="status"><Spinner size={28} label="Loading {title}" /></div>
		{:else if error}
			<div class="state" role="alert">
				<span class="err"><Icon name="error" size={20} /></span>
				<span>{errorText}</span>
				{#if onretry}<Button size="sm" variant="outlined" intent="neutral" icon="refresh" onclick={onretry}>Retry</Button>{/if}
			</div>
		{:else if empty}
			<EmptyState icon="inbox" title="Nothing to show" description={typeof empty === 'string' ? empty : undefined} />
		{:else}
			{@render children?.()}
		{/if}
	</div>
</section>

{#if help}
	<Popover bind:open={helpOpen} fixed anchor={head} placement="bottom" align="end" onclose={(r) => r && refocus('Help')}>
		<div class="pop" role="dialog" aria-label="Help: {title}">
			{#if typeof help === 'string'}<p class="help">{help}</p>{:else}{@render help()}{/if}
		</div>
	</Popover>
{/if}
{#if settings && settingsIn === 'popover'}
	<Popover bind:open={settingsOpen} fixed anchor={head} placement="bottom" align="end" onclose={(r) => r && refocus('Settings')}>
		<div class="pop" role="dialog" aria-label="Settings: {title}">{@render settings()}</div>
	</Popover>
{/if}
{#if settings && settingsIn === 'drawer'}
	<Drawer bind:open={settingsOpen} title="Settings: {title}" size="sm">{@render settings()}</Drawer>
{/if}
{#if confirmRemove}
	<Alert bind:open={removeOpen} title="Remove widget" intent="danger" confirmLabel="Remove" cancelLabel="Cancel" onconfirm={() => onremove?.()}>{removeText}</Alert>
{/if}

<style>
	.w {
		position: relative; box-sizing: border-box; display: flex; flex-direction: column; width: 100%; height: 100%; min-width: 0; min-height: 0; overflow: hidden;
		background: var(--tr-surface-container-low); color: var(--tr-on-surface); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md);
	}
	.w[data-collapsed] { height: auto; align-self: start; }
	.w[data-fullscreen] { position: fixed; inset: 16px; z-index: 400; width: auto; height: auto; box-shadow: 0 0 0 100vmax color-mix(in srgb, black 45%, transparent), var(--tr-elevation-4); }
	header { flex: none; display: flex; align-items: center; gap: 4px; min-height: 40px; box-sizing: border-box; padding: 4px 4px 4px 10px; border-bottom: 1px solid var(--tr-outline-variant); }
	.w[data-collapsed] header { border-bottom: 0; }
	.lead { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; align-self: stretch; }
	.lead[data-widget-handle] { cursor: grab; }
	.grip { display: inline-flex; color: var(--tr-on-surface-variant); }
	.ic { display: inline-flex; color: var(--tr-on-surface-variant); }
	.tt { min-width: 0; display: flex; flex-direction: column; justify-content: center; }
	.t { margin: 0; font-size: var(--tr-text-md, 0.9375rem); font-weight: 600; line-height: 1.25; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.st { font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.acts { flex: none; display: flex; align-items: center; gap: 2px; }
	.body { flex: 1; min-height: 0; overflow: auto; padding: 10px; box-sizing: border-box; }
	.body[hidden] { display: none; }
	.state { height: 100%; min-height: 80px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; text-align: center; color: var(--tr-on-surface-variant); }
	.err { display: inline-flex; color: var(--tr-danger-text, var(--tr-danger)); }
	.pop { padding: 10px 12px; max-width: min(320px, 80vw); box-sizing: border-box; }
	.help { margin: 0; line-height: 1.45; }
</style>
