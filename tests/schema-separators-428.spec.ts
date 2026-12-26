import { test, expect, type Harness } from './fixtures';
import type { Locator } from '@playwright/test';

// #428: the separators of list (array of strings) fields: TagInput splits typed and pasted text on its own `separators`, SchemaFieldset / SchemaForm take
// `listSeparators` for every list field, and a property's `x-truss-separators` wins over it.

const PLACE = 'Augusta, Georgia 1806-1821';

/** Dispatches a paste of `text`; returns whether the component took it (prevented the browser's own insertion). */
const paste = (input: Locator, text: string) =>
	input.evaluate((el, t) => {
		const d = new DataTransfer();
		d.setData('text', t);
		const e = new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true });
		el.dispatchEvent(e);
		return e.defaultPrevented;
	}, text);

const SCHEMA = {
	type: 'object',
	properties: {
		places: { type: 'array', title: 'Places lived', items: { type: 'string' } },
		tags: { type: 'array', title: 'Tags', items: { type: 'string' }, 'x-truss-separators': [','] },
		aliases: { type: ['array', 'null'], title: 'Aliases', items: { type: 'string' }, 'x-truss-separators': ['Enter'] },
		person: { type: 'object', title: 'Person', properties: { homes: { type: 'array', title: 'Homes', items: { type: 'string' } } } }
	}
};

const fieldset = (h: Harness, props: Record<string, unknown>, bind: string[] = []) => h.mount('SchemaFieldset', {}, { props: { schema: SCHEMA, ...props }, bind });
const input = (h: Harness, name: string) => h.stage.getByTestId(`schema-field-${name}`);

test.describe('TagInput separators (#428)', () => {
	test("with ['Enter'] a comma stays part of the tag, typed, pasted or left by blur; a line break still splits a paste", async ({ h }) => {
		await h.mount('TagInput', {}, { props: { separators: ['Enter'], ariaLabel: 'Places', value: [] } });
		const box = h.stage.getByRole('textbox');
		await box.pressSequentially(PLACE);
		await expect(box).toHaveValue(PLACE);
		await box.press('Enter');
		expect(await h.val('value')).toEqual([PLACE]);
		// a paste without a line break is left to the browser: no split
		expect(await paste(box, 'Savannah, Georgia')).toBe(false);
		expect(await h.val('value')).toEqual([PLACE]);
		// with one, it is split into lines only
		expect(await paste(box, 'Savannah, Georgia\r\nAiken, South Carolina\n')).toBe(true);
		expect(await h.val('value')).toEqual([PLACE, 'Savannah, Georgia', 'Aiken, South Carolina']);
		await box.fill('Edgefield, SC');
		await box.blur();
		expect(await h.val('value')).toEqual([PLACE, 'Savannah, Georgia', 'Aiken, South Carolina', 'Edgefield, SC']);
	});

	test('a paste follows custom separators: one-character ones split it, key names like Tab do not', async ({ h }) => {
		await h.mount('TagInput', {}, { props: { separators: [';', 'Tab'], ariaLabel: 'Labels', value: [] } });
		const box = h.stage.getByRole('textbox');
		expect(await paste(box, 'a,b;c')).toBe(true);
		expect(await h.val('value')).toEqual(['a,b', 'c']);
		// no `Enter`: a line break does not split
		expect(await paste(box, 'x\ny')).toBe(false);
		expect(await paste(box, 'Tab')).toBe(false);
		await box.fill('d');
		await box.press('Tab');
		expect(await h.val('value')).toEqual(['a,b', 'c', 'd']);
	});

	test('the default still splits on commas and line breaks', async ({ h }) => {
		await h.mount('TagInput', {}, { props: { ariaLabel: 'Labels', value: [] } });
		const box = h.stage.getByRole('textbox');
		expect(await paste(box, `${PLACE}\nx`)).toBe(true);
		expect(await h.val('value')).toEqual(['Augusta', 'Georgia 1806-1821', 'x']);
		await box.pressSequentially('y,');
		expect(await h.val('value')).toEqual(['Augusta', 'Georgia 1806-1821', 'x', 'y']);
	});
});

