import { test, expect } from './fixtures';
import { wanted } from './helpers';

// #100: Graph forwards rest attributes to its root; field components take fieldClass / fieldAttrs for the `.tr-field` wrapper (class and rest stay on the control).

if (wanted('Graph')) {
	test('Graph forwards data-*, class and style to the root and keeps internal attributes', async ({ h }) => {
		await h.mount('Graph', { direction: 'LR' }, { props: { 'data-testid': 'g-root', id: 'g-id', class: 'my-graph', style: 'border: 3px solid red; height: 10px', 'aria-describedby': 'd' } });
		const root = h.page.getByTestId('g-root');
		await expect(root).toHaveCount(1);
		await expect(root).toHaveClass(/trg/);
		await expect(root).toHaveClass(/my-graph/);
		await expect(root).toHaveAttribute('id', 'g-id');
		await expect(root).toHaveAttribute('aria-describedby', 'd');
		await expect(root).toHaveCSS('border-top-width', '3px');
		// the graph's own height directive wins over a forwarded style height
		await expect(root).toHaveCSS('height', '420px');
		await expect(root).toHaveAttribute('role', 'application');
		await expect(root).toHaveAttribute('tabindex', '0');
		await expect(root).toHaveAttribute('aria-label', /Graph/);
	});

	test('Graph: forwarded role and tabindex cannot override internals; aria-label can', async ({ h }) => {
		await h.mount('Graph', {}, { props: { 'data-testid': 'g-root', role: 'img', tabindex: -1, 'aria-label': 'Custom graph' } });
		const root = h.page.getByTestId('g-root');
		await expect(root).toHaveAttribute('role', 'application');
		await expect(root).toHaveAttribute('tabindex', '0');
		await expect(root).toHaveAttribute('aria-label', 'Custom graph');
		// the internal keydown handler still runs: '+' zooms the viewport
		const before = await h.page.locator('.trg .viewport').evaluate((n) => (n as HTMLElement).style.transform);
		await root.focus();
		await h.page.keyboard.press('+');
		await expect.poll(() => h.page.locator('.trg .viewport').evaluate((n) => (n as HTMLElement).style.transform)).not.toBe(before);
	});
}

const wrapAttrs = { 'data-testid': 'fld', id: 'fld-id', class: 'attr-cls', style: 'outline: 2px solid blue' };
const wrapper = { Select: 'trigger', Combobox: 'tr-bare', NumberInput: 'tr-bare' } as const;

for (const name of ['Select', 'Combobox', 'NumberInput'] as const)
	if (wanted(name))
		test(`${name}: fieldClass and fieldAttrs go to the .tr-field wrapper, class and rest stay on the control`, async ({ h }) => {
			await h.mount(name, { label: true, ...(name === 'NumberInput' ? { value: null, step: 1 } : {}) }, { props: { fieldClass: 'wrap-cls', fieldAttrs: wrapAttrs, 'data-testid': 'ctl', class: 'ctl-cls', 'aria-describedby': 'x' } });
			const wrap = h.page.getByTestId('fld');
			await expect(wrap).toHaveCount(1);
			await expect(wrap).toHaveClass(/tr-field/);
			await expect(wrap).toHaveClass(/wrap-cls/);
			await expect(wrap).toHaveClass(/attr-cls/);
			await expect(wrap).toHaveAttribute('id', 'fld-id');
			await expect(wrap).toHaveCSS('outline-style', 'solid');
			const ctl = h.page.getByTestId('ctl');
			await expect(ctl).toHaveCount(1);
			await expect(ctl).toHaveClass(/ctl-cls/);
			await expect(ctl).toHaveClass(new RegExp(wrapper[name]));
			await expect(ctl).not.toHaveClass(/wrap-cls/);
			await expect(ctl).toHaveAttribute('aria-describedby', 'x');
			// the control is inside the wrapper, not the other way round
			await expect(wrap.getByTestId('ctl')).toHaveCount(1);
		});

if (wanted('NumberInput'))
	test('NumberInput: nullable keeps the wrapper group role and name despite fieldAttrs', async ({ h }) => {
		await h.mount('NumberInput', { label: true, value: 5 }, { props: { nullable: true, fieldAttrs: { 'data-testid': 'fld', role: 'presentation', 'aria-label': 'nope' } } });
		const wrap = h.page.getByTestId('fld');
		await expect(wrap).toHaveAttribute('role', 'group');
		await expect(wrap).toHaveAttribute('aria-label', 'Count');
	});

for (const name of ['Input', 'Textarea'] as const)
	if (wanted(name))
		test(`${name}: fieldAttrs go to the .tr-field wrapper; class goes there too, rest to the control`, async ({ h }) => {
			await h.mount(name, { label: true, value: '' }, { props: { fieldAttrs: { 'data-testid': 'fld', class: 'attr-cls', style: 'outline: 2px solid blue' }, class: 'wrap-cls', 'data-testid-ctl': 'x', id: 'ctl-id' } });
			const wrap = h.page.getByTestId('fld');
			await expect(wrap).toHaveClass(/tr-field/);
			await expect(wrap).toHaveClass(/wrap-cls/);
			await expect(wrap).toHaveClass(/attr-cls/);
			await expect(wrap).toHaveCSS('outline-style', 'solid');
			const ctl = wrap.locator('#ctl-id');
			await expect(ctl).toHaveAttribute('data-testid-ctl', 'x');
		});
