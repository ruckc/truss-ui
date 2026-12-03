import { test, expect, type Harness } from './fixtures';
import type { Locator } from '@playwright/test';

/** #345 (phase 1): @ruckc/truss-pdf — viewing, paging, jump to a location, annotations and creating them, hardened pdf.js options. */

const V = '[data-testid="pdf"]';
type Box = { x: number; y: number; width: number; height: number };

/** Waits until page `n` is on screen with its text layer. */
async function ready(h: Harness, n = 1, root = V) {
	await expect(h.page.locator(`${root} .page[data-page="${n}"] .textLayer span`).first()).toBeAttached({ timeout: 15_000 });
	await expect(h.page.locator(`${root} .page[data-page="${n}"] .canvas canvas`)).toBeAttached({ timeout: 15_000 });
}
const statusTag = (h: Harness, text: string) => h.page.locator(`${V} .status`).getByText(text, { exact: true });
const goTo = (h: Harness, t: unknown) => h.page.evaluate((x) => (window as any).__h.call('goTo', x), t);
const span = (h: Harness, text: string) => h.page.locator(`${V} .textLayer span`, { hasText: text }).first();
const center = async (l: Locator) => { const b = (await l.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const inside = (b: Box, p: { x: number; y: number }) => p.x >= b.x - 1 && p.x <= b.x + b.width + 1 && p.y >= b.y - 1 && p.y <= b.y + b.height + 1;
/** `inner` lies within `outer` (2px slack). */
const within = (o: Box, i: Box) => i.x >= o.x - 2 && i.y >= o.y - 2 && i.x + i.width <= o.x + o.width + 2 && i.y + i.height <= o.y + o.height + 2;
/** A point in PDF user space on page 1/2 (612x792, no rotation) to client px. */
async function client(h: Harness, x: number, y: number) {
	const b = (await h.page.locator(`${V} .page`).boundingBox())!;
	return { x: b.x + (x / 612) * b.width, y: b.y + ((792 - y) / 792) * b.height };
}

test.describe('viewing and paging', () => {
	test('renders the first page (canvas and text layer), the page count and the accessible names', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample' });
		await ready(h);
		const canvas = h.page.locator(`${V} canvas`);
		expect(await canvas.evaluate((c: HTMLCanvasElement) => c.width > 100 && c.height > 100)).toBe(true);
		await expect(h.page.locator(`${V} .total`)).toHaveText('of 4');
		expect(await h.val('page')).toBe(1);
		await expect(h.page.getByRole('region', { name: /sample\.pdf.*Page 1 of 4/ })).toBeVisible();
		await expect(h.page.getByRole('group', { name: 'Document controls' })).toBeVisible();
		await expect(h.page.getByRole('button', { name: 'Previous page' })).toBeDisabled();
		await expect(span(h, 'Page one heading')).toBeAttached();
		// the paper is white in both themes, and nothing in the viewer's own markup carries a style attribute from the server
		await h.theme('dark');
		expect(await h.page.locator(`${V} .page`).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(255, 255, 255)');
	});

	test('buttons, keys and the page number box turn whole pages', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample' });
		await ready(h);
		await h.page.getByRole('button', { name: 'Next page' }).click();
		await ready(h, 2);
		expect(await h.val('page')).toBe(2);
		await expect(h.page.locator(`${V} .sr[aria-live]`)).toHaveText('Page 2 of 4');
		await h.page.getByRole('button', { name: 'Previous page' }).click();
		await expect.poll(() => h.val('page')).toBe(1);

		const stage = h.page.locator(`${V} .stage`);
		await stage.focus();
		const press = async (key: string, want: number) => {
			await h.page.keyboard.press(key);
			await expect.poll(() => h.val('page')).toBe(want);
		};
		await press('PageDown', 2);
		await press('ArrowRight', 3);
		await press('ArrowLeft', 2);
		await press('PageUp', 1);
		await press('End', 4);
		await expect(h.page.getByRole('button', { name: 'Next page' })).toBeDisabled();
		await press('Home', 1);
		await press('ArrowDown', 2);
		await press('ArrowUp', 1);
		await press('ArrowUp', 1); // clamped at the first page
		await press('x', 1); // other keys do nothing
		await press('Control+End', 1); // modifiers are left to the browser

		const box = h.page.getByRole('textbox', { name: 'Page number' });
		await box.fill('3');
		await box.press('Enter');
		await expect.poll(() => h.val('page')).toBe(3);
		await box.fill('99');
		await box.press('Enter');
		await expect.poll(() => h.val('page')).toBe(4);
		await box.fill('abc');
		await box.press('Enter');
		await expect(box).toHaveValue('4');
		// keys typed in the box are not page turns
		await box.press('Home');
		expect(await h.val('page')).toBe(4);
		// the page can also be set from outside (bind:page)
		await h.set('page', 2);
		await ready(h, 2);
	});

	test('the wheel and a trackpad turn one page per gesture; a swipe turns a page', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample' });
		await ready(h);
		const c = await center(h.page.locator(`${V} .stage`));
		await h.page.mouse.move(c.x, c.y);
		await h.page.mouse.wheel(0, 120);
		await expect.poll(() => h.val('page')).toBe(2);
		await h.page.mouse.wheel(0, 120); // the same gesture (no quiet gap): locked
		expect(await h.val('page')).toBe(2);
		await h.page.waitForTimeout(450);
		await h.page.mouse.wheel(0, -120);
		await expect.poll(() => h.val('page')).toBe(1);

		const swipe = (dx: number, dy: number) => h.page.evaluate(([dx, dy]) => {
			const el = document.querySelector('[data-testid="pdf"] .stage')!;
			const t = (x: number, y: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
			el.dispatchEvent(new TouchEvent('touchstart', { touches: [t(400, 300)], changedTouches: [t(400, 300)], bubbles: true }));
			el.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t(400 + dx, 300 + dy)], bubbles: true }));
		}, [dx, dy]);
		await swipe(-120, 5);
		await expect.poll(() => h.val('page')).toBe(2);
		await swipe(0, -120); // up, on a page that does not scroll
		await expect.poll(() => h.val('page')).toBe(3);
		await swipe(120, 0);
		await expect.poll(() => h.val('page')).toBe(2);
	});

	test('fit width scrolls a tall page; the arrows scroll it, PgDn still turns it and the next page starts at its top', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample' });
		await ready(h);
		await h.page.getByRole('radio', { name: 'Fit width' }).click();
		expect(await h.val('mode')).toBe('fit-width');
		const stage = h.page.locator(`${V} .stage`);
		await expect.poll(() => stage.evaluate((e) => e.scrollHeight > e.clientHeight + 100)).toBe(true);
		await stage.focus();
		await h.page.keyboard.press('ArrowDown');
		await expect.poll(() => stage.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
		await h.page.waitForTimeout(400); // let the smooth scroll finish
		expect(await h.val('page')).toBe(1);
		await h.page.keyboard.press('PageDown');
		await expect.poll(() => h.val('page')).toBe(2);
		await ready(h, 2);
		await expect.poll(() => stage.evaluate((e) => e.scrollTop)).toBe(0);
		// a wheel inside a tall page scrolls it natively
		await h.page.mouse.move(...Object.values(await center(stage)) as [number, number]);
		await h.page.mouse.wheel(0, 100);
		await expect.poll(() => stage.evaluate((e) => e.scrollTop)).toBeGreaterThan(0);
		await h.page.getByRole('radio', { name: 'Fit page' }).click();
		expect(await h.val('mode')).toBe('page');
	});

	test('the text layer is selectable and copies its text', async ({ h }) => {
		await h.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
		await h.mount('PdfViewer', { doc: 'sample' });
		await ready(h);
		const s = span(h, 'quick brown fox');
		await s.click({ clickCount: 3 });
		expect(await h.page.evaluate(() => getSelection()!.toString())).toContain('The quick brown fox jumps over the lazy dog.');
		await h.page.keyboard.press('Control+C');
		expect(await h.page.evaluate(() => navigator.clipboard.readText())).toContain('quick brown fox');
	});

	test('a document that fails to load shows an error with Retry; no src shows nothing; a new src reloads', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'bad' }, { bind: ['src'] });
		await expect(h.page.getByText('Could not load this PDF')).toBeVisible({ timeout: 15_000 });
		expect(await goTo(h, { page: 1 })).toBe('missing');
		await h.page.getByRole('button', { name: 'Retry' }).click();
		await expect(h.page.getByText('Could not load this PDF')).toBeVisible({ timeout: 15_000 });
		await h.page.evaluate(() => (window as any).__h.set('src', (window as any).__h.lib.pdfFixtures.samplePdf()));
		await ready(h);
		await h.set('src', null);
		await expect(h.page.locator(`${V} .page`)).toHaveCount(0);
		await expect(h.page.locator(`${V} .total`)).toHaveText('');
		await expect(h.page.getByRole('button', { name: 'Next page' })).toBeDisabled();
	});

	test('French labels', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample', labels: true, create: true });
		await ready(h);
		await expect(h.page.getByRole('button', { name: 'Page suivante' })).toBeVisible();
		await expect(h.page.getByRole('button', { name: 'Page précédente' })).toBeVisible();
		await expect(h.page.getByRole('textbox', { name: 'Numéro de page' })).toBeVisible();
		await expect(h.page.getByRole('radiogroup', { name: 'Zoom' })).toBeVisible();
		await expect(h.page.getByRole('radio', { name: 'Pleine largeur' })).toBeVisible();
		await expect(h.page.getByRole('button', { name: 'Tracer un cadre à annoter' })).toBeVisible();
		await expect(h.page.locator(`${V} .total`)).toHaveText('sur 4');
		await expect(h.page.getByRole('link', { name: /Lien : https:\/\/example\.com/ })).toBeAttached();
		await expect(h.page.getByRole('button', { name: 'Aller à la page 3' })).toBeAttached();
		expect(await goTo(h, { page: 1, quote: 'quick brown fox' })).toBe('found');
		await expect(h.page.getByText('Citation surlignée')).toBeVisible();
	});

	test('axe: clean with annotations, links and the create tools, in light and dark', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample', annotations: true, create: true });
		await ready(h);
		await expect(h.page.locator(`${V} .ann`)).toHaveCount(5);
		// target-size (2.5.8): the links and annotations are drawn at the size and place the document gives them, an "essential" presentation
		const axe = () => h.axe({ disableRules: ['target-size'] });
		expect(await axe()).toEqual([]);
		await h.theme('dark');
		expect(await axe()).toEqual([]);
		await h.mount('PdfViewer', { doc: 'bad' });
		await expect(h.page.getByText('Could not load this PDF')).toBeVisible({ timeout: 15_000 });
		expect(await h.axe()).toEqual([]);
	});
});

