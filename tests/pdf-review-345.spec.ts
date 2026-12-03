import { test, expect, expectNoAxeViolations, type Harness } from './fixtures';
import { knownAxe } from './axe-known';

/**
 * #345 (phase 2): the review workflow of @ruckc/truss-pdf. ReviewPanel (standalone beside a PdfViewer, or with a stand-in viewer) and PdfReview
 * (viewer and panel in a SplitPane) over the integrity findings of src/harness/pdf-fixtures.ts. Open, in list order: js (Document), f-heading,
 * f-fox (page 1), f-half (page 2); f-clause is accepted, f-crop dismissed. The harness host updates `items` after an action.
 */

const R = '.tr-review';
const V = '[data-testid="pdf"]';
const ISO = (s: string) => `⁨${s}⁩`;
/** The title of f-fox, with a right-to-left override inside. */
const FOX = 'Prompt \u202Eedirrevo\u202C injection';
const row = (h: Harness, id: string) => h.page.locator(`${R} li[data-item-id="${id}"] .item`);
const rowIds = (h: Harness) => h.page.locator(`${R} li[data-item-id]`).evaluateAll((ls) => ls.map((l) => l.getAttribute('data-item-id')));
const headings = (h: Harness) => h.page.locator(`${R} .group h3`).allTextContents();
const live = (h: Harness) => h.page.locator(`${R} [role="status"]`);
const pos = (h: Harness) => h.page.locator(`${R} .nav .pos`);
const btn = (h: Harness, name: string | RegExp) => h.page.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (h: Harness) => h.page.getByRole('alertdialog');
const call = (h: Harness, ...a: unknown[]) => h.page.evaluate((x) => (window as any).__h.call('call', ...x), a);

/** Waits until page `n` of the viewer is on screen with its text layer. */
async function ready(h: Harness, n = 1) {
	await expect(h.page.locator(`${V} .page[data-page="${n}"] .textLayer span`).first()).toBeAttached({ timeout: 15_000 });
}
async function mount(h: Harness, combo: Record<string, unknown> = {}, opts: Parameters<Harness['mount']>[2] = {}) {
	await h.mount('PdfReview', { filters: true, ...combo }, opts);
	await ready(h);
}
/** Selects an item by clicking its row, and waits for it. */
async function pick(h: Harness, id: string) {
	await row(h, id).click();
	await expect.poll(() => h.val('current')).toBe(id);
}
const statusOf = async (h: Harness, id: string) => ((await h.val('items')) as { id: string; status: string }[]).find((f) => f.id === id)?.status;

