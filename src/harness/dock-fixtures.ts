// #456: the layouts and tab descriptors the DockWorkspace harness and its specs use.
import type { DockLayout, DockTab } from '#lib';

/** Layouts by name; the specs' `layout` option picks one. */
export const DOCK_LAYOUTS: Record<string, DockLayout> = {
	single: { version: 1, root: { type: 'group', id: 'g1', tabs: ['a', 'b', 'c'], active: 'a' }, active: 'a' },
	split: {
		version: 1,
		root: { type: 'split', id: 's1', dir: 'row', sizes: [50, 50], children: [{ type: 'group', id: 'g1', tabs: ['a', 'b'], active: 'a' }, { type: 'group', id: 'g2', tabs: ['c'], active: 'c' }] },
		active: 'a'
	},
	nested: {
		version: 1,
		root: {
			type: 'split', id: 's1', dir: 'row', sizes: [60, 40],
			children: [
				{ type: 'group', id: 'g1', tabs: ['a', 'b'], active: 'a' },
				{ type: 'split', id: 's2', dir: 'column', sizes: [50, 50], children: [{ type: 'group', id: 'g2', tabs: ['c'], active: 'c' }, { type: 'group', id: 'g3', tabs: ['d', 'e'], active: 'd' }] }
			]
		},
		active: 'a'
	},
	// tab ids the app does not know (no descriptor): `ghost` beside known tabs, and a group that holds only `phantom`
	unknown: {
		version: 1,
		root: {
			type: 'split', id: 's1', dir: 'row', sizes: [40, 30, 30],
			children: [{ type: 'group', id: 'g1', tabs: ['a', 'ghost', 'b'], active: 'a' }, { type: 'group', id: 'g9', tabs: ['phantom'], active: 'phantom' }, { type: 'group', id: 'g2', tabs: ['c'], active: 'c' }]
		},
		active: 'a'
	},
	empty: { version: 1, root: { type: 'group', id: 'g1', tabs: [] } },
	// hidden tabs next to the shown ones: `ghost` first in g1, `constructor` (an id an object prototype has) in it too, and g2 holding only
	// `phantom`, so the view skips the column split s2 and shows s1 as [g1, g3]
	hidden: {
		version: 1,
		root: {
			type: 'split', id: 's1', dir: 'row', sizes: [50, 50],
			children: [
				{ type: 'group', id: 'g1', tabs: ['ghost', 'a', 'constructor', 'b'], active: 'a' },
				{ type: 'split', id: 's2', dir: 'column', sizes: [50, 50], children: [{ type: 'group', id: 'g2', tabs: ['phantom'], active: 'phantom' }, { type: 'group', id: 'g3', tabs: ['c', 'd'], active: 'c' }] }
			]
		},
		active: 'a'
	}
};

/** The tab descriptors; `keepMounted` sets it on every tab. */
export function dockTabs(keepMounted?: boolean): Record<string, DockTab> {
	const k = keepMounted === undefined ? {} : { keepMounted };
	return {
		a: { title: 'Editor', icon: 'code', ...k, menu: [{ label: 'Rename', icon: 'edit', href: '#rename' }] },
		b: { title: 'Preview', icon: 'eye', ...k },
		c: { title: 'Console', icon: 'terminal', dirty: true, ...k },
		d: { title: 'Output', busy: true, ...k },
		e: { title: 'Pinned', closable: false, ...k }
	};
}
