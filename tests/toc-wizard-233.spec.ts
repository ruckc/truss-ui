import { test, expect, type Harness } from './fixtures';

// TableOfContents and Wizard (#233).
const unit = <T>(h: Harness, mod: string, body: string, arg?: unknown) =>
	h.page.evaluate(([m, src, a]) => new Function('w', 'arg', `return (async ${src})(w, arg)`)((window as any).__h.lib[m], a), [mod, `(w, arg) => { ${body} }`, arg] as const) as Promise<T>;

test.describe('toc helpers', () => {
	test('slugs and the current heading', async ({ h }) => {
		expect(await unit(h, 'toc', `return [w.slugifyHeading('Getting started!'), w.slugifyHeading('Über  Café'), w.slugifyHeading('???')]`)).toEqual(['getting-started', 'uber-cafe', 'section']);
		expect(await unit(h, 'toc', `return [w.activeIndex([], 0), w.activeIndex([50, 90], 10), w.activeIndex([-20, 5, 90], 10), w.activeIndex([-20, 5, 90], 10, true)]`)).toEqual([-1, 0, 1, 2]);
	});
	test('headings are collected with ids, levels and unique slugs', async ({ h }) => {
		const r = await unit<unknown>(h, 'toc', `
			const d = document.createElement('div');
			d.innerHTML = '<h2>Intro</h2><h3>Sub</h3><h2>Intro</h2><h2 id="x">Own</h2><h2></h2><div class="h">Custom</div>';
			const out = w.collectHeadings(d, 'h2, h3');
			return out.items.concat([w.collectHeadings(d, 'h5').items.length, w.collectHeadings(d, '.h').items[0]]);`);
		expect(r).toEqual([
			{ id: 'intro', label: 'Intro', level: 1 }, { id: 'sub', label: 'Sub', level: 2 }, { id: 'intro-2', label: 'Intro', level: 1 }, { id: 'x', label: 'Own', level: 1 }, 0, { id: 'custom', label: 'Custom', level: 1 }
		]);
	});
});

const toc = (h: Harness) => h.stage.getByRole('navigation', { name: 'On this page' });
const current = (h: Harness) => toc(h).locator('a[aria-current="location"]');
const scroller = (h: Harness) => h.stage.getByTestId('scroller');
const scrollBox = (h: Harness, top: number | 'end') => scroller(h).evaluate((el, t) => (el.scrollTop = t === 'end' ? el.scrollHeight : t), top);
const BASE = { explicit: false, pageScroll: false, scroller: 'none', container: 'none', offset: 0, title: false, minItems: 'none' };
const headingTop = (h: Harness, id: string) => h.page.evaluate((i) => document.getElementById(i)!.getBoundingClientRect().top - (document.querySelector('[data-testid=scroller]') as HTMLElement).getBoundingClientRect().top, id);