test.describe('the list', () => {
	test('groups the items by page, after a Document group for those without one, in the filter', async ({ h }) => {
		await mount(h);
		expect(await headings(h)).toEqual(['Document', 'Page 1', 'Page 2']);
		expect(await rowIds(h)).toEqual(['js', 'f-heading', 'f-fox', 'f-half']);
		// each group is a list named by its heading; the titles and descriptions are bidi-isolated text
		await expect(h.page.getByRole('list', { name: 'Page 1' }).getByRole('listitem')).toHaveCount(2);
		await expect(row(h, 'f-fox').locator('.title bdi')).toHaveText(FOX);
		await expect(row(h, 'js').locator('.desc bdi')).toHaveText('Runs when the file opens');
		await expect(row(h, 'f-fox').locator('.desc')).toHaveCount(0);
		await expect(row(h, 'js').getByText('Open', { exact: true })).toBeVisible();
		// tones: the item's own, else warning
		await h.page.getByRole('radio', { name: 'All (6)' }).click();
		expect(await headings(h)).toEqual(['Document', 'Page 1', 'Page 2', 'Page 4']);
		expect(await rowIds(h)).toEqual(['js', 'f-heading', 'f-fox', 'f-clause', 'f-half', 'f-crop']);
		await expect(h.page.locator(`${R} li[data-item-id="f-clause"]`)).toHaveAttribute('data-tone', 'warning');
		await expect(h.page.locator(`${R} li[data-item-id="js"]`)).toHaveAttribute('data-tone', 'danger');
		expect(h.errors).toEqual([]);
	});

	test('filter segments carry their counts; picking one moves to its first item when the selection is not in it; an empty filter says so', async ({ h }) => {
		await mount(h, { current: 'f-fox' });
		const radios = h.page.locator(`${R} [role="radiogroup"] [role="radio"]`);
		await expect(radios).toHaveText(['Open (4)', 'Accepted (1)', 'Dismissed (1)', 'All (6)']);
		await expect(h.page.getByRole('radiogroup', { name: 'Filter' })).toBeVisible();
		await expect(radios.first()).toHaveAttribute('aria-checked', 'true');
		await h.page.getByRole('radio', { name: 'All (6)' }).click();
		expect(await h.val('filter')).toBe('all');
		expect(await h.val('current')).toBe('f-fox'); // still in the view
		await h.page.getByRole('radio', { name: 'Dismissed (1)' }).click();
		await expect.poll(() => h.val('current')).toBe('f-crop');
		await expect.poll(() => h.val('page')).toBe(4);
		// counts follow the items
		await h.set('items', ((await h.val('items')) as { status: string }[]).map((f) => ({ ...f, status: 'open' })));
		await expect(radios).toHaveText(['Open (6)', 'Accepted (0)', 'Dismissed (0)', 'All (6)']);
		await expect(h.page.locator(R)).toContainText('No items match this filter');
		expect(await h.val('current')).toBe(null);
		await expect(pos(h)).toHaveText('0 items');
		await h.page.getByRole('radio', { name: 'Accepted (0)' }).click(); // nothing to move to
		expect(await h.val('current')).toBe(null);
	});

	test('without filters there is one "All" segment; without items an empty state; a status without an entry shows as is', async ({ h }) => {
		await h.mount('ReviewPanel', {});
		await expect(h.page.locator(`${R} [role="radio"]`)).toHaveText(['All (6)']);
		await expect(row(h, 'js').getByText('open', { exact: true })).toBeVisible();
		await expect(pos(h)).toHaveText('6 items');
		await h.mount('ReviewPanel', { empty: true });
		await expect(h.page.locator(R)).toContainText('Nothing to review');
		await expect(btn(h, 'Next item')).toBeDisabled();
		await expect(btn(h, 'Previous item')).toBeDisabled();
	});
});

