import { test, expect, expectNoAxeViolations } from './fixtures';

/** #435: FileUpload `variant="button"`, a compact Button for tight panels that keeps the zone's drop, paste, validation and upload behaviour. */

const BTN = '#stage .bz button';
const rows = (h: any) => h.stage.locator('ul[aria-label="Files"] li');
const file = (name: string, size = 10, type = 'text/csv') => ({ name, mimeType: type, buffer: Buffer.alloc(size, 'a') });
const FILES = `(ev) => (files) => ev('files', files.map((f) => f.name))`;
/** An uploader that reports 40% and then waits until it is aborted (cancel), or fails on the first try and succeeds on the second (retry). */
const STUCK = `() => (_f, progress, signal) => { progress(40); return new Promise((_, rej) => signal.addEventListener('abort', () => rej(new Error('aborted')))); }`;
const FLAKY = `(ev) => { let n = 0; return async (f, progress) => { progress(50); await new Promise((r) => setTimeout(r, 5)); if (++n === 1) throw new Error('Server said no'); ev('uploaded', f.name); }; }`;

/**
 * Dispatch a drag event on a selector (it bubbles, like a real drag over the button's label). It carries files (`a.csv` unless named;
 * a drop with no names is an empty drop), or with `mime: 'text'` dragged text and no files.
 */
const drag = (h: any, sel: string, type: 'dragenter' | 'dragover' | 'dragleave' | 'drop', names: string[] = type === 'drop' ? [] : ['a.csv'], mime = 'text/csv') =>
	h.page.evaluate(([s, t, n, m]: [string, string, string[], string]) => {
		const dt = new DataTransfer();
		if (m === 'text') dt.setData('text/plain', 'some dragged text');
		else for (const name of n) dt.items.add(new File(['abc'], name, { type: m }));
		const e = new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true });
		document.querySelector(s)!.dispatchEvent(e);
		return e.defaultPrevented;
	}, [sel, type, names, mime] as [string, string, string[], string]);
/** Dispatch a paste carrying files on a selector (`document` = the page body). */
const paste = (h: any, sel: string, names: string[]) =>
	h.page.evaluate(([s, n]: [string, string[]]) => {
		const dt = new DataTransfer();
		for (const name of n) dt.items.add(new File(['abc'], name, { type: 'text/csv' }));
		const e = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
		(s === 'document' ? document.body : document.querySelector(s)!).dispatchEvent(e);
		return e.defaultPrevented;
	}, [sel, names] as [string, string[]]);