test.describe('TableOfContents', () => {
	test('collects the headings of the page, giving each an id, and lists them as links with levels', async ({ h }) => {
		await h.mount('TableOfContents', { ...BASE });
		const links = toc(h).getByRole('link');
		await expect(links).toHaveText(['Overview', 'Details', 'Usage', 'Usage', 'Last section']);
		await expect(links.nth(0)).toHaveAttribute('href', '#overview');
		await expect(links.nth(3)).toHaveAttribute('href', '#usage-2');
		await expect(h.stage.locator('h2').nth(0)).toHaveAttribute('id', 'overview');
		expect(await links.nth(1).evaluate((a) => getComputedStyle(a).paddingInlineStart)).toBe('24px');
		expect(await links.nth(0).evaluate((a) => getComputedStyle(a).paddingInlineStart)).toBe('12px');
		await expect(current(h)).toHaveText('Overview');
		expect(await h.audit()).toEqual([]);
	});

	test('explicit items, a title, and the list can be limited to a minimum count', async ({ h }) => {
		await h.mount('TableOfContents', { ...BASE, explicit: true, title: true });
		await expect(h.stage.getByRole('navigation', { name: 'Contents' }).getByRole('link')).toHaveCount(4);
		await h.mount('TableOfContents', { ...BASE, explicit: true, minItems: 5 });
		await expect(h.stage.getByRole('navigation')).toHaveCount(0);
		await h.mount('TableOfContents', { ...BASE, minItems: 3 });
		await expect(toc(h)).toBeVisible();
	});

	for (const [scrollerMode, container] of [['none', 'selector'], ['selector', 'element'], ['element', 'none']] as const) {
		test(`follows the scrolling box (scroller ${scrollerMode}, container ${container}) and bounds at the end`, async ({ h }) => {
			await h.mount('TableOfContents', { ...BASE, scroller: scrollerMode, container, offset: 0 });
			await expect(current(h)).toHaveText('Overview');
			await scrollBox(h, await h.page.evaluate(() => document.getElementById('usage')!.offsetTop - (document.querySelector('[data-testid=scroller]') as HTMLElement).offsetTop));
			await expect(current(h)).toHaveText('Usage');
			await expect(current(h)).toHaveAttribute('href', '#usage');
			await scrollBox(h, 'end');
			await expect(current(h)).toHaveText('Last section');
			await scrollBox(h, 0);
			await expect(current(h)).toHaveText('Overview');
			expect(await h.val('active')).toBe('overview');
		});
	}

	test('a heading counts as reached an offset below the top', async ({ h }) => {
		await h.mount('TableOfContents', { ...BASE, explicit: true, offset: 100, activeZone: 0 });
		const y = await h.page.evaluate(() => document.getElementById('details')!.offsetTop - (document.querySelector('[data-testid=scroller]') as HTMLElement).offsetTop);
		await scrollBox(h, y - 80); // 80px above the top: inside the 100px offset
		await expect(current(h)).toHaveText('Details');
		await scrollBox(h, y - 120);
		await expect(current(h)).toHaveText('Overview');
	});

	test('by default a heading in the top quarter of the view is current, not the section before it', async ({ h }) => {
		await h.mount('TableOfContents', { ...BASE, explicit: true });
		const view = await h.page.evaluate(() => (document.querySelector('[data-testid=scroller]') as HTMLElement).clientHeight);
		const y = await h.page.evaluate(() => document.getElementById('details')!.offsetTop - (document.querySelector('[data-testid=scroller]') as HTMLElement).offsetTop);
		await scrollBox(h, y - Math.round(view * 0.15)); // the heading sits 15% down: inside the default 25% zone
		await expect(current(h)).toHaveText('Details');
		await scrollBox(h, y - Math.round(view * 0.4)); // 40% down: the previous section is still being read
		await expect(current(h)).toHaveText('Overview');
	});

	test('a link scrolls its heading to the top (smoothly), marks it and reports the id', async ({ h }) => {
		await h.mount('TableOfContents', { ...BASE, explicit: true, offset: 10 });
		await toc(h).getByRole('link', { name: 'Usage' }).click();
		await expect.poll(async () => Math.round(await headingTop(h, 'usage'))).toBe(10);
		await expect(current(h)).toHaveText('Usage');
		expect((await h.events('select')).map((e) => e.args[0])).toEqual(['usage']);
	});

	test('with reduced motion the jump is instant', async ({ h }) => {
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		try {
			await h.mount('TableOfContents', { ...BASE, explicit: true });
			await toc(h).getByRole('link', { name: 'Usage' }).click();
			expect(Math.round(await headingTop(h, 'usage'))).toBeLessThanOrEqual(1);
			await expect(current(h)).toHaveText('Usage');
		} finally {
			await h.page.emulateMedia({ reducedMotion: null });
		}
	});

	test('the page itself can be the scroller', async ({ h }) => {
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		try {
			await h.mount('TableOfContents', { ...BASE, explicit: true, pageScroll: true });
			await expect(current(h)).toHaveText('Overview');
			await toc(h).getByRole('link', { name: 'Usage' }).click();
			await expect(current(h)).toHaveText('Usage');
			expect(await h.page.evaluate(() => scrollY)).toBeGreaterThan(300);
			await h.page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
			await expect(current(h)).toHaveText('Last section');
		} finally {
			await h.page.emulateMedia({ reducedMotion: null });
			await h.page.evaluate(() => scrollTo(0, 0));
		}
	});

	test('modified clicks, other buttons and prevented clicks are left to the browser; a missing heading does nothing', async ({ h }) => {
		await h.mount('TableOfContents', { ...BASE, explicit: true }, { props: { ghost: 'extra' } });
		await expect(toc(h).getByRole('link')).toHaveCount(5);
		const kept = await h.page.evaluate(async () => {
			// a window listener runs after the component's and stops the browser from following the link
			const stop = (e: Event) => e.preventDefault();
			addEventListener('click', stop);
			const a = [...document.querySelectorAll('nav a')].find((x) => x.textContent === 'Usage')!;
			const before = (document.querySelector('[data-testid=scroller]') as HTMLElement).scrollTop;
			const fire = (init: MouseEventInit) => a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
			fire({ ctrlKey: true }); fire({ metaKey: true }); fire({ shiftKey: true }); fire({ altKey: true }); fire({ button: 1 });
			const guard = (e: Event) => e.preventDefault();
			a.addEventListener('click', guard, { capture: true });
			fire({});
			a.removeEventListener('click', guard, { capture: true });
			await new Promise((r) => setTimeout(r, 300));
			const after = (document.querySelector('[data-testid=scroller]') as HTMLElement).scrollTop;
			removeEventListener('click', stop);
			return after === before;
		});
		expect(kept).toBe(true);
		expect(await h.events('select')).toHaveLength(0);
		await toc(h).getByRole('link', { name: 'Nope' }).click();
		expect(await h.events('select')).toHaveLength(0);
	});

	test('a list whose headings are all missing shows its links but never spies', async ({ h }) => {
		await h.mount('TableOfContents', { ...BASE }, { props: { ghost: 'only' } });
		await expect(toc(h).getByRole('link')).toHaveCount(1);
		await expect(current(h)).toHaveCount(0);
	});

	test('a heading that is missing is skipped while spying', async ({ h }) => {
		await h.mount('TableOfContents', { ...BASE }, { props: { ghost: 'extra', explicit: true } });
		await scrollBox(h, 'end');
		await expect(current(h)).toHaveText('Nope');
	});
});