test.describe('SchemaFieldset listSeparators (#428)', () => {
	test("listSeparators={['Enter']} applies to every list field, nested ones too, typed and pasted", async ({ h }) => {
		await fieldset(h, { listSeparators: ['Enter'] });
		await input(h, 'places').pressSequentially(PLACE);
		await input(h, 'places').press('Enter');
		expect(await paste(input(h, 'places'), 'Savannah, Georgia')).toBe(false);
		expect(await paste(input(h, 'places'), 'Savannah, Georgia\nAiken, SC')).toBe(true);
		await input(h, 'person.homes').pressSequentially('Greene St., Augusta');
		await input(h, 'person.homes').press('Enter');
		await expect.poll(() => h.val('value')).toEqual({ places: [PLACE, 'Savannah, Georgia', 'Aiken, SC'], person: { homes: ['Greene St., Augusta'] } });
		expect(await h.axe()).toEqual([]);
	});

	test("a property's x-truss-separators wins over the prop, and over the default", async ({ h }) => {
		await fieldset(h, { listSeparators: ['Enter'] });
		// `tags` says `[',']`: the comma splits, though the prop says Enter only
		await input(h, 'tags').pressSequentially('a,b,');
		expect(await paste(input(h, 'tags'), 'c, d')).toBe(true);
		await expect.poll(() => h.val('value')).toEqual({ tags: ['a', 'b', 'c', 'd'] });
		// Enter is not one of its separators: the text stays until blur
		await input(h, 'tags').fill('e');
		await input(h, 'tags').press('Enter');
		await expect(input(h, 'tags')).toHaveValue('e');
	});

	test('without the prop the default is unchanged; a hint still applies (also on a nullable list)', async ({ h }) => {
		await fieldset(h, {});
		await input(h, 'places').pressSequentially(PLACE);
		await input(h, 'places').press('Enter');
		await input(h, 'aliases').pressSequentially('Ruck, C.');
		await input(h, 'aliases').press('Enter');
		await expect.poll(() => h.val('value')).toEqual({ places: ['Augusta', 'Georgia 1806-1821'], aliases: ['Ruck, C.'] });
	});

	test('a new listSeparators rebuilds the fields', async ({ h }) => {
		await fieldset(h, {}, ['listSeparators']);
		await input(h, 'places').pressSequentially('x, y');
		await input(h, 'places').press('Enter');
		await expect.poll(() => h.val('value')).toEqual({ places: ['x', 'y'] });
		await h.set('listSeparators', ['Enter']);
		await h.settle();
		await input(h, 'places').pressSequentially('a, b');
		await input(h, 'places').press('Enter');
		await expect.poll(() => h.val('value')).toEqual({ places: ['x', 'y', 'a, b'] });
	});
});

test.describe('SchemaForm separators (#428)', () => {
	test('SchemaForm passes listSeparators through', async ({ h }) => {
		await h.mount('SchemaForm', {}, { props: { schema: SCHEMA, listSeparators: ['Enter'] } });
		const d = h.stage.getByRole('dialog');
		const box = d.getByTestId('sf-field-places');
		await box.pressSequentially(PLACE);
		await box.press('Enter');
		await expect(d.locator('[data-field="places"]')).toContainText(PLACE);
		await d.getByTestId('sf-field-tags').pressSequentially('x,y,');
		await expect(d.locator('[data-field="tags"]')).toContainText('x');
		await expect(d.locator('[data-field="tags"]')).toContainText('y');
		await expect(d.locator('[data-field="tags"]')).not.toContainText('x,y');
	});
});

const run = <T>(h: Harness, body: string, arg?: unknown): Promise<T> =>
	h.page.evaluate(([src, a]) => new Function('s', 'arg', `return (${src})(s, arg)`)((window as any).__h.lib.schema, a), [`(s, arg) => { ${body} }`, arg] as const) as Promise<T>;

test.describe('schemaToFields separators (#428)', () => {
	test('the option listSeparators and x-truss-separators set the tags field separators; none by default; an invalid hint is ignored', async ({ h }) => {
		const schema = {
			type: 'object',
			properties: {
				plain: { type: 'array', items: { type: 'string' } },
				own: { type: 'array', items: { type: 'string' }, 'x-truss-separators': [';'] },
				bad: { type: 'array', items: { type: 'string' }, 'x-truss-separators': [1] },
				odd: { type: 'array', items: { type: 'string' }, 'x-truss-separators': 'Enter' },
				nest: { type: 'object', properties: { deep: { type: 'array', items: { type: 'string' } } } },
				picks: { type: 'array', items: { enum: ['a', 'b'] }, 'x-truss-separators': [';'] }
			}
		};
		const seps = (options?: unknown) => run<Record<string, unknown>>(h, 'return Object.fromEntries(s.schemaToFields(arg.schema, arg.options).fields.map(f => [f.name, f.separators ?? null]));', { schema, options });
		expect(await seps()).toEqual({ plain: null, own: [';'], bad: null, odd: null, 'nest.deep': null, picks: null });
		expect(await seps({ listSeparators: ['Enter'] })).toEqual({ plain: ['Enter'], own: [';'], bad: ['Enter'], odd: ['Enter'], 'nest.deep': ['Enter'], picks: null });
	});
});
