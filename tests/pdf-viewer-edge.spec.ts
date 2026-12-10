import { test, expect, type Harness } from './fixtures';
import type { Locator } from '@playwright/test';

/** #345 (phase 1): @ruckc/truss-pdf edge cases — late and replaced documents, slow and failing renders, quick page turns, cancelled drawing. */

const V = '[data-testid="pdf"]';
type Box = { x: number; y: number; width: number; height: number };
async function ready(h: Harness, n = 1) {
	await expect(h.page.locator(`${V} .page[data-page="${n}"] .textLayer span`).first()).toBeAttached({ timeout: 15_000 });
	await expect(h.page.locator(`${V} .page[data-page="${n}"] .canvas canvas`)).toBeAttached({ timeout: 15_000 });
}
const goTo = (h: Harness, t: unknown) => h.page.evaluate((x) => (window as any).__h.call('goTo', x), t);
const span = (h: Harness, text: string) => h.page.locator(`${V} .textLayer span`, { hasText: text }).first();
const center = async (l: Locator) => { const b = (await l.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const inside = (b: Box, p: { x: number; y: number }) => p.x >= b.x - 1 && p.x <= b.x + b.width + 1 && p.y >= b.y - 1 && p.y <= b.y + b.height + 1;
const spinner = (h: Harness) => h.page.getByRole('progressbar', { name: 'Rendering page' });

/** Runs `body` with pdf.js wrapped by the harness's slowPdfJs (late documents, late or failing renders). */
async function withSlowPdfJs(h: Harness, o: Record<string, unknown>, body: () => Promise<void>, loadMs = 80) {
	await h.page.evaluate(async ([o, loadMs]) => {
		const L = (window as any).__h.lib;
		const real = await L.pdfJs.loadPdfJs();
		L.pdfJs.configurePdf({ loader: async () => { await new Promise((r) => setTimeout(r, loadMs as number)); return L.pdfFixtures.slowPdfJs(real, o); } });
	}, [o, loadMs] as const);
	try {
		await body();
	} finally {
		await h.page.evaluate(() => (window as any).__h.lib.pdfJs.configurePdf({ loader: undefined }));
	}
}
const setSrc = (h: Harness, which: 'sample' | 'one') => h.page.evaluate((w) => {
	const f = (window as any).__h.lib.pdfFixtures;
	(window as any).__h.set('src', w === 'sample' ? f.samplePdf() : f.onePagePdf());
}, which);

test('a src replaced while pdf.js or the document is still loading: only the last one shows', async ({ h }) => {
	// pdf.js takes 1.2 s to load and each document 1 s to open (the mount itself waits 0.8 s)
	await withSlowPdfJs(h, { open: 1000 }, async () => {
		await h.mount('PdfViewer', { doc: 'sample' }, { bind: ['src'] });
		await setSrc(h, 'one'); // pdf.js itself is still loading
		await h.page.waitForTimeout(700);
		await setSrc(h, 'sample'); // the document is opening
		await h.page.waitForTimeout(150);
		await setSrc(h, 'one');
		await ready(h);
		await expect(h.page.locator(`${V} .total`)).toHaveText('of 1');
		await expect(span(h, 'The only page.')).toBeAttached();
		expect(await h.val('page')).toBe(1);
	}, 1200);
});

test('a slow render shows a spinner and blanks a different page; a failed render says so', async ({ h }) => {
	await withSlowPdfJs(h, { render: 2000 }, async () => {
		await h.mount('PdfViewer', { doc: 'sample' });
		await expect(spinner(h)).toBeVisible({ timeout: 10_000 });
		await ready(h);
		await expect(spinner(h)).toHaveCount(0);
		// the same page at another size keeps its old image while the new one renders
		await h.page.getByRole('radio', { name: 'Fit width' }).click();
		await expect(spinner(h)).toBeVisible();
		await expect(h.page.locator(`${V} .canvas canvas`)).toHaveCount(1);
		await expect(spinner(h)).toHaveCount(0, { timeout: 10_000 });
		// another page that was not rendered ahead blanks while it renders
		await h.page.getByRole('radio', { name: 'Fit page' }).click();
		await h.page.locator(`${V} .stage`).focus();
		await h.page.keyboard.press('End');
		await expect(spinner(h)).toBeVisible();
		await expect(h.page.locator(`${V} .canvas canvas`)).toHaveCount(0);
		await ready(h, 4);
	});
	await withSlowPdfJs(h, { render: 1500, failRender: true }, async () => {
		await h.mount('PdfViewer', { doc: 'sample' });
		await expect(h.page.locator(`${V} .page`)).toBeAttached({ timeout: 10_000 });
		// a page turn while a render is failing: only the page on screen reports (one alert in the viewer; the page-wide query also
		// met the empty `.monaco-alert` live regions Monaco leaves in <body> once any editor test has run on the worker's page)
		await h.page.locator(`${V} .stage`).focus();
		await h.page.keyboard.press('PageDown');
		await expect(h.page.locator(V).getByRole('alert')).toHaveText('Could not render this page: render broke', { timeout: 10_000 });
		await h.page.keyboard.press('PageDown');
		await expect(h.page.locator(V).getByRole('alert')).toHaveText('Could not render this page: render broke', { timeout: 10_000 });
	});
});

test('quick page turns keep only the last page’s text layer; a page set from outside is clamped', async ({ h }) => {
	await h.mount('PdfViewer', { doc: 'sample' });
	await ready(h);
	await h.page.evaluate(() => {
		const st = document.querySelector('[data-testid="pdf"] .stage')!;
		for (let i = 0; i < 3; i++) st.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }));
	});
	await ready(h, 4);
	await expect(h.page.locator(`${V} .textLayer span`)).toHaveText(['Cropped page four text.']);
	for (const n of [2, 3, 1]) {
		await h.page.evaluate((n) => { const st = document.querySelector('[data-testid="pdf"] .stage')!; st.dispatchEvent(new KeyboardEvent('keydown', { key: n === 1 ? 'Home' : 'PageUp', bubbles: true })); }, n);
		await h.page.waitForTimeout(5);
	}
	await ready(h, 1);
	await expect(h.page.locator(`${V} .textLayer span`).first()).toHaveText('Page one heading');
	await h.set('page', 99);
	await expect.poll(() => h.val('page')).toBe(4);
	await h.set('page', 0);
	await expect.poll(() => h.val('page')).toBe(1);
	await ready(h, 1);
});

