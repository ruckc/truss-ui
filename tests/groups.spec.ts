import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';
import { cartesian } from '../src/harness/combos';
import { specs } from '../src/harness/specs';

const BOX = '.tr-btn, .tr-control, .control, .trigger, .addon, .seg';
const HEIGHT = { sm: 24, md: 32, lg: 40 } as const;
/** Kinds whose children can legitimately be taller than one line (chips wrap, textarea) or are composites with an internal gap. */
const TALL = new Set(['multiselect-button', 'taginput-button', 'textarea-button']);
const COMPOSITE = new Set(['datetime']);

type Box = { x: number; y: number; w: number; h: number; right: number; bottom: number; radii: [number, number, number, number]; disabled: boolean };

/** Geometry of the first visible bordered box inside every direct child of the group. */
async function boxes(h: any): Promise<Box[]> {
	return h.stage.locator('fieldset.ig').evaluate((fs: HTMLElement, sel: string) =>
		[...fs.children].map((child) => {
			const every = (child.matches(sel) ? [child, ...child.querySelectorAll(sel)] : [...child.querySelectorAll(sel)]) as HTMLElement[];
			const all = every.filter((e) => !e.parentElement?.closest(sel)); // outermost boxes only (not the buttons inside a field)
			if (!all.length) return null;
			const f = all[0], l = all[all.length - 1]; // composites (split buttons, date+time) have several boxes: use the outer ends
			const r = f.getBoundingClientRect(), rl = l.getBoundingClientRect(), cf = getComputedStyle(f), cl = getComputedStyle(l);
			const px = (v: string) => parseFloat(v) || 0;
			return { x: r.x, y: r.y, w: rl.right - r.x, h: Math.max(r.height, rl.height), right: rl.right, bottom: Math.max(r.bottom, rl.bottom), radii: [px(cf.borderTopLeftRadius), px(cl.borderTopRightRadius), px(cl.borderBottomRightRadius), px(cf.borderBottomLeftRadius)], disabled: false };
		}).filter(Boolean), BOX);
}