test.describe('navigation', () => {
	test('Previous / Next and the "n of m" indicator', async ({ h }) => {
		await mount(h);
		await expect(pos(h)).toHaveText('4 items');
		await btn(h, 'Next item').click();
		await expect.poll(() => h.val('current')).toBe('js');
		await expect(pos(h)).toHaveText('1 of 4');
		await expect(btn(h, 'Previous item')).toBeDisabled();
		await expect(row(h, 'js')).toHaveAttribute('aria-current', 'true');
		await btn(h, 'Next item').click();
		await btn(h, 'Next item').click();
		await btn(h, 'Next item').click();
		await expect.poll(() => h.val('current')).toBe('f-half');
		await expect(pos(h)).toHaveText('4 of 4');
		await expect(btn(h, 'Next item')).toBeDisabled();
		await btn(h, 'Previous item').click();
		await expect.poll(() => h.val('current')).toBe('f-fox');
		await expect(btn(h, 'Next item')).toHaveAttribute('aria-keyshortcuts', 'J ]');
		await expect(btn(h, 'Previous item')).toHaveAttribute('aria-keyshortcuts', 'K [');
		// the instance methods
		await call(h, 'next');
		await expect.poll(() => h.val('current')).toBe('f-half');
		await call(h, 'previous');
		await expect.poll(() => h.val('current')).toBe('f-fox');
	});

	test('j / k and ] / [ anywhere in the review, but not while typing (text field, textarea, contenteditable) nor with a modifier', async ({ h }) => {
		await mount(h);
		await row(h, 'js').focus();
		const press = async (key: string, want: string | null) => {
			await h.page.keyboard.press(key);
			await expect.poll(() => h.val('current')).toBe(want);
		};
		await press('j', 'js'); // nothing selected yet: the first
		await press('j', 'f-heading');
		await press(']', 'f-fox');
		await press('k', 'f-heading');
		await press('[', 'js');
		await press('[', 'js'); // clamped
		await press('Control+j', 'js');
		await press('x', 'js'); // other keys do nothing
		// from inside the viewer (its page area) too
		await h.page.locator(`${V} .stage`).focus();
		await press('j', 'f-heading');
		await press('ArrowRight', 'f-heading'); // the viewer's own key (it turns the page)
		await expect.poll(() => h.val('page')).toBe(2);
		// typing guard: the viewer's page box, a textarea, a contenteditable
		await h.page.getByRole('textbox', { name: 'Page number' }).focus();
		await press('j', 'f-heading');
		await h.page.evaluate(() => {
			const root = document.querySelector('.tr-review')!;
			root.insertAdjacentHTML('beforeend', '<textarea data-testid="ta" aria-label="t"></textarea><div data-testid="ce" contenteditable="true" aria-label="c" role="note">x</div>');
		});
		await h.page.getByTestId('ta').focus();
		await press('j', 'f-heading');
		await expect(h.page.getByTestId('ta')).toHaveValue('j');
		await h.page.getByTestId('ce').focus();
		await press('k', 'f-heading');
		await h.page.evaluate(() => document.querySelectorAll('[data-testid="ta"], [data-testid="ce"]').forEach((e) => e.remove()));
		// handleKey can be fed from elsewhere (a window listener)
		const feed = (key: string) => h.page.evaluate((k) => (window as any).__h.call('call', 'handleKey', new KeyboardEvent('keydown', { key: k })), key);
		expect(await feed('j')).toBe(true);
		expect(await feed('q')).toBe(false);
		await expect.poll(() => h.val('current')).toBe('f-fox');
	});

	test('keys stay in their own review: with keys off nothing happens, and a standalone panel hears only its own keys', async ({ h }) => {
		await mount(h, {}, { props: { keys: false } });
		await row(h, 'js').focus();
		await h.page.keyboard.press('j');
		await h.settle(100);
		expect(await h.val('current')).toBe(null);

		await h.mount('PdfReview', { standalone: true, filters: true });
		await ready(h);
		await h.page.locator(`${V} .stage`).focus();
		await h.page.keyboard.press('j'); // the viewer is beside the panel, not inside it
		await h.settle(100);
		expect(await h.val('current')).toBe(null);
		await row(h, 'js').focus();
		await h.page.keyboard.press('j');
		await expect.poll(() => h.val('current')).toBe('js');
		// a checkbox is not a text field
		await h.mount('PdfReview', { standalone: true, filters: true, bulk: true });
		await ready(h);
		await h.page.getByRole('checkbox', { name: /Select .*Hidden text/ }).focus();
		await h.page.keyboard.press('j');
		await expect.poll(() => h.val('current')).toBe('js');
	});

	test('moving goes to the item: its annotation (scrolled into view and selected), its target, its page, or nowhere for a document item', async ({ h }) => {
		await mount(h);
		await pick(h, 'f-heading');
		await expect.poll(() => h.val('selected')).toBe('heading');
		await expect(h.page.locator(`${V} .ann[data-annotation-id="heading"]`)).toHaveAttribute('data-selected', 'true');
		await expect.poll(async () => (await h.events('navigate')).map((e) => e.args)).toEqual([['f-heading', 'found']]);
		await pick(h, 'f-half'); // a quote target, no annotation
		await expect.poll(() => h.val('page')).toBe(2);
		await ready(h, 2);
		expect(await h.val('selected')).toBe(null);
		await expect.poll(async () => (await h.events('navigate')).at(-1)?.args).toEqual(['f-half', 'found']);
		await expect(h.page.locator(`${V} .hl[data-kind="quote"]`).first()).toBeVisible();
		await pick(h, 'js'); // document-level: the viewer stays
		await h.settle(200);
		expect(await h.val('page')).toBe(2);
		expect((await h.events('navigate')).length).toBe(2);
		await h.page.getByRole('radio', { name: 'All (6)' }).click();
		await pick(h, 'f-crop'); // a page only
		await expect.poll(() => h.val('page')).toBe(4);
		await expect.poll(async () => (await h.events('navigate')).at(-1)?.args).toEqual(['f-crop', 'found']);
		// the host sets the selection: the viewer follows
		await h.set('current', 'f-clause');
		await expect.poll(() => h.val('page')).toBe(2);
		await expect.poll(() => h.val('selected')).toBe('clause');
		// the review's goTo is the viewer's
		expect(await call(h, 'goTo', { page: 3 })).toBe('found');
		await expect.poll(() => h.val('page')).toBe(3);
	});

	test('a click on an annotation in the viewer selects its item without moving the viewer again', async ({ h }) => {
		await mount(h);
		await h.page.locator(`${V} .ann[data-annotation-id="fox"] button`).click();
		await expect.poll(() => h.val('current')).toBe('f-fox');
		await expect(row(h, 'f-fox')).toHaveAttribute('aria-current', 'true');
		await expect(live(h)).toHaveText(`3 of 4: ${ISO(FOX)}`);
		expect(await h.events('navigate')).toEqual([]);
		// an annotation without an item (or one already selected) changes nothing
		await h.page.locator(`${V} .ann[data-annotation-id="right"] button`).click();
		await h.settle(100);
		expect(await h.val('current')).toBe('f-fox');
		await h.page.locator(`${V} .ann[data-annotation-id="fox"] button`).click();
		expect(await h.val('current')).toBe('f-fox');
	});

	test('a stand-in viewer gets the targets; without a viewer the panel still selects', async ({ h }) => {
		await h.mount('ReviewPanel', { viewer: true, filters: true });
		await row(h, 'f-heading').click();
		await expect.poll(async () => (await h.events('goTo')).map((e) => e.args[0])).toEqual([{ annotation: 'heading' }]);
		await row(h, 'f-half').click();
		await expect.poll(async () => (await h.events('goTo')).at(-1)?.args[0]).toEqual({ page: 2, quote: 'Second half of page two' });
		await h.mount('ReviewPanel', { current: 'f-half' });
		await expect(row(h, 'f-half')).toHaveAttribute('aria-current', 'true');
		await row(h, 'js').focus();
		await h.page.keyboard.press('j');
		await expect.poll(() => h.val('current')).toBe('f-crop');
	});
});