// ───────────────────────────── Wizard
const wiz = (h: Harness) => h.stage;
const nextBtn = (h: Harness) => h.stage.getByTestId('wizard-next');
const backBtn = (h: Harness) => h.stage.getByTestId('wizard-back');
const submitBtn = (h: Harness) => h.stage.getByTestId('wizard-submit');
const field = (h: Harness, name: string) => h.stage.getByTestId(`wizard-field-${name}`);
const stepNow = (h: Harness) => h.stage.locator('li[aria-current="step"]');
const legend = (h: Harness) => h.stage.locator('legend');
const errorOf = (h: Harness, text: string | RegExp) => h.stage.locator('[data-error="true"]').filter({ hasText: text });
const WB = { orientation: 'horizontal', cancel: false, initial: false };
const submitted = async (h: Harness) => (await h.events('submit')).map((e) => e.args[0]);
const pickOption = async (h: Harness, trigger: string, option: string) => {
	await field(h, trigger).click();
	await h.page.getByRole('option', { name: option, exact: true }).click();
};
/** Fill steps 1 and 2 and arrive at step 3. */
async function toLast(h: Harness) {
	await field(h, 'name').fill('Ada Lovelace');
	await nextBtn(h).click();
	await expect(legend(h)).toHaveText('Access');
	await pickOption(h, 'role', 'Editor');
	await h.stage.getByRole('checkbox', { name: 'I agree *' }).check();
	await nextBtn(h).click();
	await expect(legend(h)).toHaveText('Schedule');
}

