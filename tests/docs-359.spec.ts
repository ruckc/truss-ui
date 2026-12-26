import { test as base, expect } from './fixtures';
import type { Locator, Page } from '@playwright/test';

// #359: the docs site (src/routes/(app)/docs) opens its playgrounds in English, the docs' own CSS does not reach into components
// (`.doc .cols` used to match TimeList's columns and stack the hour, minute and AM/PM wheels), and a time popup is as wide as its
// columns, not as wide as its field. tests/global-setup.ts warms the docs routes on the server.

const VIEWPORT = { width: 1100, height: 900 };

/**
 * One docs page per worker, like the harness's shared page: in dev a fresh browser context fetches the library's modules one
 * by one, so the page is loaded once and the tests move between docs pages with SvelteKit's client router.
 */
const test = base.extend<{ docPage: Page }, { docShared: Page }>({
	docShared: [async ({ browser }, use, info) => {
		const ctx = await browser.newContext({ baseURL: info.project.use.baseURL, viewport: VIEWPORT });
		const page = await ctx.newPage();
		await page.goto('/docs/list/');
		await page.locator('.doc-live > *').first().waitFor({ state: 'attached' }); // hydrated: the client router is live
		await use(page);
		await ctx.close();
	}, { scope: 'worker' }],
	docPage: async ({ docShared }, use) => {
		await use(docShared);
		// put back what a test changed on the shared page
		await docShared.keyboard.press('Escape');
		const vp = docShared.viewportSize();
		if (vp?.width !== VIEWPORT.width || vp?.height !== VIEWPORT.height) await docShared.setViewportSize(VIEWPORT);
	}
});

/** Moves to a docs page with the client router and waits for `ready` (by default, the playground's mounted preview). */
async function openDoc(page: Page, path: string, ready = '.doc-live > *') {
	// already there (an earlier test in this worker): go by the index, so the page and its playground start fresh
	if (new URL(page.url()).pathname === path && path !== '/docs/') await openDoc(page, '/docs/', '.doc-cols');
	await page.evaluate((href) => {
		const a = Object.assign(document.createElement('a'), { href });
		document.body.append(a);
		a.click();
		a.remove();
	}, path);
	await expect(page).toHaveURL((u) => u.pathname === path);
	await expect(page.locator(ready).first()).toBeAttached();
}

type Box = { x: number; y: number; width: number; height: number };
const box = (l: Locator) => l.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
const inside = (a: Box, b: Box) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.width <= b.x + b.width + 0.5 && a.y + a.height <= b.y + b.height + 0.5;

/**
 * Opens the time popup whose button is `button` and checks what a reader sees: the hour, minute and AM/PM columns in one row,
 * side by side without overlapping, a popup about as wide as those columns (not the field), the Now and Done buttons inside it,
 * and all of it on screen.
 */
async function timePopup(page: Page, button: Locator, label: string, rtl = false) {
	await button.click();
	const cols = [`${label} hours`, `${label} minutes`, `${label} AM or PM`].map((name) => page.getByRole('listbox', { name, exact: true }));
	for (const c of cols) await expect(c).toBeVisible();
	const popup = page.locator('[data-tr-popover]').filter({ has: cols[0] });
	// the popup is placed (and animates in) after it opens: read the layout once two reads in a row agree
	const read = async () => [await box(popup), ...(await Promise.all(cols.map(box)))];
	let last = '';
	await expect.poll(async () => { const now = JSON.stringify(await read()); const settled = now === last; last = now; return settled; }, { intervals: [50, 100, 100, 200] }).toBe(true);
	const [pop, h, m, p] = JSON.parse(last) as Box[];
	// one row, in reading order (right to left in RTL), no overlap
	expect(Math.abs(m.y - h.y)).toBeLessThanOrEqual(1);
	expect(Math.abs(p.y - h.y)).toBeLessThanOrEqual(1);
	const [a, b, c] = rtl ? [p, m, h] : [h, m, p];
	expect(b.x).toBeGreaterThanOrEqual(a.x + a.width);
	expect(c.x).toBeGreaterThanOrEqual(b.x + b.width);
	// sized to its content: the columns plus the panel's padding, whatever the width of the field
	expect(pop.width).toBeLessThan(320);
	expect(pop.width).toBeLessThan(c.x + c.width - a.x + 48);
	for (const c of [h, m, p]) expect(inside(c, pop)).toBe(true);
	for (const name of ['Now', 'Done']) expect(inside(await box(popup.getByRole('button', { name, exact: true })), pop)).toBe(true);
	const vw = page.viewportSize()!.width;
	expect(pop.x).toBeGreaterThanOrEqual(0);
	expect(pop.x + pop.width).toBeLessThanOrEqual(vw);
	return { pop, field: await box(button.locator('xpath=ancestor::*[contains(@class,"tr-control")][1]')) };
}

