import { test, expect } from './fixtures';

/** Pixel value of a computed length. */
const px = (s: string) => parseFloat(s);
/** The pixel value a spacing token resolves to. */
const space = (n: number) => ({ 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 7: 32, 8: 40, 9: 48, 10: 64, 11: 80, 12: 96 })[n]!;

// ───────────────────────────── Band
test.describe('Band options', () => {
	test('as, class, style and rest reach the section root', async ({ h }) => {
		await h.mount('Band', { as: 'div', rest: { class: 'extra', style: 'border-top: 3px solid rgb(1, 2, 3)', id: 'band-x' } });
		const band = h.stage.getByTestId('band');
		await expect(band).toHaveJSProperty('tagName', 'DIV');
		await expect(band).toHaveClass(/tr-band/);
		await expect(band).toHaveClass(/extra/);
		await expect(band).toHaveAttribute('id', 'band-x');
		await expect(band).toHaveAttribute('data-bg', 'surface');
		// the inline style is kept alongside the padding token
		expect(await band.evaluate((n) => getComputedStyle(n).borderTopWidth)).toBe('3px');
		expect(px(await band.evaluate((n) => getComputedStyle(n).paddingTop))).toBe(space(10));
	});

	test('an empty band keeps its tokens and an empty container', async ({ h }) => {
		await h.mount('Band', { empty: true, background: 'primary', padding: 4, size: 'sm' });
		const band = h.stage.getByTestId('band');
		await expect(band).toHaveAttribute('data-bg', 'primary');
		await expect(h.stage.getByTestId('band-body')).toHaveCount(0);
		await expect(band.locator('.tr-container')).toHaveAttribute('data-size', 'sm');
		expect(px(await band.evaluate((n) => getComputedStyle(n).paddingBottom))).toBe(space(4));
	});
});

// ───────────────────────────── Cluster
test.describe('Cluster options', () => {
	test('defaults: centred, start-justified, gap 3, no children', async ({ h }) => {
		await h.mount('Cluster', { empty: true });
		const el = h.stage.getByTestId('lp');
		await expect(el).toHaveAttribute('data-align', 'center');
		await expect(el).toHaveAttribute('data-justify', 'start');
		expect(px(await el.evaluate((n) => getComputedStyle(n).columnGap))).toBe(space(3));
		await expect(h.stage.locator('[data-box]')).toHaveCount(0);
	});

	test('as, class and style are forwarded', async ({ h }) => {
		await h.mount('Cluster', { as: 'section', rest: { class: 'extra', style: 'padding-top: 5px' } });
		const el = h.stage.getByTestId('lp');
		await expect(el).toHaveJSProperty('tagName', 'SECTION');
		await expect(el).toHaveClass(/extra/);
		await expect(el).toHaveClass(/tr-cluster/);
		expect(await el.evaluate((n) => getComputedStyle(n).paddingTop)).toBe('5px');
		await expect(h.stage.locator('[data-box]')).toHaveCount(3);
	});
});

// ───────────────────────────── Container
test.describe('Container options', () => {
	test('defaults to the lg width cap and renders without children', async ({ h }) => {
		await h.mount('Container', { empty: true });
		const el = h.stage.getByTestId('lp');
		await expect(el).toHaveAttribute('data-size', 'lg');
		await expect(el).toHaveJSProperty('tagName', 'DIV');
		await expect(el).toBeEmpty();
	});

	test('full size removes the width cap and class is forwarded', async ({ h }) => {
		await h.mount('Container', { size: 'full', rest: { class: 'extra' } });
		const el = h.stage.getByTestId('lp');
		await expect(el).toHaveClass(/extra/);
		expect(await el.evaluate((n) => getComputedStyle(n).maxWidth)).toBe('none');
	});
});

// ───────────────────────────── Grid
test.describe('Grid options', () => {
	test('defaults to 16rem columns and gap 4, with children', async ({ h }) => {
		await h.mount('Grid', {}, { width: 900 });
		const el = h.stage.getByTestId('lp');
		expect(px(await el.evaluate((n) => getComputedStyle(n).columnGap))).toBe(space(4));
		const w = (await h.stage.locator('[data-box]').first().boundingBox())!.width;
		expect(w).toBeGreaterThanOrEqual(16 * 16 - 0.5);
	});

	test('an empty grid keeps its class and display', async ({ h }) => {
		await h.mount('Grid', { empty: true, rest: { class: 'extra' } });
		const el = h.stage.getByTestId('lp');
		await expect(el).toHaveClass(/extra/);
		await expect(el).toBeEmpty();
		expect(await el.evaluate((n) => getComputedStyle(n).display)).toBe('grid');
	});
});

