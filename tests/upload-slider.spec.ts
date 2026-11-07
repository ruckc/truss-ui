import { test, expect } from './fixtures';

const file = (name: string, size = 10, type = 'text/csv') => ({ name, mimeType: type, buffer: Buffer.alloc(size, 'a') });
const rows = (h: any) => h.stage.locator('ul[aria-label="Files"] li');

test.describe('FileUpload replace mode and handled failures', () => {
	test('maxFiles=1 replaces the current file and aborts its in-flight upload', async ({ h }) => {
		await h.mount('FileUpload', { multiple: true, maxFiles: 1, upload: true, uploader: 'hang' });
		const input = h.stage.locator('input[type=file]');
		await expect(input).not.toHaveAttribute('multiple', '');
		await input.setInputFiles([file('first.csv')]);
		await expect(rows(h)).toHaveAttribute('data-status', 'uploading');
		await input.setInputFiles([file('second.csv')]);
		await expect(rows(h)).toHaveCount(1);
		await expect(rows(h)).toContainText('second.csv');
		await expect(rows(h)).toHaveAttribute('data-status', 'uploading');
		expect(h.errors).toEqual([]);
	});

	test('multiple=false replaces a finished file too, and keeps only the first of several', async ({ h }) => {
		await h.mount('FileUpload', { multiple: false, upload: true });
		const input = h.stage.locator('input[type=file]');
		await input.setInputFiles([file('a.csv')]);
		await expect(rows(h)).toHaveAttribute('data-status', 'done');
		await h.page.evaluate(() => { // a drop can carry several files even when the input cannot
			const dt = new DataTransfer();
			for (const n of ['b.csv', 'c.csv']) dt.items.add(new File(['abc'], n, { type: 'text/csv' }));
			document.querySelector('#stage .zone')!.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
		});
		await expect(rows(h)).toHaveCount(1);
		await expect(rows(h)).toContainText('b.csv');
		await expect(rows(h)).toHaveAttribute('data-status', 'done');
	});

	test('multiple files still accumulate when neither single mode applies', async ({ h }) => {
		await h.mount('FileUpload', { multiple: true, maxFiles: 3 });
		await h.stage.locator('input[type=file]').setInputFiles([file('a.csv')]);
		await h.stage.locator('input[type=file]').setInputFiles([file('b.csv')]);
		await expect(rows(h)).toHaveCount(2);
	});

	test('resolving with { error } marks the file failed without throwing, and can be retried', async ({ h }) => {
		await h.mount('FileUpload', { multiple: true, upload: true, uploader: 'soft' });
		await h.stage.locator('input[type=file]').setInputFiles([file('bad.csv')]);
		await expect(rows(h)).toHaveAttribute('data-status', 'error');
		await expect(rows(h)).toContainText('Not a valid CSV');
		await h.stage.getByRole('button', { name: 'Retry bad.csv' }).click();
		await expect(rows(h)).toHaveAttribute('data-status', 'error');
		expect(h.errors).toEqual([]);
	});

	test('an empty error message falls back to a generic one', async ({ h }) => {
		await h.mount('FileUpload', { multiple: true, upload: true, uploader: 'softEmpty' });
		await h.stage.locator('input[type=file]').setInputFiles([file('x.csv')]);
		await expect(rows(h)).toContainText('Upload failed');
	});
});

test.describe('Slider number input', () => {
	const mount = (h: any, props: Record<string, unknown> = {}) =>
		h.mount('Slider', { label: true, step: 1, bounds: '0-100' }, { props: { numberInput: true, ...props } });

	test('one label names the slider and the box, and they stay in sync', async ({ h }) => {
		await mount(h);
		await expect(h.stage.locator('.tr-label')).toHaveCount(1);
		const box = h.stage.getByRole('spinbutton', { name: 'Level' });
		const thumb = h.stage.getByRole('slider', { name: 'Level' });
		await expect(box).toHaveValue('40');
		await box.fill('70');
		await box.press('Enter');
		await expect(thumb).toHaveAttribute('aria-valuenow', '70');
		expect(await h.val('value')).toBe(70);
		await thumb.focus();
		await thumb.press('ArrowRight');
		await expect(box).toHaveValue('71');
		await thumb.press('End');
		await expect(box).toHaveValue('100');
	});

	test('the box clamps to inputMin / inputMax, defaulting to the track bounds', async ({ h }) => {
		await mount(h);
		const box = h.stage.getByRole('spinbutton', { name: 'Level' });
		await box.fill('250');
		await box.press('Enter');
		await expect(box).toHaveValue('100');
		await box.fill('-5');
		await box.press('Enter');
		await expect(box).toHaveValue('0');
	});

	test('inputMax lets the box exceed the track: the thumb stays at the end, the value keeps the number', async ({ h }) => {
		await mount(h, { inputMin: -10, inputMax: 200 });
		const box = h.stage.getByRole('spinbutton', { name: 'Level' });
		const thumb = h.stage.getByRole('slider', { name: 'Level' });
		await box.fill('150');
		await box.press('Enter');
		expect(await h.val('value')).toBe(150);
		await expect(box).toHaveValue('150');
		await expect(thumb).toHaveAttribute('aria-valuenow', '100');
		await thumb.focus();
		await thumb.press('ArrowLeft'); // steps from the track end, not from 150
		expect(await h.val('value')).toBe(99);
		await box.fill('-8');
		await box.press('Enter');
		await expect(thumb).toHaveAttribute('aria-valuenow', '0');
		expect(await h.val('value')).toBe(-8);
	});

	test('clearing the box leaves the bound value alone; disabled disables both', async ({ h }) => {
		await mount(h);
		const box = h.stage.getByRole('spinbutton', { name: 'Level' });
		await box.fill('');
		await box.press('Enter');
		expect(await h.val('value')).toBe(40);
		await mount(h, { disabled: true });
		await expect(h.stage.getByRole('spinbutton', { name: 'Level' })).toBeDisabled();
	});

	test('without a visible label the box uses ariaLabel; range sliders ignore numberInput', async ({ h }) => {
		await h.mount('Slider', { step: 1, bounds: '0-100' }, { props: { numberInput: true } });
		await expect(h.stage.getByRole('spinbutton', { name: 'Level' })).toBeVisible();
		await h.mount('Slider', { range: true, label: true, step: 1, bounds: '0-100' }, { props: { numberInput: true } });
		await expect(h.stage.getByRole('spinbutton')).toHaveCount(0);
		await expect(h.stage.getByRole('slider')).toHaveCount(2);
	});

	test('pointer still drives the thumb and the box follows', async ({ h }) => {
		await mount(h);
		const track = h.stage.locator('.track');
		const b = (await track.boundingBox())!;
		await h.page.mouse.click(b.x + b.width * 0.25, b.y + b.height / 2);
		await expect(h.stage.getByRole('spinbutton', { name: 'Level' })).toHaveValue(/^2[4-6]$/);
	});
});