test.describe('docs (#359)', () => {
	test('TimePicker page: the popup is a compact row of columns under the clock button', async ({ docPage: page }) => {
		await openDoc(page, '/docs/time-picker/');
		const stage = page.getByRole('region', { name: 'Live preview of TimePicker' });
		await expect(stage.getByRole('combobox', { name: 'At', exact: true })).toHaveValue('2:30 PM');
		const { pop, field } = await timePopup(page, stage.getByRole('button', { name: 'Choose time' }), 'At');
		// the playground's field is much wider than the popup, which lines up with its end (the clock button)
		expect(field.width).toBeGreaterThan(pop.width * 1.5);
		expect(Math.abs(pop.x + pop.width - (field.x + field.width))).toBeLessThanOrEqual(1);
	});

	test('RRuleInput page: the time popups in the playground and the Daily recipe', async ({ docPage: page }) => {
		await openDoc(page, '/docs/rrule-input/');
		const stage = page.getByRole('region', { name: 'Live preview of RRuleInput' });
		await expect(stage.getByRole('combobox', { name: 'At', exact: true })).toHaveValue('7:00 AM');
		await timePopup(page, stage.getByRole('button', { name: 'Choose time' }), 'At');
		await page.keyboard.press('Escape');
		await expect(page.getByRole('listbox', { name: 'At hours' })).toHaveCount(0);
		// the Daily recipe: one time a day, in a TimePicker
		const recipe = page.getByRole('group', { name: 'Backup' });
		await expect(recipe.getByRole('combobox', { name: 'Repeat' })).toContainText('Daily');
		await expect(recipe.getByRole('combobox', { name: 'At', exact: true })).toHaveValue('6:30 AM');
		await expect(recipe.locator('.summary')).toHaveText(/^Daily at 6:30\sAM ET$/);
		await expect(recipe.getByRole('group', { name: 'Hours' })).toHaveCount(0);
		await timePopup(page, recipe.getByRole('button', { name: 'Choose time' }), 'At');
	});

	test('RRuleInput page: the Yearly recipe (#407)', async ({ docPage: page }) => {
		await openDoc(page, '/docs/rrule-input/');
		const holiday = page.getByRole('group', { name: 'Holiday shutdown' });
		await expect(holiday.getByRole('combobox', { name: 'Repeat' })).toContainText('Yearly');
		await expect(holiday.getByRole('group', { name: 'Months' }).getByRole('button', { pressed: true })).toHaveText(['Nov']);
		await expect(holiday.locator('.summary')).toHaveText(/^Yearly on the fourth Thursday in November at 12:00\sPM ET$/);
		const service = page.getByRole('group', { name: 'Boiler service' });
		await expect(service.getByRole('group', { name: 'Months' }).getByRole('button', { pressed: true })).toHaveText(['Mar', 'Sep']);
		await expect(service.locator('.summary')).toHaveText(/^Yearly on day 1 in March and September at 8:00\sAM /);
	});

	test('a phone-width viewport: the popup stays on screen', async ({ docPage: page }) => {
		await page.setViewportSize({ width: 375, height: 800 });
		await openDoc(page, '/docs/time-picker/');
		await timePopup(page, page.getByRole('region', { name: 'Live preview of TimePicker' }).getByRole('button', { name: 'Choose time' }), 'At');
	});

	test('the RRuleInput playground opens in English, and its labels switch turns French on', async ({ docPage: page }) => {
		await openDoc(page, '/docs/rrule-input/');
		const stage = page.getByRole('region', { name: 'Live preview of RRuleInput' });
		await expect(stage.getByRole('combobox', { name: 'Repeat', exact: true })).toContainText('Weekdays');
		await expect(stage).not.toContainText('Répéter');
		await expect(stage.locator('.summary')).toHaveText(/^Weekdays at 7:00\sAM ET$/);
		const labels = page.getByRole('group', { name: 'Options for RRuleInput' }).getByRole('switch', { name: 'labels', exact: true });
		await expect(labels).not.toBeChecked();
		await labels.check();
		await expect(stage.getByRole('combobox', { name: 'Répéter', exact: true })).toBeVisible();
		await expect(stage.locator('.summary')).toHaveText(/^En semaine à 7:00\sAM ET$/);
		// the time field's popup button is translated too (RRuleInput's `time` labels)
		await expect(stage.getByRole('button', { name: 'Choisir l’heure' })).toBeVisible();
	});

	test('HistoricalDateInput page (#408): the recipe reads typed dates and shows the stored EDTF and its range', async ({ docPage: page }) => {
		await openDoc(page, '/docs/historical-date-input/');
		await expect(page.getByRole('region', { name: 'Live preview of HistoricalDateInput' }).getByRole('textbox')).toHaveCount(1);
		const demo = page.locator('.demo').first();
		const born = demo.getByRole('textbox', { name: 'Born', exact: true });
		await expect(born).toHaveValue('about 1850');
		await expect(demo.getByText('Understood as: about 1850 (1845–1855)')).toBeVisible();
		const out = demo.locator('pre');
		await expect(out).toContainText('historicalRangeLabel(born, died, lifespan) = "about 1850 – spring 1921"');
		await born.fill('between 1850 and 1855');
		await expect(out).toContainText('born = "1850/1855"');
		await expect(out).toContainText('edtfRange(born) = {"earliest":"1850-01-01","latest":"1855-12-31"}');
		// #417: bind:valid tells text it cannot read from an empty field
		await expect(out).toContainText('valid (born) = true');
		await born.fill('sometime');
		await expect(out).toContainText('valid (born) = false');
		await born.fill('');
		await expect(out).toContainText('valid (born) = true');
	});

	test('the Pagination playground opens in English, and its labels switch turns French on', async ({ docPage: page }) => {
		await openDoc(page, '/docs/pagination/');
		const pager = page.getByRole('region', { name: 'Live preview of Pagination' });
		await expect(pager.getByRole('button', { name: 'Next page' })).toBeVisible();
		await expect(pager.getByRole('button', { name: 'Page suivante' })).toHaveCount(0);
		const labels = page.getByRole('group', { name: 'Options for Pagination' }).getByRole('switch', { name: 'labels', exact: true });
		await expect(labels).not.toBeChecked();
		await labels.check();
		await expect(pager.getByRole('button', { name: 'Page suivante' })).toBeVisible();
		await expect(pager.getByRole('button', { name: 'Next page' })).toHaveCount(0);
	});

	test('docs prose styles stay out of components: the index cards, a List, the playground controls', async ({ docPage: page }) => {
		await openDoc(page, '/docs/', '.doc-cols');
		const grid = page.locator('.doc-cols').first();
		expect(await grid.evaluate((e) => getComputedStyle(e).display)).toBe('grid');
		const cards = grid.locator(':scope > *');
		const [a, b] = [await box(cards.nth(0)), await box(cards.nth(1))];
		expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1); // side by side at 1100px
		expect(b.x).toBeGreaterThan(a.x);
		// a card's summary is the Card's own paragraph: no docs max-width on it
		expect(await grid.locator('p').first().evaluate((e) => getComputedStyle(e).maxWidth)).toBe('none');
		// the docs' own paragraphs keep theirs
		expect(await page.locator('.doc > p.doc-lede').evaluate((e) => getComputedStyle(e).maxWidth)).not.toBe('none');

		await openDoc(page, '/docs/list/');
		const items = page.locator('.doc-live li');
		await expect(items.first()).toBeAttached();
		for (const mw of await items.evaluateAll((els) => els.map((e) => getComputedStyle(e).maxWidth))) expect(mw).toBe('none');
		// a playground Select's popup list: its items are the Select's, not docs prose
		await page.getByRole('group', { name: 'Options for List' }).getByRole('combobox', { name: 'gap' }).click();
		const options = page.getByRole('listbox').last().getByRole('option');
		await expect(options.first()).toBeVisible();
		expect(await options.first().evaluate((e) => getComputedStyle(e).maxWidth)).toBe('none');
		// the docs' own prev/next links keep the docs link colour
		const primary = await page.evaluate(() => {
			const s = document.createElement('span');
			s.style.color = 'var(--tr-primary)';
			document.querySelector('.doc')!.append(s);
			const c = getComputedStyle(s).color;
			s.remove();
			return c;
		});
		expect(await page.locator('.doc > nav.pn a').first().evaluate((e) => getComputedStyle(e).color)).toBe(primary);
	});

	test('a code block inside a docs list item is a block, not an inline code chip', async ({ docPage: page }) => {
		await openDoc(page, '/docs/packages/', '.doc > :is(ul, ol) pre code');
		const code = page.locator('.doc > :is(ul, ol) pre code').first();
		await expect(code).toBeAttached();
		expect(await code.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
	});
});