test.describe('wizard helpers', () => {
	test('initialValues, isEmpty, stepOf, validateFields, firstErrorStep', async ({ h }) => {
		expect(await unit(h, 'wizard', `
			const f = [
				{ name: 'a', type: 'text' }, { name: 'b', type: 'select', options: [] }, { name: 'c', type: 'tags', default: ['x'] }, { name: 'd', type: 'number' },
				{ name: 'e', type: 'text', default: (v) => v.a + '!' }, { name: 'g', type: 'checkbox' }, { name: 'h', type: 'text', default: 'z' }
			];
			const given = { a: 'A', g: true };
			const v = w.initialValues(f, given);
			const same = w.initialValues(f).c !== f[2].default;
			return [v, same];`)).toEqual([{ a: 'A', c: ['x'], d: null, e: 'A!', g: true, h: 'z' }, true]);
		expect(await unit(h, 'wizard', `
			const t = (type, v) => w.isEmpty({ type }, v);
			return [t('select', undefined), t('select', ''), t('text', '  '), t('text', 'a'), t('tags', []), t('tags', ['a']), t('checkbox', false), t('checkbox', true), t('number', null), t('number', 0)]`))
			.toEqual([true, false, true, false, true, false, true, false, true, false]);
		const steps = `[{ title: 'a', fields: ['x', 'y'] }, { title: 'b', fields: ['z'] }]`;
		expect(await unit(h, 'wizard', `const s = ${steps}; return [w.stepOf(s, 'x'), w.stepOf(s, 'z'), w.stepOf(s, 'unknown'), w.firstErrorStep(s, {}), w.firstErrorStep(s, { z: 'bad', y: 'bad' })]`)).toEqual([0, 1, 1, -1, 0]);
		expect(await unit(h, 'wizard', `
			const f = [
				{ name: 'a', type: 'text', label: 'A', required: true },
				{ name: 'b', type: 'text', label: 'B', required: true, visible: () => false },
				{ name: 'c', type: 'text', label: 'C', required: true, disabled: () => true },
				{ name: 'd', type: 'text', label: 'D', validate: async (v, all) => (v === all.a ? 'same as A' : undefined) },
				{ name: 'e', type: 'text', label: 'E', validate: () => 'always' },
				{ name: 'g', type: 'select', label: 'G', required: true, options: [] }
			];
			const all = await w.validateFields(f, { a: 'x', d: 'x', e: '', g: undefined });
			const some = await w.validateFields(f, { a: '', d: 'x' }, (x) => x.name === 'a' || x.name === 'd');
			return [all, some];`)).toEqual([
			{ d: 'same as A', e: 'always', g: 'G is required' },
			{ a: 'A is required' }
		]);
	});
});

