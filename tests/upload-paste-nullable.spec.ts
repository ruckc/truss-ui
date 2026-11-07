import { test, expect } from './fixtures';

const rows = (h: any) => h.stage.locator('ul[aria-label="Files"] li');
const FILES = `(ev) => (files) => ev('files', files.map((f) => f.name))`;

/** Dispatch a paste carrying files (or text) on a selector. */
const paste = (h: any, sel: string, names: string[], type = 'text/csv') =>
	h.page.evaluate(([s, n, t]: [string, string[], string]) => {
		const dt = new DataTransfer();
		for (const name of n) dt.items.add(new File(['abc'], name, { type: t }));
		const el = s === 'document' ? document.body : document.querySelector(s)!;
		const e = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
		el.dispatchEvent(e);
		return e.defaultPrevented;
	}, [sel, names, type] as [string, string[], string]);
const pasteText = (h: any, sel: string) =>
	h.page.evaluate((s: string) => {
		const dt = new DataTransfer();
		dt.setData('text/plain', 'hello');
		const e = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
		document.querySelector(s)!.dispatchEvent(e);
		return e.defaultPrevented;
	}, sel);

test.describe('FileUpload paste', () => {
	test('paste="zone" (and true) takes files pasted on the zone, not on the page', async ({ h }) => {
		await h.mount('FileUpload', { multiple: true }, { props: { paste: 'zone' } });
		expect(await paste(h, '#stage .zone', ['a.csv'])).toBe(true);
		await expect(rows(h)).toHaveCount(1);
		await paste(h, 'document', ['b.csv']);
		await expect(rows(h)).toHaveCount(1);
		await h.mount('FileUpload', { multiple: true }, { props: { paste: true } });
		await paste(h, '#stage .zone', ['c.csv']);
		await expect(rows(h)).toContainText('c.csv');
	});

	test('paste is off by default and ignores text and a disabled zone', async ({ h }) => {
		await h.mount('FileUpload', { multiple: true });
		await paste(h, '#stage .zone', ['a.csv']);
		await expect(rows(h)).toHaveCount(0);
		await h.mount('FileUpload', { multiple: true }, { props: { paste: 'zone' } });
		expect(await pasteText(h, '#stage .zone')).toBe(false);
		await expect(rows(h)).toHaveCount(0);
		await h.mount('FileUpload', { multiple: true, disabled: true }, { props: { paste: 'zone' } });
		await paste(h, '#stage .zone', ['a.csv']);
		await expect(rows(h)).toHaveCount(0);
	});

	test('paste="document" works page-wide and stops after unmount', async ({ h }) => {
		await h.mount('FileUpload', { multiple: true }, { props: { paste: 'document' } });
		await paste(h, 'document', ['a.csv']);
		await expect(rows(h)).toHaveCount(1);
		await h.mount('FileUpload', { multiple: true, disabled: true }, { props: { paste: 'document' } });
		await paste(h, 'document', ['b.csv']);
		await expect(rows(h)).toHaveCount(0);
		await h.clear();
		expect(await paste(h, 'document', ['c.csv'])).toBe(false); // listener removed: nobody prevented it
	});

	test('pasted files go through accept, maxSize and replace mode', async ({ h }) => {
		await h.mount('FileUpload', { accept: '.csv', multiple: true, maxSize: 1000 }, { props: { paste: 'zone' } });
		await paste(h, '#stage .zone', ['x.png'], 'image/png');
		await expect(rows(h)).toContainText('File type not allowed');
		await h.mount('FileUpload', { multiple: false, upload: true }, { props: { paste: 'zone' } });
		await paste(h, '#stage .zone', ['one.csv']);
		await expect(rows(h)).toHaveAttribute('data-status', 'done');
		await paste(h, '#stage .zone', ['two.csv', 'three.csv']);
		await expect(rows(h)).toHaveCount(1);
		await expect(rows(h)).toContainText('two.csv');
	});
});