test('a TimePicker in a 900px field opens a popup sized to its columns, at the end of the field', async ({ h }) => {
	await h.mount('TimePicker', { label: true, hour12: true, value: '14:30' }, { width: 900 });
	const field = await box(h.stage.locator('.tr-control'));
	expect(field.width).toBeGreaterThan(800);
	const { pop } = await timePopup(h.page, h.stage.getByRole('button', { name: 'Choose time' }), 'At');
	expect(Math.abs(pop.x + pop.width - (field.x + field.width))).toBeLessThanOrEqual(1);
});


// the presets + calendar + times row needs about 740px: narrower, the time lists wrap below the calendar instead of running off
// screen (main cut the end time off up to ~745px), and the visual order stays the tab order (presets, calendar, times)
// fr: long AM/PM labels ('après-midi') make each time list wider, so at 375px the two lists wrap onto rows of their own
for (const [vw, fr] of [[375, false], [375, true], [640, false], [700, false], [900, false]] as const) {
	test(`a DateTimeRangePicker in a ${vw}px viewport keeps its time lists on screen${fr ? ' (French AM/PM labels)' : ''}`, async ({ h }) => {
		await h.page.setViewportSize({ width: vw, height: 900 });
		await h.mount('DateTimeRangePicker', { label: true, presets: true, hour12: true, step: 15, value: { start: '2026-03-10T09:00', end: '2026-03-12T17:30' } }, { width: Math.min(vw - 40, 600), props: fr ? { labels: { list: { am: 'matin', pm: 'après-midi' } } } : {} });
		await h.page.getByRole('button', { name: 'Choose date and time range' }).click();
		const pop = h.page.locator('[data-tr-popover]').last();
		const parts = [pop.locator('.presets'), pop.getByRole('grid').first(), h.page.getByRole('listbox', { name: 'Start time hours' }), h.page.getByRole('listbox', { name: 'End time AM or PM' })];
		for (const l of parts) await expect(l).toBeVisible();
		let last = '';
		await expect.poll(async () => { const now = JSON.stringify(await Promise.all([pop, ...parts].map(box))); const same = now === last; last = now; return same; }, { intervals: [50, 100, 100, 200] }).toBe(true);
		const [p, presets, cal, start, end] = JSON.parse(last) as Box[];
		for (const b of [start, end]) {
			expect(b.x).toBeGreaterThanOrEqual(0);
			expect(b.x + b.width).toBeLessThanOrEqual(vw);
			expect(inside(b, p)).toBe(true);
		}
		// reading order: presets before the calendar, the calendar before the times (beside it, or on a row below)
		expect(presets.x + presets.width <= cal.x + 1 || presets.y + presets.height <= cal.y + 1).toBe(true);
		expect(cal.x + cal.width <= start.x + 1 || cal.y + cal.height <= start.y + 1).toBe(true);
	});
}