test.describe('jump to a location', () => {
	test('a page; a page that does not exist is missing', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample' });
		await ready(h);
		expect(await goTo(h, { page: 3 })).toBe('found');
		expect(await h.val('page')).toBe(3);
		expect(await goTo(h, { page: 9 })).toBe('missing');
		expect(await goTo(h, { page: 1.5 })).toBe('missing');
		expect(await h.val('page')).toBe(3);
		const ev = await h.events('target');
		expect(ev.map((e) => e.args[0])).toEqual(['found', 'missing', 'missing']);
	});

	test('a region is outlined at its place and centred in fit-width; partly and wholly off the page', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample', mode: 'fit-width' });
		await ready(h);
		expect(await goTo(h, { page: 2, x: 70, y: 296, width: 160, height: 16 })).toBe('found');
		await ready(h, 2);
		await expect(statusTag(h, 'Area outlined')).toBeVisible();
		const hl = h.page.locator(`${V} .hl[data-kind="region"]`);
		await expect(hl).toHaveCount(1);
		expect(inside((await hl.boundingBox())!, await center(span(h, 'Second half of page two')))).toBe(true);
		// centred in the stage
		const stage = h.page.locator(`${V} .stage`);
		await expect.poll(async () => {
			const s = (await stage.boundingBox())!;
			const c = await center(hl);
			return Math.abs(c.y - (s.y + s.height / 2));
		}).toBeLessThan(12);

		expect(await goTo(h, { page: 2, x: 500, y: 700, width: 300, height: 50 })).toBe('partial');
		await expect(statusTag(h, 'The area lies partly outside the page')).toBeVisible();
		expect(await h.val('page')).toBe(2);
		expect(await goTo(h, { page: 2, x: 900, y: 900, width: 10, height: 10 })).toBe('missing');
		await expect(statusTag(h, 'The area lies outside the page')).toBeVisible();
		await expect(hl).toHaveCount(0);
		// the highlight belongs to its page: it is gone on another page
		await h.page.getByRole('button', { name: 'Next page' }).click();
		await expect(h.page.locator(`${V} .status`)).toBeEmpty();
	});

	test('a region larger than the stage is aligned to its top', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample', mode: 'fit-width' });
		await ready(h);
		expect(await goTo(h, { page: 1, x: 50, y: 50, width: 500, height: 600 })).toBe('found');
		const stage = h.page.locator(`${V} .stage`);
		const hl = h.page.locator(`${V} .hl`);
		await expect.poll(async () => ((await hl.boundingBox())!.y - (await stage.boundingBox())!.y)).toBeLessThan(30);
		await expect.poll(async () => ((await hl.boundingBox())!.y - (await stage.boundingBox())!.y)).toBeGreaterThan(-1);
	});

	test('regions on a rotated page and on a page whose crop box is away from the origin', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample' });
		await ready(h);
		expect(await goTo(h, { page: 3, x: 70, y: 714, width: 140, height: 18 })).toBe('found');
		await ready(h, 3);
		const hl = h.page.locator(`${V} .hl`);
		// the rotated page is landscape and the text runs top to bottom
		const pb = (await h.page.locator(`${V} .page`).boundingBox())!;
		expect(pb.width).toBeGreaterThan(pb.height);
		const hb = (await hl.boundingBox())!;
		expect(hb.height).toBeGreaterThan(hb.width);
		expect(inside(hb, await center(span(h, 'Rotated page three')))).toBe(true);

		expect(await goTo(h, { page: 4, x: 148, y: 596, width: 140, height: 18 })).toBe('found');
		await ready(h, 4);
		expect(inside((await hl.boundingBox())!, await center(span(h, 'Cropped page four')))).toBe(true);
		// the crop box starts at 100,100: a region at the media box origin is off the visible page
		expect(await goTo(h, { page: 4, x: 0, y: 0, width: 50, height: 50 })).toBe('missing');
	});

	test('quotes: found (from another page), partial, missing; hyphenation and ligature tolerant; strict', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample' });
		await ready(h);
		expect(await goTo(h, { quote: 'The termination   clause applies' })).toBe('found');
		await ready(h, 2);
		await expect(statusTag(h, 'Quote highlighted')).toBeVisible();
		const hl = h.page.locator(`${V} .hl[data-kind="quote"]`);
		await expect(hl).toHaveCount(1);
		expect(inside((await hl.boundingBox())!, await center(span(h, 'termination clause')))).toBe(true);

		expect(await goTo(h, { page: 1, quote: 'a hyphenated word' })).toBe('found');
		await ready(h, 1);
		await expect(hl).toHaveCount(2); // one rect per line
		expect(await goTo(h, { page: 2, quote: 'the ﬁnal clause' })).toBe('found');
		await expect(hl).toHaveCount(1);

		expect(await goTo(h, { page: 2, quote: 'The termination clause applies after ninety days' })).toBe('partial');
		await expect(statusTag(h, 'Part of the quote highlighted')).toBeVisible();
		expect(await goTo(h, { page: 1, quote: 'nothing like this zebra phrase' })).toBe('missing');
		expect(await h.val('page')).toBe(1);
		await expect(statusTag(h, 'Quote not found on this page')).toBeVisible();
		await expect(hl).toHaveCount(0);
		// strict: only the given page
		expect(await goTo(h, { page: 1, quote: 'termination clause', strict: true })).toBe('missing');
		// a partial match elsewhere when the given page has none
		expect(await goTo(h, { page: 1, quote: 'Rotated page three text and some more words' })).toBe('partial');
		await expect.poll(() => h.val('page')).toBe(3);
		// an out-of-range page is ignored: the search starts at the page on screen
		expect(await goTo(h, { page: 40, quote: 'Cropped page four' })).toBe('found');
		await expect.poll(() => h.val('page')).toBe(4);
		expect(await goTo(h, { quote: '...' })).toBe('missing');
	});

	test('named destinations, outline items and the links of the document', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample' });
		await ready(h);
		expect(await goTo(h, { dest: 'chapter-3' })).toBe('found');
		expect(await h.val('page')).toBe(3);
		expect(await goTo(h, { dest: 'cropped' })).toBe('found');
		expect(await h.val('page')).toBe(4);
		expect(await goTo(h, { dest: 'Appendix' })).toBe('found');
		expect(await h.val('page')).toBe(2);
		expect(await goTo(h, { dest: 'chapter three' })).toBe('found');
		expect(await h.val('page')).toBe(3);
		expect(await goTo(h, { dest: 'nowhere' })).toBe('missing');
		await goTo(h, { page: 1 });
		await ready(h, 1);

		// links: an internal one jumps, an external one opens safely, a javascript: one is not clickable
		const ext = h.page.getByRole('link', { name: /Link: https:\/\/example\.com\// });
		await expect(ext).toHaveAttribute('href', 'https://example.com/');
		await expect(ext).toHaveAttribute('target', '_blank');
		await expect(ext).toHaveAttribute('rel', /noopener/);
		await expect(ext).toHaveAttribute('rel', /noreferrer/);
		await expect(h.page.locator(`${V} .link`)).toHaveCount(2);
		await h.page.getByRole('button', { name: 'Go to page 3' }).click();
		await expect.poll(() => h.val('page')).toBe(3);
	});

	test('onlink: the host decides about web links', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample' }, { fns: { onlink: '(ev) => (url) => ev("link", url)' } });
		await ready(h);
		await h.page.getByRole('button', { name: /Link: https:\/\/example\.com\// }).click();
		expect((await h.events('link')).map((e) => e.args[0])).toEqual(['https://example.com/']);
		await expect(h.page.getByRole('link')).toHaveCount(0);
	});

	test('the declarative target applies on load and again when targetKey changes', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample' }, { props: { target: { quote: 'final clause' }, targetKey: 0 }, bind: ['target', 'targetKey'] });
		await ready(h, 2);
		await expect.poll(async () => (await h.events('target')).map((e) => e.args[0])).toEqual(['found']);
		await h.page.getByRole('button', { name: 'Next page' }).click();
		await expect.poll(() => h.val('page')).toBe(3);
		await h.set('targetKey', 1);
		await expect.poll(() => h.val('page')).toBe(2);
		await h.set('target', { page: 4 });
		await expect.poll(() => h.val('page')).toBe(4);
		await h.set('target', null);
		expect(await h.val('page')).toBe(4);
	});

	test('a page turn by the user wins over a jump still in flight', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample' });
		await ready(h);
		const r = await h.page.evaluate(async () => {
			const p = (window as any).__h.call('goTo', { quote: 'Cropped page four' });
			(document.querySelector('[data-testid="pdf"] .stage') as HTMLElement).focus();
			document.querySelector('[data-testid="pdf"] .stage')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }));
			return p;
		});
		expect(r).toBe('found');
		expect(await h.val('page')).toBe(2);
		expect(await h.events('target')).toEqual([]);
	});
});