test.describe('Wizard', () => {
	test('shows one step with a Stepper, no Back on the first step and Next in place of Submit', async ({ h }) => {
		await h.mount('Wizard', { ...WB });
		await expect(h.stage.getByRole('list', { name: 'Progress' }).getByRole('listitem')).toHaveCount(3);
		await expect(stepNow(h)).toContainText('Profile');
		await expect(stepNow(h)).toContainText('Who you are');
		await expect(legend(h)).toHaveText('Profile');
		for (const n of ['name', 'email', 'bio', 'age']) await expect(field(h, n)).toBeVisible();
		await expect(field(h, 'role')).toHaveCount(0);
		await expect(backBtn(h)).toHaveCount(0);
		await expect(submitBtn(h)).toHaveCount(0);
		await expect(nextBtn(h)).toHaveText('Next');
		await expect(h.stage.getByText('Your full name')).toBeVisible();
		await expect(field(h, 'name')).toHaveAttribute('aria-required', 'true');
		expect(await h.audit()).toEqual([]);
	});

	test('Next validates only its own step: required and validate block it, focus lands on the first invalid field and the step is marked', async ({ h }) => {
		await h.mount('Wizard', { ...WB });
		await field(h, 'email').fill('nope');
		await nextBtn(h).click();
		await expect(legend(h)).toHaveText('Profile');
		await expect(errorOf(h, 'Name is required')).toBeVisible();
		await expect(errorOf(h, 'Not an email')).toBeVisible();
		await expect(field(h, 'name')).toBeFocused();
		await expect(field(h, 'name')).toHaveAttribute('aria-invalid', 'true');
		await expect(stepNow(h)).toHaveAttribute('data-state', 'error');
		await expect(h.stage.getByRole('status')).toContainText('2 errors');
		await field(h, 'name').fill('Ada');
		await expect(errorOf(h, 'Name is required')).toHaveCount(0);
		await expect(field(h, 'name')).not.toHaveAttribute('aria-invalid', 'true');
		await field(h, 'email').fill('a@b.c');
		await nextBtn(h).click();
		await expect(legend(h)).toHaveText('Access');
		await expect(field(h, 'role')).toBeVisible();
		await expect(h.stage.getByRole('status')).toHaveText('');
	});

	test('a single error is announced as one error; Enter in a field is Next; Ctrl+Enter in the textarea too', async ({ h }) => {
		await h.mount('Wizard', { ...WB });
		await field(h, 'name').press('Enter');
		await expect(h.stage.getByRole('status')).toContainText('1 error: Name is required');
		await field(h, 'bio').press('Control+Enter');
		await expect(legend(h)).toHaveText('Profile');
		await field(h, 'bio').press('Enter'); // a plain Enter in a textarea is a new line
		await field(h, 'name').fill('Ada');
		await field(h, 'bio').press('Control+Enter');
		await expect(legend(h)).toHaveText('Access');
	});

	test('the first field of the next step takes focus, and Back returns with the values kept', async ({ h }) => {
		await h.mount('Wizard', { ...WB });
		await field(h, 'name').fill('Ada');
		await field(h, 'bio').fill('Maths');
		await nextBtn(h).click();
		await expect(field(h, 'role')).toBeFocused();
		await backBtn(h).click();
		await expect(legend(h)).toHaveText('Profile');
		await expect(field(h, 'name')).toBeFocused();
		await expect(field(h, 'name')).toHaveValue('Ada');
		await expect(field(h, 'bio')).toHaveValue('Maths');
	});

	test('the Stepper jumps back to a finished step but not ahead', async ({ h }) => {
		await h.mount('Wizard', { ...WB });
		await field(h, 'name').fill('Ada');
		await nextBtn(h).click();
		await expect(legend(h)).toHaveText('Access');
		const items = h.stage.getByRole('list', { name: 'Progress' }).getByRole('button');
		await expect(items.nth(2)).toBeDisabled();
		await items.nth(0).click();
		await expect(legend(h)).toHaveText('Profile');
		expect(await h.val('current')).toBe(0);
	});

	test('visible and disabled follow the values; a disabled or hidden field is not validated', async ({ h }) => {
		await h.mount('Wizard', { ...WB, initial: true }, { props: { current: undefined } });
		await nextBtn(h).click();
		await expect(field(h, 'code')).toBeVisible();
		await expect(field(h, 'code')).toBeEnabled();
		await h.stage.getByRole('checkbox', { name: 'I agree *' }).check();
		await expect(field(h, 'code')).toBeDisabled();
		await h.stage.getByRole('switch', { name: 'Newsletter' }).uncheck();
		await expect(field(h, 'code')).toHaveCount(0);
	});

	test('every field kind renders on its step, with hints, and the select / checkbox / custom errors show', async ({ h }) => {
		await h.mount('Wizard', { ...WB, initial: true });
		await nextBtn(h).click();
		await expect(h.stage.getByText('What you do')).toBeVisible();
		await expect(field(h, 'role')).toHaveAttribute('aria-describedby', /.+/);
		for (const n of ['role', 'team', 'perms']) await expect(field(h, n)).toBeVisible();
		await expect(h.stage.getByRole('switch', { name: 'Newsletter' })).toBeChecked();
		await nextBtn(h).click();
		await expect(errorOf(h, 'Role is required')).toBeVisible();
		await expect(errorOf(h, 'I agree is required')).toBeVisible(); // a checkbox shows its error text
		await expect(field(h, 'role')).toBeFocused();
		await pickOption(h, 'role', 'Viewer');
		await h.stage.getByRole('checkbox', { name: 'I agree *' }).check();
		await pickOption(h, 'team', 'Editor');
		await field(h, 'perms').click();
		await h.page.getByRole('option', { name: 'Viewer', exact: true }).click();
		await h.page.keyboard.press('Escape');
		await nextBtn(h).click();
		await expect(legend(h)).toHaveText('Schedule');
		for (const n of ['start', 'when', 'span', 'tags', 'color']) await expect(field(h, n)).toBeVisible();
		await expect(h.stage.getByText('Pick one')).toBeVisible();
		await submitBtn(h).click();
		await expect(errorOf(h, 'Tags is required')).toBeVisible();
		await expect(errorOf(h, 'Color is required')).toBeVisible();
		await expect(field(h, 'color')).toHaveAttribute('aria-invalid', 'true');
		expect(await submitted(h)).toEqual([]);
		expect(await h.audit()).toEqual([]);
	});

	test('the last step submits the values of every field', async ({ h }) => {
		await h.mount('Wizard', { ...WB });
		await toLast(h);
		await field(h, 'tags').fill('a');
		await field(h, 'tags').press('Enter');
		await field(h, 'color').selectOption('blue');
		await submitBtn(h).click();
		await expect.poll(async () => (await submitted(h)).length).toBe(1);
		const v = (await submitted(h))[0] as Record<string, unknown>;
		expect(v).toMatchObject({ name: 'Ada Lovelace', role: 'editor', agree: true, news: true, tags: ['a'], color: 'blue', bio: '', age: null });
	});

	test('submitting re-checks every step and returns to the first one with an error', async ({ h }) => {
		await h.mount('Wizard', { ...WB }, { bind: ['current'] });
		await h.set('current', 2);
		await expect(legend(h)).toHaveText('Schedule');
		await submitBtn(h).click();
		await expect(legend(h)).toHaveText('Profile');
		await expect(errorOf(h, 'Name is required')).toBeVisible();
		await expect(field(h, 'name')).toBeFocused();
		await expect(stepNow(h)).toHaveAttribute('data-state', 'error');
		expect(await submitted(h)).toEqual([]);
	});

	test('onsubmit can return field errors (back to that step), a form error, or throw; success keeps the form', async ({ h }) => {
		await h.mount('Wizard', { ...WB }, { fns: { onsubmit: `(ev) => (v) => { ev('submit', v); return { fieldErrors: { name: 'Already taken' } }; }` } });
		await toLast(h);
		await field(h, 'tags').fill('a');
		await field(h, 'tags').press('Enter');
		await field(h, 'color').selectOption('red');
		await submitBtn(h).click();
		await expect(legend(h)).toHaveText('Profile');
		await expect(errorOf(h, 'Already taken')).toBeVisible();
		await expect(field(h, 'name')).toBeFocused();
		await expect(field(h, 'name')).toHaveValue('Ada Lovelace');

		await h.mount('Wizard', { ...WB }, { bind: ['current'], props: { initial: { name: 'Ada', role: 'viewer', agree: true, tags: ['a'], color: 'red' } }, fns: { onsubmit: `() => () => ({ error: 'Server said no' })` } });
		await h.set('current', 2);
		await submitBtn(h).click();
		await expect(h.stage.getByRole('alert')).toHaveText('Server said no');
		await expect(legend(h)).toHaveText('Schedule');
		await expect(submitBtn(h)).toBeFocused();

		await h.mount('Wizard', { ...WB }, { bind: ['current'], props: { initial: { name: 'Ada', role: 'viewer', agree: true, tags: ['a'], color: 'red' } }, fns: { onsubmit: `() => () => { throw new Error('Boom'); }` } });
		await h.set('current', 2);
		await submitBtn(h).click();
		await expect(h.stage.getByRole('alert')).toHaveText('Boom');

		await h.mount('Wizard', { ...WB }, { bind: ['current'], props: { initial: { name: 'Ada', role: 'viewer', agree: true, tags: ['a'], color: 'red' } }, fns: { onsubmit: `() => () => { throw 'plain'; }` } });
		await h.set('current', 2);
		await submitBtn(h).click();
		await expect(h.stage.getByRole('alert')).toHaveText('plain');
	});

	test('an async onsubmit keeps the form busy: buttons and the Stepper are disabled until it settles', async ({ h }) => {
		await h.mount('Wizard', { ...WB, cancel: true }, { bind: ['current'], props: { initial: { name: 'Ada', role: 'viewer', agree: true, tags: ['a'], color: 'red' } }, fns: { onsubmit: `(ev) => async (v) => { await new Promise((r) => setTimeout(r, 400)); ev('submit', v); }` } });
		await h.set('current', 2);
		await submitBtn(h).click();
		await expect(h.stage.locator('form')).toHaveAttribute('aria-busy', 'true');
		await expect(h.stage.getByTestId('wizard-cancel')).toBeDisabled();
		await expect(backBtn(h)).toBeDisabled();
		await expect(h.stage.locator('fieldset')).toHaveAttribute('disabled', '');
		await expect(h.stage.getByRole('list', { name: 'Progress' }).getByRole('button').first()).toBeDisabled();
		await expect.poll(async () => (await submitted(h)).length).toBe(1);
		await expect(h.stage.locator('form')).not.toHaveAttribute('aria-busy', 'true');
	});

	test('without an onsubmit the last step just completes', async ({ h }) => {
		await h.mount('Wizard', { ...WB }, { bind: ['current'], props: { noSubmit: true, initial: { name: 'Ada', role: 'viewer', agree: true, tags: ['a'], color: 'red' } } });
		await h.set('current', 2);
		await submitBtn(h).click();
		await expect(h.stage.getByRole('alert')).toHaveCount(0);
		await expect(legend(h)).toHaveText('Schedule');
	});

	test('a Cancel button, custom labels, test id prefix, intent and a vertical Stepper', async ({ h }) => {
		await h.mount('Wizard', { ...WB, orientation: 'vertical', cancel: true }, { props: { nextLabel: 'Continue', backLabel: 'Previous', submitLabel: 'Finish', cancelLabel: 'Abort', testid: 'sign', intent: 'success' } });
		await expect(h.stage.locator('.st')).toHaveAttribute('data-orientation', 'vertical');
		await expect(h.stage.getByRole('button', { name: 'Continue' })).toHaveAttribute('data-testid', 'sign-next');
		await expect(h.stage.getByTestId('sign-field-name')).toBeVisible();
		await h.stage.getByTestId('sign-cancel').click();
		expect((await h.events('cancel')).length).toBe(1);
		await expect(h.stage.getByRole('button', { name: 'Abort' })).toBeVisible();
		await h.stage.getByTestId('sign-field-name').fill('Ada');
		await h.stage.getByTestId('sign-next').click();
		await expect(h.stage.getByRole('button', { name: 'Previous' })).toBeVisible();
	});

	test('a current step out of range is clamped', async ({ h }) => {
		await h.mount('Wizard', { ...WB }, { bind: ['current'] });
		await h.set('current', 9);
		await expect(legend(h)).toHaveText('Schedule');
		await h.set('current', -3);
		await expect(legend(h)).toHaveText('Profile');
	});

	test('a field named in no step is on the last one; without a custom snippet a custom field renders nothing', async ({ h }) => {
		await h.mount('Wizard', { ...WB }, {
			props: {
				withCustom: false,
				fields: [{ name: 'a', type: 'text', label: 'A' }, { name: 'orphan', type: 'text', label: 'Orphan' }, { name: 'c', type: 'custom', label: 'C', hint: 'h' }],
				steps: [{ title: 'One', fields: ['a'] }, { title: 'Two', fields: [] }]
			}
		});
		await expect(field(h, 'orphan')).toHaveCount(0);
		await nextBtn(h).click();
		await expect(legend(h)).toHaveText('Two');
		await expect(field(h, 'orphan')).toBeVisible();
		await expect(h.stage.locator('[data-field="c"]')).toBeVisible();
	});

	test('a field with its own test id, and the controls keep working with an error then a fix', async ({ h }) => {
		await h.mount('Wizard', { ...WB }, {
			props: {
				fields: [{ name: 'n', type: 'number', label: 'N', required: true, testid: 'mine' }, { name: 'd', type: 'text', label: 'D', hint: 'help' }],
				steps: [{ title: 'Only', fields: ['n', 'd'] }]
			}
		});
		await expect(h.stage.getByTestId('mine')).toBeVisible();
		await h.stage.getByTestId('wizard-submit').click();
		await expect(errorOf(h, 'N is required')).toBeVisible();
		await h.stage.getByTestId('mine').fill('3');
		await h.stage.getByTestId('mine').press('Tab');
		await expect(errorOf(h, 'N is required')).toHaveCount(0);
		await h.stage.getByTestId('wizard-submit').click();
		expect((await submitted(h))[0]).toEqual({ n: 3, d: '' });
	});
});
