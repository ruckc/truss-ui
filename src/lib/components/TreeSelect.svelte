<script module lang="ts">
	export type TreeSelectLabels = {
		/** Text of the trigger when nothing is selected (when no `placeholder` is given). */
		placeholder: string;
		/** Accessible name of the clear button. */
		clear: string;
		/** Accessible name of the tree when the control has no name. */
		options: string;
		/** Text shown when there are no nodes. */
		noOptions: string;
	};
	const DEFAULTS: TreeSelectLabels = { placeholder: 'Select…', clear: 'Clear', options: 'Options', noOptions: 'No options' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { tick } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import type { HTMLAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';
	import Button from './Button.svelte';
	import Popover from './Popover.svelte';
	import Tree from './Tree.svelte';
	import type { TreeNode } from '../types.js';
	import { ariaInvalid, describe, issueText, type FieldIssue } from '../field.js';

	/** `class` and any other attribute (`data-testid`, `id`, `aria-describedby`, ...) go to the trigger `<button>` (the control), not the wrapper; `fieldClass` and `fieldAttrs` go to the outer `.tr-field` `<div>`. */
	let {
		nodes,
		value = $bindable(),
		expanded = $bindable([]),
		multiple = false,
		leafOnly = false,
		clearable = true,
		fullPath = true,
		separator = ' / ',
		loadChildren,
		label,
		ariaLabel,
		'aria-label': ariaLabelAttr,
		treeLabel,
		placeholder,
		disabled = false,
		error,
		issues,
		name: formName,
		size = 'md',
		popoverWidth = 'trigger',
		popoverMinWidth,
		popoverMaxWidth,
		wrapLabels,
		defaultValue: _dv,
		type: _t,
		onchange,
		fieldClass,
		fieldAttrs,
		class: klass = '',
		labels,
		...rest
	}: Omit<HTMLButtonAttributes, 'children' | 'type' | 'role' | 'disabled' | 'value' | 'class' | 'onchange' | 'onclick' | 'onkeydown' | 'aria-haspopup' | 'aria-expanded' | 'aria-controls' | 'aria-labelledby' | 'multiple' | 'defaultValue'> & {
		/** The hierarchy, as for `Tree`. Disabled nodes cannot be chosen. */
		nodes: TreeNode[];
		/** Single mode: the chosen node's id (`undefined` while nothing is chosen). With `multiple`: the ids of the chosen leaf nodes. Bindable. */
		value?: string | string[] | null;
		/** The ids of the open branches (bindable). The branches above the chosen node open themselves when the list opens. */
		expanded?: string[];
		/** Choose several: every node has a tri-state checkbox (checking a branch checks the leaves below it) and the list stays open. `value` is then an array of leaf ids. A `.as('select multiple')` spread sets it. */
		multiple?: boolean;
		/** Single mode: only a node without children can be chosen (a cascader); picking a branch opens or closes it instead. */
		leafOnly?: boolean;
		/** Show a clear button while something is chosen. Defaults to true. */
		clearable?: boolean;
		/** Single mode: show the chosen node with the labels of the branches above it (`Europe / France`). Defaults to true. */
		fullPath?: boolean;
		/** Between the labels of a path. Defaults to ` / `. */
		separator?: string;
		/** Lazy children for nodes with `hasChildren`, as for `Tree`. A node loaded this way is shown by its own label once chosen. */
		loadChildren?: (node: TreeNode) => Promise<TreeNode[]>;
		label?: string;
		/** Accessible name. Wins over `label` for the name. */
		ariaLabel?: string;
		/** The standard attribute, the same as `ariaLabel`. */
		'aria-label'?: string;
		/** Accessible name of the tree in the dropdown. Defaults to the control's name. */
		treeLabel?: string;
		placeholder?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<TreeSelectLabels>;
		disabled?: boolean;
		error?: string;
		/** Validation issues (SvelteKit remote `form()`: `issues={f.place.issues()}`). Shown as the error text; the trigger gets `aria-invalid` and `aria-describedby`. `error` wins when both are set. */
		issues?: FieldIssue[];
		/** Form field name. Hidden `<input>`s carry the chosen id (one per id with `multiple`), so a native form post submits the choice (the trigger itself never posts). Use with `{...f.place.as('select')}`. */
		name?: string;
		size?: 'sm' | 'md' | 'lg';
		/**
		 * How wide the dropdown is:
		 * - `'trigger'` (the default): exactly the control's width, at least `popoverMinWidth`.
		 * - `'min-trigger'`: at least the control's width and `popoverMinWidth`; a long row may widen it (the popover's own shrink-to-fit width).
		 * - `'content'`: as wide as the longest row shown (it grows as branches open) (`max-content`), at least the control's width and `popoverMinWidth`, at most
		 *   `popoverMaxWidth` (default: the viewport less 8px), where longer labels wrap (`wrapLabels`) or are cut off.
		 * - a number: that many px (only `popoverMinWidth`, when set, is a floor).
		 *
		 * The viewport (less 8px) always caps it, and it flips and clamps like any `Popover`.
		 */
		popoverWidth?: 'trigger' | 'min-trigger' | 'content' | number;
		/** The narrowest the dropdown gets, in px. Default 240 (no floor for a numeric `popoverWidth`). */
		popoverMinWidth?: number;
		/** The widest the dropdown gets: a number (px) or a CSS length or percentage (`'32rem'`, `'90vw'`; `'none'` adds no cap of its own). Never wider than the viewport less 8px. The control's width and `popoverMinWidth` win over it. */
		popoverMaxWidth?: number | string;
		/** `true`: long node labels wrap onto more lines (breaking long words if they must) instead of being cut off with an ellipsis; the chevron, checkbox and icon stay level with the first line, and the indent is kept. `false`: one line each, cut off with an ellipsis. Unset: the same as `false` (TreeSelect's look before `wrapLabels`). */
		wrapLabels?: boolean;
		/** Ignored (a `.as()` spread may carry it). */
		defaultValue?: unknown;
		/** Ignored (a `.as()` spread may carry it). */
		type?: string;
		/** Called with the new value after a user change. */
		onchange?: (value: string | string[] | undefined) => void;
		/** Extra class for the outer `.tr-field` wrapper `<div>`. */
		fieldClass?: string;
		/** Attributes for the outer `.tr-field` wrapper `<div>`. */
		fieldAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'>;
		class?: string;
	} = $props();
	const L = useLabels('TreeSelect', DEFAULTS, () => labels);

	const uid = $props.id();
	const name = $derived(ariaLabel ?? ariaLabelAttr);
	const err = $derived(error ?? issueText(issues));
	const invalid = $derived(!!err || ariaInvalid(rest['aria-invalid']));
	const fieldId = $derived(fieldAttrs?.id ?? `${uid}-field`);
	const treeId = `${uid}-tree`;
	let open = $state(false);
	let control = $state<HTMLElement>();
	let trigger = $state<HTMLButtonElement>();

	const asArray = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : v == null || v === '' ? [] : [String(v)]);
	const ids = $derived(multiple ? asArray(value) : asArray(value).slice(0, 1));
	const single = $derived(ids[0]);

	type Info = { label: string; path: string[]; parents: string[] };
	const known = new SvelteMap<string, Info>();
	const index = $derived.by(() => {
		const m = new Map<string, Info>();
		const walk = (list: TreeNode[], path: string[], parents: string[]) => {
			for (const n of list) {
				m.set(n.id, { label: n.label, path: [...path, n.label], parents });
				if (n.children) walk(n.children, [...path, n.label], [...parents, n.id]);
			}
		};
		walk(nodes, [], []);
		return m;
	});
	const infoOf = (id: string) => index.get(id) ?? known.get(id);
	const text = (id: string) => { const i = infoOf(id); return i ? (multiple || !fullPath ? i.label : i.path.join(separator)) : id; };
	const shown = $derived(ids.map(text).join(', '));

	const expandable = (n: TreeNode) => !!n.children?.length || !!n.hasChildren;
	function commit(next: string[]) {
		value = multiple ? next : next[0];
		onchange?.(multiple ? next : next[0]);
	}
	const leaves = (n: TreeNode): string[] => (n.children?.length ? n.children.flatMap(leaves) : [n.id]);
	function onselect(n: TreeNode) {
		if (multiple) { // a click or Enter toggles the node's leaves
			const l = leaves(n);
			commit(l.every((id) => ids.includes(id)) ? ids.filter((x) => !l.includes(x)) : [...new Set([...ids, ...l])]);
			return;
		}
		if (leafOnly && expandable(n)) { expanded = expanded.includes(n.id) ? expanded.filter((x) => x !== n.id) : [...expanded, n.id]; return; }
		known.set(n.id, { label: n.label, path: [n.label], parents: [] });
		if (n.id !== single) commit([n.id]);
		close();
	}
	const setChecked = (v: string[]) => commit(v);

	async function show() {
		if (disabled) return;
		const reveal = ids.flatMap((id) => infoOf(id)?.parents ?? []);
		if (reveal.length) expanded = [...new Set([...expanded, ...reveal])];
		open = true;
		await tick();
		const root = document.getElementById(treeId);
		(root?.querySelector<HTMLElement>('[role="treeitem"][aria-selected="true"]') ?? root?.querySelector<HTMLElement>('[role="treeitem"][tabindex="0"]') ?? root?.querySelector<HTMLElement>('[role="treeitem"]'))?.focus();
	}
	function close(refocus = true) {
		open = false;
		if (refocus) trigger?.focus();
	}
	function onTriggerKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); show(); }
	}
	function clear() {
		commit([]);
		trigger?.focus();
	}