if (wanted('InputGroup')) {
	test.describe('InputGroup · structure', () => {
		for (const [i, c] of sample('InputGroup').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('InputGroup', c);
				const fs = h.stage.locator('fieldset.ig');
				await expect(fs).toHaveCount(1);
				if (c.label) await expect(h.stage.getByRole('group', { name: 'Connection' })).toHaveCount(1);
				if (c.error) { await expect(h.stage.getByText('Something is wrong')).toBeVisible(); await expect(fs).toHaveAttribute('aria-describedby', /.+/); }
				else if (c.hint) await expect(h.stage.getByText('A hint')).toBeVisible();
				await expect(fs).toHaveAttribute('data-vertical', String(!!c.vertical));
				await expect(fs).toHaveCSS('flex-direction', c.vertical ? 'column' : 'row');
				if (c.disabled) {
					await expect(fs).toHaveAttribute('disabled', ''); // a <fieldset disabled> disables everything inside it
					await expect(fs).toHaveCSS('pointer-events', 'none');
					for (const el of await h.stage.locator('input, textarea').all()) await expect(el).toBeDisabled();
				}
			});
		}
	});

	// Geometry is checked for the *full* kind × direction × size space (the group-level label/hint/error don't change it)
	test.describe('InputGroup · joined geometry', () => {
		const kinds = specs.InputGroup.options.kind as string[];
		for (const [i, c] of cartesian({ kind: kinds, vertical: [false, true], size: ['sm', 'md', 'lg'] }).entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('InputGroup', { ...c, label: false, hint: false, error: false, disabled: false });
				const b = await boxes(h);
				const kind = c.kind as string;
				const expectedItems = { 'input-button': 2, 'addon-input-addon': 3, 'select-input': 2, 'number-select': 2, 'combobox-button': 2, 'multiselect-button': 2, 'taginput-button': 2, 'date-time': 2, 'daterange-button': 2, 'time-time': 3, 'datetime': 1, 'duration-menu': 2, 'color-input': 2, 'split-input': 2, 'segmented-input': 2, 'textarea-button': 2, buttons: 3 }[kind]!;
				expect(b.length).toBe(expectedItems);
				if (b.length < 2) return;

				if (!c.vertical) {
					// one row: aligned tops, equal single-line heights, touching edges
					for (const x of b) expect(Math.abs(x.y - b[0].y)).toBeLessThanOrEqual(1);
					if (!TALL.has(kind) && !COMPOSITE.has(kind)) for (const x of b) expect(Math.round(x.h)).toBe(HEIGHT[c.size as keyof typeof HEIGHT]);
					for (let k = 1; k < b.length; k++) {
						const gap = b[k].x - b[k - 1].right;
						expect(gap, `gap between item ${k - 1} and ${k}`).toBeLessThanOrEqual(0.5);
						expect(gap).toBeGreaterThanOrEqual(-1.5); // overlap is one shared border, not a collision
					}
					// radii: square on the inside, rounded on the outside
					expect(b[0].radii[1]).toBe(0); expect(b[0].radii[2]).toBe(0);
					expect(b.at(-1)!.radii[0]).toBe(0); expect(b.at(-1)!.radii[3]).toBe(0);
					expect(b[0].radii[0]).toBeGreaterThan(0);
					expect(b.at(-1)!.radii[1]).toBeGreaterThan(0);
					for (const m of b.slice(1, -1)) expect(m.radii.reduce((s, r) => s + r, 0)).toBe(0);
					// inputs take the free space
					if (kind !== 'buttons') expect(Math.max(...b.map((x) => x.w))).toBeGreaterThan(120);
				} else {
					// one column: aligned left edges, touching vertically, rounded only at the top/bottom
					for (const x of b) expect(Math.abs(x.x - b[0].x)).toBeLessThanOrEqual(1);
					for (let k = 1; k < b.length; k++) expect(b[k].y - b[k - 1].bottom).toBeLessThanOrEqual(0.5);
					expect(b[0].radii[2]).toBe(0); expect(b[0].radii[3]).toBe(0);
					expect(b.at(-1)!.radii[0]).toBe(0); expect(b.at(-1)!.radii[1]).toBe(0);
					expect(b[0].radii[0]).toBeGreaterThan(0);
					expect(b.at(-1)!.radii[2]).toBeGreaterThan(0);
				}
			});
		}
	});

	test.describe('InputGroup · interaction', () => {
		test('focus lifts the active item above its neighbours', async ({ h }) => {
			await h.mount('InputGroup', { kind: 'input-button', label: false, hint: false, error: false, size: 'md', vertical: false, disabled: false });
			const z = (i: number) => h.stage.locator('fieldset.ig > *').nth(i).evaluate((e) => Number(getComputedStyle(e).zIndex) || 0);
			await h.stage.getByRole('textbox', { name: 'Query' }).focus();
			expect(await z(0)).toBeGreaterThanOrEqual(3);
			expect(await z(1)).toBeLessThan(3);
		});

		test('group-level error colours every box', async ({ h }) => {
			await h.mount('InputGroup', { kind: 'addon-input-addon', label: false, hint: false, error: true, size: 'md', vertical: false, disabled: false });
			const colors = await h.stage.locator('fieldset.ig').evaluate((fs: HTMLElement) => [...fs.querySelectorAll('.addon, .control')].map((e) => getComputedStyle(e).borderTopColor));
			expect(new Set(colors).size).toBe(1);
			const danger = await h.page.evaluate(() => { const p = document.createElement('i'); p.style.color = 'var(--tr-danger)'; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; });
			expect(colors[0]).toBe(danger);
		});

		test('typing, selecting and clicking work inside a group (button, select, input)', async ({ h }) => {
			await h.mount('InputGroup', { kind: 'select-input', label: false, hint: false, error: false, size: 'md', vertical: false, disabled: false });
			await h.stage.getByRole('textbox', { name: 'Value' }).fill('hello');
			await h.stage.getByRole('combobox', { name: 'Scheme' }).click();
			await h.stage.getByRole('option', { name: 'Bravo' }).click();
			await expect(h.stage.getByRole('combobox', { name: 'Scheme' })).toContainText('Bravo');
			await expect(h.stage.getByRole('textbox', { name: 'Value' })).toHaveValue('hello');
		});

		for (const kind of ['select-input', 'number-select', 'date-time', 'daterange-button', 'combobox-button', 'multiselect-button', 'duration-menu', 'color-input', 'time-time', 'split-input']) {
			test(`popover from ${kind} paints above its neighbours`, async ({ h }) => {
				await h.page.evaluate(() => { document.getElementById('stage')!.style.padding = '24px 24px 400px'; });
				await h.mount('InputGroup', { kind, label: false, hint: false, error: false, size: 'md', vertical: false, disabled: false });
				const opener: Record<string, () => Promise<void>> = {
					'select-input': () => h.stage.getByRole('combobox', { name: 'Scheme' }).click(),
					'number-select': () => h.stage.getByRole('combobox', { name: 'Unit' }).click(),
					'date-time': () => h.stage.getByRole('button', { name: 'Choose date' }).click(),
					'daterange-button': () => h.stage.getByRole('button', { name: 'Choose date range' }).click(),
					'combobox-button': () => h.stage.getByRole('combobox').first().click(),
					'multiselect-button': () => h.stage.getByRole('combobox').first().click(),
					'duration-menu': () => h.stage.getByRole('button', { name: 'Edit duration' }).click(),
					'color-input': () => h.stage.getByRole('button', { name: /^Open (.+ )?color picker$/ }).click(),
					'time-time': () => h.stage.getByRole('button', { name: 'Choose time' }).first().click(),
					'split-input': () => h.stage.getByRole('button', { name: 'More Run options' }).click()
				};
				await opener[kind]();
				const pop = h.stage.locator('.tr-popover, .popover, .menu').first();
				await expect(pop).toBeVisible();
				const b = (await pop.boundingBox())!;
				// hit-test the middle of the popover: the topmost element there must belong to the popover
				const hit = await h.page.evaluate(([x, y]) => { const el = document.elementFromPoint(x, y); return !!el?.closest('.tr-popover, .popover, .menu'); }, [b.x + b.width / 2, b.y + b.height / 2]);
				expect(hit).toBe(true);
			});
		}
	});
}
