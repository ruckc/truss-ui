/**
 * @internal The stacked row layout shared by `Table` and `DataTable` (#449): below a container width each body row becomes a block, with
 * the title cell leading, the action cell at the end of the title line and the secondary cells flowing under them.
 *
 * The threshold is a number per table, and a container query cannot read a custom property, so the rules are generated per instance and
 * rendered through `GeneratedStyle` (a nonced `<style>`, no `style=` attribute). Every selector starts with `:is([data-stack-id="…"], #\#)`:
 * the never-matching `#\#` lifts it to id specificity, so the stacked rules win over the components' own (class-only) rules without
 * `!important`, except over the values a component sets through the CSSOM (the DataTable's width), which say `!important`.
 *
 * Only `display`, spacing and order change: the `table`, `tr`, `th` and `td` elements stay, and the components add the explicit ARIA
 * roles, so the table semantics survive browsers that drop them when `display` changes. A `hidden` column is `display: none` while
 * stacked: hidden visually and from assistive technology alike.
 */

/** A column's place in the stacked block. */
export type StackRole = 'title' | 'secondary' | 'action' | 'hidden';

/** The threshold in whole px, or undefined (no stacking) for anything that is not a finite number above 0. */
export function stackWidth(n: unknown): number | undefined {
	return typeof n === 'number' && Number.isFinite(n) && n >= 1 ? Math.round(n) : undefined;
}

/**
 * The role of each column: its own `stack`, else `secondary`; when no column asks to be the title, the first column that is neither an
 * action nor hidden leads the block.
 */
export function stackRoles(list: readonly { stack?: StackRole }[]): StackRole[] {
	const roles = list.map((c): StackRole => c.stack ?? 'secondary');
	if (!roles.includes('title')) {
		const i = list.findIndex((c) => c.stack === undefined || c.stack === 'secondary');
		if (i >= 0) roles[i] = 'title';
	}
	return roles;
}

