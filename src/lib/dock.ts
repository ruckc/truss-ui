// #456: the layout model behind DockWorkspace, published as `@ruckc/truss-ui/dock`: plain JSON and pure functions, with no Svelte, no DOM
// and no dependency, so an app can build, check and transform a saved layout on the server. Every operation returns a new layout and
// leaves its input untouched; the component only ever calls these.

/** Which edge of a group a tab is split off to. */
export type DockSide = 'left' | 'right' | 'top' | 'bottom';

/** A tab group: the leaf of the layout tree. `tabs` are the app's tab ids in strip order; `active` is the one the group shows. */
export type DockGroup = { type: 'group'; id: string; tabs: string[]; active?: string };

/**
 * Children side by side (`row`) or stacked (`column`). `sizes` holds one weight per child; `normalize` scales them to add up to 100,
 * so they read as percentages.
 */
export type DockSplit = { type: 'split'; id: string; dir: 'row' | 'column'; sizes: number[]; children: DockNode[] };

export type DockNode = DockSplit | DockGroup;

/**
 * A saved workspace. `active` is the focused tab (the current tab of the focused group); `maximized` is the id of a group shown alone.
 * Tab ids the app no longer knows stay in it until the app prunes them (`prune`): the component only leaves them out of view.
 */
export type DockLayout = { version: 1; root: DockNode; active?: string; maximized?: string };

/** Where a tab goes: into a group (at `index`, or the end), or into a new group split off `side` of a group. */
export type DockTarget = { group: string; index?: number } | { group: string; side: DockSide };

/** What a DockWorkspace did, passed to its `onchange` with the new layout. */
export type DockChange =
	| { type: 'focus'; tab: string }
	| { type: 'close'; tab: string }
	| { type: 'move'; tab: string; group: string; index: number }
	| { type: 'split'; tab: string; group: string; side: DockSide }
	| { type: 'maximize'; group: string }
	| { type: 'restore' }
	| { type: 'resize'; split: string; sizes: number[] };

/** A hook that turns a layout saved by an older version (or in the app's own shape) into a version 1 layout. */
export type DockMigrate = (saved: unknown) => unknown;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const SIDES: readonly string[] = ['left', 'right', 'top', 'bottom'];

/** A deep copy of a node, reading plain values only (so a reactive proxy or a frozen object is fine as input). */
function copy(n: DockNode): DockNode {
	return n.type === 'group'
		? { type: 'group', id: n.id, tabs: [...n.tabs], ...(n.active !== undefined ? { active: n.active } : {}) }
		: { type: 'split', id: n.id, dir: n.dir, sizes: [...n.sizes], children: n.children.map(copy) };
}
const copyLayout = (l: DockLayout): DockLayout => tidy({ version: 1, root: copy(l.root), active: l.active, maximized: l.maximized });
/** Drops `active` and `maximized` when unset, so the JSON carries no `undefined` keys. */
function tidy(l: DockLayout): DockLayout {
	const out: DockLayout = { version: 1, root: l.root };
	if (l.active !== undefined) out.active = l.active;
	if (l.maximized !== undefined) out.maximized = l.maximized;
	return out;
}

/** Every node, parents before children, in layout order (left to right, top to bottom). */
function* walk(n: DockNode, parent?: DockSplit): Generator<{ node: DockNode; parent?: DockSplit }> {
	yield { node: n, parent };
	if (n.type === 'split') for (const c of n.children) yield* walk(c, n);
}

/** A new layout with one group holding `tabs` (the first one active). */
export function createLayout(tabs: string[] = [], groupId = 'g1'): DockLayout {
	const root: DockGroup = { type: 'group', id: groupId, tabs: [...new Set(tabs)] };
	if (tabs.length) root.active = tabs[0];
	return tidy({ version: 1, root, active: tabs[0] });
}

/** The groups in layout order (left to right, top to bottom). */
export function groups(layout: DockLayout): DockGroup[] {
	const out: DockGroup[] = [];
	for (const { node } of walk(layout.root)) if (node.type === 'group') out.push(node);
	return out;
}

