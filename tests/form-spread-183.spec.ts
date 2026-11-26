import { test, expect, type Harness } from './fixtures';
import type { Locator } from '@playwright/test';

// Truss form controls take SvelteKit remote `form()` field spreads (`{...f.x.as('text')}`) and an `issues` prop (#183).
// The harness (FormSpreadHarness) hand-builds `.as()`-shaped objects (getter/setter value or checked, name, aria-invalid, defaultValue).
type Entries = [string, string][];
const mount = (h: Harness, kind: string) => h.mount('FormSpread', { kind }, { fns: { onsubmit: `(ev) => (e) => ev('sub', e)` } });
const send = async (h: Harness): Promise<Entries> => {
	const before = (await h.events('sub')).length;
	await h.stage.getByRole('button', { name: 'Send' }).click();
	await expect.poll(async () => (await h.events('sub')).length).toBe(before + 1);
	return (await h.events('sub')).at(-1)!.args[0] as Entries;
};
const click = (h: Harness, id: string) => h.stage.getByTestId(id).click();

type Case = { described?: (h: Harness) => Locator; kind: string; initial: Entries; repopulated: Entries; control: (h: Harness) => Locator };
const cases: Case[] = [
	{ kind: 'input', initial: [['title', 'Hello']], repopulated: [['title', 'Changed']], control: (h) => h.stage.getByLabel('Title') },
	{ kind: 'input-number', initial: [['qty', '3']], repopulated: [['qty', '9']], control: (h) => h.stage.getByLabel('Quantity') },
	{ kind: 'textarea', initial: [['bio', 'Long text']], repopulated: [['bio', 'Other text']], control: (h) => h.stage.getByLabel('Bio') },
	{ kind: 'select', initial: [['role', 'b']], repopulated: [['role', 'c']], control: (h) => h.stage.getByRole('combobox', { name: 'Role' }) },
	{ kind: 'multiselect', initial: [['scopes', 'a']], repopulated: [['scopes', 'b'], ['scopes', 'c']], control: (h) => h.stage.getByRole('combobox', { name: 'Scopes' }) },
	{ kind: 'combobox', initial: [['branch', 'x']], repopulated: [['branch', 'y']], control: (h) => h.stage.getByRole('combobox', { name: 'Branch' }) },
	{ kind: 'checkbox', initial: [], repopulated: [['agree', 'on']], control: (h) => h.stage.getByRole('checkbox', { name: 'Agree' }) },
	{ described: (h) => h.stage.getByRole('group', { name: 'Tags' }), kind: 'checkboxgroup', initial: [['tags', 't1']], repopulated: [['tags', 't2'], ['tags', 't3']], control: (h) => h.stage.getByRole('checkbox').first() },
	{ described: (h) => h.stage.getByRole('group', { name: 'Plan' }), kind: 'radio', initial: [['plan', 'pro']], repopulated: [['plan', 'free']], control: (h) => h.stage.getByRole('radio').first() },
	{ kind: 'switch', initial: [['on', 'on']], repopulated: [], control: (h) => h.stage.getByRole('switch') },
	{ kind: 'number', initial: [['qty', '3']], repopulated: [['qty', '9']], control: (h) => h.stage.getByRole('spinbutton') },
	{ kind: 'date', initial: [['due', '2026-03-04']], repopulated: [['due', '2027-01-02']], control: (h) => h.stage.getByLabel('Due') },
	{ kind: 'time', initial: [['time', '07:08']], repopulated: [['time', '15:30']], control: (h) => h.stage.getByLabel('Time', { exact: true }) },
	{ kind: 'datetime', initial: [['at', '2026-03-04T05:06']], repopulated: [['at', '2027-01-02T03:04']], control: (h) => h.stage.getByRole('combobox', { name: 'At: date' }) },
	// #234
	{ kind: 'phone', initial: [['phone', '+15551234567']], repopulated: [['phone', '+442071838750']], control: (h) => h.stage.getByLabel('Phone') },
	{ kind: 'currency', initial: [['price', '1234.5']], repopulated: [['price', '99']], control: (h) => h.stage.getByLabel('Price') },
	{ kind: 'card', initial: [['card', '4242424242424242']], repopulated: [['card', '378282246310005']], control: (h) => h.stage.getByLabel('Card') },
	{ kind: 'treeselect', initial: [['place', 'fr']], repopulated: [['place', 'tokyo']], control: (h) => h.stage.getByRole('combobox', { name: 'Place' }) },
	{ kind: 'treeselect-multi', initial: [['where', 'paris']], repopulated: [['where', 'berlin'], ['where', 'tokyo']], control: (h) => h.stage.getByRole('combobox', { name: 'Where' }) },
	{ kind: 'transfer', initial: [['roles', 'b']], repopulated: [['roles', 'a'], ['roles', 'd']], control: (h) => h.stage.getByRole('listbox', { name: 'Selected' }) }
];