test.describe('FileUpload onfiles, list and prompt', () => {
	test('onfiles gets accepted files from choose, drop and paste, without upload', async ({ h }) => {
		await h.mount('FileUpload', { accept: '.csv', multiple: true }, { props: { paste: 'zone' }, fns: { onfiles: FILES } });
		await h.stage.locator('input[type=file]').setInputFiles([
			{ name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from('a') },
			{ name: 'b.png', mimeType: 'image/png', buffer: Buffer.from('b') }
		]);
		await paste(h, '#stage .zone', ['c.csv']);
		await h.page.evaluate(() => {
			const dt = new DataTransfer();
			dt.items.add(new File(['d'], 'd.csv', { type: 'text/csv' }));
			document.querySelector('#stage .zone')!.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
		});
		expect((await h.events('files')).map((e: any) => e.args[0])).toEqual([['a.csv'], ['c.csv'], ['d.csv']]);
		// no uploader: the accepted items never enter uploading/done
		await expect(rows(h).filter({ hasText: 'a.csv' })).toHaveAttribute('data-status', 'ready');
		await expect(rows(h).filter({ hasText: 'b.png' })).toHaveAttribute('data-status', 'error');
	});

	test('onfiles is not called when every file is rejected, and still runs alongside upload', async ({ h }) => {
		await h.mount('FileUpload', { accept: '.csv', multiple: true, upload: true }, { fns: { onfiles: FILES } });
		const input = h.stage.locator('input[type=file]');
		await input.setInputFiles([{ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('x') }]);
		expect(await h.events('files')).toHaveLength(0);
		await input.setInputFiles([{ name: 'y.csv', mimeType: 'text/csv', buffer: Buffer.from('y') }]);
		expect(await h.events('files')).toHaveLength(1);
		await expect(rows(h).filter({ hasText: 'y.csv' })).toHaveAttribute('data-status', 'done');
	});

	test('list={false} hides the list and reports a rejected file in one line', async ({ h }) => {
		await h.mount('FileUpload', { accept: '.csv', multiple: true }, { props: { list: false }, fns: { onfiles: FILES } });
		const input = h.stage.locator('input[type=file]');
		await input.setInputFiles([{ name: 'a.csv', mimeType: 'text/csv', buffer: Buffer.from('a') }]);
		await expect(h.stage.locator('ul')).toHaveCount(0);
		await expect(h.stage.getByRole('alert')).toHaveCount(0);
		expect(await h.events('files')).toHaveLength(1);
		await input.setInputFiles([{ name: 'b.png', mimeType: 'image/png', buffer: Buffer.from('b') }]);
		await expect(h.stage.getByRole('alert')).toHaveText('b.png: File type not allowed');
	});

	test('prompt replaces the visible copy as a string or a snippet; the zone stays a named button', async ({ h }) => {
		await h.mount('FileUpload', { multiple: true, prompt: true });
		await expect(h.stage.locator('.zone')).toContainText('Drop an image here');
		await expect(h.stage.locator('.zone')).not.toContainText('browse');
		await expect(h.stage.getByRole('button', { name: 'Upload files' })).toBeVisible();
		await h.mount('FileUpload', { multiple: true }, { props: { prompt: 'Paste or drop an image', label: 'Image' } });
		await expect(h.stage.getByRole('button', { name: 'Image' })).toContainText('Paste or drop an image');
		await h.mount('FileUpload', { multiple: true });
		await expect(h.stage.locator('.zone')).toContainText('Drop files here or browse');
	});
});

test.describe('NumberInput nullable', () => {
	const mount = (h: any, props: Record<string, unknown> = {}, combo: Record<string, unknown> = { label: true, value: null }) =>
		h.mount('NumberInput', combo, { props: { nullable: true, ...props } });

	test('null renders off: disabled field showing offLabel, named switch in one group', async ({ h }) => {
		await mount(h);
		const sw = h.stage.getByRole('switch', { name: 'Enable Count' });
		await expect(sw).not.toBeChecked();
		const box = h.stage.getByRole('spinbutton', { name: 'Count' });
		await expect(box).toBeDisabled();
		await expect(box).toHaveValue('Off');
		await expect(box).toHaveAttribute('aria-valuetext', 'Off');
		await expect(h.stage.getByRole('group', { name: 'Count' })).toBeVisible();
		expect(await h.audit()).toEqual([]);
	});

	test('toggling on restores defaultValue first, then the last value; off sets null; onchange fires', async ({ h }) => {
		await mount(h, { defaultValue: 7, offLabel: 'Disabled' }, { label: true, value: null });
		const sw = h.stage.getByRole('switch', { name: 'Enable Count' });
		const box = h.stage.getByRole('spinbutton', { name: 'Count' });
		await expect(box).toHaveValue('Disabled');
		await sw.check();
		await expect(box).toHaveValue('7');
		expect(await h.val('value')).toBe(7);
		await box.fill('9');
		await box.press('Enter');
		await sw.uncheck();
		expect(await h.val('value')).toBe(null);
		await sw.check();
		await expect(box).toHaveValue('9');
		expect(await h.val('value')).toBe(9);
	});

	test('falls back to min, then 0; clearing an enabled field keeps the number', async ({ h }) => {
		await mount(h, { min: 3 });
		await h.stage.getByRole('switch').check();
		expect(await h.val('value')).toBe(3);
		await mount(h);
		await h.stage.getByRole('switch').check();
		expect(await h.val('value')).toBe(0);
		const box = h.stage.getByRole('spinbutton');
		await box.fill('');
		await box.press('Enter');
		await expect(box).toHaveValue('0');
		expect(await h.val('value')).toBe(0);
		await box.press('ArrowUp');
		expect(await h.val('value')).toBe(1);
	});

	test('the switch is named from ariaLabel or a generic word, and disabled disables it', async ({ h }) => {
		await mount(h, {}, { label: false, value: null });
		await expect(h.stage.getByRole('switch', { name: 'Enable Count' })).toBeVisible();
		await mount(h, { disabled: true });
		await expect(h.stage.getByRole('switch')).toBeDisabled();
	});

	test('without a name the switch says "Enable value"', async ({ h }) => {
		await h.mount('NumberInput', { value: null }, { props: { nullable: true, ariaLabel: null } });
		await expect(h.stage.getByRole('switch', { name: 'Enable value' })).toBeVisible();
	});
});