test.describe('actions', () => {
	test('the selected item offers the actions that apply, with their shortcuts', async ({ h }) => {
		await mount(h, { current: 'f-heading' });
		const acts = h.page.getByRole('group', { name: 'Actions' }).getByRole('button');
		await expect(acts).toHaveText(['Accept A', 'Dismiss D', 'Comment']);
		await expect(btn(h, 'Accept')).toHaveAttribute('aria-keyshortcuts', 'A');
		await expect(btn(h, 'Comment')).not.toHaveAttribute('aria-keyshortcuts');
		await h.page.getByRole('radio', { name: 'Accepted (1)' }).click();
		await expect.poll(() => h.val('current')).toBe('f-clause');
		await expect(acts).toHaveText(['Reopen ShiftR', 'Comment']);
	});

	test('a confirmation shows the title, message and excerpt (bidi-isolated) and asks for a note; Cancel runs nothing', async ({ h }) => {
		await mount(h, { current: 'f-fox' });
		await btn(h, 'Accept').click();
		await expect(dialog(h)).toBeVisible();
		await expect(dialog(h).getByRole('heading')).toHaveText('Send this text to the judges?');
		await expect(dialog(h)).toContainText('Accepted text is graded like the rest of the submission.');
		await expect(dialog(h).locator('.excerpt bdi')).toHaveText('The quick ‮kcab‬ brown fox');
		await expect(dialog(h).getByRole('textbox', { name: 'Note (optional)' })).toBeVisible();
		await btn(h, 'Cancel').click();
		await expect(dialog(h)).toBeHidden();
		expect(await h.events('action')).toEqual([]);
		// Escape cancels too
		await h.page.keyboard.press('a');
		await expect(dialog(h)).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(dialog(h)).toBeHidden();
		expect(await h.events('action')).toEqual([]);
		// confirmed with a note: onaction gets it, and the item leaves "Open"
		await btn(h, 'Accept').click();
		const note = dialog(h).getByRole('textbox', { name: 'Note (optional)' });
		await note.fill('Quoted from the brief');
		await note.press('j'); // typing in the dialog is not navigation
		expect(await h.val('current')).toBe('f-fox');
		await note.fill('Quoted from the brief');
		await btn(h, 'Send to judges').click();
		await expect.poll(async () => (await h.events('action')).map((e) => e.args)).toEqual([['accept', 'f-fox', { note: 'Quoted from the brief' }]]);
		await expect.poll(() => statusOf(h, 'f-fox')).toBe('accepted');
		await expect.poll(() => h.val('current')).toBe('f-half');
		await expect(live(h)).toHaveText(`Accept: ${ISO(FOX)}. 3 of 3: ${ISO('Tiny text')}`);
	});

	test('a required note (prefilled) keeps the confirm button disabled while empty; an action without confirmation runs at once', async ({ h }) => {
		await mount(h, { current: 'f-heading' });
		await row(h, 'f-heading').focus();
		await h.page.keyboard.press('d');
		await expect.poll(async () => (await h.events('action')).map((e) => e.args)).toEqual([['dismiss', 'f-heading', {}]]);
		await expect.poll(() => h.val('current')).toBe('f-fox');
		await expect(live(h)).toHaveText(`Dismiss: ${ISO('Hidden text')}. 2 of 3: ${ISO(FOX)}`);
		await h.page.getByRole('radio', { name: 'Dismissed (2)' }).click();
		await expect.poll(() => h.val('current')).toBe('f-heading');
		await row(h, 'f-heading').focus();
		await h.page.keyboard.press('Shift+R');
		await expect(dialog(h).getByRole('heading')).toHaveText('Reopen this finding?');
		const reason = dialog(h).getByRole('textbox', { name: 'Reason' });
		await expect(reason).toHaveValue('Needs another look');
		await expect(reason).toHaveAttribute('placeholder', 'Why reopen it?');
		const ok = dialog(h).getByRole('button', { name: 'Reopen' });
		await reason.fill('  ');
		await expect(ok).toBeDisabled();
		await reason.fill('Wrongly dismissed');
		await expect(ok).toBeEnabled();
		await ok.click();
		await expect.poll(async () => (await h.events('action')).at(-1)?.args).toEqual(['reopen', 'f-heading', { note: 'Wrongly dismissed' }]);
		await expect.poll(() => h.val('current')).toBe('f-crop');
		// an action whose item stays in the view: the selection stays
		await btn(h, 'Comment').click();
		await expect(dialog(h).getByRole('textbox', { name: 'Comment' })).toHaveValue('');
		await dialog(h).getByRole('button', { name: 'Comment' }).click();
		await expect.poll(async () => (await h.events('action')).at(-1)?.args).toEqual(['comment', 'f-crop', { note: '' }]);
		await expect(live(h)).toHaveText(`Comment: ${ISO('Text outside the crop box')}.`);
		expect(await h.val('current')).toBe('f-crop');
	});

	test('an async action makes the panel busy (keys and buttons off), and a failure shows a toast', async ({ h }) => {
		await mount(h, { current: 'f-heading' });
		await h.set('delay', 600);
		await row(h, 'f-heading').focus();
		await h.page.keyboard.press('d');
		const panel = h.page.locator(R);
		await expect(panel).toHaveAttribute('aria-busy', 'true');
		await expect(btn(h, 'Accept')).toBeDisabled();
		await h.page.keyboard.press('j'); // ignored while busy
		expect(await h.val('current')).toBe('f-heading');
		await expect(panel).not.toHaveAttribute('aria-busy');
		await expect.poll(() => h.val('current')).toBe('f-fox');
		await expect(live(h)).toHaveText(`Dismiss: ${ISO('Hidden text')}. 2 of 3: ${ISO(FOX)}`);

		await h.set('delay', 0);
		await h.set('fail', true);
		await h.page.locator(R).getByRole('button', { name: 'Dismiss', exact: true }).click();
		const toast = h.page.getByText('Dismiss failed: The server said no');
		await expect(toast.first()).toBeVisible();
		await expect(live(h)).toHaveText('Dismiss failed: The server said no');
		expect(await statusOf(h, 'f-fox')).toBe('open');
		expect(await h.val('current')).toBe('f-fox');
		await expect(h.page.locator(R).getByRole('button', { name: 'Dismiss', exact: true })).toBeEnabled();
		// a rejection that is not an Error shows as text
		await h.set('fail', 'Offline');
		await h.page.locator(R).getByRole('button', { name: 'Dismiss', exact: true }).click();
		await expect(live(h)).toHaveText('Dismiss failed: Offline');
		await h.set('fail', false);
	});
});

