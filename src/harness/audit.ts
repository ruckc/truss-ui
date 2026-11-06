/**
 * Lightweight accessibility / structure audit run inside the browser against whatever is mounted.
 * It is not axe — it encodes the invariants this design system promises for every component, in every configuration:
 *  - every interactive element has an accessible name
 *  - ARIA references resolve, ids are unique, no positive tabindex
 *  - nothing focusable hides inside aria-hidden, no nested interactive controls
 *  - widgets that require state attributes (slider value, checked) have them
 */
const INTERACTIVE = [
	'button', 'a[href]', 'input:not([type=hidden])', 'textarea', 'select', 'summary',
	'[role=button]', '[role=link]', '[role=checkbox]', '[role=radio]', '[role=switch]', '[role=slider]', '[role=tab]',
	'[role=menuitem]', '[role=menuitemcheckbox]', '[role=option]', '[role=combobox]', '[role=spinbutton]', '[role=treeitem]',
	'[role=textbox]', '[role=separator][tabindex]'
].join(',');
const NEED_NAME_CONTAINERS = ['listbox', 'menu', 'menubar', 'tree', 'tablist', 'radiogroup', 'grid', 'treegrid', 'dialog', 'alertdialog', 'toolbar'];
const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]):not([type=hidden]), textarea:not([disabled]), select:not([disabled]), [tabindex]';

function describe(el: Element) {
	const id = el.id ? `#${el.id}` : '';
	const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).filter((c) => !c.startsWith('s-')).slice(0, 2).join('.') : '';
	const role = el.getAttribute('role');
	return `<${el.tagName.toLowerCase()}${id}${cls}${role ? ` role=${role}` : ''}>`;
}

function hiddenFromAT(el: Element) {
	for (let n: Element | null = el; n; n = n.parentElement) if (n.getAttribute('aria-hidden') === 'true') return true;
	return false;
}

function nameOf(el: Element): string {
	const aria = el.getAttribute('aria-label')?.trim();
	if (aria) return aria;
	const lb = el.getAttribute('aria-labelledby');
	if (lb) {
		const t = lb.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
		if (t) return t;
	}
	if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
		const t = [...(el.labels ?? [])].map((l) => l.textContent ?? '').join(' ').trim();
		if (t) return t;
	}
	if (el instanceof HTMLImageElement && el.alt) return el.alt;
	const title = el.getAttribute('title')?.trim();
	if (title) return title;
	const inner = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
	if (inner) return inner;
	const nested = [...el.querySelectorAll('[aria-label], svg > title')].map((n) => n.getAttribute('aria-label') ?? n.textContent ?? '').join(' ').trim();
	return nested;
}

export function audit(root: ParentNode = document.getElementById('stage')!): string[] {
	const out: string[] = [];
	const add = (el: Element, msg: string) => out.push(`${describe(el)} ${msg}`);
	const all = [...root.querySelectorAll('*')];

	for (const el of root.querySelectorAll(INTERACTIVE)) {
		if (hiddenFromAT(el)) continue;
		if (!nameOf(el)) add(el, 'has no accessible name');
	}
	for (const el of all) {
		const role = el.getAttribute('role');
		if (role && NEED_NAME_CONTAINERS.includes(role) && !hiddenFromAT(el) && !nameOf(el)) add(el, 'container has no accessible name');
		if (role === 'img' && !hiddenFromAT(el) && !nameOf(el)) add(el, 'role=img has no accessible name');
		if (el instanceof HTMLImageElement && !el.hasAttribute('alt')) add(el, 'img without alt');
		if (role === 'slider' && el.getAttribute('aria-valuenow') == null) add(el, 'slider missing aria-valuenow');
		if ((role === 'checkbox' || role === 'radio' || role === 'switch') && !(el instanceof HTMLInputElement) && el.getAttribute('aria-checked') == null) add(el, `role=${role} missing aria-checked`);
		const ti = el.getAttribute('tabindex');
		if (ti && Number(ti) > 0) add(el, `positive tabindex (${ti})`);
		for (const attr of ['aria-labelledby', 'aria-describedby', 'aria-activedescendant']) {
			const v = el.getAttribute(attr);
			if (v) for (const id of v.split(/\s+/)) if (!document.getElementById(id)) add(el, `${attr} → #${id} not found`);
		}
		const ctl = el.getAttribute('aria-controls');
		if (ctl && el.getAttribute('aria-expanded') === 'true') for (const id of ctl.split(/\s+/)) if (!document.getElementById(id)) add(el, `aria-controls → #${id} not found while expanded`);
	}
	const ids = new Map<string, number>();
	for (const el of all) if (el.id) ids.set(el.id, (ids.get(el.id) ?? 0) + 1);
	for (const [id, n] of ids) if (n > 1) out.push(`duplicate id "${id}" ×${n}`);

	for (const hid of root.querySelectorAll('[aria-hidden="true"]'))
		for (const f of hid.querySelectorAll(FOCUSABLE)) if (f.getAttribute('tabindex') !== '-1' && !f.matches('[disabled]')) add(f, 'is focusable inside aria-hidden');
	for (const inner of root.querySelectorAll('button button, a a, button a, a button, button [role=button], a [role=button]')) add(inner, 'nested interactive control');
	return out;
}