// ───────────────────────────── Stack
test.describe('Stack options', () => {
	test('defaults to stretch alignment and gap 4 with no children', async ({ h }) => {
		await h.mount('Stack', { empty: true });
		const el = h.stage.getByTestId('lp');
		await expect(el).toHaveAttribute('data-align', 'stretch');
		expect(px(await el.evaluate((n) => getComputedStyle(n).rowGap))).toBe(space(4));
		await expect(el).toBeEmpty();
	});

	test('as, class and style are forwarded', async ({ h }) => {
		await h.mount('Stack', { as: 'section', rest: { class: 'extra', style: 'padding-left: 7px' } });
		const el = h.stage.getByTestId('lp');
		await expect(el).toHaveJSProperty('tagName', 'SECTION');
		await expect(el).toHaveClass(/extra/);
		expect(await el.evaluate((n) => getComputedStyle(n).paddingLeft)).toBe('7px');
	});
});

// ───────────────────────────── Text
test.describe('Text options', () => {
	test('defaults: paragraph, md, default tone, no children', async ({ h }) => {
		await h.mount('Text', { empty: true });
		await expect(h.stage.locator('p.tx')).toHaveCount(1);
		await expect(h.stage.locator('p.tx')).toHaveAttribute('data-size', 'md');
		await expect(h.stage.locator('p.tx')).toHaveAttribute('data-tone', 'default');
		await expect(h.stage.locator('p.tx')).toBeEmpty();
	});

	test('span, size, tone, class and id are applied', async ({ h }) => {
		await h.mount('Text', { as: 'span', size: 'lg', tone: 'danger', rest: { class: 'extra', id: 'tx-1' } });
		const t = h.stage.locator('#tx-1');
		await expect(t).toHaveJSProperty('tagName', 'SPAN');
		await expect(t).toHaveClass(/extra/);
		await expect(t).toHaveAttribute('data-size', 'lg');
		await expect(t).toHaveAttribute('data-tone', 'danger');
		await expect(t).toHaveText('Body text');
	});
});

// ───────────────────────────── Heading
test.describe('Heading options', () => {
	test('level sets the default size and the heading is empty without children', async ({ h }) => {
		await h.mount('Heading', { empty: true });
		const hd = h.stage.locator('.hd');
		await expect(hd).toHaveJSProperty('tagName', 'H2');
		await expect(hd).toHaveAttribute('data-size', '3xl');
		await expect(hd).toBeEmpty();
		await h.mount('Heading', { level: 6 });
		await expect(h.stage.locator('.hd')).toHaveAttribute('data-size', 'sm');
	});

	test('an explicit size overrides the level, and class and id are forwarded', async ({ h }) => {
		await h.mount('Heading', { level: 4, size: 'sm', rest: { class: 'extra', id: 'hd-1' } });
		const hd = h.stage.locator('#hd-1');
		await expect(hd).toHaveJSProperty('tagName', 'H4');
		await expect(hd).toHaveAttribute('data-size', 'sm');
		await expect(hd).toHaveClass(/extra/);
		await expect(hd).toHaveText('Heading');
	});
});

// ───────────────────────────── Hero
test.describe('Hero options', () => {
	test('as, class and rest reach the root while keeping the labelled heading', async ({ h }) => {
		await h.mount('Hero', { align: 'start', level: 1, as: 'div', rest: { class: 'extra', id: 'hero-x' } });
		const hero = h.stage.getByTestId('hero');
		await expect(hero).toHaveJSProperty('tagName', 'DIV');
		await expect(hero).toHaveClass(/extra/);
		await expect(hero).toHaveAttribute('id', 'hero-x');
		await expect(hero).toHaveAttribute('aria-labelledby', (await hero.getByRole('heading', { level: 1 }).getAttribute('id'))!);
	});
});

