import { test, expect, type Harness } from './fixtures';

// Rating and PinInput (#233).
const unit = <T>(h: Harness, mod: string, body: string, arg?: unknown) =>
	h.page.evaluate(([m, src, a]) => new Function('w', 'arg', `return (${src})(w, arg)`)((window as any).__h.lib[m], a), [mod, `(w, arg) => { ${body} }`, arg] as const) as Promise<T>;

test.describe('rating helpers', () => {
	test('clamp, pointer fraction, keys, fill and text', async ({ h }) => {
		expect(await unit(h, 'rating', `return [w.clampRating(NaN, 5, 1), w.clampRating(9, 5, 1), w.clampRating(-2, 5, 1), w.clampRating(2.7, 5, 0.5), w.clampRating(2.3, 5, 1)]`)).toEqual([0, 5, 0, 2.5, 2]);
		expect(await unit(h, 'rating', `return [w.ratingFromFraction(0, 5, 1), w.ratingFromFraction(0.5, 5, 1), w.ratingFromFraction(0.5, 5, 0.5), w.ratingFromFraction(0.31, 5, 0.5), w.ratingFromFraction(1, 5, 1), w.ratingFromFraction(7, 5, 1), w.ratingFromFraction(-1, 5, 0.5)]`)).toEqual([1, 3, 2.5, 2, 5, 5, 0.5]);
		expect(await unit(h, 'rating', `return ['ArrowRight','ArrowUp','ArrowLeft','ArrowDown','Home','End','PageUp','PageDown','x'].map((k) => w.ratingKey(k, 2.5, 5, 0.5))`)).toEqual([3, 3, 2, 2, 0, 5, 3.5, 1.5, null]);
		expect(await unit(h, 'rating', `return [w.ratingKey('ArrowRight', 2, 5, 1, true), w.ratingKey('ArrowLeft', 2, 5, 1, true)]`)).toEqual([1, 3]);
		expect(await unit(h, 'rating', `return [w.starFill(3.5, 0), w.starFill(3.5, 3), w.starFill(3.5, 4), w.ratingText(3.5, 5)]`)).toEqual([1, 0.5, 0, '3.5 of 5']);
	});
});

const rate = (h: Harness) => h.stage.getByRole('slider');
const fills = (h: Harness) => h.stage.locator('.fg').evaluateAll((els) => els.map((e) => (e as HTMLElement).style.width));
const BASE = { half: false, readonly: false, disabled: false, size: 'md', max: 5, clearable: true, label: false, name: false, value: 0 };