test.describe('auto-advance and stable selection', () => {
	test('in the middle the next item takes the place, at the end the previous one, and an emptied view says so', async ({ h }) => {
		await mount(h, { current: 'f-heading' });
		await row(h, 'f-heading').focus();
		await h.page.keyboard.press('d'); // middle: js, [f-heading], f-fox, f-half
		await expect.poll(() => h.val('current')).toBe('f-fox');
		await expect(pos(h)).toHaveText('2 of 3');
		await pick(h, 'f-half'); // the end
		await h.page.keyboard.press('d');
		await expect.poll(() => h.val('current')).toBe('f-fox');
		await expect(pos(h)).toHaveText('2 of 2');
		await h.page.keyboard.press('d');
		await expect.poll(() => h.val('current')).toBe('js');
		await h.page.keyboard.press('d');
		await expect.poll(() => h.val('current')).toBe(null);
		expect(await h.val('selected')).toBe(null);
		await expect(h.page.locator(R)).toContainText('No items match this filter');
		await expect(live(h)).toHaveText(`Dismiss: ${ISO('Active content: JavaScript action')}. No items left in this view`);
		await expect(h.page.getByRole('group', { name: 'Actions' })).toHaveCount(0);
		// the keys still work in the review (focus was kept inside it)
		expect(await h.page.evaluate(() => !!document.activeElement?.closest('.tr-pdf-review'))).toBe(true);
	});

	test('the selection follows its id when the host reorders, inserts or replaces items', async ({ h }) => {
		await mount(h, { current: 'f-fox' });
		await expect(pos(h)).toHaveText('3 of 4');
		const items = (await h.val('items')) as Record<string, unknown>[];
		const extra = { id: 'f-new', page: 1, title: 'New finding', status: 'open', kind: 'hidden' };
		await h.set('items', [extra, ...items.slice().reverse().map((f) => ({ ...f }))]);
		await expect(row(h, 'f-fox')).toHaveAttribute('aria-current', 'true');
		expect(await h.val('current')).toBe('f-fox');
		expect(await rowIds(h)).toEqual(['js', 'f-new', 'f-fox', 'f-heading', 'f-half']);
		await expect(pos(h)).toHaveText('3 of 5');
		// the item is removed by the host: the one in its place is selected
		await h.set('items', ((await h.val('items')) as { id: string }[]).filter((f) => f.id !== 'f-fox'));
		await expect.poll(() => h.val('current')).toBe('f-heading');
		await expect.poll(() => h.val('selected')).toBe('heading');
	});
});