// ───────────────────────────── AspectRatio and Image
test.describe('AspectRatio options', () => {
	test('a string ratio becomes a CSS ratio; the default is 16:9; children are optional', async ({ h }) => {
		await h.mount('AspectRatio', { ratio: '4:3', empty: true, rest: { class: 'extra', id: 'ar-1' } });
		const ar = h.stage.locator('#ar-1');
		await expect(ar).toHaveClass(/extra/);
		await expect(ar).toBeEmpty();
		const box = (await ar.boundingBox())!;
		expect(box.width / box.height).toBeCloseTo(4 / 3, 1);
		await h.mount('AspectRatio', { empty: true });
		const d = (await h.stage.locator('.ar').boundingBox())!;
		expect(d.width / d.height).toBeCloseTo(16 / 9, 1);
	});
});

test.describe('Image options', () => {
	test('a missing source shows the error state and the placeholder', async ({ h }) => {
		await h.mount('Image', { src: 'broken', placeholder: true, ratio: 1 });
		await expect(h.stage.locator('.im')).toHaveAttribute('data-state', 'error');
		await expect(h.stage.getByTestId('ph')).toBeVisible();
	});

	test('an empty source has nothing to load and shows the error state', async ({ h }) => {
		await h.mount('Image', { src: 'empty', placeholder: true, ratio: 1 });
		await expect(h.stage.locator('.im')).toHaveAttribute('data-state', 'error');
		await expect(h.stage.getByTestId('ph')).toBeVisible();
	});

	test('a loaded source hides the placeholder', async ({ h }) => {
		await h.mount('Image', { src: 'ok', placeholder: true });
		await expect(h.stage.locator('.im')).toHaveAttribute('data-state', 'loaded');
		await expect(h.stage.getByTestId('ph')).toHaveCount(0);
	});

	test('a cached image is ready at once when the component mounts again', async ({ h }) => {
		await h.mount('Image', { src: 'ok' });
		await expect(h.stage.locator('.im')).toHaveAttribute('data-state', 'loaded');
		// the second mount finds the image already complete when its effect runs
		await h.mount('Image', { src: 'ok' });
		await expect(h.stage.locator('.im')).toHaveAttribute('data-state', 'loaded');
		await h.mount('Image', { src: 'broken', ratio: 1 });
		await expect(h.stage.locator('.im')).toHaveAttribute('data-state', 'error');
		// and a source that already failed reports the error on the next mount
		await h.mount('Image', { src: 'broken', ratio: 1 });
		await expect(h.stage.locator('.im')).toHaveAttribute('data-state', 'error');
	});

	test('class lands on the frame and the rest props on the img', async ({ h }) => {
		await h.mount('Image', { src: 'ok', ratio: 1, rest: { class: 'extra', id: 'im-1', title: 'Caption' } });
		const frame = h.stage.locator('.im');
		await expect(frame).toHaveClass(/extra/);
		await expect(h.stage.locator('img#im-1')).toHaveAttribute('title', 'Caption');
	});
});

// ───────────────────────────── Card
test.describe('Card options', () => {
	test('a button card without a body keeps its header, footer and actions', async ({ h }) => {
		await h.mount('Card', { kind: 'button', elevation: 2, padding: 'sm', children: false, header: true, footer: true, actions: true, rest: { class: 'extra' } });
		const card = h.stage.locator('button.card');
		await expect(card).toHaveClass(/extra/);
		await expect(card).toHaveAttribute('data-elev', '2');
		await expect(card.locator('.bd')).toHaveCount(0);
		await expect(card.locator('.hd')).toHaveCount(1);
		await expect(card.locator('.ft')).toHaveCount(1);
		await expect(card.locator('.act')).toHaveCount(1);
	});

	test('a link card without a body still wraps its header in the link', async ({ h }) => {
		await h.mount('Card', { kind: 'link', elevation: 1, padding: 'md', children: false, header: true });
		await expect(h.stage.locator('a.lnk .hd')).toHaveCount(1);
		await expect(h.stage.locator('.bd')).toHaveCount(0);
	});

	test('a static body takes the padding token', async ({ h }) => {
		await h.mount('Card', { kind: 'static', elevation: 3, padding: 'sm', children: true });
		await expect(h.stage.locator('.card')).toHaveAttribute('data-elev', '3');
		await expect(h.stage.locator('.bd')).toHaveAttribute('data-padding', 'sm');
	});
});