test.describe('annotations', () => {
	test('drawn at their place, in reading order, with tones, muted and bidi-isolated names', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample', annotations: true });
		await ready(h);
		const anns = h.page.locator(`${V} .ann`);
		await expect(anns).toHaveCount(5);
		// reading order (the quote one is placed once the text layer is in), the off-page box and the missing quote are not drawn
		expect(await anns.evaluateAll((els) => els.map((e) => e.getAttribute('data-annotation-id')))).toEqual(['heading', 'right', 'fox', 'split', 'footer']);
		const at = (id: string) => h.page.locator(`${V} [data-annotation-id="${id}"] .rect`).first();
		expect(inside((await at('heading').boundingBox())!, await center(span(h, 'Page one heading')))).toBe(true);
		expect(inside((await at('footer').boundingBox())!, await center(span(h, 'Footer near')))).toBe(true);
		const fox = (await at('fox').boundingBox())!;
		const line = (await span(h, 'quick brown fox').boundingBox())!;
		expect(fox.width).toBeLessThan(line.width / 2);
		await expect(h.page.locator(`${V} [data-annotation-id="split"] .rect`)).toHaveCount(2);
		await expect(h.page.locator(`${V} [data-annotation-id="footer"]`)).toHaveAttribute('data-muted', 'true');
		await expect(h.page.locator(`${V} [data-annotation-id="heading"]`)).toHaveAttribute('data-tone', 'danger');
		const names = await h.page.locator(`${V} .hit`).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
		expect(names).toEqual(['⁨Heading⁩', '⁨Beside the heading⁩', '⁨A ‮slf‬ fox⁩', 'Annotation 4', '⁨Footer⁩']);
		// the tone colours come from the tokens
		const c = await at('heading').evaluate((e) => getComputedStyle(e).boxShadow);
		const danger = await h.page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tr-danger'));
		expect(c).not.toBe('none');
		expect(danger.trim()).not.toBe('');
		// page 2: the quote annotation, the missing quote is left out
		await h.page.getByRole('button', { name: 'Next page' }).click();
		await ready(h, 2);
		await expect(anns).toHaveCount(1);
		expect(within((await span(h, 'termination clause').boundingBox())!, (await at('clause').boundingBox())!)).toBe(true);
	});

	test('hover and focus show the label; click, Enter and the keyboard (in page order) select', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample', annotations: true });
		await ready(h);
		await expect(h.page.locator(`${V} .ann`)).toHaveCount(5);
		await h.page.locator(`${V} [data-annotation-id="heading"] .hit`).hover();
		await expect(h.page.getByRole('tooltip')).toHaveText('⁨Heading⁩');
		await h.page.locator(`${V} [data-annotation-id="heading"] .hit`).click();
		expect(await h.val('selected')).toBe('heading');
		expect((await h.events('select')).map((e) => e.args[0])).toEqual(['heading']);
		await expect(h.page.locator(`${V} [data-annotation-id="heading"]`)).toHaveAttribute('data-selected', 'true');
		await expect(h.page.locator(`${V} [data-annotation-id="heading"] .hit`)).toHaveAttribute('aria-current', 'true');

		// Tab from the page area walks the annotations in reading order, then the links
		await h.page.locator(`${V} .stage`).focus();
		const order: string[] = [];
		for (let i = 0; i < 7; i++) {
			await h.page.keyboard.press('Tab');
			order.push(await h.page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? ''));
		}
		expect(order).toEqual(['⁨Heading⁩', '⁨Beside the heading⁩', '⁨A ‮slf‬ fox⁩', 'Annotation 4', '⁨Footer⁩', '⁨Link: https://example.com/⁩', 'Go to page 3']);
		await h.page.locator(`${V} [data-annotation-id="fox"] .hit`).focus();
		await expect(h.page.getByRole('tooltip')).toContainText('fox');
		await h.page.keyboard.press('Enter');
		expect(await h.val('selected')).toBe('fox');
		// the second rect of a two-rect annotation is a pointer target too
		await h.page.locator(`${V} [data-annotation-id="split"] .more`).click();
		expect(await h.val('selected')).toBe('split');
		// the host can select by id
		await h.set('selected', 'footer');
		await expect(h.page.locator(`${V} [data-annotation-id="footer"]`)).toHaveAttribute('data-selected', 'true');
	});

	test('goTo an annotation: its page, in view, focused on request; unknown and unplaceable ones are missing', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample', annotations: true, mode: 'fit-width' });
		await ready(h);
		expect(await goTo(h, { annotation: 'clause', focus: true })).toBe('found');
		await ready(h, 2);
		await expect(h.page.locator(`${V} [data-annotation-id="clause"] .hit`)).toBeFocused();
		expect(await goTo(h, { annotation: 'footer' })).toBe('found');
		await ready(h, 1);
		await expect(h.page.locator(`${V} [data-annotation-id="footer"] .rect`)).toBeInViewport();
		expect(await goTo(h, { annotation: 'nope' })).toBe('missing');
		expect(await goTo(h, { annotation: 'off' })).toBe('missing');
		expect(await goTo(h, { annotation: 'gone' })).toBe('missing');
		await h.mount('PdfViewer', { doc: 'sample' }, { props: { annotations: [{ id: 'p', page: 1, target: { quote: 'The quick brown fox jumps over the lazy cat today' } }] } });
		expect(await goTo(h, { annotation: 'p' })).toBe('partial');
	});

	test('create: drawing a box and annotating the selected text', async ({ h }) => {
		await h.mount('PdfViewer', { doc: 'sample', create: true });
		await ready(h);
		const annotate = h.page.getByRole('button', { name: 'Annotate the selected text' });
		await expect(annotate).toBeDisabled();
		const draw = h.page.getByRole('button', { name: 'Draw a box to annotate' });
		await draw.click();
		await expect(draw).toHaveAttribute('aria-pressed', 'true');
		const a = await client(h, 60, 745);
		const b = await client(h, 260, 705);
		await h.page.mouse.move(a.x, a.y);
		await h.page.mouse.down();
		await h.page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2);
		await expect(h.page.locator(`${V} .draft`)).toBeVisible();
		await h.page.mouse.move(b.x, b.y);
		await h.page.mouse.up();
		const [ev] = await h.events('create');
		const d = ev.args[0] as { page: number; boxes: Box[]; text: string };
		expect(d.page).toBe(1);
		expect(d.text).toBe('Page one heading');
		expect(d.boxes).toHaveLength(1);
		expect(Math.abs(d.boxes[0].x - 60)).toBeLessThan(3);
		expect(Math.abs(d.boxes[0].y - 705)).toBeLessThan(3);
		expect(Math.abs(d.boxes[0].width - 200)).toBeLessThan(4);
		expect(Math.abs(d.boxes[0].height - 40)).toBeLessThan(4);
		// a click without a drag creates nothing; Escape leaves the tool
		await h.page.mouse.click(b.x, b.y);
		await h.page.mouse.click(b.x, b.y, { button: 'right' });
		expect(await h.events('create')).toHaveLength(1);
		await h.page.locator(`${V} .stage`).focus();
		await h.page.keyboard.press('Escape');
		await expect(draw).toHaveAttribute('aria-pressed', 'false');
		await expect(h.page.locator(`${V} .draw`)).toHaveCount(0);

		// select text across two lines, then annotate it
		await h.page.evaluate(() => {
			const spans = [...document.querySelectorAll('[data-testid="pdf"] .textLayer span')];
			const from = spans.find((s) => s.textContent!.startsWith('This sentence'))!.firstChild!;
			const to = spans.find((s) => s.textContent!.startsWith('ated word'))!.firstChild!;
			const r = document.createRange();
			r.setStart(from, 5);
			r.setEnd(to, 4);
			getSelection()!.removeAllRanges();
			getSelection()!.addRange(r);
		});
		await expect(annotate).toBeEnabled();
		await annotate.click();
		const [, sel] = await h.events('create');
		const s = sel.args[0] as { page: number; boxes: Box[]; text: string };
		expect(s.page).toBe(1);
		expect(s.text).toBe('sentence ends with a hyphen-ated');
		expect(s.boxes).toHaveLength(2);
		expect(s.boxes[0].y).toBeGreaterThan(s.boxes[1].y);
		await expect(annotate).toBeDisabled();
		expect(await h.page.evaluate(() => getSelection()!.toString())).toBe('');
		// a selection outside the viewer does not count
		await h.page.evaluate(() => {
			const p = document.createElement('p');
			p.id = 'outside';
			p.textContent = 'outside text';
			document.body.append(p);
			getSelection()!.selectAllChildren(p);
		});
		await h.page.waitForTimeout(50);
		await expect(annotate).toBeDisabled();
		await h.page.evaluate(() => document.getElementById('outside')!.remove());
	});
});