test.describe('detail, announcements and labels', () => {
	test('the detail snippet renders host content for the selected item', async ({ h }) => {
		await mount(h, { current: 'f-heading' });
		await expect(h.page.getByTestId('detail')).toContainText('Kind: hidden');
		await expect(h.page.getByTestId('excerpt')).toHaveText('Page one heading');
		await pick(h, 'js');
		await expect(h.page.getByTestId('detail')).toHaveText('Kind: active');
		await mount(h, { current: 'f-heading', detail: false });
		await expect(h.page.getByTestId('detail')).toHaveCount(0);
	});

	test('navigation and actions are announced in a polite live region', async ({ h }) => {
		await mount(h);
		const region = live(h);
		await expect(region).toHaveAttribute('aria-live', 'polite');
		await expect(region).toHaveAttribute('aria-atomic', 'true');
		await btn(h, 'Next item').click();
		await expect(region).toHaveText(`1 of 4: ${ISO('Active content: JavaScript action')}`);
		await btn(h, 'Dismiss').click();
		await expect(region).toHaveText(`Dismiss: ${ISO('Active content: JavaScript action')}. 1 of 3: ${ISO('Hidden text')}`); // the outcome, then the item in its place
	});

	test('French labels', async ({ h }) => {
		await mount(h, { labels: true, current: 'f-heading', bulk: true });
		await expect(h.page.getByRole('region', { name: 'Revue' })).toBeVisible();
		await expect(h.page.getByRole('radiogroup', { name: 'Filtre' })).toBeVisible();
		await expect(btn(h, 'Élément suivant')).toBeVisible();
		await expect(btn(h, 'Élément précédent')).toBeVisible();
		await expect(pos(h)).toHaveText('2 sur 4');
		await expect(h.page.getByRole('group', { name: 'Navigation de la revue' })).toBeVisible();
		await expect(h.page.getByRole('group', { name: 'Actions groupées' })).toBeVisible();
		await expect(h.page.getByRole('checkbox', { name: 'Tout sélectionner' })).toBeVisible();
		await expect(h.page.getByRole('separator', { name: 'Redimensionner le panneau de revue' })).toBeAttached();
		await expect(live(h)).toHaveText(`2 sur 4 : ${ISO('Hidden text')}`);
		await btn(h, 'Accept').click();
		await expect(dialog(h).getByRole('textbox', { name: 'Note (facultative)' })).toBeVisible();
		await btn(h, 'Annuler').click();
		await h.page.getByRole('radio', { name: 'Accepted (1)' }).click();
		await h.set('items', []);
		await expect(h.page.locator(R)).toContainText('Rien à revoir');
		await expect(pos(h)).toHaveText('0 élément');
	});
});