// ───────────────────────────── Link
test.describe('Link options', () => {
	test('without an href the link is not external and gets no target', async ({ h }) => {
		await h.mount('Link', { href: 'none' });
		const a = h.stage.locator('a.ln');
		await expect(a).toHaveAttribute('data-external', 'false');
		await expect(a).not.toHaveAttribute('href', /.*/);
		await expect(a).not.toHaveAttribute('target', /.*/);
		await expect(a).not.toHaveAttribute('rel', /.*/);
	});

	test('an absolute URL that does not parse is treated as internal', async ({ h }) => {
		await h.mount('Link', { href: 'bad' });
		const a = h.stage.locator('a.ln');
		await expect(a).toHaveAttribute('data-external', 'false');
		await expect(a).not.toHaveAttribute('target', /.*/);
		await expect(h.stage.locator('.ln .ic')).toHaveCount(0);
	});

	test('external forces a new tab on a same-origin link', async ({ h }) => {
		await h.mount('Link', { href: 'internal', external: true });
		const a = h.stage.locator('a.ln');
		await expect(a).toHaveAttribute('target', '_blank');
		await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
		await expect(a.locator('.ic')).toHaveCount(1);
		await expect(a).toContainText('(opens in new tab)');
	});

	test('external false suppresses the new tab on a cross-origin link', async ({ h }) => {
		await h.mount('Link', { href: 'external', external: false });
		const a = h.stage.locator('a.ln');
		await expect(a).toHaveAttribute('data-external', 'false');
		await expect(a).not.toHaveAttribute('target', /.*/);
	});

	test('class and id are forwarded to the anchor', async ({ h }) => {
		await h.mount('Link', { href: 'internal', rest: { class: 'extra', id: 'lnk-1' } });
		await expect(h.stage.locator('#lnk-1')).toHaveClass(/extra/);
	});
});

// ───────────────────────────── Badge, Tag, Kbd
test.describe('Badge options', () => {
	test('no dot when dot is off and there is no icon', async ({ h }) => {
		await h.mount('Badge', { dot: false });
		await expect(h.stage.locator('.tr-badge')).toHaveText('Status');
		await expect(h.stage.locator('.tr-badge .dot')).toHaveCount(0);
	});

	test('a custom snippet replaces the dot', async ({ h }) => {
		await h.mount('Badge', { iconSnippet: true, intent: 'success' });
		await expect(h.stage.getByTestId('custom-icon')).toHaveCount(1);
		await expect(h.stage.locator('.tr-badge .dot')).toHaveCount(0);
	});

	test('a glyph icon replaces the dot', async ({ h }) => {
		await h.mount('Badge', { icon: true, iconKind: 'name' });
		await expect(h.stage.locator('.tr-badge svg.tr-icon')).toHaveCount(1);
		await expect(h.stage.locator('.tr-badge .dot')).toHaveCount(0);
	});

	test('class, data attributes and aria-label are forwarded', async ({ h }) => {
		await h.mount('Badge', { extras: true, intent: 'warning' });
		const b = h.stage.locator('.tr-badge');
		await expect(b).toHaveClass(/x-extra/);
		await expect(b).toHaveAttribute('data-x', 'y');
		await expect(b).toHaveAttribute('aria-label', 'Custom badge');
		await expect(b).toHaveAttribute('data-intent', 'warning');
	});
});

test.describe('Tag options', () => {
	test('a clickable and removable tag keeps the remove click out of the main action', async ({ h }) => {
		await h.mount('Tag', { clickable: true, removable: true, iconSnippet: true });
		await h.stage.locator('button.main').click();
		expect((await h.events('click')).length).toBe(1);
		await h.stage.getByRole('button', { name: 'Remove' }).click();
		expect((await h.events('remove')).length).toBe(1);
		expect((await h.events('click')).length).toBe(1);
		await expect(h.stage.getByTestId('custom-icon')).toHaveCount(1);
	});

	test('a plain tag has no buttons and a glyph icon when asked', async ({ h }) => {
		await h.mount('Tag', { icon: true, iconKind: 'name', variant: 'outlined', size: 'sm' });
		const t = h.stage.locator('.tag');
		await expect(t.locator('button')).toHaveCount(0);
		await expect(t.locator('svg.tr-icon')).toHaveCount(1);
		await expect(t).toHaveAttribute('data-variant', 'outlined');
		await expect(t).toHaveAttribute('data-size', 'sm');
	});

	test('a tag with neither icon nor button renders its label only', async ({ h }) => {
		await h.mount('Tag', {});
		await expect(h.stage.locator('.tag svg')).toHaveCount(0);
		await expect(h.stage.locator('.tag button')).toHaveCount(0);
		await expect(h.stage.locator('.tag .t')).toHaveText('Label');
	});
});