test('a page turn while the page before is still loading shows the last page', async ({ h }) => {
	await withSlowPdfJs(h, { page: 300 }, async () => {
		await h.mount('PdfViewer', { doc: 'sample' });
		await ready(h);
		await h.page.locator(`${V} .stage`).focus();
		await h.page.keyboard.press('End');
		await h.page.waitForTimeout(100);
		await h.page.keyboard.press('PageUp');
		await ready(h, 3);
		await expect(h.page.locator(`${V} .textLayer span`)).toHaveText(['Rotated page three text.']);
	});
});

test('a quote over two runs of one line is one highlight; the actions slot; no title', async ({ h }) => {
	await h.mount('PdfViewer', { doc: 'sample', actions: true }, { omit: ['title', 'height'] });
	await ready(h);
	await expect(h.page.getByTestId('pdf-action')).toBeVisible();
	await expect(h.page.getByRole('region', { name: /^⁨Document⁩, Page 1 of 4$/ })).toBeVisible();
	expect(await goTo(h, { page: 2, quote: 'Split run continues here' })).toBe('found');
	await ready(h, 2);
	const hl = h.page.locator(`${V} .hl`);
	await expect(hl).toHaveCount(1);
	const b = (await hl.boundingBox())!;
	expect(inside(b, await center(span(h, 'Split run')))).toBe(true);
	expect(inside(b, await center(span(h, 'continues here')))).toBe(true);
	// a sticky note and a link to a missing destination are not drawn
	await goTo(h, { page: 1 });
	await ready(h, 1);
	await expect(h.page.locator(`${V} .link`)).toHaveCount(2);
});

test('a cancelled drag draws nothing; turning the tool off drops it', async ({ h }) => {
	await h.mount('PdfViewer', { doc: 'sample', create: true });
	await ready(h);
	const draw = h.page.getByRole('button', { name: 'Draw a box to annotate' });
	await draw.click();
	const pb = (await h.page.locator(`${V} .page`).boundingBox())!;
	await h.page.mouse.move(pb.x + 40, pb.y + 40);
	await h.page.mouse.down();
	await h.page.mouse.move(pb.x + 120, pb.y + 90);
	await expect(h.page.locator(`${V} .draft`)).toBeVisible();
	await h.page.locator(`${V} .draw`).dispatchEvent('pointercancel');
	await expect(h.page.locator(`${V} .draft`)).toHaveCount(0);
	await h.page.mouse.up();
	expect(await h.events('create')).toEqual([]);
	await draw.click();
	await expect(h.page.locator(`${V} .draw`)).toHaveCount(0);
});
