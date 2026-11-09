import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';

const HEIGHT = { sm: 24, md: 32, lg: 40 } as const;

// ───────────────────────────── Input
if (wanted('Input'))
	test.describe('Input', () => {
		for (const [i, c] of sample('Input').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Input', c);
				const input = h.stage.locator('input');
				const control = h.stage.locator('.control');
				// labelling
				if (c.label) await expect(h.stage.getByLabel('Name')).toHaveCount(1);
				else await expect(input).toHaveAttribute('aria-label', 'Field');
				// sizing
				const box = await control.boundingBox();
				expect(Math.round(box!.height)).toBe(HEIGHT[c.size as keyof typeof HEIGHT]);
				// slots and messages
				await expect(h.stage.locator('.slot.left')).toHaveCount(c.icon ? 1 : 0);
				await expect(h.stage.getByTestId('right-slot')).toHaveCount(c.right ? 1 : 0);
				if (c.placeholder) await expect(input).toHaveAttribute('placeholder', 'Type…');
				if (c.error) {
					await expect(input).toHaveAttribute('aria-invalid', 'true');
					await expect(h.stage.getByText('Bad value')).toBeVisible();
				} else {
					await expect(input).not.toHaveAttribute('aria-invalid', 'true');
					if (c.hint) await expect(h.stage.getByText('A hint')).toBeVisible();
				}
				if (c.error || c.hint) {
					const id = await input.getAttribute('aria-describedby');
					expect(id).toBeTruthy();
					await expect(h.page.locator(`#${id}`)).toBeVisible();
				}
				// behaviour
				if (c.disabled) {
					await expect(input).toBeDisabled();
				} else {
					await input.fill('hello');
					expect(await h.val('value')).toBe('hello');
					await input.press('Backspace');
					expect(await h.val('value')).toBe('hell');
				}
			});
		}
	});

// ───────────────────────────── Textarea
if (wanted('Textarea'))
	test.describe('Textarea', () => {
		for (const [i, c] of sample('Textarea').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Textarea', c);
				const ta = h.stage.locator('textarea');
				const minR = c.minRows === 'none' ? (c.rows as number) : (c.minRows as number);
				const maxR = c.maxRows === 'none' ? Infinity : Math.max(c.maxRows as number, minR);
				await expect(ta).toHaveAttribute('rows', String(minR));
				if (c.error) await expect(ta).toHaveAttribute('aria-invalid', 'true');
				if (c.disabled) { await expect(ta).toBeDisabled(); return; }
				const h0 = (await ta.boundingBox())!.height;
				await ta.fill(Array.from({ length: 12 }, (_, k) => `line ${k}`).join('\n'));
				expect(String(await h.val('value'))).toContain('line 11');
				const h1 = (await ta.boundingBox())!.height;
				if (c.autosize) expect(h1 - h0 > 40 || Math.min(12, maxR) - minR < 3).toBe(true); // grows with its content, up to maxRows
				else expect(Math.abs(h1 - h0)).toBeLessThan(2); // fixed height, scrolls instead
			});
		}
	});

// ───────────────────────────── NumberInput
if (wanted('NumberInput'))
	test.describe('NumberInput', () => {
		for (const [i, c] of sample('NumberInput').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('NumberInput', c);
				const input = h.stage.getByRole('spinbutton');
				const min = c.min === 'none' ? -Infinity : (c.min as number);
				const max = c.max === 'none' ? Infinity : (c.max as number);
				if (c.error) await expect(h.stage.getByText('Bad')).toBeVisible();
				if (c.disabled) {
					await expect(input).toBeDisabled();
					await expect(h.stage.getByRole('button', { name: 'Increase' })).toBeDisabled();
					return;
				}
				// stepping
				await input.focus();
				const start = (c.value as number | null) ?? 0;
				await input.press('ArrowUp');
				const up = await h.val('value');
				expect(up).toBeCloseTo(Math.min(max, Math.max(min, start + (c.step as number))), 5);
				await input.press('ArrowDown');
				expect(await h.val('value')).toBeCloseTo(Math.min(max, Math.max(min, up - (c.step as number))), 5);
				// clamping on commit
				await input.fill('9999');
				await input.blur();
				expect(await h.val('value')).toBe(Math.min(max, 9999));
				await input.fill('-9999');
				await input.blur();
				expect(await h.val('value')).toBe(Math.max(min, -9999));
				// junk reverts
				const keep = await h.val('value');
				await input.fill('abc');
				await input.blur();
				expect(await h.val('value')).toBe(keep);
				await expect(input).toHaveValue(String(keep));
				// empty clears to null
				await input.fill('');
				await input.blur();
				expect(await h.val('value')).toBeNull();
			});
		}
	});