// the AM/PM column grows to fit its labels (main's was 52px, a fixed 48px clipped them): Spanish, German and the harness French
for (const [lang, am, pm] of [['es', 'a. m.', 'p. m.'], ['de', 'vorm.', 'nachm.'], ['fr', 'matin', 'après-midi']] as const) {
	test(`the AM/PM column fits ${lang} labels on one line (${am} / ${pm})`, async ({ h }) => {
		await h.mount('TimePicker', { label: true, hour12: true, value: '14:30' }, { width: 320, props: { labels: { list: { am, pm } } } });
		await h.stage.getByRole('button', { name: 'Choose time' }).click();
		const col = h.page.getByRole('listbox', { name: 'At AM or PM' });
		await expect(col.getByRole('option', { name: pm })).toBeVisible();
		const fit = await col.evaluate((c) => [c, ...c.querySelectorAll('button')].map((e) => {
			const range = document.createRange();
			range.selectNodeContents(e);
			const lines = e instanceof HTMLButtonElement ? range.getClientRects().length : 1;
			return { text: e.textContent, clipped: e.scrollWidth > e.clientWidth, lines };
		}));
		for (const f of fit) expect(f, `${f.text}`).toMatchObject({ clipped: false, lines: 1 });
		// the hour and minute columns keep their fixed width
		for (const name of ['At hours', 'At minutes']) expect((await box(h.page.getByRole('listbox', { name }))).width).toBe(56);
	});
}

test('right to left: the time popup lines up with the clock button, at the field\'s left end', async ({ h }) => {
	await h.stage.evaluate((el) => ((el as HTMLElement).dir = 'rtl'));
	try {
		await h.mount('TimePicker', { label: true, hour12: true, value: '14:30' }, { width: 900 });
		const field = await box(h.stage.locator('.tr-control'));
		const clock = await box(h.stage.getByRole('button', { name: 'Choose time' }));
		expect(clock.x).toBeLessThan(field.x + field.width / 2); // the trailing button is on the left in RTL
		const { pop } = await timePopup(h.page, h.stage.getByRole('button', { name: 'Choose time' }), 'At', true);
		expect(Math.abs(pop.x - field.x)).toBeLessThanOrEqual(1);
	} finally {
		await h.stage.evaluate((el) => (el as HTMLElement).removeAttribute('dir'));
	}
});