test.describe('Kbd options', () => {
	test('a sequence of keys is separated by "then"', async ({ h }) => {
		await h.mount('Kbd', { keys: 'g h' });
		await expect(h.stage.locator('.tr-kbd .then')).toHaveCount(1);
		await expect(h.stage.locator('.tr-kbd kbd')).toHaveCount(2);
	});

	test('Apple platforms show the mod key with the Command symbol', async ({ h }) => {
		await h.mount('Kbd', { keys: 'mod+shift+p' });
		const linux = await h.stage.locator('.tr-kbd').innerText();
		await h.page.evaluate(() => {
			Object.defineProperty(navigator, 'userAgentData', { configurable: true, get: () => ({ platform: 'macOS' }) });
			Object.defineProperty(navigator, 'platform', { configurable: true, get: () => 'MacIntel' });
		});
		try {
			await h.mount('Kbd', { keys: 'mod+shift+p' });
			const apple = await h.stage.locator('.tr-kbd').innerText();
			expect(apple).toContain('⌘');
			expect(apple).not.toBe(linux);
		} finally {
			await h.page.evaluate(() => { delete (navigator as any).userAgentData; delete (navigator as any).platform; });
		}
	});

	test('a chord is one group with no separator, and class is forwarded', async ({ h }) => {
		await h.mount('Kbd', { keys: 'mod+shift+p', klass: true });
		await expect(h.stage.locator('.tr-kbd')).toHaveClass(/x-kbd/);
		await expect(h.stage.locator('.tr-kbd .then')).toHaveCount(0);
		await expect(h.stage.locator('.tr-kbd kbd')).toHaveCount(3);
	});
});

// ───────────────────────────── InputAddon
test.describe('InputAddon', () => {
	test('shows its text and an optional icon', async ({ h }) => {
		await h.mount('InputAddon', { icon: true });
		const a = h.stage.locator('.addon');
		await expect(a).toContainText('https://');
		await expect(a.locator('svg')).toHaveCount(1);
	});

	test('renders nothing when neither icon nor text is given', async ({ h }) => {
		await h.mount('InputAddon', { empty: true });
		const a = h.stage.locator('.addon');
		await expect(a).toBeEmpty();
	});
});

// ───────────────────────────── Checkbox
test.describe('Checkbox options', () => {
	test('onchange fires with the checkbox toggling its bound value', async ({ h }) => {
		await h.mount('Checkbox', { checked: false, onchange: true, children: true });
		await h.stage.locator('label.cb').click();
		expect((await h.events('change')).length).toBe(1);
		expect(await h.val('checked')).toBe(true);
		await expect(h.stage.locator('.box')).toHaveAttribute('data-on', 'true');
	});

	test('a hint without children is not rendered and the input keeps its label', async ({ h }) => {
		await h.mount('Checkbox', { checked: false, hint: true, children: false });
		await expect(h.stage.locator('small')).toHaveCount(0);
		await expect(h.stage.getByRole('checkbox', { name: 'Accept' })).toHaveCount(1);
	});

	test('an indeterminate checkbox shows the dash and its hint', async ({ h }) => {
		await h.mount('Checkbox', { checked: false, indeterminate: true, children: true, hint: true });
		await expect(h.stage.locator('.box svg')).toHaveCount(1);
		await expect(h.stage.locator('small')).toHaveText('Some hint');
	});
});