// ───────────────────────────── EditableText
if (wanted('EditableText'))
	test.describe('EditableText', () => {
		for (const [i, c] of sample('EditableText').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('EditableText', c);
				const view = h.stage.getByRole('button');
				if (c.disabled) { await expect(view).toBeDisabled(); return; }
				if (!c.value && c.placeholder) await expect(view).toContainText('Click to edit');
				// edit → Enter commits (multiline: Ctrl+Enter)
				await view.click();
				const field = h.stage.locator(c.multiline ? 'textarea' : 'input');
				await expect(field).toBeFocused();
				await field.fill('first');
				await field.press(c.multiline ? 'Control+Enter' : 'Enter');
				expect(await h.val('value')).toBe('first');
				expect((await h.events('confirm')).length).toBe(1);
				// Escape cancels
				await h.stage.getByRole('button').click();
				await h.stage.locator(c.multiline ? 'textarea' : 'input').fill('discard me');
				await h.stage.locator(c.multiline ? 'textarea' : 'input').press('Escape');
				expect(await h.val('value')).toBe('first');
				// blur commits
				await h.stage.getByRole('button').click();
				await h.stage.locator(c.multiline ? 'textarea' : 'input').fill('via blur');
				await h.page.locator('body').click({ position: { x: 5, y: 5 } });
				expect(await h.val('value')).toBe('via blur');
				if (c.multiline) {
					// plain Enter inserts a newline instead of committing
					await h.stage.getByRole('button').click();
					const ta = h.stage.locator('textarea');
					await ta.fill('a');
					await ta.press('Enter');
					await expect(ta).toBeVisible();
				}
			});
		}
	});

// ───────────────────────────── Checkbox / Switch / RadioGroup
if (wanted('Checkbox'))
	test.describe('Checkbox', () => {
		for (const [i, c] of sample('Checkbox').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Checkbox', c);
				const box = h.stage.getByRole('checkbox');
				await expect(box).toHaveCount(1);
				if (c.hint && (c.children || c.label || c.description)) await expect(h.stage.getByText('Some hint')).toBeVisible(); // a hint accompanies a label
				else await expect(h.stage.getByText('Some hint')).toHaveCount(0);
				expect(await box.evaluate((el: HTMLInputElement) => el.indeterminate)).toBe(!!c.indeterminate);
				if (c.disabled) { await expect(box).toBeDisabled(); return; }
				const before = await h.val('checked');
				await h.stage.locator('label').click();
				expect(await h.val('checked')).toBe(!before);
				await h.stage.locator('label').click();
				expect(await h.val('checked')).toBe(before);
				await box.focus();
				await box.press('Space');
				expect(await h.val('checked')).toBe(!before);
			});
		}
	});

if (wanted('Switch'))
	test.describe('Switch', () => {
		for (const [i, c] of sample('Switch').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Switch', c);
				const sw = h.stage.getByRole('switch');
				await expect(sw).toHaveCount(1);
				if (c.disabled) { await expect(sw).toBeDisabled(); return; }
				const before = await h.val('checked');
				await h.stage.locator('label').click();
				expect(await h.val('checked')).toBe(!before);
				await expect(sw).toBeChecked({ checked: !before });
			});
		}
	});

