<script module lang="ts">
	export type WidgetLabels = {
		/** Header button that moves the widget up (edit mode). */
		moveUp: string;
		/** Header button that moves the widget down (edit mode). */
		moveDown: string;
		/** Accessible name of the overflow menu shown when the widget is narrow. */
		actions: string;
		/** Help button, and its menu entry. */
		help: string;
		/** Accessible name of the help popover; `title` is the widget's title. */
		helpOf: (title: string) => string;
		/** Settings button, and its menu entry. */
		settings: string;
		/** Name of the settings popover and drawer. */
		settingsOf: (title: string) => string;
		/** Button that makes the widget fill the screen. */
		fullscreen: string;
		/** Button that leaves fullscreen. */
		exitFullscreen: string;
		/** Button that unfolds a collapsed widget. */
		expand: string;
		/** Button that folds the widget to its header. */
		collapse: string;
		/** Button that removes the widget (edit mode). */
		remove: string;
		/** Title of the remove confirmation. */
		removeTitle: string;
		/** Text of the remove confirmation when `confirmRemove` is not a string. */
		removeConfirm: (title: string) => string;
		/** Cancel button of the remove confirmation. */
		cancel: string;
		/** Screen-reader name of the loading spinner. */
		loading: (title: string) => string;
		/** Error text when `error` is `true`. */
		error: string;
		/** Retry button next to the error. */
		retry: string;
		/** Title of the empty state. */
		empty: string;
	};
	const DEFAULTS: WidgetLabels = {
		moveUp: 'Move up',
		moveDown: 'Move down',
		actions: 'Widget actions',
		help: 'Help',
		helpOf: (title) => `Help: ${title}`,
		settings: 'Settings',
		settingsOf: (title) => `Settings: ${title}`,
		fullscreen: 'Fullscreen',
		exitFullscreen: 'Exit fullscreen',
		expand: 'Expand',
		collapse: 'Collapse',
		remove: 'Remove',
		removeTitle: 'Remove widget',
		removeConfirm: (title) => `Remove ${title} from the dashboard?`,
		cancel: 'Cancel',
		loading: (title) => `Loading ${title}`,
		error: 'Something went wrong.',
		retry: 'Retry',
		empty: 'Nothing to show'
	};
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import Alert from './Alert.svelte';
	import Button from './Button.svelte';
	import Drawer from './Drawer.svelte';
	import EmptyState from './EmptyState.svelte';
	import Icon from '../icons/Icon.svelte';
	import { scrollFocus } from '../scrollfocus.js';
	import MenuButton from './MenuButton.svelte';
	import Popover from './Popover.svelte';
	import Spinner from './Spinner.svelte';
	import type { WidgetAction } from '../dashboard.js';
	import type { IconSource, MenuEntry } from '../types.js';
	import { useLabels } from '../labels.js';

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
		labels,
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
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<WidgetLabels>;
		children?: Snippet;
	} = $props();

	const L = useLabels('Widget', DEFAULTS, () => labels);
	const uid = $props.id();
	let root: HTMLElement;
	let head = $state<HTMLElement>();
	let width = $state(Infinity);
	let helpOpen = $state(false);
	let settingsOpen = $state(false);
	let removeOpen = $state(false);
	/** Return focus to a header action (the overflow menu button when the actions are collapsed into it). */
	const refocus = (label: string) => (head?.querySelector<HTMLElement>(`[aria-label="${label}"], [aria-label="${L.actions}"]`))?.focus();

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
		...(help ? [{ label: L.help, icon: 'help', onselect: toggleHelp }] : []),
		...(hasSettings ? [{ label: L.settings, icon: 'cog', onselect: openSettings }] : []),
		...(expandable ? [{ label: fullscreen ? L.exitFullscreen : L.fullscreen, icon: fullscreen ? 'minimize' : 'expand', onselect: () => (fullscreen = !fullscreen) }] : []),
		...(collapsible && !fullscreen ? [{ label: collapsed ? L.expand : L.collapse, icon: collapsed ? 'chevron-down' : 'chevron-up', onselect: () => (collapsed = !collapsed) }] : []),
		...(editing && removable ? [{ label: L.remove, icon: 'trash', danger: true, onselect: askRemove }] : [])
	]);

	const errorText = $derived(typeof error === 'string' ? error : L.error);
	const removeText = $derived(typeof confirmRemove === 'string' ? confirmRemove : L.removeConfirm(title));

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
			{#if editing && onmoveup}<Button variant="minimal" intent="neutral" size="sm" icon="arrow-up" disabled={first} aria-label={L.moveUp} onclick={onmoveup} />{/if}
			{#if editing && onmovedown}<Button variant="minimal" intent="neutral" size="sm" icon="arrow-down" disabled={last} aria-label={L.moveDown} onclick={onmovedown} />{/if}
			{#if narrow}
				{#if entries.length}<MenuButton label={L.actions} icon="more" iconOnly variant="minimal" size="sm" align="end" items={entries} />{/if}
			{:else}
				{#each actions as a (a.id)}
					{#if a.icon}
						<Button variant="minimal" intent="neutral" size="sm" icon={a.icon} disabled={a.disabled} aria-label={a.label} onclick={a.onselect} />
					{:else}
						<Button variant="minimal" intent="neutral" size="sm" disabled={a.disabled} onclick={a.onselect}>{a.label}</Button>
					{/if}
				{/each}
				{#if help}<Button variant="minimal" intent="neutral" size="sm" icon="help" aria-label={L.help} aria-haspopup="dialog" aria-expanded={helpOpen} onclick={toggleHelp} />{/if}
				{#if hasSettings}<Button variant="minimal" intent="neutral" size="sm" icon="cog" aria-label={L.settings} aria-haspopup={onsettings ? undefined : 'dialog'} aria-expanded={onsettings ? undefined : settingsOpen} onclick={openSettings} />{/if}
				{#if expandable}<Button variant="minimal" intent="neutral" size="sm" icon={fullscreen ? 'minimize' : 'expand'} aria-label={fullscreen ? L.exitFullscreen : L.fullscreen} onclick={() => (fullscreen = !fullscreen)} />{/if}
				{#if collapsible && !fullscreen}<Button variant="minimal" intent="neutral" size="sm" icon={collapsed ? 'chevron-down' : 'chevron-up'} aria-label={collapsed ? L.expand : L.collapse} aria-expanded={!collapsed} aria-controls="{uid}-b" onclick={() => (collapsed = !collapsed)} />{/if}
				{#if editing && removable}<Button variant="minimal" intent="danger" size="sm" icon="trash" aria-label={L.remove} onclick={askRemove} />{/if}
			{/if}
		</div>
	</header>
	<div class="body" id="{uid}-b" {@attach scrollFocus(() => ({ labelledby: `${uid}-t` }))} hidden={!open} aria-busy={loading || undefined}>
		{#if loading}
			<div class="state" role="status"><Spinner size={28} label={L.loading(title)} /></div>
		{:else if error}
			<div class="state" role="alert">
				<span class="err"><Icon name="error" size={20} /></span>
				<span>{errorText}</span>
				{#if onretry}<Button size="sm" variant="outlined" intent="neutral" icon="refresh" onclick={onretry}>{L.retry}</Button>{/if}
			</div>
		{:else if empty}
			<EmptyState icon="inbox" title={L.empty} description={typeof empty === 'string' ? empty : undefined} />
		{:else}
			{@render children?.()}
		{/if}
	</div>
</section>

{#if help}
	<Popover bind:open={helpOpen} fixed anchor={head} placement="bottom" align="end" onclose={(r) => r && refocus(L.help)}>
		<div class="pop" role="dialog" aria-label={L.helpOf(title)}>
			{#if typeof help === 'string'}<p class="help">{help}</p>{:else}{@render help()}{/if}
		</div>
	</Popover>
{/if}
{#if settings && settingsIn === 'popover'}
	<Popover bind:open={settingsOpen} fixed anchor={head} placement="bottom" align="end" onclose={(r) => r && refocus(L.settings)}>
		<div class="pop" role="dialog" aria-label={L.settingsOf(title)}>{@render settings()}</div>
	</Popover>
{/if}
{#if settings && settingsIn === 'drawer'}
	<Drawer bind:open={settingsOpen} title={L.settingsOf(title)} size="sm">{@render settings()}</Drawer>
{/if}
{#if confirmRemove}
	<Alert bind:open={removeOpen} title={L.removeTitle} intent="danger" confirmLabel={L.remove} cancelLabel={L.cancel} onconfirm={() => onremove?.()}>{removeText}</Alert>
{/if}

<style>
	.w {
		position: relative; box-sizing: border-box; display: flex; flex-direction: column; width: 100%; height: 100%; min-width: 0; min-height: 0; overflow: hidden;
		background: var(--tr-card-bg, var(--tr-surface-container-low)); color: var(--tr-on-surface); border: 1px solid var(--tr-card-border-color, var(--tr-outline-variant)); border-radius: var(--tr-radius-card, var(--tr-radius-md));
	}
	.w[data-collapsed] { height: auto; align-self: start; }
	.w[data-fullscreen] { position: fixed; inset: 16px; z-index: 400; width: auto; height: auto; box-shadow: 0 0 0 100vmax var(--tr-scrim), var(--tr-elevation-4); }
	header { flex: none; display: flex; align-items: center; gap: 4px; min-height: var(--tr-widget-header-h); box-sizing: border-box; padding: 4px 4px 4px 10px; border-bottom: 1px solid var(--tr-outline-variant); }
	.w[data-collapsed] header { border-bottom: 0; }
	.lead { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; align-self: stretch; }
	.lead[data-widget-handle] { cursor: grab; }
	.grip { display: inline-flex; color: var(--tr-on-surface-variant); }
	.ic { display: inline-flex; color: var(--tr-on-surface-variant); }
	.tt { min-width: 0; display: flex; flex-direction: column; justify-content: center; }
	.t { margin: 0; font-size: var(--tr-text-md, 0.9375rem); font-weight: 600; line-height: 1.25; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.st { font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	/* the icon buttons sit at least 24px apart centre to centre (WCAG 2.5.8 spacing): 2px apart, 4px once compact makes them 20px (#292) */
	.acts { flex: none; display: flex; align-items: center; gap: max(2px, calc(24px - var(--tr-control-h-sm))); }
	.body:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; }
	.body { flex: 1; min-height: 0; overflow: auto; padding: 10px; box-sizing: border-box; }
	.body[hidden] { display: none; }
	.state { height: 100%; min-height: 80px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; text-align: center; color: var(--tr-on-surface-variant); }
	.err { display: inline-flex; color: var(--tr-danger-text, var(--tr-danger)); }
	.pop { padding: 10px 12px; max-width: min(320px, 80vw); box-sizing: border-box; }
	.help { margin: 0; line-height: 1.45; }
</style>