test.describe('FileUpload variant="button" (#435)', () => {
	test('renders one Button with the upload icon and the label or prompt as its text; a click opens the picker', async ({ h }) => {
		await h.mount('FileUploadButton', { multiple: true });
		const btn = h.stage.getByRole('button', { name: 'Upload files' });
		await expect(h.stage.getByRole('button')).toHaveCount(1);
		await expect(btn).toHaveText('Upload files');
		await expect(btn.locator('svg')).toHaveCount(1);
		await expect(h.stage.locator('.zone')).toHaveCount(0);
		const chooser = h.page.waitForEvent('filechooser');
		await btn.click();
		const fc = await chooser;
		expect(fc.isMultiple()).toBe(true);
		await fc.setFiles([file('a.csv')]);
		await expect(rows(h)).toHaveCount(1);
		// keyboard too (it is a real <button>)
		const again = h.page.waitForEvent('filechooser');
		await btn.press('Enter');
		await (await again).setFiles([]);

		await h.mount('FileUploadButton', { multiple: false }, { props: { label: 'Add attachment' } });
		await expect(h.stage.getByRole('button', { name: 'Add attachment' })).toHaveText('Add attachment');
		const one = h.page.waitForEvent('filechooser');
		await h.stage.getByRole('button').click();
		expect((await one).isMultiple()).toBe(false);
		await h.mount('FileUploadButton', { prompt: true }, { props: { label: 'ignored when there is a prompt' } });
		await expect(h.stage.getByRole('button', { name: 'Drop an image here' })).toBeVisible();
	});

	test('a disabled button does not open the picker or take drops', async ({ h }) => {
		await h.mount('FileUploadButton', { multiple: true, disabled: true });
		const btn = h.stage.getByRole('button', { name: 'Upload files' });
		await expect(btn).toBeDisabled();
		await expect(h.stage.locator('input[type=file]')).toBeDisabled();
		await drag(h, BTN, 'dragenter', ['a.csv']);
		await expect(h.stage.locator('.bz')).toHaveAttribute('data-over', 'false'); // no drop affordance on a disabled control
		await drag(h, BTN, 'drop', ['a.csv']);
		await expect(h.stage.locator('ul')).toHaveCount(0);
	});

	test('it stays a drop target: drag-over draws a dashed ring, valid and invalid files are validated like the zone', async ({ h }) => {
		await h.mount('FileUploadButton', { multiple: true, accept: '.csv', maxSize: 1000, maxFiles: 2 }, { fns: { onfiles: FILES } });
		const bz = h.stage.locator('.bz');
		const before = await bz.evaluate((el) => getComputedStyle(el).outlineStyle);
		expect(before).toBe('none');
		expect(await drag(h, BTN, 'dragenter', ['a.csv'])).toBe(true);
		await drag(h, BTN, 'dragenter', ['a.csv']); // into the label inside the button
		await expect(bz).toHaveAttribute('data-over', 'true');
		// not colour alone: a dashed outline appears around the button
		expect(await bz.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe('dashed');
		expect(await drag(h, BTN, 'dragover')).toBe(true);
		await drag(h, BTN, 'dragleave');
		await expect(bz).toHaveAttribute('data-over', 'true'); // still over a child
		await drag(h, BTN, 'dragleave');
		await expect(bz).toHaveAttribute('data-over', 'false');

		await drag(h, BTN, 'dragenter', ['a.csv']);
		expect(await drag(h, BTN, 'drop', ['a.csv'])).toBe(true);
		await expect(bz).toHaveAttribute('data-over', 'false');
		await expect(rows(h)).toHaveCount(1);
		await expect(rows(h).first()).toHaveAttribute('data-status', 'ready');
		await drag(h, BTN, 'drop', ['b.png'], 'image/png');
		await expect(rows(h).nth(1)).toHaveAttribute('data-status', 'error');
		await expect(rows(h).nth(1)).toContainText('File type not allowed');
		await h.stage.locator('input[type=file]').setInputFiles([file('big.csv', 5000)]);
		await expect(rows(h).nth(2)).toContainText('Larger than 1000 B');
		await drag(h, BTN, 'drop', ['c.csv', 'd.csv']);
		await expect(rows(h).nth(3)).toHaveAttribute('data-status', 'ready');
		await expect(rows(h).nth(4)).toContainText('Limit of 2 files');
		await drag(h, BTN, 'drop'); // an empty drop adds nothing
		await expect(rows(h)).toHaveCount(5);
		expect((await h.events('files')).map((e: any) => e.args[0])).toEqual([['a.csv'], ['c.csv']]);
	});

	test('paste works as with the zone: on the focused button for paste="zone", page-wide for "document"', async ({ h }) => {
		await h.mount('FileUploadButton', { multiple: true }, { props: { paste: 'zone' } });
		expect(await paste(h, BTN, ['a.csv'])).toBe(true);
		await expect(rows(h)).toHaveCount(1);
		expect(await paste(h, 'document', ['b.csv'])).toBe(false);
		await expect(rows(h)).toHaveCount(1);

		await h.mount('FileUploadButton', { multiple: true });
		await paste(h, BTN, ['a.csv']);
		await expect(h.stage.locator('ul')).toHaveCount(0); // off by default
		await h.mount('FileUploadButton', { multiple: true }, { props: { paste: 'document' } });
		await paste(h, 'document', ['c.csv']);
		await expect(rows(h)).toContainText('c.csv');
		await h.mount('FileUploadButton', { multiple: true, disabled: true }, { props: { paste: 'zone' } });
		await paste(h, BTN, ['d.csv']);
		await expect(h.stage.locator('ul')).toHaveCount(0);
	});

	test('a real paste (Control+V on the focused button) adds the clipboard image', async ({ h }) => {
		const context = h.page.context();
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		try {
			await h.mount('FileUploadButton', { multiple: true, accept: 'image/*' }, { props: { paste: 'zone' }, fns: { onfiles: FILES } });
			await h.page.evaluate(async () => {
				const c = document.createElement('canvas');
				c.width = c.height = 4;
				c.getContext('2d')!.fillRect(0, 0, 4, 4);
				const png: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
				await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
			});
			const btn = h.stage.getByRole('button', { name: 'Upload files' });
			await btn.focus();
			await h.page.keyboard.press('Control+V');
			await expect(rows(h)).toHaveCount(1);
			await expect(rows(h).first()).toHaveAttribute('data-status', 'ready');
			expect((await h.events('files')).map((e: any) => e.args[0])).toEqual([['image.png']]);
			// with paste off, the same key press adds nothing
			await h.mount('FileUploadButton', { multiple: true, accept: 'image/*' });
			await h.stage.getByRole('button', { name: 'Upload files' }).focus();
			await h.page.keyboard.press('Control+V');
			await h.settle(200);
			await expect(h.stage.locator('ul')).toHaveCount(0);
		} finally {
			await context.clearPermissions();
		}
	});

	test('only a drag that carries files lights up the button or the zone and can drop (dragged text does not)', async ({ h }) => {
		for (const [name, sel, target] of [['FileUploadButton', BTN, '.bz'], ['FileUpload', '#stage .zone', '.zone']] as const) {
			await h.mount(name, { multiple: true });
			const t = h.stage.locator(target);
			expect(await drag(h, sel, 'dragenter', [], 'text')).toBe(false);
			expect(await drag(h, sel, 'dragover', [], 'text')).toBe(false); // not droppable: the browser keeps its own handling
			await expect(t).toHaveAttribute('data-over', 'false');
			await drag(h, sel, 'dragleave', [], 'text');
			// the depth count is not thrown off by the text drag: one file drag in, one out
			await drag(h, sel, 'dragenter');
			await expect(t).toHaveAttribute('data-over', 'true');
			await drag(h, sel, 'dragleave', [], 'text');
			await expect(t).toHaveAttribute('data-over', 'true');
			await drag(h, sel, 'dragleave');
			await expect(t).toHaveAttribute('data-over', 'false');
		}
	});

	test('running uploads show as compact rows: name, a progress bar with a value, and icon-only cancel', async ({ h }) => {
		await h.mount('FileUploadButton', { multiple: true }, { fns: { upload: STUCK } });
		await h.stage.locator('input[type=file]').setInputFiles([file('photo-of-a-long-street-name.jpg', 10, 'image/jpeg'), file('plan.pdf', 10, 'application/pdf')]);
		await expect(rows(h)).toHaveCount(2);
		const row = rows(h).first();
		await expect(row).toHaveAttribute('data-status', 'uploading');
		await expect(row).toContainText('photo-of-a-long-street-name.jpg');
		const bar = row.getByRole('progressbar');
		await expect(bar).toHaveAttribute('aria-valuenow', '40');
		// one line: the bar sits beside the name, not under it, and the size is left out
		const [n, b] = [await row.locator('.name').boundingBox(), await bar.boundingBox()];
		expect(Math.abs(n!.y + n!.height / 2 - (b!.y + b!.height / 2))).toBeLessThan(6);
		expect(b!.height).toBeLessThanOrEqual(4);
		await expect(row.locator('.size')).toBeHidden();
		expect((await row.boundingBox())!.height).toBeLessThan(40);
		// cancel is icon-only, named, and has a tooltip
		const cancel = row.getByRole('button', { name: 'Cancel photo-of-a-long-street-name.jpg' });
		await expect(cancel).toHaveText('');
		await cancel.hover();
		await expect(h.page.getByRole('tooltip')).toHaveText('Cancel photo-of-a-long-street-name.jpg');
		await cancel.click();
		await expect(rows(h)).toHaveCount(1);
		await expect(rows(h)).toContainText('plan.pdf');
		expect(h.errors).toEqual([]);
	});

	test('a failed upload stays visible with its error and an icon-only retry', async ({ h }) => {
		await h.mount('FileUploadButton', { multiple: true }, { fns: { upload: FLAKY } });
		await h.stage.locator('input[type=file]').setInputFiles([file('a.csv')]);
		const row = rows(h).first();
		await expect(row).toHaveAttribute('data-status', 'error');
		await expect(row.locator('.err')).toBeVisible();
		await expect(row.locator('.err')).toHaveText('Server said no');
		const retry = row.getByRole('button', { name: 'Retry a.csv' });
		await expect(retry).toHaveText('');
		await retry.hover();
		await expect(h.page.getByRole('tooltip')).toHaveText('Retry a.csv');
		await retry.click();
		await expect(row).toHaveAttribute('data-status', 'done');
		expect((await h.events('uploaded')).map((e: any) => e.args[0])).toEqual(['a.csv']);
		// done: removable, with the trash icon button
		await row.getByRole('button', { name: 'Remove a.csv' }).click();
		await expect(rows(h)).toHaveCount(0);
	});

	test('replace mode and the harness uploader work the same (multiple={false})', async ({ h }) => {
		await h.mount('FileUploadButton', { multiple: false, upload: true });
		await drag(h, BTN, 'drop', ['one.csv', 'two.csv']);
		await expect(rows(h)).toHaveCount(1);
		await expect(rows(h)).toHaveAttribute('data-status', 'done');
		await drag(h, BTN, 'drop', ['three.csv']);
		await expect(rows(h)).toHaveCount(1);
		await expect(rows(h)).toContainText('three.csv');
	});

	test('list={false} keeps the one-line, announced error', async ({ h }) => {
		await h.mount('FileUploadButton', { accept: '.csv', multiple: true, list: false }, { fns: { onfiles: FILES } });
		await drag(h, BTN, 'drop', ['a.csv']);
		await expect(h.stage.locator('ul')).toHaveCount(0);
		await expect(h.stage.getByRole('alert')).toHaveCount(0);
		await drag(h, BTN, 'drop', ['b.png'], 'image/png');
		await expect(h.stage.getByRole('alert')).toHaveText('b.png: File type not allowed');
		expect(await h.events('files')).toHaveLength(1);
	});

	test('the hint is the tooltip and the accessible description, not visible text', async ({ h }) => {
		await h.mount('FileUploadButton', { hint: true, multiple: true });
		const btn = h.stage.getByRole('button', { name: 'Upload files' });
		await expect(btn).toHaveAccessibleDescription('Drop CSVs');
		// visually hidden text only (a 1px clip box), outside the button so it is not part of the name
		const hidden = h.stage.getByText('Drop CSVs');
		await expect(hidden).toHaveClass(/tr-visually-hidden/);
		expect((await hidden.boundingBox())!.width).toBeLessThanOrEqual(1);
		expect(await hidden.evaluate((el) => !!el.closest('button'))).toBe(false);
		await expect(h.stage.locator('.hint')).toHaveCount(0);
		await btn.hover();
		const tip = h.page.getByRole('tooltip');
		await expect(tip).toHaveText('Drop CSVs');
		await expect(btn).toHaveAccessibleDescription('Drop CSVs'); // not read twice while the tip is open
		await h.page.mouse.move(1, 1);
		await expect(tip).toHaveCount(0);
		await btn.focus();
		await expect(tip).toHaveText('Drop CSVs');
		await btn.press('Escape');
		await expect(tip).toHaveCount(0);

		// without a hint, the accepted types and size limit are the hint, as on the zone
		await h.mount('FileUploadButton', { accept: '.csv', maxSize: 1000, multiple: true });
		await expect(h.stage.getByRole('button', { name: 'Upload files' })).toHaveAccessibleDescription('Accepted: .csv · Max 1000 B');
		// and with nothing to say there is no description and no tooltip
		await h.mount('FileUploadButton', { multiple: true });
		const bare = h.stage.getByRole('button', { name: 'Upload files' });
		await expect(bare).not.toHaveAttribute('aria-describedby');
		await bare.hover();
		await h.settle(500);
		await expect(h.page.getByRole('tooltip')).toHaveCount(0);
	});

	test('a cut-off label leads the tooltip, before the hint, only while it is cut off', async ({ h }) => {
		const long = 'Add photos, scans and PDF documents to this feature';
		await h.mount('FileUploadButton', { hint: true, multiple: true }, { width: 160, props: { label: long } });
		const btn = h.stage.getByRole('button', { name: long });
		await btn.hover();
		await expect(h.page.getByRole('tooltip')).toHaveText(`${long} — Drop CSVs`);
		await expect(btn).toHaveAccessibleDescription('Drop CSVs'); // the name and description are unchanged
		await h.page.mouse.move(1, 1);
		await expect(h.page.getByRole('tooltip')).toHaveCount(0);
		// wide enough: the hint alone (measured each time the tip opens)
		await h.stage.evaluate((el: HTMLElement) => (el.style.width = '700px'));
		await btn.focus();
		await expect(h.page.getByRole('tooltip')).toHaveText('Drop CSVs');
	});

	for (const dir of ['ltr', 'rtl'] as const)
		test(`a long unbroken error wraps inside a 200px container (${dir}), in the button and the zone, with and without the list`, async ({ h }) => {
			const URL_ERR = `() => async () => { throw new Error('https://uploads.example.com/' + 'segment'.repeat(30) + '/rejected') }`;
			for (const name of ['FileUploadButton', 'FileUpload'])
				for (const list of [true, false]) {
					await h.mount(name, { multiple: true, list }, { width: 200, fns: { upload: URL_ERR } });
					await h.stage.evaluate((el: HTMLElement, d: string) => (el.dir = d), dir);
					await h.stage.locator('input[type=file]').setInputFiles([file('a.csv')]);
					const err = h.stage.locator('.fu .err');
					await expect(err).toContainText('rejected');
					const box = await h.stage.evaluate((el: HTMLElement) => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return { left: r.left + parseFloat(cs.paddingLeft), right: r.right - parseFloat(cs.paddingRight) }; });
					for (const el of await h.stage.locator('.fu, .fu li, .fu .err, .fu button').all()) {
						const b = (await el.boundingBox())!;
						expect(b.x, `${name} list=${list} ${dir}`).toBeGreaterThanOrEqual(box.left - 0.5);
						expect(b.x + b.width, `${name} list=${list} ${dir}`).toBeLessThanOrEqual(box.right + 0.5);
					}
					expect(await err.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
				}
		});

	test('size and buttonVariant reach the Button (md and outlined by default)', async ({ h }) => {
		await h.mount('FileUploadButton', {});
		const btn = h.stage.getByRole('button');
		await expect(btn).toHaveAttribute('data-size', 'md');
		await expect(btn).toHaveAttribute('data-variant', 'outlined');
		const md = (await btn.boundingBox())!.height;
		for (const v of ['filled', 'tonal', 'outlined', 'minimal']) {
			await h.mount('FileUploadButton', { size: 'sm', buttonVariant: v });
			await expect(h.stage.getByRole('button')).toHaveAttribute('data-variant', v);
			await expect(h.stage.getByRole('button')).toHaveAttribute('data-size', 'sm');
		}
		expect((await h.stage.getByRole('button').boundingBox())!.height).toBeLessThan(md);
		// the zone ignores both
		await h.mount('FileUpload', {}, { props: { size: 'sm', buttonVariant: 'tonal' } });
		await expect(h.stage.locator('.zone')).toBeVisible();
		await expect(h.stage.locator('[data-variant]')).toHaveCount(0);
	});

	for (const theme of ['light', 'dark'] as const)
		test(`axe: no violations in ${theme}, with rows, an error and the hint, in a 340px panel`, async ({ h }) => {
			await h.mount('FileUploadButton', { size: 'sm', buttonVariant: 'tonal', hint: true, multiple: true, accept: '.csv' }, { width: 340, fns: { upload: STUCK } });
			await h.theme(theme);
			await h.stage.locator('input[type=file]').setInputFiles([file('a-rather-long-file-name-for-a-narrow-panel.csv'), file('b.png', 10, 'image/png')]);
			await expect(rows(h).first()).toHaveAttribute('data-status', 'uploading');
			await expect(rows(h).nth(1)).toHaveAttribute('data-status', 'error');
			// everything fits the panel: nothing overflows sideways
			const stage = (await h.stage.boundingBox())!;
			for (const el of await h.stage.locator('.fu, .fu li, .fu button').all()) {
				const b = (await el.boundingBox())!;
				expect(b.x + b.width).toBeLessThanOrEqual(stage.x + stage.width + 0.5);
			}
			expect(await h.audit()).toEqual([]);
			await expectNoAxeViolations(h);
			await drag(h, BTN, 'dragenter', ['x.csv']);
			await expectNoAxeViolations(h);
		});

	test('the zone is unchanged: still the dashed role=button zone with a visible hint', async ({ h }) => {
		await h.mount('FileUpload', { hint: true, multiple: true });
		await expect(h.stage.locator('.zone[role=button]')).toBeVisible();
		await expect(h.stage.locator('.bz')).toHaveCount(0);
		await expect(h.stage.getByText('Drop CSVs')).toBeVisible();
		await expect(h.stage.locator('.zone')).toContainText('Drop files here or browse');
		// a disabled zone no longer lights up under a drag (it never took the drop)
		await h.mount('FileUpload', { multiple: true, disabled: true });
		await drag(h, '#stage .zone', 'dragenter', ['a.csv']);
		await expect(h.stage.locator('.zone')).toHaveAttribute('data-over', 'false');
	});
});