/** Every open tab id, in layout order. */
export function tabsOf(layout: DockLayout): string[] {
	return groups(layout).flatMap((g) => g.tabs);
}

/** The group that holds tab `id`. */
export function findGroup(layout: DockLayout, id: string): DockGroup | undefined {
	return groups(layout).find((g) => g.tabs.includes(id));
}

/** The node (group or split) with this id. */
export function findNode(layout: DockLayout, nodeId: string): DockNode | undefined {
	for (const { node } of walk(layout.root)) if (node.id === nodeId) return node;
	return undefined;
}

/**
 * The group `step` places after (1) or before (-1) `groupId` in layout order, wrapping around, among the groups on screen (only the
 * maximized one while a group is maximized). `undefined` when there is no other group.
 */
export function neighbourGroup(layout: DockLayout, groupId: string, step: 1 | -1): string | undefined {
	const gs = groups(layout);
	const i = gs.findIndex((g) => g.id === groupId);
	if (i < 0 || gs.length < 2) return undefined;
	return gs[(i + step + gs.length) % gs.length].id;
}

/** The tabs on screen: each shown group's current tab (only the maximized group's while one is maximized). */
export function visibleTabs(layout: DockLayout): string[] {
	const all = groups(layout);
	const max = all.find((g) => g.id === layout.maximized);
	return (max ? [max] : all).map((g) => g.active ?? g.tabs[0]).filter((t): t is string => t !== undefined);
}

/** Node ids in use, and a maker of fresh ones (`g1`, `g2`, … and `s1`, …) that skips them. */
function ids(layout: DockLayout) {
	const used = new Set<string>();
	for (const { node } of walk(layout.root)) used.add(node.id);
	return (prefix: 'g' | 's') => {
		let n = 1;
		while (used.has(prefix + n)) n++;
		used.add(prefix + n);
		return prefix + n;
	};
}

/** Takes `id` out of its group (the group's `active` moves to the neighbour); returns the group and the index it had. */
function detach(layout: DockLayout, id: string): { group: DockGroup; index: number } | undefined {
	const group = findGroup(layout, id);
	if (!group) return undefined;
	const index = group.tabs.indexOf(id);
	group.tabs.splice(index, 1);
	if (group.active === id || group.active === undefined) {
		const next = group.tabs[index] ?? group.tabs[index - 1];
		if (next === undefined) delete group.active;
		else group.active = next;
	}
	return { group, index };
}

/**
 * Opens tab `id`, makes it active and focused. Without `where` it joins the focused group (else the first group) at the end; with a target
 * it goes there, as `moveTab` would. A tab that is already open is focused (or moved, when `where` is given).
 */
export function openTab(layout: DockLayout, id: string, where?: DockTarget): DockLayout {
	if (findGroup(layout, id)) return where ? moveTab(layout, id, where) : focusTab(layout, id);
	const next = copyLayout(layout);
	const into = (where && findNode(next, where.group)?.type === 'group' ? where.group : undefined) ?? (next.active !== undefined ? findGroup(next, next.active)?.id : undefined) ?? groups(next)[0].id;
	const group = findNode(next, into) as DockGroup;
	group.tabs.push(id);
	group.active = id;
	next.active = id;
	if (where && 'side' in where && group.tabs.length > 1) return splitWith(normalize(next), id, into, where.side);
	if (where && !('side' in where) && where.index !== undefined) return moveTab(normalize(next), id, where);
	if (next.maximized && next.maximized !== into) delete next.maximized;
	return normalize(next);
}

/** Closes tab `id`: its group shows the next tab (or the previous), an emptied group collapses, and focus stays in the group when it can. */
export function closeTab(layout: DockLayout, id: string): DockLayout {
	const next = copyLayout(layout);
	const from = detach(next, id);
	if (!from) return layout;
	if (next.active === id) {
		const a = from.group.active ?? groups(next).find((g) => g.active !== undefined)?.active;
		if (a === undefined) delete next.active;
		else next.active = a;
	}
	return normalize(next);
}

/**
 * Moves tab `id`: into a group at `index` (its position once moved; the end when left out), reordering when it is its own group, or into
 * a new group split off a side of a group (`{ group, side }`, see `splitWith`). The tab becomes active and focused. An unknown tab or
 * group leaves the layout as it is.
 */