test.describe('Slider nullable', () => {
	const mount = (h: any, props: Record<string, unknown> = {}, combo: Record<string, unknown> = { label: true, step: 1, bounds: '0-100' }) =>
		h.mount('Slider', combo, { props: { nullable: true, value: null, ...props } });

	test('null shows offLabel, an inert thumb and the labelled group', async ({ h }) => {
		await mount(h);
		const thumb = h.stage.getByRole('slider', { name: 'Level' });
		await expect(thumb).toHaveAttribute('aria-disabled', 'true');
		await expect(thumb).toHaveAttribute('aria-valuetext', 'Off');
		await expect(h.stage.getByRole('group', { name: 'Level' })).toBeVisible();
		await expect(h.stage.getByRole('switch', { name: 'Enable Level' })).not.toBeChecked();
		await expect(h.stage.locator('.val')).toHaveText('Off');
		await thumb.focus();
		await h.page.keyboard.press('ArrowRight');
		expect(await h.val('value')).toBe(null);
		const b = (await h.stage.locator('div.track').boundingBox())!;
		await h.page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
		expect(await h.val('value')).toBe(null);
		expect(await h.audit()).toEqual([]);
	});

	test('enable restores defaultValue, then the last value; keyboard works once on', async ({ h }) => {
		await mount(h, { defaultValue: 25, offLabel: 'Unlimited' });
		const sw = h.stage.getByRole('switch', { name: 'Enable Level' });
		const thumb = h.stage.getByRole('slider', { name: 'Level' });
		await expect(h.stage.locator('.val')).toHaveText('Unlimited');
		await sw.check();
		expect(await h.val('value')).toBe(25);
		await thumb.focus();
		await thumb.press('ArrowRight');
		expect(await h.val('value')).toBe(26);
		await sw.uncheck();
		expect(await h.val('value')).toBe(null);
		await sw.check();
		expect(await h.val('value')).toBe(26);
		await h.stage.locator('div.track').click({ position: { x: 10, y: 12 } });
		expect(await h.val('value')).toBeLessThan(26);
	});

	test('falls back to the track start; a bare slider names the switch from ariaLabel', async ({ h }) => {
		await mount(h, {}, { step: 1, bounds: '-50-50' });
		await expect(h.stage.getByRole('group', { name: 'Level' })).toBeVisible();
		await h.stage.getByRole('switch', { name: 'Enable Level' }).check();
		expect(await h.val('value')).toBe(-50);
		await h.mount('Slider', { step: 1, bare: true }, { props: { nullable: true, value: null } });
		await expect(h.stage.getByRole('switch', { name: 'Enable value' })).toBeVisible();
	});

	test('works with numberInput: the box is inert while off and follows once on', async ({ h }) => {
		await mount(h, { numberInput: true, defaultValue: 30 });
		const box = h.stage.getByRole('spinbutton', { name: 'Level' });
		await expect(box).toBeDisabled();
		await expect(box).toHaveAttribute('placeholder', 'Off');
		await h.stage.getByRole('switch', { name: 'Enable Level' }).check();
		await expect(box).toBeEnabled();
		await expect(box).toHaveValue('30');
		await box.fill('55');
		await box.press('Enter');
		await expect(h.stage.getByRole('slider', { name: 'Level' })).toHaveAttribute('aria-valuenow', '55');
		await h.stage.getByRole('switch', { name: 'Enable Level' }).uncheck();
		await expect(box).toBeDisabled();
	});

	test('disabled disables the switch; range sliders ignore nullable', async ({ h }) => {
		await mount(h, { disabled: true });
		await expect(h.stage.getByRole('switch')).toBeDisabled();
		await h.mount('Slider', { range: true, label: true, step: 1, bounds: '0-100' }, { props: { nullable: true } });
		await expect(h.stage.getByRole('switch')).toHaveCount(0);
		await expect(h.stage.getByRole('slider')).toHaveCount(2);
	});
});
