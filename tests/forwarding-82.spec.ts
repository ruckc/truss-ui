import { test, expect } from './fixtures';
import { wanted } from './helpers';

// Typed rest forwarding: data-*, aria-* and class land on the documented element (type-level coverage: src/harness/ForwardingTypes.svelte).

const attrs = (id: string) => ({ 'data-testid': id, 'aria-describedby': 'desc-x', class: 'fwd-x' });

type Case = { name: string; combo?: Record<string, unknown>; props?: Record<string, unknown>; role?: string; tag: string };
const cases: Case[] = [
	{ name: 'NumberInput', combo: { value: null, step: 1 }, tag: 'input', role: 'spinbutton' },
	{ name: 'FormGroup', tag: 'div' },
	{ name: 'DataTable', tag: 'div' },
	{ name: 'FileUpload', tag: 'div' },
	{ name: 'Dialog', tag: 'dialog' },
	{ name: 'ProgressBar', combo: { value: 50 }, tag: 'div' },
	{ name: 'EmptyState', tag: 'div' },
	{ name: 'MultiSelect', combo: { value: [] }, tag: 'div' },
	{ name: 'Tree', combo: { checkable: false, lazy: false, expanded: [], selected: null, icons: false, disabledNode: false }, tag: 'ul', role: 'tree' }
];

for (const c of cases)
	if (wanted(c.name))
		test(`${c.name} forwards data-*, aria-* and class to its ${c.role ?? c.tag}`, async ({ h }) => {
			const id = `fwd-${c.name}`;
			await h.mount(c.name, c.combo ?? {}, { props: { ...attrs(id), ...c.props } });
			const el = h.page.getByTestId(id);
			await expect(el).toHaveCount(1);
			expect(await el.evaluate((n) => n.tagName.toLowerCase())).toBe(c.tag);
			if (c.role) await expect(el).toHaveRole(c.role as 'tree');
			await expect(el).toHaveAttribute('aria-describedby', 'desc-x');
			await expect(el).toHaveClass(/fwd-x/);
			// the component's own class is kept
			await expect(el).toHaveClass(/(tr-bare|fg|tr-table|fu|tr-dialog|tree|pb|es|tr-field)/);
		});

if (wanted('NumberInput'))
	test('NumberInput: a forwarded id is the one the label points at', async ({ h }) => {
		await h.mount('NumberInput', { label: true, value: null, step: 1 }, { props: { id: 'my-num', 'data-testid': 'num' } });
		await expect(h.stage.getByTestId('num')).toHaveAttribute('id', 'my-num');
		await expect(h.stage.getByLabel('Count')).toHaveAttribute('id', 'my-num');
	});

if (wanted('Checkbox'))
	test('Checkbox: test id, aria and id reach the native input; check() works without force', async ({ h }) => {
		await h.mount('Checkbox', { children: true, checked: false }, { props: { 'data-testid': 'cb-x', id: 'cb-id', 'aria-describedby': 'd', class: 'fwd-x' } });
		const cb = h.stage.getByTestId('cb-x');
		expect(await cb.evaluate((n) => n.tagName.toLowerCase() + ':' + (n as HTMLInputElement).type)).toBe('input:checkbox');
		await expect(cb).toHaveAttribute('aria-describedby', 'd');
		await expect(cb).toHaveAttribute('id', 'cb-id');
		await expect(cb).toHaveClass(/fwd-x/);
		await cb.check();
		await expect(cb).toBeChecked();
		await cb.uncheck();
		await expect(cb).not.toBeChecked();
	});

if (wanted('Switch'))
	test('Switch: test id, aria and id reach the native input; check() works without force', async ({ h }) => {
		await h.mount('Switch', { children: true, checked: false }, { props: { 'data-testid': 'sw-x', id: 'sw-id', 'aria-describedby': 'd', class: 'fwd-x' } });
		const sw = h.stage.getByTestId('sw-x');
		await expect(sw).toHaveRole('switch');
		await expect(sw).toHaveAttribute('aria-describedby', 'd');
		await expect(sw).toHaveAttribute('id', 'sw-id');
		await expect(sw).toHaveClass(/fwd-x/);
		await sw.check();
		await expect(sw).toBeChecked();
		await sw.uncheck();
		await expect(sw).not.toBeChecked();
	});

if (wanted('Graph'))
	test('Graph forwards legendAttrs to the legend group and keeps its own class', async ({ h }) => {
		await h.mount('Graph', {}, { props: { legend: true, legendAttrs: { 'data-testid': 'lg', 'aria-describedby': 'd', class: 'fwd-x' } } });
		const lg = h.page.getByTestId('lg');
		await expect(lg).toHaveRole('group');
		await expect(lg).toHaveAttribute('aria-describedby', 'd');
		await expect(lg).toHaveClass(/fwd-x/);
		await expect(lg).toHaveClass(/legend/);
	});

if (wanted('DataTableCells'))
	test('a column-level cell leaves the other columns on their default text', async ({ h }) => {
		await h.mount('DataTableCells', { mode: 'column' });
		const row = h.stage.getByRole('row').filter({ hasText: 'Alpha' });
		await expect(h.stage.getByTestId('col-cell').first()).toHaveText('Alpha!');
		await expect(row).toContainText('2024');
		await expect(row).toContainText('1,234.5');
		await expect(h.stage.getByTestId('fb')).toHaveCount(0);
		// the table-level snippet, by contrast, takes over every column
		await h.mount('DataTableCells', { mode: 'table' });
		await expect(h.stage.getByTestId('tbl-cell').first()).toHaveText('Alpha?');
		await expect(h.stage.getByRole('row').filter({ hasText: 'Alpha' })).not.toContainText('1,234.5');
	});

// ProgressBar, EmptyState and MultiSelect forward rest attributes to their root element (#176).
for (const c of [
	{ name: 'ProgressBar', combo: { value: 50 }, own: 'data-intent' },
	{ name: 'EmptyState', combo: {}, own: 'data-intent' },
	{ name: 'MultiSelect', combo: { value: [] }, own: 'class' }
])
	if (wanted(c.name))
		test(`${c.name}: id and style reach the root, and the component's own attributes are kept`, async ({ h }) => {
			await h.mount(c.name, c.combo, { props: { 'data-testid': 'root', id: 'my-root', style: 'outline: 2px solid red', 'data-intent': 'hijack' } });
			const el = h.page.locator('#my-root');
			await expect(el).toHaveCount(1);
			await expect(el).toHaveAttribute('data-testid', 'root');
			await expect(el).toHaveCSS('outline-style', 'solid');
			if (c.own === 'data-intent') await expect(el).not.toHaveAttribute('data-intent', 'hijack');
		});

if (wanted('ProgressBar'))
	test('ProgressBar: a forwarded aria-label stays on the root while the bar keeps its role and name', async ({ h }) => {
		await h.mount('ProgressBar', { value: 40, label: true }, { props: { 'data-testid': 'root', 'aria-label': 'Upload area' } });
		await expect(h.stage.getByTestId('root')).toHaveAttribute('aria-label', 'Upload area');
		await expect(h.stage.getByRole('progressbar', { name: 'Uploading' })).toHaveAttribute('aria-valuenow', '40');
	});