export function moveTab(layout: DockLayout, id: string, target: DockTarget): DockLayout {
	if ('side' in target) return splitWith(layout, id, target.group, target.side);
	const next = copyLayout(layout);
	const to = findNode(next, target.group);
	if (to?.type !== 'group' || !findGroup(next, id)) return layout;
	detach(next, id);
	const at = Math.max(0, Math.min(to.tabs.length, target.index ?? to.tabs.length));
	to.tabs.splice(at, 0, id);
	to.active = id;
	next.active = id;
	if (next.maximized && next.maximized !== to.id) delete next.maximized;
	return normalize(next);
}

/**
 * Moves tab `id` into a new group on `side` of group `groupId`: beside it in the same split when that split runs the same way (the two
 * share the group's old size), otherwise in a new split that takes the group's place. A group cannot be split with its only tab.
 */
export function splitWith(layout: DockLayout, id: string, groupId: string, side: DockSide): DockLayout {
	const next = copyLayout(layout);
	const target = findNode(next, groupId);
	const from = findGroup(next, id);
	if (target?.type !== 'group' || !from || !SIDES.includes(side) || (from === target && target.tabs.length < 2)) return layout;
	const fresh = ids(next);
	detach(next, id);
	const group: DockGroup = { type: 'group', id: fresh('g'), tabs: [id], active: id };
	const dir = side === 'left' || side === 'right' ? 'row' : 'column';
	const before = side === 'left' || side === 'top';
	let parent: DockSplit | undefined;
	for (const w of walk(next.root)) if (w.node === target) parent = w.parent;
	if (parent && parent.dir === dir) {
		const i = parent.children.indexOf(target);
		const half = parent.sizes[i] / 2;
		parent.sizes.splice(i, 1, half, half);
		parent.children.splice(before ? i : i + 1, 0, group);
	} else {
		const split: DockSplit = { type: 'split', id: fresh('s'), dir, sizes: [50, 50], children: before ? [group, target] : [target, group] };
		if (parent) parent.children[parent.children.indexOf(target)] = split;
		else next.root = split;
	}
	next.active = id;
	delete next.maximized;
	return normalize(next);
}

/** Makes tab `id` its group's current tab and the focused one (restoring a maximized layout that hides it). */
export function focusTab(layout: DockLayout, id: string): DockLayout {
	const next = copyLayout(layout);
	const group = findGroup(next, id);
	if (!group) return layout;
	group.active = id;
	next.active = id;
	if (next.maximized && next.maximized !== group.id) delete next.maximized;
	return tidy(next);
}

/** Shows one group alone: `target` is a group id or a tab id (its group); left out, the focused tab's group. */
export function maximize(layout: DockLayout, target?: string): DockLayout {
	const key = target ?? layout.active;
	if (key === undefined) return layout;
	const node = findNode(layout, key);
	const group = node?.type === 'group' ? node : findGroup(layout, key);
	if (!group) return layout;
	return tidy({ ...copyLayout(layout), maximized: group.id });
}

/** Brings back the whole layout after `maximize`. */
export function restore(layout: DockLayout): DockLayout {
	return tidy({ ...copyLayout(layout), maximized: undefined });
}

/**
 * Sets the sizes of split `splitId`'s children. With `childIds`, only those children are resized: they keep the share they had between
 * them, divided as `sizes` says, and the others (children DockWorkspace does not show, say) keep theirs.
 */
export function resize(layout: DockLayout, splitId: string, sizes: number[], childIds?: string[]): DockLayout {
	const next = copyLayout(layout);
	const split = findNode(next, splitId);
	if (split?.type !== 'split') return layout;
	const idx = childIds ? childIds.map((c) => split.children.findIndex((n) => n.id === c)) : split.children.map((_, i) => i);
	if (idx.length !== sizes.length || idx.some((i) => i < 0) || sizes.some((s) => !Number.isFinite(s) || s < 0)) return layout;
	const share = idx.reduce((t, i) => t + split.sizes[i], 0);
	const sum = sizes.reduce((t, s) => t + s, 0) || 1;
	idx.forEach((i, k) => (split.sizes[i] = (sizes[k] / sum) * share));
	return normalize(next);
}

