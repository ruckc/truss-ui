import { test, expect } from './fixtures';
import { wanted } from './helpers';

const setDensity = (h: any, d: string | null) => h.page.evaluate((x: string | null) => { if (x) document.documentElement.dataset.density = x; else delete document.documentElement.dataset.density; }, d);
const tok = (h: any, name: string) => h.page.evaluate((n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);
const MODES = { compact: { h: 26, row: 24, head: 24, tree: 22 }, default: { h: 32, row: 32, head: 28, tree: 28 }, comfortable: { h: 40, row: 44, head: 36, tree: 36 } } as const;

test.afterEach(async ({ h }) => { await setDensity(h, null); });

if (wanted('Skeleton') || wanted('Input') || wanted('Shell')) {
	test.describe('Density tokens', () => {
		test('default is unchanged and row tokens exist', async ({ h }) => {
			await h.mount('Input', {});
			expect(await tok(h, '--tr-row-h')).toBe('32px');
			expect(await tok(h, '--tr-row-h-head')).toBe('28px');
			expect(await tok(h, '--tr-tree-row-h')).toBe('28px');
			expect(await tok(h, '--tr-control-h')).toBe('32px');
		});

		for (const [mode, v] of Object.entries(MODES))
			test(`${mode}: controls and row tokens follow`, async ({ h }) => {
				await h.mount('Input', {});
				await setDensity(h, mode);
				expect(await tok(h, '--tr-control-h')).toBe(`${v.h}px`);
				expect(await tok(h, '--tr-row-h')).toBe(`${v.row}px`);
				expect(await tok(h, '--tr-row-h-head')).toBe(`${v.head}px`);
				expect(await tok(h, '--tr-tree-row-h')).toBe(`${v.tree}px`);
				const box = (await h.stage.locator('input').first().boundingBox())!;
				expect(Math.round(box.height)).toBe(v.h - 2); // the field box is control-h including its 1px borders
				expect(await h.audit()).toEqual([]);
			});

		test('subtree density applies only inside the element, and nests', async ({ h }) => {
			await h.mount('Input', {});
			const r = await h.page.evaluate(() => {
				const stage = document.getElementById('stage')!;
				const wrap = document.createElement('div');
				wrap.dataset.density = 'compact';
				wrap.innerHTML = '<div id="in"></div><div data-density="default" id="nest"></div>';
				stage.appendChild(wrap);
				const g = (e: Element) => getComputedStyle(e).getPropertyValue('--tr-row-h').trim();
				const out = [g(document.documentElement), g(wrap.querySelector('#in')!), g(wrap.querySelector('#nest')!)];
				wrap.remove();
				return out;
			});
			expect(r).toEqual(['32px', '24px', '32px']);
		});

		test('InputGroup size still wins over root density', async ({ h }) => {
			await h.mount('InputGroup', { kind: 'input-button', size: 'lg' });
			await setDensity(h, 'compact');
			const box = (await h.stage.locator('input').first().boundingBox())!;
			expect(Math.round(box.height)).toBe(38); // lg = 40px field minus borders
		});

		test('Shell density prop sets and restores data-density on html', async ({ h }) => {
			await h.mount('Shell', { density: 'compact' });
			expect(await h.page.evaluate(() => document.documentElement.dataset.density)).toBe('compact');
			await h.clear();
			expect(await h.page.evaluate(() => document.documentElement.dataset.density)).toBeUndefined();
		});
	});

	test.describe('Skeleton presets', () => {
		test('wrapper is a busy status with a visually hidden label', async ({ h }) => {
			await h.mount('Skeleton', { variant: 'table', label: 'Loading orders' });
			const root = h.stage.locator('.sk-root');
			await expect(root).toHaveAttribute('role', 'status');
			await expect(root).toHaveAttribute('aria-busy', 'true');
			await expect(root.getByText('Loading orders')).toHaveCount(1);
			await expect(h.stage.locator('.sk-wrap')).toHaveAttribute('aria-hidden', 'true');
			expect((await root.getByText('Loading orders').boundingBox())!.width).toBeLessThanOrEqual(1);
			expect(await h.audit()).toEqual([]);
		});

		for (const [mode, v] of Object.entries(MODES)) {
			test(`table rows/cols and heights from tokens (${mode})`, async ({ h }) => {
				await h.mount('Skeleton', { variant: 'table', rows: 3 });
				await setDensity(h, mode);
				const rows = h.stage.locator('.row');
				await expect(rows).toHaveCount(4); // header + 3
				expect(Math.round((await rows.first().boundingBox())!.height)).toBe(v.head);
				expect(Math.round((await rows.nth(1).boundingBox())!.height)).toBe(v.row);
				await expect(rows.first().locator('.sk')).toHaveCount(4);
			});
			test(`tree rows follow --tr-tree-row-h (${mode})`, async ({ h }) => {
				await h.mount('Skeleton', { variant: 'tree' });
				await setDensity(h, mode);
				const rows = h.stage.locator('.trow');
				await expect(rows).toHaveCount(6);
				expect(Math.round((await rows.first().boundingBox())!.height)).toBe(v.tree);
			});
		}

		test('table cols prop and tree indent of 18px per depth', async ({ h }) => {
			await h.mount('Skeleton', { variant: 'table', rows: 2, cols: 6 });
			await expect(h.stage.locator('.row').nth(1).locator('.sk')).toHaveCount(6);
			await h.mount('Skeleton', { variant: 'tree', rows: 4 });
			const pads = await h.stage.locator('.trow').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).paddingLeft)));
			expect(pads).toEqual([0, 18, 36, 36]);
		});

		test('card and header presets render bars', async ({ h }) => {
			await h.mount('Skeleton', { variant: 'card', rows: 2 });
			await expect(h.stage.locator('.sk[data-variant="rect"]')).toHaveCount(1);
			await expect(h.stage.locator('.sk[data-variant="text"]')).toHaveCount(2);
			await h.mount('Skeleton', { variant: 'header' });
			const a = (await h.stage.locator('.sk[data-variant="action"]').first().boundingBox())!;
			expect(Math.round(a.height)).toBe(32);
			await setDensity(h, 'compact');
			expect(Math.round((await h.stage.locator('.sk[data-variant="action"]').first().boundingBox())!.height)).toBe(26);
		});

		test('the shimmer sweep becomes an opacity pulse under reduced motion', async ({ h }) => {
			await h.page.emulateMedia({ reducedMotion: 'reduce' });
			await h.mount('Skeleton', { variant: 'table' });
			expect(await h.stage.locator('.sk').first().evaluate((e) => getComputedStyle(e).animationName)).toMatch(/sk-pulse$/);
			await h.page.emulateMedia({ reducedMotion: 'no-preference' });
		});
	});
}