/** A CSS string literal (the header of a stacked label). Line breaks become spaces; `</style` is handled by GeneratedStyle. */
const QUOTE = '"';
export const cssString = (s: string) => QUOTE + s.replace(/[\\"]/g, '\\$&').replace(/[\n\r\f]+/g, ' ') + QUOTE;

type Rules = {
	/** The instance id (`data-stack-id` on the container element). */
	id: string;
	/** The threshold in px: the rows stack while the container is narrower. */
	below: number;
	/** The table, below the container. */
	table: string;
	/** Each role's cells, as selectors of a body row's children (`:nth-child(2)`, `[data-stack="title"]`). */
	cells: Record<StackRole, string[]>;
	/** More rules for the stacked state, each selector already starting with `S` (replaced by the scope). */
	extra?: string;
	/** More rules for the stacked state on a coarse pointer. */
	coarse?: string;
};

/** The instance's stylesheet: the container on the root element and the stacked rules inside the container query. */
export function stackCss({ id, below, table, cells, extra = '', coarse = '' }: Rules): string {
	const S = `:is([data-stack-id="${id}"], #\\#)`;
	const T = `${S} ${table}`;
	const R = `${T} > tbody > tr`;
	/** Any cell of the header or the body rows. */
	const C = `${T} > :is(thead, tbody) > tr > *`;
	const of = (role: StackRole) => cells[role].map((c) => `${R} > ${c}`).join(', ');
	const name = `tr-stack-${id.replace(/[^\w-]/g, '')}`;
	const rule = (sel: string, decl: string) => (sel ? `${sel} { ${decl} }` : '');
	return [
		`${S} { container: ${name} / inline-size; }`,
		// in every mode (table or blocks, any density): small buttons in the action cells stay at least 24px (WCAG 2.5.8), as in Tree (#443).
		// --_sm holds the row's token as resolved on the row (44px under the coarse stacked rule below), so this is not a self-reference.
		`${R} { --_sm: var(--tr-control-h-sm, 24px); }`,
		rule(cells.action.map((c) => `${R} > ${c}`).join(', '), '--tr-control-h-sm: max(24px, var(--_sm));'),
		`@container ${name} not (min-width: ${below}px) {`,
		`${T}, ${T} > tbody { display: block; width: 100%; min-width: 0; }`,
		`${T} > caption { display: block; }`,
		`${R} { display: flex; flex-wrap: wrap; align-items: center; column-gap: var(--tr-space-3, 12px); row-gap: 2px; height: auto; min-height: var(--tr-row-h, 32px); box-sizing: border-box; padding: 8px 12px; }`,
		// the secondary cells start a line of their own, under the title and the actions
		`${R}::after { content: ''; order: 2; flex: 0 0 100%; height: 0; }`,
		`${R} > :is(td, th) { display: block; position: static; box-sizing: border-box; height: auto; min-width: 0; max-width: 100%; padding: 0; border: 0; text-align: start; box-shadow: none; }`,
		rule(of('title'), 'order: 0; flex: 1 1 0; font-weight: 600; white-space: normal; overflow-wrap: anywhere;'),
		rule(of('action'), 'order: 1; flex: none; display: flex; align-items: center; gap: 4px; margin-inline-start: auto;'),
		rule(of('secondary'), 'order: 3; flex: 0 1 auto; font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;'),
		rule([of('hidden'), ...cells.hidden.map((c) => `${T} > thead > tr > ${c}`)].filter(Boolean).join(', '), 'display: none;'),
		extra.replaceAll('S ', `${S} `),
		`@media (any-pointer: coarse) {`,
		// 44px targets for the row's controls, whatever the density (#449)
		`${R} { --tr-control-h-sm: 44px; --tr-control-h: 44px; --tr-control-h-lg: 48px; min-height: 44px; }`,
		`${C} :is(button, [role='button'], input[type='checkbox'], input[type='radio'], select) { min-height: 44px; min-width: 44px; }`,
		`${C} a { display: inline-flex; align-items: center; min-height: 44px; }`,
		// a truss Checkbox: the whole 44px label is the target, with the (transparent) native input stretched over it
		`${C} label:has(> input.native) { min-width: 44px; min-height: 44px; align-items: center; justify-content: center; }`,
		`${C} label > input.native { top: 0; left: 0; width: 100%; height: 100%; min-width: 0; min-height: 0; }`,
		coarse.replaceAll('S ', `${S} `),
		`}`,
		`}`
	].filter(Boolean).join('\n');
}

/**
 * Table semantics for rows the app renders itself (`Table`'s free-form `<tr>`s): sets `role="row"` on each body row, `cell` (or
 * `rowheader` for a `<th>`) on its cells, and `headers` naming the column's header cell. A role or a `headers` the app wrote is kept.
 * The roles only restate what the elements already are, for browsers that drop the table semantics when `display` changes.
 *
 * Columns are counted with `colspan` and with the `rowspan` of cells in earlier rows of the same row group, so `headers` stays right
 * (the stacked layout itself still places cells by their position in the row). Only row containers are observed: rows added later are
 * marked, a change inside a cell costs nothing. Everything it wrote is recorded and removed again when it is detached (`stackBelow`
 * removed, or the columns changed, which marks the rows afresh).
 */
export function bodyRoles(ids: () => readonly string[]) {
	return (table: HTMLTableElement) => {
		const head = ids();
		/** The attributes this attachment wrote, per element: exactly what the cleanup removes. */
		const wrote = new Map<Element, string[]>();
		const set = (el: Element, name: string, value: string) => {
			el.setAttribute(name, value);
			const list = wrote.get(el);
			if (!list) wrote.set(el, [name]);
			else if (!list.includes(name)) list.push(name);
		};
		const mine = (el: Element, name: string) => wrote.get(el)?.includes(name) ?? false;
		/** Marks the rows of one row group, writing only to `only` (all rows when absent); every row is read for the rowspans. */
		const markBody = (body: HTMLTableSectionElement, only?: Set<Element>) => {
			if (!body.hasAttribute('role')) set(body, 'role', 'rowgroup');
			const taken: number[] = []; // rows still covered, per column, by a rowspan above
			for (const tr of body.rows) {
				const write = !only || only.has(tr);
				if (write && !tr.hasAttribute('role')) set(tr, 'role', 'row');
				let col = 0;
				for (const cell of tr.cells) {
					while ((taken[col] ?? 0) > 0) col++;
					if (write) {
						if (!cell.hasAttribute('role')) set(cell, 'role', cell.tagName === 'TH' ? 'rowheader' : 'cell');
						const id = head[col];
						if (id && cell.tagName === 'TD' && (mine(cell, 'headers') || !cell.hasAttribute('headers'))) set(cell, 'headers', id);
					}
					for (let k = 0; k < cell.colSpan; k++) taken[col + k] = Math.max(taken[col + k] ?? 0, cell.rowSpan);
					col += cell.colSpan;
				}
				for (let k = 0; k < taken.length; k++) if (taken[k]) taken[k]--;
			}
		};
		for (const body of table.tBodies) markBody(body);
		const mo = new MutationObserver((records) => {
			const added = new Map<HTMLTableSectionElement, Set<Element>>();
			for (const r of records)
				for (const n of r.addedNodes) {
					if (n instanceof HTMLTableSectionElement && n.tagName === 'TBODY') { mo.observe(n, { childList: true }); added.set(n, new Set(n.rows)); }
					else if (n instanceof HTMLTableRowElement && r.target instanceof HTMLTableSectionElement) {
						const set_ = added.get(r.target) ?? new Set<Element>();
						set_.add(n);
						added.set(r.target, set_);
					}
				}
			for (const [body, rows] of added) markBody(body, rows);
		});
		mo.observe(table, { childList: true });
		for (const body of table.tBodies) mo.observe(body, { childList: true });
		return () => {
			mo.disconnect();
			for (const [el, names] of wrote) for (const n of names) el.removeAttribute(n);
			wrote.clear();
		};
	};
}