// ───────────────────────────── RadioGroup
test.describe('RadioGroup options', () => {
	test('no label and no initial value: choosing an option sets the value', async ({ h }) => {
		await h.mount('RadioGroup', {});
		await expect(h.stage.locator('legend')).toHaveCount(0);
		await expect(h.stage.locator('fieldset')).toHaveAttribute('data-orientation', 'vertical');
		await expect(h.stage.locator('input:checked')).toHaveCount(0);
		await h.stage.getByText('Medium', { exact: true }).click();
		expect(await h.val('value')).toBe('b');
	});

	test('a disabled group disables every option', async ({ h }) => {
		await h.mount('RadioGroup', { disabled: true, label: true, orientation: 'horizontal' });
		expect(await h.stage.locator('fieldset').evaluate((n) => (n as HTMLFieldSetElement).disabled)).toBe(true);
		await expect(h.stage.getByRole('radio')).toHaveCount(3);
		for (const r of await h.stage.getByRole('radio').all()) await expect(r).toBeDisabled();
		await expect(h.stage.locator('legend')).toHaveText('Size');
		await expect(h.stage.locator('label.opt[data-disabled="true"]')).toHaveCount(3);
	});

	test('one disabled option is disabled alone', async ({ h }) => {
		await h.mount('RadioGroup', { optionDisabled: true });
		await expect(h.stage.getByRole('radio', { name: 'Large' })).toBeDisabled();
		await expect(h.stage.getByRole('radio', { name: 'Small' })).toBeEnabled();
		await expect(h.stage.locator('label.opt[data-disabled="true"]')).toHaveCount(1);
	});
});

// ───────────────────────────── DescriptionList
test.describe('DescriptionList options', () => {
	test('with neither items nor children the list is empty', async ({ h }) => {
		await h.mount('DescriptionList', { source: 'none' });
		const dl = h.stage.locator('dl.dl');
		await expect(dl).toBeEmpty();
		await expect(dl).toHaveAttribute('data-layout', 'stacked');
		await expect(dl).toHaveAttribute('data-dividers', 'false');
	});

	test('term and detail classes and the list class are applied', async ({ h }) => {
		await h.mount('DescriptionList', { source: 'classed', layout: 'grid', dividers: true });
		await expect(h.stage.getByTestId('dl')).toHaveClass(/dl-extra/);
		await expect(h.stage.getByTestId('dt')).toHaveClass(/term-x/);
		await expect(h.stage.getByTestId('dt')).toHaveText('Role');
		await expect(h.stage.getByTestId('dd')).toHaveClass(/detail-x/);
		await expect(h.stage.getByTestId('dd')).toHaveText('Engineer');
	});
});

// ───────────────────────────── Avatar, AvatarGroup
test.describe('Avatar options', () => {
	test('an empty name has no initials', async ({ h }) => {
		await h.mount('Avatar', { name: '' });
		await expect(h.stage.locator('.av .ini')).toHaveText('');
	});

	test('two initials are taken from the first two words only', async ({ h }) => {
		await h.mount('Avatar', { name: 'ada byron lovelace' });
		await expect(h.stage.locator('.av .ini')).toHaveText('AB');
	});
});

test.describe('AvatarGroup options', () => {
	test('no overflow chip when everyone fits', async ({ h }) => {
		await h.mount('AvatarGroup', { count: 2, max: 4 });
		await expect(h.stage.locator('.more')).toHaveCount(0);
		await expect(h.stage.locator('.slot')).toHaveCount(2);
		await expect(h.stage.getByRole('group', { name: '2 people' })).toHaveCount(1);
	});

	test('an overflow chip counts the people beyond max', async ({ h }) => {
		await h.mount('AvatarGroup', { count: 8, max: 2, size: 'lg' });
		const more = h.stage.locator('.more');
		await expect(more).toHaveText('+6');
		await expect(more).toHaveAttribute('aria-label', '6 more');
		await expect(more).toHaveAttribute('data-size', 'lg');
		await expect(h.stage.locator('.slot')).toHaveCount(3);
	});

	test('avatars default to the md size', async ({ h }) => {
		await h.mount('AvatarGroup', { count: 1 });
		await expect(h.stage.locator('.av')).toHaveAttribute('data-size', 'md');
	});
});