test.describe('Rating', () => {
	test('is one labelled slider that announces its value and changes with the keys', async ({ h }) => {
		await h.mount('Rating', { ...BASE, label: true, value: 3 });
		const r = rate(h);
		await expect(r).toHaveAccessibleName('Quality');
		await expect(r).toHaveAttribute('aria-valuemin', '0');
		await expect(r).toHaveAttribute('aria-valuemax', '5');
		await expect(r).toHaveAttribute('aria-valuenow', '3');
		await expect(r).toHaveAttribute('aria-valuetext', '3 of 5');
		await r.focus();
		await h.page.keyboard.press('ArrowRight');
		await expect(r).toHaveAttribute('aria-valuenow', '4');
		await h.page.keyboard.press('ArrowUp');
		await h.page.keyboard.press('ArrowUp');
		await expect(r).toHaveAttribute('aria-valuenow', '5');
		await h.page.keyboard.press('ArrowLeft');
		await h.page.keyboard.press('ArrowDown');
		await expect(r).toHaveAttribute('aria-valuenow', '3');
		await h.page.keyboard.press('Home');
		await expect(r).toHaveAttribute('aria-valuenow', '0');
		await h.page.keyboard.press('End');
		await h.page.keyboard.press('PageDown');
		await expect(r).toHaveAttribute('aria-valuenow', '4');
		await h.page.keyboard.press('PageUp');
		await h.page.keyboard.press('a'); // not ours
		await h.page.keyboard.press('Control+ArrowLeft'); // a modified key is left alone
		await expect(r).toHaveAttribute('aria-valuenow', '5');
		expect(await h.val('value')).toBe(5);
		expect((await h.events('change')).map((e) => e.args[0])).toEqual([4, 5, 4, 3, 0, 5, 4, 5]);
		expect(await h.audit()).toEqual([]);
	});

	test('half steps move by 0.5 and fill half a star', async ({ h }) => {
		await h.mount('Rating', { ...BASE, half: true, value: 2 });
		await rate(h).focus();
		await h.page.keyboard.press('ArrowRight');
		await expect(rate(h)).toHaveAttribute('aria-valuetext', '2.5 of 5');
		expect(await fills(h)).toEqual(['100%', '100%', '50%', '0%', '0%']);
		await h.page.keyboard.press('ArrowRight');
		await h.page.keyboard.press('ArrowLeft');
		await h.page.keyboard.press('ArrowLeft');
		await expect(rate(h)).toHaveAttribute('aria-valuenow', '2');
	});

	test('a click picks the star under the pointer (half with half steps) and clicking the value again clears it', async ({ h }) => {
		await h.mount('Rating', { ...BASE });
		const box = (await rate(h).boundingBox())!;
		const star = box.width / 5;
		await h.page.mouse.click(box.x + star * 2.5, box.y + box.height / 2);
		await expect(rate(h)).toHaveAttribute('aria-valuenow', '3');
		await h.page.mouse.click(box.x + star * 2.5, box.y + box.height / 2);
		await expect(rate(h)).toHaveAttribute('aria-valuenow', '0');
		await h.mount('Rating', { ...BASE, half: true });
		const b2 = (await rate(h).boundingBox())!;
		await h.page.mouse.click(b2.x + star * 2.2, b2.y + b2.height / 2);
		await expect(rate(h)).toHaveAttribute('aria-valuenow', '2.5');
		await h.page.mouse.click(b2.x + star * 2.8, b2.y + b2.height / 2);
		await expect(rate(h)).toHaveAttribute('aria-valuenow', '3');
	});

	test('not clearable: clicking the same value keeps it', async ({ h }) => {
		await h.mount('Rating', { ...BASE, clearable: false, value: 3 });
		const box = (await rate(h).boundingBox())!;
		await h.page.mouse.click(box.x + (box.width / 5) * 2.5, box.y + box.height / 2);
		await expect(rate(h)).toHaveAttribute('aria-valuenow', '3');
		expect(await h.events('change')).toHaveLength(0);
	});

	test('the pointer previews the value while it hovers, and the rating returns when it leaves', async ({ h }) => {
		await h.mount('Rating', { ...BASE, value: 1 });
		const box = (await rate(h).boundingBox())!;
		await h.page.mouse.move(box.x + (box.width / 5) * 3.5, box.y + box.height / 2);
		await expect.poll(() => fills(h)).toEqual(['100%', '100%', '100%', '100%', '0%']);
		await expect(rate(h)).toHaveAttribute('aria-valuenow', '1');
		await h.page.mouse.move(box.x - 40, box.y - 40);
		await expect.poll(() => fills(h)).toEqual(['100%', '0%', '0%', '0%', '0%']);
	});

	test('readonly is an image that draws a fractional average and ignores input', async ({ h }) => {
		await h.mount('Rating', { ...BASE, readonly: true, label: true, value: 4.3 });
		const img = h.stage.getByRole('img', { name: 'Quality: 4.3 of 5' });
		await expect(img).toBeVisible();
		await expect(img).not.toHaveAttribute('tabindex', /.*/);
		await expect(img).not.toHaveAttribute('aria-valuenow', /.*/);
		expect(await fills(h)).toEqual(['100%', '100%', '100%', '100%', '30%']);
		await img.click({ position: { x: 5, y: 5 } });
		await img.press('ArrowRight');
		expect(await h.events('change')).toHaveLength(0);
		expect(await h.audit()).toEqual([]);
	});

	test('disabled is dimmed, out of the tab order and inert', async ({ h }) => {
		await h.mount('Rating', { ...BASE, disabled: true, value: 2 });
		const r = rate(h);
		await expect(r).toHaveAttribute('aria-disabled', 'true');
		await expect(r).not.toHaveAttribute('tabindex', /.*/);
		await r.click({ position: { x: 90, y: 8 }, force: true });
		await r.press('ArrowRight');
		await expect(r).toHaveAttribute('aria-valuenow', '2');
	});

	test('a value outside the range or not a number is shown clamped', async ({ h }) => {
		await h.mount('Rating', { ...BASE }, { props: { value: 9 } });
		expect(await fills(h)).toEqual(['100%', '100%', '100%', '100%', '100%']);
		await expect(rate(h)).toHaveAttribute('aria-valuenow', '5');
		await h.set('value', NaN);
		expect(await fills(h)).toEqual(['0%', '0%', '0%', '0%', '0%']);
	});

	test('a name adds a hidden input with the value', async ({ h }) => {
		await h.mount('Rating', { ...BASE, name: true, value: 4 });
		await expect(h.stage.locator('input[type=hidden][name=stars]')).toHaveValue('4');
	});

	test('a right-to-left row mirrors the stars and the arrow keys', async ({ h }) => {
		await h.mount('Rating', { ...BASE, value: 2 });
		await h.stage.evaluate((el) => ((el as HTMLElement).dir = 'rtl'));
		const r = rate(h);
		await r.focus();
		await h.page.keyboard.press('ArrowLeft');
		await expect(r).toHaveAttribute('aria-valuenow', '3');
		await h.page.keyboard.press('ArrowRight');
		await expect(r).toHaveAttribute('aria-valuenow', '2');
		const box = (await r.boundingBox())!;
		await h.page.mouse.click(box.x + box.width - (box.width / 5) * 0.5, box.y + box.height / 2);
		await expect(r).toHaveAttribute('aria-valuenow', '1');
		await h.stage.evaluate((el) => el.removeAttribute('dir'));
	});
});