test.describe('bulk selection', () => {
	test('checkboxes, a check-all box and a bulk bar that runs the actions marked bulk on the items they apply to', async ({ h }) => {
		await mount(h, { bulk: true });
		const bar = h.page.getByRole('group', { name: 'Bulk actions' });
		await expect(bar).toContainText('0 selected');
		await expect(bar.getByRole('button')).toHaveCount(0);
		await h.page.getByRole('checkbox', { name: /Select .*Hidden text/ }).check();
		await h.page.getByRole('checkbox', { name: /Select .*Prompt/ }).check();
		expect(await h.val('checked')).toEqual(['f-heading', 'f-fox']);
		await expect(bar).toContainText('2 selected');
		const all = h.page.getByRole('checkbox', { name: 'Select all' });
		expect(await all.evaluate((e: HTMLInputElement) => e.indeterminate)).toBe(true);
		await expect(bar.getByRole('button')).toHaveText(['Accept', 'Dismiss', 'Comment', 'Clear selection']);
		await bar.getByRole('button', { name: 'Accept' }).click();
		await expect(dialog(h).getByRole('heading')).toHaveText('Accept 2 findings?');
		await expect(dialog(h).getByRole('textbox')).toHaveCount(0);
		await dialog(h).getByRole('button', { name: 'Accept' }).click();
		await expect.poll(async () => (await h.events('bulkaction')).map((e) => e.args)).toEqual([['accept', ['f-heading', 'f-fox'], {}]]);
		await expect.poll(() => statusOf(h, 'f-fox')).toBe('accepted');
		expect(await h.val('checked')).toEqual([]);
		await expect(live(h)).toHaveText('Accept: 2 selected.');
		// check all, then uncheck all; Clear selection
		await all.check();
		expect(await h.val('checked')).toEqual(['js', 'f-half']);
		await all.uncheck();
		expect(await h.val('checked')).toEqual([]);
		await h.page.getByRole('checkbox', { name: /Select .*Tiny text/ }).check();
		await h.page.getByRole('checkbox', { name: /Select .*Tiny text/ }).uncheck();
		await all.check();
		await bar.getByRole('button', { name: 'Clear selection' }).click();
		expect(await h.val('checked')).toEqual([]);
		// Dismiss has no bulk confirmation; an action that applies to none of the checked items is disabled
		await all.check();
		await bar.getByRole('button', { name: 'Dismiss' }).click();
		await expect.poll(async () => (await h.events('bulkaction')).at(-1)?.args).toEqual(['dismiss', ['js', 'f-half'], {}]);
		await expect(h.page.getByRole('group', { name: 'Bulk actions' })).toHaveCount(0); // nothing is left in "Open": no bulk bar
		await h.page.getByRole('radio', { name: 'Accepted (3)' }).click();
		await h.page.getByRole('checkbox', { name: /Select .*Clause/ }).check();
		await expect(bar.getByRole('button', { name: 'Accept' })).toBeDisabled();
		await bar.getByRole('button', { name: 'Comment' }).click(); // no bulk confirmation
		await expect.poll(async () => (await h.events('bulkaction')).at(-1)?.args).toEqual(['comment', ['f-clause'], {}]);
	});
});

