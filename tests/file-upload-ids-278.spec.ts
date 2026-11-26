import { test, expect } from './fixtures';

const file = (name: string) => ({ name, mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2') });
const strip = (h: any) => h.page.evaluate(() => { (window as any).__uuid = crypto.randomUUID; Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true }); });
const restore = (h: any) => h.page.evaluate(() => { Object.defineProperty(crypto, 'randomUUID', { value: (window as any).__uuid, configurable: true, writable: true }); delete (window as any).__uuid; });

test.describe('FileUpload without crypto.randomUUID (plain-HTTP origins)', () => {
	test('selecting, uploading, retrying and removing work, with distinct ids', async ({ h }) => {
		await h.mount('FileUpload', { multiple: true, upload: true, uploader: 'fail' });
		await strip(h);
		try {
			const items = h.stage.locator('ul[aria-label="Files"] li');
			await h.stage.locator('input[type=file]').setInputFiles([file('a.csv'), file('b.csv'), file('c.csv')]);
			await expect(items).toHaveCount(3);
			await expect(items.first()).toHaveAttribute('data-status', 'error');
			await expect(items.nth(2)).toHaveAttribute('data-status', 'error');
			await h.stage.getByRole('button', { name: 'Retry a.csv' }).click();
			await expect(items.first()).toHaveAttribute('data-status', 'error');
			const ids: string[] = (await h.state()).vals.files.map((f: any) => f.id);
			expect(ids).toHaveLength(3);
			expect(new Set(ids).size).toBe(3);
			expect(ids.every((i) => typeof i === 'string' && i)).toBe(true);
			await h.stage.getByRole('button', { name: 'Remove b.csv' }).click();
			await expect(items).toHaveCount(2);
		} finally { await restore(h); }
	});

	test('a successful upload completes', async ({ h }) => {
		await h.mount('FileUpload', { multiple: true, upload: true });
		await strip(h);
		try {
			await h.stage.locator('input[type=file]').setInputFiles([file('ok.csv')]);
			await expect(h.stage.locator('ul[aria-label="Files"] li').first()).toHaveAttribute('data-status', 'done');
		} finally { await restore(h); }
	});
});