// ───────────────────────────── PinInput
test.describe('pin helpers', () => {
	test('sanitize, cells, insert and backspace', async ({ h }) => {
		expect(await unit(h, 'pin', `return [w.sanitizePin('1a2 3-4', 'numeric', 6), w.sanitizePin('a1-b 2', 'alphanumeric', 3), w.sanitizePin('a-1 b', 'text', 9), w.sanitizePin('123456789', 'numeric', 6)]`)).toEqual(['1234', 'a1b', 'a-1b', '123456']);
		expect(await unit(h, 'pin', `return w.pinCells('12', 4)`)).toEqual(['1', '2', '', '']);
		expect(await unit(h, 'pin', `return [w.pinInsert('', 3, '5', 6), w.pinInsert('123', 1, '9', 6), w.pinInsert('12', 2, '3456789', 6), w.pinInsert('12345', 4, '9', 6), w.pinInsert('123456', 5, '7', 6)]`)).toEqual([
			{ value: '5', focus: 1 }, { value: '193', focus: 2 }, { value: '123456', focus: 5 }, { value: '12349', focus: 5 }, { value: '123457', focus: 5 }
		]);
		expect(await unit(h, 'pin', `return [w.pinBackspace('123', 1), w.pinBackspace('123', 5), w.pinBackspace('', 0)]`)).toEqual([
			{ value: '13', focus: 1 }, { value: '12', focus: 2 }, { value: '', focus: 0 }
		]);
	});
});

const PB = { length: 6, type: 'numeric', mask: false, label: false, hint: false, error: false, disabled: false, name: false, size: 'md', value: '' };
const box = (h: Harness, i: number) => h.stage.locator('input.box').nth(i);
const shown = (h: Harness) => h.stage.locator('input.box').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value).join('|'));
const paste = (h: Harness, i: number, text: string | null) =>
	box(h, i).evaluate((el, t) => {
		const dt = new DataTransfer();
		if (t !== null) dt.setData('text', t);
		el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: t === null ? null : dt, bubbles: true, cancelable: true }));
	}, text);