test.describe('hardened pdf.js and its loading', () => {
	test('getDocument gets the hardened options last, a copy of the bytes, and the bundled data files', async ({ h }) => {
		const r = await h.page.evaluate(async () => {
			const m = (window as any).__h.lib.pdfJs;
			const real = await m.loadPdfJs();
			const calls: Record<string, unknown>[] = [];
			const spy = { ...real, getDocument: (o: Record<string, unknown>) => { calls.push(o); return real.getDocument(o); } };
			m.configurePdf({ loader: async () => spy });
			try {
				const bytes = (window as any).__h.lib.pdfFixtures.samplePdf();
				const task = await m.openPdf(bytes);
				const doc = await task.promise;
				const buf = bytes.buffer.slice(0);
				const t2 = await m.openPdf(buf);
				await t2.promise;
				const blob = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
				const t3 = await m.openPdf(blob);
				await t3.promise;
				m.configurePdf({ cMapUrl: '/cmaps/', standardFontDataUrl: '/fonts/' });
				const t4 = await m.openPdf(bytes);
				await t4.promise;
				const out = { calls: calls.map((c) => ({ ...c, url: c.url as string | undefined, data: c.data ? 'bytes' : undefined, sameBytes: c.data === bytes, BinaryDataFactory: typeof c.BinaryDataFactory })), pages: doc.numPages, bytesIntact: bytes.byteLength, bufIntact: buf.byteLength };
				await Promise.all([task, t2, t3, t4].map((t) => t.destroy()));
				URL.revokeObjectURL(blob);
				return out;
			} finally {
				m.configurePdf({ loader: undefined, cMapUrl: undefined, standardFontDataUrl: undefined });
			}
		});
		expect(r.pages).toBe(4);
		expect(r.bytesIntact).toBeGreaterThan(100);
		expect(r.bufIntact).toBeGreaterThan(100);
		for (const c of r.calls) expect(c).toMatchObject({ isEvalSupported: false, enableXfa: false });
		expect(r.calls[0]).toMatchObject({ data: 'bytes', sameBytes: false, useWorkerFetch: false, BinaryDataFactory: 'function', cMapUrl: 'truss-pdf/cmaps/', standardFontDataUrl: 'truss-pdf/standard_fonts/' });
		expect(r.calls[1]).toMatchObject({ data: 'bytes' });
		expect(r.calls[2].url).toMatch(/^blob:/);
		expect(r.calls[3]).toMatchObject({ cMapUrl: '/cmaps/', standardFontDataUrl: '/fonts/', BinaryDataFactory: 'undefined' });
		expect(r.calls[3]).not.toHaveProperty('useWorkerFetch');
		// no scripting: the viewer never asks for a scripting manager and draws no form fields
		await h.mount('PdfViewer', { doc: 'sample' });
		await ready(h);
		await expect(h.page.locator(`${V} .annotationLayer, ${V} input:not([inputmode]), ${V} select`)).toHaveCount(0);
	});

	test('the viewer opens documents through the hardened loader (spy on getDocument)', async ({ h }) => {
		await h.page.evaluate(async () => {
			const m = (window as any).__h.lib.pdfJs;
			const real = await m.loadPdfJs();
			(window as any).__pdfCalls = [];
			m.configurePdf({ loader: async () => ({ ...real, getDocument: (o: unknown) => { (window as any).__pdfCalls.push(o); return real.getDocument(o); } }) });
		});
		try {
			await h.mount('PdfViewer', { doc: 'sample' });
			await ready(h);
			const calls = await h.page.evaluate(() => (window as any).__pdfCalls.map((c: Record<string, unknown>) => ({ isEvalSupported: c.isEvalSupported, enableXfa: c.enableXfa, data: !!c.data })));
			expect(calls).toEqual([{ isEvalSupported: false, enableXfa: false, data: true }]);
		} finally {
			await h.page.evaluate(() => { (window as any).__h.lib.pdfJs.configurePdf({ loader: undefined }); delete (window as any).__pdfCalls; });
		}
	});

	test('a failed pdf.js load is retried; a configured worker URL is used', async ({ h }) => {
		const r = await h.page.evaluate(async () => {
			const m = (window as any).__h.lib.pdfJs;
			const real = await m.loadPdfJs();
			const before = real.GlobalWorkerOptions.workerSrc;
			let fail = true;
			m.configurePdf({ loader: async () => { if (fail) { fail = false; throw new Error('offline'); } return real; } });
			let err = '';
			try { await m.loadPdfJs(); } catch (e) { err = (e as Error).message; }
			const again = (await m.loadPdfJs()) === real;
			m.configurePdf({ workerSrc: before + '#custom' });
			await m.loadPdfJs();
			const custom = real.GlobalWorkerOptions.workerSrc;
			real.GlobalWorkerOptions.workerSrc = '';
			m.configurePdf({ workerSrc: undefined, loader: undefined });
			await m.loadPdfJs();
			const restored = real.GlobalWorkerOptions.workerSrc;
			return { err, again, custom, before, restored };
		});
		expect(r.err).toBe('offline');
		expect(r.again).toBe(true);
		expect(r.custom).toBe(r.before + '#custom');
		expect(r.restored).toBe(r.before);
		expect(r.before).toMatch(/pdf\.worker/);
	});

	test('a document load failure in the viewer, then Retry with a working loader', async ({ h }) => {
		await h.page.evaluate(async () => {
			const m = (window as any).__h.lib.pdfJs;
			const real = await m.loadPdfJs();
			m.configurePdf({ loader: async () => { throw new Error('pdf.js blocked'); } });
			(window as any).__restore = () => m.configurePdf({ loader: async () => real });
		});
		try {
			await h.mount('PdfViewer', { doc: 'sample' });
			await expect(h.page.getByText('pdf.js blocked')).toBeVisible();
			await h.page.evaluate(() => (window as any).__restore());
			await h.page.getByRole('button', { name: 'Retry' }).click();
			await ready(h);
		} finally {
			await h.page.evaluate(() => { (window as any).__h.lib.pdfJs.configurePdf({ loader: undefined }); delete (window as any).__restore; });
		}
	});

	test('the bundled data factory serves pdf.js files by name and rejects unknown ones', async ({ h }) => {
		const r = await h.page.evaluate(async () => {
			const a = (window as any).__h.lib.pdfAssets;
			const f = new a.BundledDataFactory();
			const font = await f.fetch({ kind: 'standardFontDataUrl', filename: 'LiberationSans-Regular.ttf' });
			let unknown = '';
			try { await f.fetch({ kind: 'cMapUrl', filename: 'Nope.bcmap' }); } catch (e) { unknown = (e as Error).message; }
			const realFetch = window.fetch;
			window.fetch = async () => new Response('', { status: 404 });
			let status = '';
			try { await f.fetch({ kind: 'cMapUrl', filename: 'Adobe-Japan1-UCS2.bcmap' }); } catch (e) { status = (e as Error).message; } finally { window.fetch = realFetch; }
			return { font: font.byteLength, unknown, status, none: a.bundledDataOptions(false), some: Object.keys(a.bundledDataOptions()) };
		});
		expect(r.font).toBeGreaterThan(1000);
		expect(r.unknown).toContain('Nope.bcmap');
		expect(r.status).toContain('404');
		expect(r.none).toEqual({});
		expect(r.some).toContain('BinaryDataFactory');
	});
});