/**
 * The layout without the tabs `keep` rejects (tab ids the app no longer knows), normalised. DockWorkspace shows this view and keeps
 * the full layout; call it yourself to drop such tabs for good. Nested splits that run the same way are left nested, so every node in
 * the view has the id it has in the full layout.
 */
export function prune(layout: DockLayout, keep: (id: string) => boolean): DockLayout {
	const next = copyLayout(layout);
	for (const g of groups(next)) g.tabs = g.tabs.filter(keep);
	return normalize(next, { flatten: false });
}

/**
 * Repairs a layout so it is valid and minimal: duplicate tab ids keep their first place, emptied groups collapse (an empty root group
 * stays, so there is always somewhere to open a tab), a split with one child gives way to it, a split inside a split that runs the same
 * way merges into it (unless `flatten: false`), sizes that are missing or not positive become the average and all are scaled to add up to
 * 100, duplicate node ids are renamed, and `active` and `maximized` are dropped or repaired when they point nowhere.
 */
export function normalize(layout: DockLayout, opts: { flatten?: boolean } = {}): DockLayout {
	const flatten = opts.flatten !== false;
	const seenTabs = new Set<string>();
	const seenIds = new Set<string>();
	const renamed: DockNode[] = [];
	const claim = (n: DockNode) => {
		if (typeof n.id !== 'string' || !n.id || seenIds.has(n.id)) renamed.push(n);
		else seenIds.add(n.id);
	};
	const fix = (n: DockNode): DockNode | null => {
		if (n.type === 'group') {
			const tabs = n.tabs.filter((t) => typeof t === 'string' && !seenTabs.has(t) && (seenTabs.add(t), true));
			if (!tabs.length) return null;
			const g: DockGroup = { type: 'group', id: n.id, tabs, active: n.active !== undefined && tabs.includes(n.active) ? n.active : tabs[0] };
			claim(g);
			return g;
		}
		const kids: { node: DockNode; size: number }[] = [];
		const valid = n.sizes.filter((s) => Number.isFinite(s) && s > 0);
		const avg = valid.length ? valid.reduce((t, s) => t + s, 0) / valid.length : 1;
		n.children.forEach((c, i) => {
			const node = fix(c);
			const s = n.sizes[i];
			if (node) kids.push({ node, size: Number.isFinite(s) && s > 0 ? s : avg });
		});
		if (!kids.length) return null;
		if (kids.length === 1) return kids[0].node;
		const split: DockSplit = { type: 'split', id: n.id, dir: n.dir, sizes: [], children: [] };
		for (const k of kids) {
			if (flatten && k.node.type === 'split' && k.node.dir === n.dir) {
				const inner = k.node;
				const sum = inner.sizes.reduce((t, s) => t + s, 0);
				inner.children.forEach((c, i) => { split.children.push(c); split.sizes.push((inner.sizes[i] / sum) * k.size); });
				seenIds.delete(inner.id);
			} else {
				split.children.push(k.node);
				split.sizes.push(k.size);
			}
		}
		const sum = split.sizes.reduce((t, s) => t + s, 0);
		split.sizes = split.sizes.map((s) => (s / sum) * 100);
		claim(split);
		return split;
	};
	const src = copy(layout.root);
	const root: DockNode = fix(src) ?? { type: 'group', id: src.type === 'group' && src.id ? src.id : 'g1', tabs: [] };
	// an empty root is all that is left: nothing else needs a new id
	if (root.type === 'group' && !root.tabs.length) renamed.length = 0;
	const out: DockLayout = { version: 1, root };
	if (renamed.length) {
		const fresh = ids(out);
		for (const n of renamed) n.id = fresh(n.type === 'group' ? 'g' : 's');
	}
	const all = groups(out);
	const holder = layout.active === undefined ? undefined : all.find((g) => g.tabs.includes(layout.active!));
	if (holder) {
		holder.active = layout.active;
		out.active = layout.active;
	} else {
		const first = all.find((g) => g.active !== undefined);
		if (first) out.active = first.active;
	}
	if (layout.maximized !== undefined && all.some((g) => g.id === layout.maximized) && all.length > 1) out.maximized = layout.maximized;
	return tidy(out);
}