test.describe('PinInput', () => {
	test('is a labelled group of named boxes with a one-time-code autocomplete and a numeric keyboard', async ({ h }) => {
		await h.mount('PinInput', { ...PB, label: true, hint: true });
		const g = h.stage.getByRole('group', { name: 'Verification code' });
		await expect(g).toBeVisible();
		await expect(g).toHaveAttribute('aria-describedby', /.+/);
		await expect(h.stage.getByText('Sent by SMS')).toBeVisible();
		await expect(h.stage.locator('input.box')).toHaveCount(6);
		await expect(box(h, 2)).toHaveAccessibleName('Verification code character 3 of 6');
		await expect(box(h, 0)).toHaveAttribute('autocomplete', 'one-time-code');
		await expect(box(h, 0)).toHaveAttribute('inputmode', 'numeric');
		expect(await h.audit()).toEqual([]);
		await h.mount('PinInput', { ...PB, type: 'text', length: 4 });
		await expect(h.stage.getByRole('group', { name: 'Code' })).toBeVisible();
		await expect(box(h, 0)).toHaveAttribute('inputmode', 'text');
		await expect(box(h, 1)).toHaveAccessibleName('Code character 2 of 4');
	});

	test('typing fills a box and moves on; a character the type rejects is dropped; completing fires oncomplete once', async ({ h }) => {
		await h.mount('PinInput', { ...PB, length: 4 });
		await box(h, 0).focus();
		await h.page.keyboard.type('1');
		await expect(box(h, 1)).toBeFocused();
		await h.page.keyboard.type('x');
		expect(await shown(h)).toBe('1|||');
		await h.page.keyboard.type('234');
		expect(await shown(h)).toBe('1|2|3|4');
		expect(await h.val('value')).toBe('1234');
		expect((await h.events('complete')).map((e) => e.args[0])).toEqual(['1234']);
		await expect(box(h, 3)).toBeFocused();
		await h.page.keyboard.type('9'); // overwrite the last box
		expect(await h.val('value')).toBe('1239');
		expect((await h.events('complete')).length).toBe(2);
		expect((await h.events('change')).map((e) => e.args[0])).toEqual(['1', '12', '123', '1234', '1239']);
	});

	test('Backspace clears a filled box (the rest shift left) and steps back from an empty one; Delete removes in place', async ({ h }) => {
		await h.mount('PinInput', { ...PB, value: '1234' });
		await box(h, 1).focus();
		await h.page.keyboard.press('Backspace');
		expect(await shown(h)).toBe('1|3|4|||');
		await expect(box(h, 1)).toBeFocused();
		await box(h, 4).focus();
		await h.page.keyboard.press('Backspace');
		expect(await shown(h)).toBe('1|3||||');
		await expect(box(h, 2)).toBeFocused();
		await box(h, 0).focus();
		await h.page.keyboard.press('Delete');
		expect(await shown(h)).toBe('3|||||');
		await h.page.keyboard.press('Backspace');
		await h.page.keyboard.press('Backspace');
		expect(await shown(h)).toBe('|||||');
	});

	test('arrows, Home and End move between boxes; a modified key is left alone', async ({ h }) => {
		await h.mount('PinInput', { ...PB, value: '123456' });
		await box(h, 2).focus();
		await h.page.keyboard.press('ArrowLeft');
		await expect(box(h, 1)).toBeFocused();
		await h.page.keyboard.press('ArrowRight');
		await h.page.keyboard.press('ArrowRight');
		await expect(box(h, 3)).toBeFocused();
		await h.page.keyboard.press('Home');
		await expect(box(h, 0)).toBeFocused();
		await h.page.keyboard.press('ArrowLeft');
		await expect(box(h, 0)).toBeFocused();
		await h.page.keyboard.press('End');
		await expect(box(h, 5)).toBeFocused();
		await h.page.keyboard.press('Control+ArrowLeft');
		await expect(box(h, 5)).toBeFocused();
		await h.stage.evaluate((el) => ((el as HTMLElement).dir = 'rtl'));
		await h.page.keyboard.press('ArrowRight');
		await expect(box(h, 4)).toBeFocused();
		await h.page.keyboard.press('ArrowLeft');
		await expect(box(h, 5)).toBeFocused();
		await h.stage.evaluate((el) => el.removeAttribute('dir'));
	});

	test('focusing a box selects its character so the next one replaces it', async ({ h }) => {
		await h.mount('PinInput', { ...PB, value: '123' });
		await box(h, 1).focus();
		await h.page.keyboard.type('9');
		expect(await shown(h)).toBe('1|9|3|||');
	});

	test('a paste spreads over the boxes from the focused one; a full code replaces everything; junk is dropped', async ({ h }) => {
		await h.mount('PinInput', { ...PB });
		await paste(h, 0, ' 12-34 ');
		expect(await shown(h)).toBe('1|2|3|4||');
		await expect(box(h, 4)).toBeFocused();
		await paste(h, 2, '99');
		expect(await shown(h)).toBe('1|2|9|9||');
		await paste(h, 3, '987654');
		expect(await shown(h)).toBe('9|8|7|6|5|4');
		expect((await h.events('complete')).map((e) => e.args[0])).toEqual(['987654']);
		await paste(h, 0, 'abc');
		await paste(h, 0, null);
		expect(await h.val('value')).toBe('987654');
	});

	test('a one-time code autofilled into one box (an SMS suggestion) fills them all; emptying a box removes its character', async ({ h }) => {
		await h.mount('PinInput', { ...PB });
		await box(h, 2).fill('482913');
		expect(await shown(h)).toBe('4|8|2|9|1|3');
		expect(await h.val('value')).toBe('482913');
		await box(h, 1).fill('');
		expect(await shown(h)).toBe('4|2|9|1|3|');
	});

	test('mask hides the characters; name adds a hidden input; error marks the boxes invalid', async ({ h }) => {
		await h.mount('PinInput', { ...PB, mask: true, name: true, error: true, value: '12' });
		await expect(box(h, 0)).toHaveAttribute('type', 'password');
		await expect(h.stage.locator('input[type=hidden][name=code]')).toHaveValue('12');
		await expect(box(h, 0)).toHaveAttribute('aria-invalid', 'true');
		await expect(h.stage.getByText('Wrong code')).toBeVisible();
		expect(await h.audit()).toEqual([]);
	});

	test('disabled boxes cannot be focused', async ({ h }) => {
		await h.mount('PinInput', { ...PB, disabled: true });
		await expect(box(h, 0)).toBeDisabled();
	});

	test('autofocus focuses the first empty box, or the last when full', async ({ h }) => {
		await h.mount('PinInput', { ...PB, value: '12' }, { props: { autofocus: true } });
		await expect(box(h, 2)).toBeFocused();
		await h.mount('PinInput', { ...PB, length: 3, value: '123' }, { props: { autofocus: true } });
		await expect(box(h, 2)).toBeFocused();
	});

	test('the value can be set from outside', async ({ h }) => {
		await h.mount('PinInput', { ...PB, value: '12' });
		await h.set('value', '9876');
		await expect.poll(() => shown(h)).toBe('9|8|7|6||');
	});
});
