import { test, expect } from './fixtures';

/**
 * #377: the worker's page is shared by every test it runs, so what one test leaves on `#stage` or <html> reaches the next.
 * An RTL test that forgot its cleanup made later layout tests fail with the same wrong numbers every time. The fixture's
 * reset() must put both back, whatever the test did. Serial: the second test has to run after the first, in the same worker.
 */
test.describe.configure({ mode: 'serial' });

let worker = -1;

test('a test leaves #stage and <html> right to left, in French, with a class, a theme and a style', async ({ h }, info) => {
	worker = info.workerIndex;
	await h.mount('Button', {});
	await h.stage.evaluate((el: HTMLElement) => {
		el.dir = 'rtl';
		el.lang = 'fr';
		el.classList.add('leaked');
		el.setAttribute('data-truss-theme', 'architectural');
		el.setAttribute('data-density', 'compact');
		el.style.direction = 'rtl';
		el.style.fontSize = '30px';
	});
	await h.page.evaluate(() => { document.documentElement.dir = 'rtl'; document.documentElement.lang = 'fr'; });
	expect(await h.stage.evaluate((el) => getComputedStyle(el).direction)).toBe('rtl');
	// no cleanup on purpose
});

test('the next test starts left to right, with the stage and the page as the harness made them', async ({ h }, info) => {
	expect(info.workerIndex, 'same worker as the test before').toBe(worker);
	const stage = await h.stage.evaluate((el: HTMLElement) => ({
		attrs: el.getAttributeNames().sort(),
		dir: el.dir,
		lang: el.lang,
		className: el.className,
		style: el.getAttribute('style'),
		direction: getComputedStyle(el).direction
	}));
	expect(stage).toEqual({ attrs: ['data-ready', 'id', 'style'], dir: '', lang: '', className: '', style: 'padding: 24px; min-height: 200px;', direction: 'ltr' });
	const html = await h.page.evaluate(() => ({ dir: document.documentElement.getAttribute('dir'), lang: document.documentElement.getAttribute('lang') }));
	expect(html).toEqual({ dir: null, lang: 'en' });
	await h.mount('Button', {});
	expect(await h.stage.locator('.tr-btn').first().evaluate((el) => getComputedStyle(el).direction)).toBe('ltr');
});