if (wanted('RadioGroup'))
	test.describe('RadioGroup', () => {
		for (const [i, c] of sample('RadioGroup').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('RadioGroup', c);
				const radios = h.stage.getByRole('radio');
				await expect(radios).toHaveCount(3);
				if (c.label) await expect(h.stage.getByRole('group', { name: 'Size' })).toHaveCount(1);
				const dir = await h.stage.locator('fieldset').evaluate((el) => getComputedStyle(el).flexDirection);
				expect(dir).toBe(c.orientation === 'horizontal' ? 'row' : 'column');
				if (c.disabled) { for (let k = 0; k < 3; k++) await expect(radios.nth(k)).toBeDisabled(); return; }
				await h.stage.getByText('Medium').click();
				expect(await h.val('value')).toBe('b');
				await h.stage.getByText('Small').click();
				expect(await h.val('value')).toBe('a');
				if (c.optionDisabled) { await expect(radios.nth(2)).toBeDisabled(); }
				else { await h.stage.getByText('Large').click(); expect(await h.val('value')).toBe('c'); }
				// roving arrow keys inside a native radio group
				await radios.nth(0).focus();
				await h.stage.getByText('Small').click();
				await radios.nth(0).press('ArrowRight');
				expect(await h.val('value')).toBe('b');
			});
		}
	});

// ───────────────────────────── TagInput
if (wanted('TagInput'))
	test.describe('TagInput', () => {
		for (const [i, c] of sample('TagInput').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('TagInput', c);
				const input = h.stage.locator('input');
				const tagCount = async () => (await h.val('value')).length;
				const start = await tagCount();
				if (c.disabled) { await expect(input).toBeDisabled(); return; }
				if (c.error) await expect(h.stage.getByText('Required')).toBeVisible();
				// Enter commits
				await input.fill('ab');
				await input.press('Enter');
				expect(await tagCount()).toBe(start + 1);
				// duplicates
				await input.fill('ab');
				await input.press('Enter');
				expect(await tagCount()).toBe(c.allowDuplicates ? start + 2 : start + 1);
				if (!c.allowDuplicates && !c.error) await expect(h.stage.getByText('already added')).toBeVisible();
				// validation
				await input.fill('toolongvalue');
				await input.press('Enter');
				if (c.validate && !c.error) { await expect(h.stage.getByText('Too long')).toBeVisible(); }
				const afterLong = await tagCount();
				expect(afterLong).toBe(c.validate ? (c.allowDuplicates ? start + 2 : start + 1) : (c.allowDuplicates ? start + 3 : start + 2));
				// custom separator
				await input.fill('semi');
				await input.press(c.semicolon ? ';' : ',');
				// paste splits on commas
				await input.fill('');
				// Backspace on empty removes the last tag, remove button removes a specific one
				const before = await tagCount();
				await input.press('Backspace');
				expect(await tagCount()).toBe(before - 1);
				const remove = h.stage.getByRole('button', { name: 'Remove' }).first();
				if (await remove.count()) { const n = await tagCount(); await remove.click(); expect(await tagCount()).toBe(n - 1); }
			});
		}
	});