test.describe('layout and accessibility', () => {
	test('side by side when wide; stacked (panel under the viewer) when narrow', async ({ h }) => {
		await mount(h, { current: 'f-fox' }, { props: { height: '36rem' } });
		const v = (await h.page.locator(`${V}`).boundingBox())!;
		const p = (await h.page.locator(R).boundingBox())!;
		expect(p.x).toBeGreaterThanOrEqual(v.x + v.width - 1);
		expect(Math.abs(p.y - v.y)).toBeLessThan(2);
		expect((await h.page.locator('.tr-pdf-review').boundingBox())!.height).toBeCloseTo(36 * 16, 0);
		await h.page.setViewportSize({ width: 560, height: 900 });
		await expect.poll(async () => (await h.page.locator(R).boundingBox())!.y).toBeGreaterThanOrEqual(v.y + 100);
		const v2 = (await h.page.locator(`${V}`).boundingBox())!;
		const p2 = (await h.page.locator(R).boundingBox())!;
		expect(p2.y).toBeGreaterThanOrEqual(v2.y + v2.height - 1);
		await expect(h.page.getByRole('separator')).toBeHidden();
	});

	test('the defaults: PdfReview with only src and items, ReviewPanel without actions or a bound checked list', async ({ h }) => {
		await h.mount('PdfReview', {}, { props: { minimal: true } });
		await expect(h.page.locator('.tr-pdf-review .tr-pdf .page[data-page="1"] .textLayer span').first()).toBeAttached({ timeout: 15_000 });
		expect((await h.page.locator('.tr-pdf-review').boundingBox())!.height).toBeCloseTo(40 * 16, 0);
		await expect(h.page.locator(`${R} [role="radio"]`)).toHaveText(['All (6)']);
		await row(h, 'f-heading').click();
		await expect(row(h, 'f-heading')).toHaveAttribute('aria-current', 'true');
		await expect(h.page.locator(`.tr-pdf .ann`)).toHaveCount(0); // no annotations
		await expect.poll(() => h.page.locator('.tr-pdf .page').getAttribute('data-page')).toBe('1');
		await h.page.keyboard.press('j');
		await expect(row(h, 'f-fox')).toHaveAttribute('aria-current', 'true');
		await h.mount('ReviewPanel', { bulk: true }, { omit: ['actions', 'checked'] });
		await h.page.getByRole('checkbox', { name: 'Select all' }).check();
		await expect(h.page.getByRole('group', { name: 'Bulk actions' })).toContainText('6 selected');
		await row(h, 'js').click();
		await expect(h.page.getByRole('group', { name: 'Actions', exact: true })).toHaveCount(0);
	});

	test('axe: clean in light and dark, with bulk selection, and with the confirmation open', async ({ h }) => {
		const allow = knownAxe.PdfReview.map((k) => k.rule);
		await mount(h, { current: 'f-fox', bulk: true });
		await h.page.getByRole('checkbox', { name: /Select .*Hidden text/ }).check();
		await expectNoAxeViolations(h, { allow });
		await h.theme('dark');
		await expectNoAxeViolations(h, { allow });
		await h.page.getByRole('group', { name: 'Actions', exact: true }).getByRole('button', { name: 'Accept' }).click();
		await expect(dialog(h)).toBeVisible();
		await expectNoAxeViolations(h, { include: 'page', allow });
		await btn(h, 'Cancel').click();
		await h.mount('ReviewPanel', { current: 'f-half', bulk: true, statuses: true, filters: true });
		await expectNoAxeViolations(h);
	});
});