for (const c of cases) {
	test.describe(`form() spread: ${c.kind}`, () => {
		test('posts the spread name and value, and follows the spread when it repopulates or resets', async ({ h }) => {
			await mount(h, c.kind);
			expect(await send(h)).toEqual(c.initial);
			await click(h, 'repopulate');
			expect(await send(h)).toEqual(c.repopulated);
			await click(h, 'reset');
			expect(await send(h)).toEqual(c.initial);
		});

		test('issues render as the error text and wire aria-invalid and aria-describedby', async ({ h }) => {
			await mount(h, c.kind);
			const ctl = c.control(h);
			await expect(ctl).not.toHaveAttribute('aria-invalid', /.+/);
			await click(h, 'bad');
			await expect(h.stage.getByText('First problem. Second problem.')).toBeVisible();
			await expect(ctl).toHaveAttribute('aria-invalid', 'true');
			if (c.kind !== 'datetime') {
				const described = await (c.described?.(h) ?? ctl).evaluate((el) => (el.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join('|'));
				expect(described).toContain('First problem. Second problem.');
			}
			await click(h, 'bad');
			await expect(h.stage.getByText('First problem.')).toHaveCount(0);
			await expect(ctl).not.toHaveAttribute('aria-invalid', /.+/);
		});

		test('aria-invalid from the spread alone marks the control invalid', async ({ h }) => {
			await mount(h, c.kind);
			await click(h, 'aria');
			await expect(c.control(h)).toHaveAttribute('aria-invalid', 'true');
		});

		test('no spread-only attribute reaches the DOM', async ({ h }) => {
			await mount(h, c.kind);
			await expect(h.stage.locator('form [defaultvalue], form [defaultchecked], form [multiple]')).toHaveCount(0);
		});
	});
}

test.describe('form() spread: editing through the control writes back to the spread', () => {
	test('Input and Textarea', async ({ h }) => {
		await mount(h, 'input');
		await h.stage.getByLabel('Title').fill('Typed');
		expect(await send(h)).toEqual([['title', 'Typed']]);
		await mount(h, 'textarea');
		await h.stage.getByLabel('Bio').fill('Line 1\nLine 2');
		expect(await send(h)).toEqual([['bio', 'Line 1\nLine 2']]);
	});

	test('Input type=number posts the number', async ({ h }) => {
		await mount(h, 'input-number');
		await expect(h.stage.getByLabel('Quantity')).toHaveAttribute('type', 'number');
		await h.stage.getByLabel('Quantity').fill('12');
		expect(await send(h)).toEqual([['qty', '12']]);
	});

	test('Select: the trigger never posts, the hidden input carries name and value; picking updates it', async ({ h }) => {
		await mount(h, 'select');
		const trigger = h.stage.getByRole('combobox', { name: 'Role' });
		await expect(trigger).not.toHaveAttribute('name', /.*/);
		await expect(h.stage.locator('form input[type=hidden][name=role]')).toHaveCount(1);
		await trigger.click();
		await h.page.getByRole('option', { name: 'Alpha' }).click();
		expect(await send(h)).toEqual([['role', 'a']]);
	});

	test('MultiSelect posts one entry per value', async ({ h }) => {
		await mount(h, 'multiselect');
		await h.stage.getByRole('combobox', { name: 'Scopes' }).click();
		await h.page.getByRole('option', { name: 'Gamma' }).click();
		await h.page.keyboard.press('Escape');
		expect(await send(h)).toEqual([['scopes', 'a'], ['scopes', 'c']]);
		await h.stage.getByRole('button', { name: 'Remove Alpha' }).click();
		expect(await send(h)).toEqual([['scopes', 'c']]);
	});

	test('Combobox posts the chosen value, not the typed text', async ({ h }) => {
		await mount(h, 'combobox');
		const box = h.stage.getByRole('combobox', { name: 'Branch' });
		await expect(box).toHaveValue('Ex');
		await expect(box).not.toHaveAttribute('name', /.*/);
		await box.click();
		await h.page.getByRole('option', { name: 'Why' }).click();
		expect(await send(h)).toEqual([['branch', 'y']]);
	});

	test('Checkbox and Switch post "on" only while checked', async ({ h }) => {
		await mount(h, 'checkbox');
		await h.stage.getByRole('checkbox', { name: 'Agree' }).check();
		expect(await send(h)).toEqual([['agree', 'on']]);
		await h.stage.getByRole('checkbox', { name: 'Agree' }).uncheck();
		expect(await send(h)).toEqual([]);
		await mount(h, 'switch');
		await h.stage.getByRole('switch').uncheck();
		expect(await send(h)).toEqual([]);
	});

	test('CheckboxGroup posts one entry per checked option; RadioGroup posts the chosen one', async ({ h }) => {
		await mount(h, 'checkboxgroup');
		await h.stage.getByRole('checkbox', { name: 'Tag three' }).check();
		expect(await send(h)).toEqual([['tags', 't1'], ['tags', 't3']]);
		await mount(h, 'radio');
		await h.stage.getByRole('radio', { name: 'Free' }).check();
		expect(await send(h)).toEqual([['plan', 'free']]);
	});

	test('NumberInput posts the committed number, not its display text', async ({ h }) => {
		await mount(h, 'number');
		const n = h.stage.getByRole('spinbutton');
		await n.fill('1,234');
		await n.blur();
		expect(await send(h)).toEqual([['qty', '1234']]);
		await n.press('ArrowUp');
		expect(await send(h)).toEqual([['qty', '1235']]);
	});

	test('DatePicker, TimePicker, DateTimePicker post the committed ISO value', async ({ h }) => {
		await mount(h, 'date');
		const d = h.stage.getByLabel('Due');
		await d.fill('2030-05-06');
		await d.blur();
		expect(await send(h)).toEqual([['due', '2030-05-06']]);
		await mount(h, 'time');
		const t = h.stage.getByLabel('Time', { exact: true });
		await t.fill('9:45');
		await t.blur();
		expect(await send(h)).toEqual([['time', '09:45']]);
		await mount(h, 'datetime');
		const dd = h.stage.getByRole('combobox', { name: 'At: date' });
		await dd.fill('2030-05-06');
		await dd.blur();
		expect(await send(h)).toEqual([['at', '2030-05-06T05:06']]);
	});
});