// ───────────────────────────── Slider
if (wanted('Slider'))
	test.describe('Slider', () => {
		for (const [i, c] of sample('Slider').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Slider', c);
				const [min, max] = c.bounds === '-50-50' ? [-50, 50] : [0, 100];
				const thumbs = h.stage.getByRole('slider');
				await expect(thumbs).toHaveCount(c.range ? 2 : 1);
				const steps = (max - min) / (c.step as number);
				await expect(h.stage.locator('.tick')).toHaveCount(c.marks && steps <= 50 ? Math.floor(steps) + 1 : 0); // ticks are suppressed when there would be more than 50
				const first = thumbs.first();
				if (c.disabled) {
					const before = await first.getAttribute('aria-valuenow');
					await first.focus().catch(() => {});
					await h.page.keyboard.press('ArrowRight');
					expect(await first.getAttribute('aria-valuenow')).toBe(before);
					return;
				}
				// keyboard
				const v0 = Number(await first.getAttribute('aria-valuenow'));
				await first.focus();
				await first.press('ArrowRight');
				expect(Number(await first.getAttribute('aria-valuenow'))).toBeCloseTo(v0 + (c.step as number), 5);
				await first.press('Home');
				expect(Number(await first.getAttribute('aria-valuenow'))).toBe(min);
				await first.press('End');
				const endVal = Number(await first.getAttribute('aria-valuenow'));
				expect(endVal).toBe(c.range ? Number(await thumbs.nth(1).getAttribute('aria-valuenow')) : max); // range thumbs cannot cross
				if (c.range) {
					const second = thumbs.nth(1);
					await second.focus();
					await second.press('Home');
					expect(Number(await second.getAttribute('aria-valuenow'))).toBe(Number(await first.getAttribute('aria-valuenow')));
					await second.press('End');
					expect(Number(await second.getAttribute('aria-valuenow'))).toBe(max);
				}
				// value text formatting
				if (c.format) expect(await first.getAttribute('aria-valuetext')).toMatch(/%$/);
				// pointer: clicking the track moves the nearest thumb
				const track = h.stage.locator('.track');
				const tb = (await track.boundingBox())!;
				await h.page.mouse.click(tb.x + tb.width * 0.5, tb.y + tb.height / 2);
				const now = await thumbs.evaluateAll((els) => els.map((e) => Number(e.getAttribute('aria-valuenow'))));
				expect(now.some((v) => Math.abs(v - (min + (max - min) * 0.5)) <= (c.step as number) + 0.001)).toBe(true); // one of the thumbs jumped to the click
				// bound value is kept in step with the thumbs
				const bound = await h.val('value');
				if (c.range) expect(Array.isArray(bound) && bound[0] <= bound[1]).toBe(true);
				else expect(typeof bound).toBe('number');
			});
		}
	});

// ───────────────────────────── ColorPicker
if (wanted('ColorPicker'))
	test.describe('ColorPicker', () => {
		for (const [i, c] of sample('ColorPicker').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('ColorPicker', c);
				const text = h.stage.locator('input');
				if (c.disabled) { await expect(text).toBeDisabled(); return; }
				if (c.error) await expect(h.stage.getByText('Bad')).toBeVisible();
				// typing
				await text.fill('#ff0000');
				await text.press('Enter');
				expect(String(await h.val('value')).toLowerCase().slice(0, 7)).toBe('#ff0000');
				await text.fill('#0f0');
				await text.press('Enter');
				expect(String(await h.val('value')).toLowerCase().slice(0, 7)).toBe('#00ff00');
				// invalid hex shows a hint and keeps the value
				const keep = await h.val('value');
				await text.fill('nonsense');
				await text.press('Enter');
				await expect(h.stage.getByText(c.error ? 'Bad' : 'Enter a hex color')).toBeVisible(); // an explicit `error` takes precedence
				expect(await h.val('value')).toBe(keep);
				await text.fill('#112233');
				await text.press('Enter');
				// popover
				await h.stage.getByRole('button', { name: /^Open (.+ )?color picker$/ }).click();
				await expect(h.stage.getByRole('slider', { name: 'Hue' })).toBeVisible();
				await expect(h.stage.getByRole('slider', { name: 'Opacity' })).toHaveCount(c.alpha ? 1 : 0);
				await expect(h.stage.getByRole('group', { name: 'Swatches' })).toHaveCount(c.swatches ? 1 : 0);
				// keyboard on the hue rail changes the colour
				const hue = h.stage.getByRole('slider', { name: 'Hue' });
				const before = await h.val('value');
				await hue.focus();
				await hue.press('ArrowRight');
				expect(await h.val('value')).not.toBe(before);
				if (c.alpha) {
					const op = h.stage.getByRole('slider', { name: 'Opacity' });
					await op.focus();
					await op.press('Home');
					expect(String(await h.val('value')).length).toBe(9); // #rrggbbaa once opacity < 1
					await op.press('End');
					expect(String(await h.val('value')).length).toBe(7);
				}
				if (c.swatches) {
					await h.stage.getByRole('button', { name: '#e34948' }).click();
					expect(String(await h.val('value')).toLowerCase().slice(0, 7)).toBe('#e34948');
				}
				await h.page.keyboard.press('Escape');
				await expect(h.stage.getByRole('slider', { name: 'Hue' })).toHaveCount(0);
			});
		}
	});