</script>

<div {...fieldAttrs} id={fieldId} class={['tr-field', fieldClass, fieldAttrs?.class]}>
	{#if label}<span class="tr-label" id="{uid}-label">{label}</span>{/if}
	<div class="tr-control" bind:this={control} data-size={size} data-trail={clearable && ids.length > 0 && !disabled} data-invalid={invalid} data-disabled={disabled}>
		<button
			{...rest} bind:this={trigger} type="button" class={['trigger', klass]} {disabled}
			role="combobox" aria-haspopup="tree" aria-expanded={open} aria-controls={treeId}
			aria-label={name} aria-labelledby={label && !name ? `${uid}-label` : undefined}
			aria-invalid={invalid || undefined} aria-describedby={describe(rest['aria-describedby'], err && `${uid}-err`)}
			onclick={() => (open ? close() : show())} onkeydown={onTriggerKey}
		>
			<span class="value" data-placeholder={!ids.length}>{ids.length ? shown : (placeholder ?? L.placeholder)}</span>
			<Icon name="chevron-down" />
		</button>
		{#if clearable && ids.length > 0 && !disabled}
			<Button variant="minimal" intent="neutral" size="sm" icon="cross" aria-label={L.clear} tabindex={-1} onclick={clear} />
		{/if}
	</div>
	{#if formName}{#if multiple}{#each ids as id (id)}<input type="hidden" name={formName} value={id} {disabled} />{/each}{:else}<input type="hidden" name={formName} value={single ?? ''} {disabled} />{/if}{/if}
	{#if err}<div class="tr-hint" id="{uid}-err" data-error="true">{err}</div>{/if}

	<Popover bind:open fixed anchor={control} owner={fieldId} matchWidth={popoverWidth === 'trigger'} width={popoverWidth === 'content' || typeof popoverWidth === 'number' ? popoverWidth : undefined}
		minWidth={typeof popoverWidth === 'number' ? popoverMinWidth : (popoverMinWidth ?? 240)} maxWidth={popoverMaxWidth} onclose={(r) => r && trigger?.focus()}>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="pop" data-wrap={wrapLabels} onkeydown={(e) => { if (e.key === 'Tab') close(false); }}>
			{#if nodes.length}
				<Tree
					id={treeId} {nodes} label={treeLabel ?? name ?? label ?? L.options} bind:expanded {loadChildren} height="min(18rem, 60vh)"
					multiple={false} checkable={multiple} bind:selected={() => single, () => {}} bind:checked={() => ids, setChecked} {onselect}
				/>
			{:else}<div class="empty">{L.noOptions}</div>{/if}
		</div>
	</Popover>
</div>

<style>
	.trigger {
		display: flex; align-items: center; gap: 6px; flex: 1; min-width: 0; height: calc(var(--tr-control-h) - 2px); padding: 0; border: 0; outline: 0; background: none;
		color: var(--tr-on-surface); font: inherit; font-size: max(1em, var(--tr-text-input-min)); text-align: left; cursor: pointer;
	}
	.trigger:disabled { cursor: not-allowed; }
	.tr-control[data-size='sm'] { min-height: var(--tr-control-h-sm); }
	.tr-control[data-size='sm'] .trigger { font-size: max(var(--tr-text-sm), var(--tr-text-input-min)); }
	.tr-control[data-size='lg'] { min-height: var(--tr-control-h-lg); }
	.value { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.value[data-placeholder='true'] { color: var(--tr-placeholder); }
	.trigger :global(svg) { flex: none; color: var(--tr-on-surface-variant); }
	.pop { overflow: hidden; border-radius: var(--tr-radius-md); }
	/* wrapLabels: a row grows with its label; the first line stays where a one-line row has it, and the chevron, checkbox, icon, badge and actions stay level with it */
	.pop[data-wrap='true'] :global([role='treeitem']) { height: auto; min-height: var(--tr-tree-row-h); align-items: flex-start; }
	.pop[data-wrap='true'] :global([role='treeitem'] > .lbl) { white-space: normal; overflow-wrap: anywhere; padding-block: calc((var(--tr-tree-row-h) - 1lh) / 2); }
	.pop[data-wrap='true'] :global([role='treeitem'] > .tw) { margin-block: calc((var(--tr-tree-row-h) - 20px) / 2); }
	.pop[data-wrap='true'] :global([role='treeitem'] > .tr-icon) { flex: none; margin-block: calc((var(--tr-tree-row-h) - 16px) / 2); }
	.pop[data-wrap='true'] :global([role='treeitem'] > .tr-badge) { margin-block: calc((var(--tr-tree-row-h) - var(--tr-badge-h)) / 2); }
	.pop[data-wrap='true'] :global([role='treeitem'] > :is(.ck, .acts)) { height: var(--tr-tree-row-h); align-items: center; }
	.empty { padding: 12px; color: var(--tr-on-surface-variant); }
</style>