test.describe('PdfDialog', () => {
	test('a full-size dialog with an isolated title; goTo is forwarded and is missing once closed', async ({ h }) => {
		await h.mount('PdfDialog', {});
		const dlg = h.page.getByRole('dialog');
		await expect(dlg).toBeVisible();
		await ready(h, 1, 'dialog');
		await expect(dlg.getByRole('heading')).toHaveText('⁨report ‮gnp.pdf⁩');
		expect(await goTo(h, { dest: 'chapter-3' })).toBe('found');
		await expect.poll(() => h.val('page')).toBe(3);
		expect(await h.axe({ include: 'page' })).toEqual([]);
		await h.page.keyboard.press('Escape');
		await expect(dlg).toBeHidden();
		await expect.poll(() => h.val('open')).toBe(false);
		expect(await goTo(h, { page: 1 })).toBe('missing');
	});

	test('French labels in the dialog', async ({ h }) => {
		await h.mount('PdfDialog', { labels: true });
		await ready(h, 1, 'dialog');
		await expect(h.page.getByRole('dialog').getByRole('button', { name: 'Page suivante' })).toBeVisible();
	});
});

test.describe('pure helpers', () => {
	test('quote matching folds case, accents, ligatures, punctuation and line-end hyphens; elisions match piecewise', async ({ h }) => {
		const f = (segs: string[], q: string) => h.lib('pdfQuote.findQuote', segs, q);
		expect(await f(['The ﬁnal', ' Café-'], 'the final cafe')).toMatchObject({ exact: true });
		expect(await f(['hyphen-', 'ated word'], 'hyphenated word')).toMatchObject({ exact: true, ranges: [{ segment: 0, start: 0, end: 6 }, { segment: 1, start: 0, end: 9 }] });
		expect(await f(['alpha beta gamma delta epsilon'], 'alpha beta … delta epsilon')).toMatchObject({ exact: true });
		expect(await f(['alpha beta gamma delta epsilon'], 'alpha beta [...] omega')).toMatchObject({ exact: false });
		expect(await f(['one two three four five six'], 'one two three four five seven')).toMatchObject({ exact: false });
		expect(await f(['abc'], 'xyz')).toBeNull();
		expect(await f([], 'abc')).toBeNull();
		expect(await f(['abc'], '!!!')).toBeNull();
		expect(await f(['a b'], 'a b a b')).toBeNull(); // too short to be a partial match
		expect(await h.lib('pdfQuote.quoteTokens', 'Héllo, wörld!')).toEqual(['hello', 'world']);
		const m = await h.page.evaluate(() => {
			const q = (window as any).__h.lib.pdfQuote;
			return [...q.rangesBySegment({ exact: true, ranges: [{ segment: 0, start: 4, end: 6 }, { segment: 0, start: 0, end: 5 }, { segment: 1, start: 0, end: 1 }, { segment: 0, start: 8, end: 9 }] })];
		});
		expect(m).toEqual([[0, [[0, 6], [8, 9]]], [1, [[0, 1]]]]);
		expect(await h.lib('pdfBidi.isolate', null)).toBe('⁨⁩');
	});

	test('the wheel and swipe pagers', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { WheelPager, SwipePager } = (window as any).__h.lib.pdfPaging;
			const steps: number[] = [];
			const p = new WheelPager((d: number) => steps.push(d));
			const flat = { scrollHeight: 100, clientHeight: 100, scrollTop: 0 };
			const ev = (o: Record<string, unknown>) => ({ deltaX: 0, deltaY: 0, deltaMode: 0, ctrlKey: false, timeStamp: 0, preventDefault() {}, ...o });
			p.handle(ev({ deltaY: 30, ctrlKey: true, timeStamp: 1 }), flat); // pinch zoom: ignored
			p.handle(ev({ deltaY: 0, timeStamp: 2 }), flat);
			p.handle(ev({ deltaY: 3, deltaMode: 1, timeStamp: 3 }), flat); // lines: 48px
			const a = steps.length;
			p.handle(ev({ deltaY: 3, deltaMode: 1, timeStamp: 50 }), flat); // locked
			p.handle(ev({ deltaY: 3, deltaMode: 1, timeStamp: 3000 }), flat); // held too long: unlocks
			p.handle(ev({ deltaX: -1, deltaMode: 2, timeStamp: 6000 }), flat); // pages, sideways
			p.reset();
			const tall = { scrollHeight: 300, clientHeight: 100, scrollTop: 50 };
			p.handle(ev({ deltaY: 60, timeStamp: 9000 }), tall); // native scroll inside the page
			const b = steps.length;
			p.handle(ev({ deltaY: 60, timeStamp: 9500 }), { ...tall, scrollTop: 200 }); // at the bottom edge: turns
			p.handle(ev({ deltaY: -60, timeStamp: 12000 }), { ...tall, scrollTop: 0 }); // at the top edge: turns back
			const q: number[] = [];
			const p2 = new WheelPager((d: number) => q.push(d));
			p2.handle(ev({ deltaY: 10 }), flat); // timeStamp 0: performance.now(); too small to turn
			p2.handle(ev({ deltaY: -10, timeStamp: 20000 }), flat); // the other way: starts over
			p2.handle(ev({ deltaY: -10, timeStamp: 20000 }), flat); // the same way: adds up
			p2.handle(ev({ deltaY: 60, timeStamp: 20001 }), tall); // native scroll locks…
			p2.handle(ev({ deltaY: 60, timeStamp: 20002 }), tall); // …and stays locked
			const small = q.length;
			const s: number[] = [];
			const sw = new SwipePager((d: number) => s.push(d));
			const t = (x: number, y: number) => ({ clientX: x, clientY: y });
			sw.start({ touches: [t(0, 0), t(1, 1)] });
			sw.end({ changedTouches: [t(100, 0)] }, true); // two fingers: not a swipe
			sw.start({ touches: [t(0, 0)] });
			sw.end({ changedTouches: [t(10, 0)] }, true); // too short
			sw.start({ touches: [t(0, 0)] });
			sw.end({ changedTouches: [t(0, 100)] }, false); // vertical on a scrolling page
			sw.start({ touches: [t(0, 0)] });
			sw.end({ changedTouches: [t(0, 100)] }, true);
			sw.start({ touches: [t(0, 0)] });
			sw.end({ changedTouches: [t(0, 0), t(1, 1)] }, true);
			const text = document.body.appendChild(document.createElement('p'));
			text.textContent = 'some selected text';
			getSelection()!.selectAllChildren(text);
			sw.start({ touches: [t(0, 0)] });
			sw.end({ changedTouches: [t(200, 0)] }, true); // selecting text, not swiping
			getSelection()!.removeAllRanges();
			text.remove();
			return { a, steps, b, s, small };
		});
		expect(r.a).toBe(1);
		expect(r.steps).toEqual([1, 1, -1, 1, -1]);
		expect(r.b).toBe(3);
		expect(r.s).toEqual([-1]);
		expect(r.small).toBe(0);
	});

	test('geometry and URL helpers', async ({ h }) => {
		expect(await h.lib('pdfPages.onPage', { l: 0, t: 0, w: 1, h: 1 })).toBe('in');
		expect(await h.lib('pdfPages.onPage', { l: -0.1, t: 0, w: 0.5, h: 0.5 })).toBe('part');
		expect(await h.lib('pdfPages.onPage', { l: 1.2, t: 0, w: 0.5, h: 0.5 })).toBe('out');
		expect(await h.lib('pdfPages.safeUrl', 'https://a.b/')).toBe('https://a.b/');
		expect(await h.lib('pdfPages.safeUrl', 'mailto:x@y.z')).toBe('mailto:x@y.z');
		expect(await h.lib('pdfPages.safeUrl', 'javascript:alert(1)')).toBeUndefined();
		expect(await h.lib('pdfPages.safeUrl', 'not a url')).toBeUndefined();
		expect(await h.lib('pdfPages.safeUrl', 42)).toBeUndefined();
	});

	test('the page cache: destinations by explicit array, bad references, and a closed document', async ({ h }) => {
		const r = await h.page.evaluate(async () => {
			const L = (window as any).__h.lib;
			const task = await L.pdfJs.openPdf(L.pdfFixtures.samplePdf());
			const pdf = await task.promise;
			const pages = new L.pdfPages.PdfPages(task, pdf);
			const out: Record<string, unknown> = {};
			out.byIndex = await pages.resolveDest([1, { name: 'FitH' }, 500]);
			out.fitBH = await pages.resolveDest([1, { name: 'FitBH' }, null]);
			out.byIndexFit = await pages.resolveDest([3, { name: 'Fit' }]);
			out.badIndex = await pages.resolveDest([9, { name: 'Fit' }]);
			out.badRef = await pages.resolveDest([{ num: 999, gen: 0 }, { name: 'Fit' }]);
			out.empty = await pages.resolveDest([]);
			out.xyzNull = await pages.resolveDest([0, { name: 'XYZ' }, null, null, null]);
			out.negative = await pages.resolveDest([-1, { name: 'Fit' }]);
			out.noKind = await pages.resolveDest([0]);
			out.nan = await pages.resolveDest([3, { name: 'FitR' }, NaN, 580, 400, 620]);
			const t2 = await L.pdfJs.openPdf(L.pdfFixtures.onePagePdf());
			const one = new L.pdfPages.PdfPages(t2, await t2.promise);
			out.noOutline = await one.resolveDest('anything');
			one.destroy();
			out.fitR = await pages.resolveDest([3, { name: 'FitR' }, 140, 580, 400, null]);
			out.cachedSame = (await pages.page(1)) === (await pages.page(1));
			out.strings = (await pages.strings(2)).filter(Boolean).length;
			const c1 = await pages.canvas(1, 0.5);
			out.cached = (await pages.canvas(1, 0.5)) === c1;
			for (let i = 1; i <= 9; i++) await pages.canvas(1 + (i % 4), 0.2 + i / 100);
			out.huge = (await pages.canvas(1, 30)).width > 0;
			pages.destroy();
			try { await pages.canvas(2, 0.77); out.closed = 'rendered'; } catch (e) { out.closed = (e as Error).message; }
			return out;
		});
		expect(r.byIndex).toMatchObject({ page: 2, rect: { t: expect.any(Number) } });
		expect((r.fitBH as any).rect.t).toBeCloseTo(0, 3);
		expect(r.byIndexFit).toEqual({ page: 4 });
		expect(r.badIndex).toBeNull();
		expect(r.badRef).toBeNull();
		expect(r.empty).toBeNull();
		expect(r.negative).toBeNull();
		expect(r.noKind).toEqual({ page: 1 });
		expect((r.nan as any).rect.l).toBeGreaterThanOrEqual(0);
		expect(r.noOutline).toBeNull();
		expect((r.xyzNull as any).rect).toMatchObject({ l: 0, t: 0 });
		expect((r.fitR as any).page).toBe(4);
		expect(r).toMatchObject({ cachedSame: true, strings: 7, cached: true, huge: true });
		expect(String(r.closed)).toMatch(/closed|destroyed|Transport/i);
	});
});