/**
 * What is wrong with a value as a saved layout, one message per problem with its path (`root.children[1].sizes: …`); empty when it is a
 * valid version 1 layout that `normalize` would leave as it is, apart from sizes that do not add up to 100 and nesting it could merge.
 */
export function validate(value: unknown): string[] {
	const errors: string[] = [];
	shape(value, errors);
	if (errors.length) return errors;
	const l = value as DockLayout;
	const nodeIds = new Set<string>();
	const tabIds = new Set<string>();
	for (const { node } of walk(l.root)) {
		if (nodeIds.has(node.id)) errors.push(`duplicate node id "${node.id}"`);
		nodeIds.add(node.id);
		if (node.type === 'split') {
			if (node.sizes.some((s) => !Number.isFinite(s) || s <= 0)) errors.push(`split "${node.id}": sizes must be positive numbers`);
			if (node.children.length < 2) errors.push(`split "${node.id}" has a single child`);
			continue;
		}
		for (const t of node.tabs) {
			if (tabIds.has(t)) errors.push(`tab "${t}" is open twice`);
			tabIds.add(t);
		}
		if (node.active !== undefined && !node.tabs.includes(node.active)) errors.push(`group "${node.id}": active "${node.active}" is not one of its tabs`);
		if (!node.tabs.length && node !== l.root) errors.push(`group "${node.id}" is empty`);
	}
	if (l.active !== undefined && !tabIds.has(l.active)) errors.push(`active "${l.active}" is not an open tab`);
	if (l.maximized !== undefined && findNode(l, l.maximized)?.type !== 'group') errors.push(`maximized "${l.maximized}" is not a group`);
	return errors;
}

/** The structural checks: types, required fields and array lengths. */
function shape(value: unknown, errors: string[]) {
	if (!isObj(value)) return void errors.push('layout: expected an object');
	if (value.version !== 1) errors.push(`version: expected 1, got ${JSON.stringify(value.version)}`);
	if (value.active !== undefined && typeof value.active !== 'string') errors.push('active: expected a string');
	if (value.maximized !== undefined && typeof value.maximized !== 'string') errors.push('maximized: expected a string');
	const node = (n: unknown, path: string): void => {
		if (!isObj(n)) return void errors.push(`${path}: expected a group or a split`);
		if (typeof n.id !== 'string' || !n.id) errors.push(`${path}.id: expected a non-empty string`);
		if (n.type === 'group') {
			if (!Array.isArray(n.tabs) || n.tabs.some((t) => typeof t !== 'string')) errors.push(`${path}.tabs: expected an array of strings`);
			if (n.active !== undefined && typeof n.active !== 'string') errors.push(`${path}.active: expected a string`);
		} else if (n.type === 'split') {
			if (n.dir !== 'row' && n.dir !== 'column') errors.push(`${path}.dir: expected "row" or "column"`);
			if (!Array.isArray(n.children) || !n.children.length) return void errors.push(`${path}.children: expected a non-empty array`);
			if (!Array.isArray(n.sizes) || n.sizes.length !== n.children.length || n.sizes.some((s) => typeof s !== 'number'))
				errors.push(`${path}.sizes: expected ${n.children.length} numbers`);
			n.children.forEach((c, i) => node(c, `${path}.children[${i}]`));
		} else errors.push(`${path}.type: expected "group" or "split"`);
	};
	node(value.root, 'root');
}

/**
 * Reads a saved layout: a version 1 layout is normalised; anything else goes through `hook` first (the app's migration from an older
 * shape). What still is not a layout comes back as an empty one (`createLayout()`), so a corrupt saved value never breaks the page.
 */
export function migrate(saved: unknown, hook?: DockMigrate): DockLayout {
	let v = saved;
	if (hook && !(isObj(v) && v.version === 1)) v = hook(v);
	const errors: string[] = [];
	shape(v, errors);
	return errors.length ? createLayout() : normalize(v as DockLayout);
}