// ───────────────────────────── ToggleChip
test.describe('ToggleChip options', () => {
	test('a silent chip toggles its pressed state without a callback', async ({ h }) => {
		await h.mount('ToggleChip', { pressed: false, silent: true, children: true });
		await h.stage.getByRole('button', { name: 'Rust' }).click();
		await expect(h.stage.getByRole('button', { name: 'Rust' })).toHaveAttribute('aria-pressed', 'true');
		expect(await h.val('pressed')).toBe(true);
		expect((await h.events('change')).length).toBe(0);
	});

	test('an icon-only chip has no label span', async ({ h }) => {
		await h.mount('ToggleChip', { pressed: false, empty: true, icon: true });
		await expect(h.stage.locator('button.chip .t')).toHaveCount(0);
		await expect(h.stage.locator('button.chip svg')).toHaveCount(1);
	});

	test('the check mark replaces the icon only while pressed', async ({ h }) => {
		await h.mount('ToggleChip', { check: true, icon: true, pressed: false });
		await expect(h.stage.locator('button.chip svg')).toHaveCount(1);
		await h.mount('ToggleChip', { check: true, icon: true, pressed: true });
		await expect(h.stage.locator('button.chip svg')).toHaveCount(1);
		await expect(h.stage.locator('button.chip')).toHaveAttribute('aria-pressed', 'true');
	});

	test('class and id are forwarded to the button', async ({ h }) => {
		await h.mount('ToggleChip', { pressed: false, rest: { class: 'extra', id: 'chip-1', 'aria-label': 'Filter' } });
		const chip = h.stage.locator('#chip-1');
		await expect(chip).toHaveClass(/extra/);
		await expect(chip).toHaveAttribute('aria-label', 'Filter');
	});
});

// ───────────────────────────── Icon
test.describe('Icon options', () => {
	test('children render when no name is given', async ({ h }) => {
		await h.mount('Icon', { kind: 'children' });
		const w = h.stage.locator('.tr-icon-custom');
		await expect(w.getByTestId('kids')).toHaveCount(1);
		await expect(w).toHaveAttribute('aria-hidden', 'true');
	});

	test('with neither a name nor children it renders nothing', async ({ h }) => {
		await h.mount('Icon', {});
		await expect(h.stage.locator('svg, .tr-icon, .tr-icon-custom')).toHaveCount(0);
	});

	test('a title makes the glyph a labelled image', async ({ h }) => {
		await h.mount('Icon', { name: 'info', title: true });
		const svg = h.stage.locator('svg.tr-icon');
		await expect(svg).toHaveAttribute('role', 'img');
		await expect(svg).not.toHaveAttribute('aria-hidden', /.*/);
		await expect(svg.locator('title')).toHaveText('Icon title');
	});

	test('a titled custom snippet is announced by its label', async ({ h }) => {
		await h.mount('Icon', { kind: 'snippet', title: true });
		const w = h.stage.locator('.tr-icon-custom');
		await expect(w).toHaveAttribute('role', 'img');
		await expect(w).toHaveAttribute('aria-label', 'Icon title');
	});
});

// ───────────────────────────── Stepper panel navigation
test.describe('Stepper panel api', () => {
	test('next and back move one step and stop at the ends', async ({ h }) => {
		await h.mount('Stepper', { panel: true, current: 0 });
		const fwd = h.stage.getByRole('button', { name: 'Forward' });
		const back = h.stage.getByRole('button', { name: 'Back' });
		await expect(h.stage.getByTestId('step-panel')).toHaveAttribute('data-first', 'true');
		await back.click();
		expect(await h.val('current')).toBe(0);
		for (let k = 0; k < 5; k++) await fwd.click();
		expect(await h.val('current')).toBe(3);
		await expect(h.stage.getByTestId('step-panel')).toHaveAttribute('data-last', 'true');
		await expect(h.stage.getByTestId('step-panel')).toHaveText('Step 4');
		await back.click();
		expect(await h.val('current')).toBe(2);
	});
});

// ───────────────────────────── Sparkline (charts)
test.describe('Sparkline options', () => {
	test('an all-null series draws no line and no end dot', async ({ h }) => {
		await h.mount('Sparkline', { values: 'allnull' });
		const svg = h.stage.locator('svg[role="img"]');
		await expect(svg.locator('circle')).toHaveCount(0);
		expect(await svg.locator('path').getAttribute('d')).toBe('');
	});

	test('a custom colour and label reach the line and the accessible name', async ({ h }) => {
		await h.mount('Sparkline', { values: 'trend', color: true, label: true });
		const svg = h.stage.locator('svg[role="img"]');
		await expect(svg.locator('path')).toHaveAttribute('stroke', 'var(--tr-primary)');
		await expect(svg).toHaveAttribute('aria-label', /^Revenue: /);
	});

	test('defaults: the first series colour and the Trend label', async ({ h }) => {
		await h.mount('Sparkline', { values: 'single' });
		const svg = h.stage.locator('svg[role="img"]');
		await expect(svg.locator('path')).toHaveAttribute('stroke', 'var(--trc-s1, light-dark(#2a78d6, #3987e5))');
		await expect(svg).toHaveAttribute('aria-label', 'Trend: 4');
		await expect(svg.locator('circle')).toHaveCount(1);
	});
});

// ───────────────────────────── null class and style (JS callers often pass null for "no class")
// A null class or style must be dropped, not printed as the text "null" in the markup.
test.describe('null class and style are dropped', () => {
	const cases: [string, Record<string, unknown>, string][] = [
		['Band', { rest: { class: null, style: null } }, '[data-testid="band"]'],
		['Cluster', { rest: { class: null, style: null } }, '[data-testid="lp"]'],
		['Container', { rest: { class: null } }, '[data-testid="lp"]'],
		['Grid', { rest: { class: null, style: null } }, '[data-testid="lp"]'],
		['Stack', { rest: { class: null, style: null } }, '[data-testid="lp"]'],
		['Text', { rest: { class: null } }, 'p.tx'],
		['Heading', { rest: { class: null } }, '.hd'],
		['Hero', { rest: { class: null } }, '[data-testid="hero"]'],
		['AspectRatio', { rest: { class: null } }, '.ar'],
		['Image', { src: 'ok', rest: { class: null } }, '.im'],
		['Link', { href: 'internal', rest: { class: null } }, 'a.ln'],
		['ToggleChip', { pressed: false, rest: { class: null } }, 'button.chip'],
		['Badge', { rest: { class: null } }, '.tr-badge'],
		['Tag', { rest: { class: null } }, '.tag'],
		['Kbd', { keys: 'g', rest: { class: null } }, '.tr-kbd'],
		['Card', { kind: 'static', elevation: 1, padding: 'md', children: true, rest: { class: null } }, '.card'],
		['Card', { kind: 'link', elevation: 1, padding: 'md', children: true, rest: { class: null } }, '.card'],
		['Card', { kind: 'button', elevation: 1, padding: 'md', children: true, rest: { class: null } }, '.card']
	];
	for (const [i, [name, combo, sel]] of cases.entries()) {
		test(`${name} #${i} renders without a "null" class or style`, async ({ h }) => {
			await h.mount(name, combo);
			const el = h.stage.locator(sel).first();
			await expect(el).toHaveCount(1);
			const cls = (await el.getAttribute('class')) ?? '';
			const style = (await el.getAttribute('style')) ?? '';
			expect(cls).not.toMatch(/\bnull\b|undefined/);
			expect(style).not.toMatch(/\bnull\b|undefined/);
		});
	}

	test('DescriptionList, Term and Detail ignore a null class', async ({ h }) => {
		await h.mount('DescriptionList', { source: 'null-class' });
		for (const sel of ['dl.dl', 'dt', 'dd']) {
			const cls = (await h.stage.locator(sel).first().getAttribute('class')) ?? '';
			expect(cls).not.toMatch(/\bnull\b|undefined/);
		}
		await expect(h.stage.locator('dt')).toHaveText('Role');
		await expect(h.stage.locator('dd')).toHaveText('Engineer');
	});

	test('a description term and detail without children are empty cells', async ({ h }) => {
		await h.mount('DescriptionList', { source: 'empty-cells' });
		await expect(h.stage.getByTestId('dt')).toBeEmpty();
		await expect(h.stage.getByTestId('dd')).toBeEmpty();
	});

	test('a null sparkline label is not printed', async ({ h }) => {
		await h.mount('Sparkline', { values: 'trend', label: null });
		const svg = h.stage.locator('svg[role="img"]');
		await expect(svg).toHaveAttribute('aria-label', /^: /);
		expect(await svg.getAttribute('aria-label')).not.toMatch(/null/);
	});
});

// ───────────────────────────── Tooltip (charts): flips to the left of the cursor near the right edge
test.describe('chart Tooltip placement', () => {
	test('the tooltip flips to the left of the cursor once past 60% of the plot', async ({ h }) => {
		await h.mount('LineChart', {});
		const svg = h.stage.locator('svg[role=group]');
		const bb = (await svg.boundingBox())!;
		await h.page.mouse.move(bb.x + bb.width * 0.15, bb.y + 60);
		await expect(h.stage.locator('.tip')).toHaveAttribute('data-flip', 'false');
		await h.page.mouse.move(bb.x + bb.width * 0.9, bb.y + 60);
		await expect(h.stage.locator('.tip')).toHaveAttribute('data-flip', 'true');
	});
});
