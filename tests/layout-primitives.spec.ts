import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';

/** The stage's content width (its padding is not available to the component). */
const inner = (h: any): Promise<number> => h.stage.evaluate((n: HTMLElement) => { const s = getComputedStyle(n); return n.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); });
const px = (s: string) => parseFloat(s);
/** The pixel value a spacing token resolves to. */
const space = (n: number) => ({ 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 7: 32, 8: 40, 9: 48, 10: 64, 11: 80, 12: 96 })[n]!;

// ───────────────────────────── Container
if (wanted('Container'))
	test.describe('Container', () => {
		for (const [i, c] of sample('Container').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Container', c, { width: 1400 });
				const el = h.stage.getByTestId('lp');
				await expect(el).toHaveJSProperty('tagName', (c.as as string).toUpperCase());
				await expect(el).toHaveClass(/tr-container/);
				const w = (await el.boundingBox())!.width;
				const cap = { sm: 640, md: 896, lg: 1152, full: 1400 }[c.size as string]!;
				expect(Math.round(w)).toBe(Math.round(Math.min(cap, await inner(h))));
				expect(await h.audit()).toEqual([]);
			});
		}
		test('gutters hold at 320px and the box never overflows', async ({ h }) => {
			await h.mount('Container', { size: 'lg' }, { width: 320 });
			const el = h.stage.getByTestId('lp');
			const pad = await el.evaluate((n) => getComputedStyle(n).paddingLeft);
			expect(px(pad)).toBeGreaterThanOrEqual(16);
			expect(Math.round((await el.boundingBox())!.width)).toBe(Math.round(await inner(h)));
			expect(await el.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
		});
		test('forwards class and rest props', async ({ h }) => {
			await h.mount('Container', { as: 'section', rest: { class: 'extra', 'aria-label': 'Page' } });
			const el = h.stage.getByTestId('lp');
			await expect(el).toHaveClass(/extra/);
			await expect(el).toHaveClass(/tr-container/);
			await expect(el).toHaveAttribute('aria-label', 'Page');
		});
	});

// ───────────────────────────── Stack
if (wanted('Stack'))
	test.describe('Stack', () => {
		for (const [i, c] of sample('Stack').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Stack', c);
				const el = h.stage.getByTestId('lp');
				await expect(el).toHaveJSProperty('tagName', (c.as as string).toUpperCase());
				const cs = await el.evaluate((n) => { const s = getComputedStyle(n); return { d: s.display, dir: s.flexDirection, gap: s.rowGap }; });
				expect(cs.d).toBe('flex');
				expect(cs.dir).toBe('column');
				expect(px(cs.gap)).toBe(space(c.gap as number));
				// children are stacked vertically, separated by exactly the gap
				const [a, b] = await Promise.all([0, 1].map((k) => h.stage.locator('[data-box]').nth(k).boundingBox()));
				expect(Math.round(b!.y - (a!.y + a!.height))).toBe(space(c.gap as number));
				const box = (await el.boundingBox())!;
				if (c.align === 'stretch') expect(Math.round(a!.width)).toBe(Math.round(box.width));
				else expect(a!.width).toBeLessThan(box.width);
				if (c.align === 'start') expect(Math.round(a!.x)).toBe(Math.round(box.x));
				if (c.align === 'end') expect(Math.round(a!.x + a!.width)).toBe(Math.round(box.x + box.width));
				expect(await h.audit()).toEqual([]);
			});
		}
	});

// ───────────────────────────── Cluster
if (wanted('Cluster'))
	test.describe('Cluster', () => {
		for (const [i, c] of sample('Cluster').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Cluster', c, { width: 600 });
				const el = h.stage.getByTestId('lp');
				const cs = await el.evaluate((n) => { const s = getComputedStyle(n); return { d: s.display, wrap: s.flexWrap, gap: s.columnGap, jc: s.justifyContent }; });
				expect(cs.d).toBe('flex');
				expect(cs.wrap).toBe('wrap');
				expect(px(cs.gap)).toBe(space(c.gap as number));
				const [a, b] = await Promise.all([0, 1].map((k) => h.stage.locator('[data-box]').nth(k).boundingBox()));
				expect(Math.round(a!.y)).toBe(Math.round(b!.y)); // same row
				const box = (await el.boundingBox())!;
				if (c.justify === 'between') {
					const last = (await h.stage.locator('[data-box]').nth(2).boundingBox())!;
					expect(Math.round(last.x + last.width)).toBe(Math.round(box.x + box.width));
				} else {
					expect(Math.round(b!.x - (a!.x + a!.width))).toBe(space(c.gap as number));
				}
				if (c.justify === 'start') expect(Math.round(a!.x)).toBe(Math.round(box.x));
				expect(await h.audit()).toEqual([]);
			});
		}
		test('wraps instead of overflowing', async ({ h }) => {
			await h.mount('Cluster', { gap: 4 }, { width: 200 });
			const ys = await h.stage.locator('[data-box]').evaluateAll((n) => new Set(n.map((e) => Math.round(e.getBoundingClientRect().top))).size);
			expect(ys).toBeGreaterThan(1);
		});
	});

// ───────────────────────────── Grid
if (wanted('Grid'))
	test.describe('Grid', () => {
		const cols = (h: any) => h.stage.getByTestId('lp').evaluate((n: HTMLElement) => getComputedStyle(n).gridTemplateColumns.split(' ').length);
		for (const [i, c] of sample('Grid').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Grid', c, { width: 900 });
				const el = h.stage.getByTestId('lp');
				await expect(el).toHaveJSProperty('tagName', (c.as as string).toUpperCase());
				const cs = await el.evaluate((n) => { const s = getComputedStyle(n); return { d: s.display, gap: s.columnGap }; });
				expect(cs.d).toBe('grid');
				expect(px(cs.gap)).toBe(space(c.gap as number));
				// every column is at least `min` wide, and as many as fit are used
				const minPx = parseFloat(c.min as string) * 16;
				const n = await cols(h);
				expect(n).toBe(Math.floor(((await inner(h)) + space(c.gap as number)) / (minPx + space(c.gap as number))));
				const w = (await h.stage.locator('[data-box]').first().boundingBox())!.width;
				expect(w).toBeGreaterThanOrEqual(minPx - 0.5);
				expect(await h.audit()).toEqual([]);
			});
		}
		test('reflows without media queries and never overflows at 320px', async ({ h }) => {
			await h.mount('Grid', { min: '16rem', gap: 4 }, { width: 1200 });
			const wide = await cols(h);
			await h.mount('Grid', { min: '16rem', gap: 4 }, { width: 320 });
			expect(wide).toBeGreaterThan(2);
			expect(await cols(h)).toBe(1);
			const el = h.stage.getByTestId('lp');
			expect(await el.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
		});
		test('a min wider than the container still fits (single column)', async ({ h }) => {
			await h.mount('Grid', { min: '40rem' }, { width: 320 });
			const el = h.stage.getByTestId('lp');
			expect(await el.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
		});
		test('forwards class, style and rest props', async ({ h }) => {
			await h.mount('Grid', { rest: { class: 'extra', style: 'outline: 1px solid red', 'data-x': '1' } });
			const el = h.stage.getByTestId('lp');
			await expect(el).toHaveClass(/extra/);
			await expect(el).toHaveAttribute('data-x', '1');
			expect(await el.evaluate((n) => getComputedStyle(n).display)).toBe('grid');
			expect(await el.evaluate((n) => (n as HTMLElement).style.outline)).toContain('red');
		});
	});

// ───────────────────────────── Card (composition: media, equal-height grids, href + actions)
const interactiveSel = 'a[href], button, input, select, textarea, summary, [tabindex]';

if (wanted('Card'))
	test.describe('Card composition', () => {
		for (const href of [false, true]) {
			test(`footers align at the bottom of an equal-height grid${href ? ' (href cards)' : ''}`, async ({ h }) => {
				await h.mount('CardGrid', { href }, { width: 800 });
				const cards = await Promise.all([0, 1, 2].map((i) => h.stage.getByTestId(`card-${i}`).boundingBox()));
				const acts = await Promise.all([0, 1, 2].map((i) => h.stage.getByTestId(`card-${i}`).locator('.act').boundingBox()));
				// one row, equal heights
				expect(new Set(cards.map((b) => Math.round(b!.y))).size).toBe(1);
				expect(new Set(cards.map((b) => Math.round(b!.height))).size).toBe(1);
				// the action bars end at the same y even though the content above differs
				const bottoms = acts.map((b) => Math.round(b!.y + b!.height));
				expect(new Set(bottoms).size).toBe(1);
				expect(bottoms[0]).toBe(Math.round(cards[0]!.y + cards[0]!.height) - 1); // 1px border
				// the body really is unequal, so the alignment is doing work
				const bodies = await Promise.all([0, 1, 2].map((i) => h.stage.getByTestId(`card-${i}`).locator('p').boundingBox()));
				expect(bodies[0]!.height).toBeLessThan(bodies[2]!.height);
				expect(await h.audit()).toEqual([]);
			});
		}

		test('media is full-bleed and clipped by the rounded corners', async ({ h }) => {
			await h.mount('Card', { kind: 'static', elevation: 1, padding: 'md', media: true, children: true });
			const card = h.stage.locator('.card');
			const cb = (await card.boundingBox())!;
			const mb = (await h.stage.getByTestId('media').boundingBox())!;
			expect(Math.round(mb.x - cb.x)).toBe(1); // only the border
			expect(Math.round(cb.x + cb.width - (mb.x + mb.width))).toBe(1);
			expect(Math.round(mb.y - cb.y)).toBe(1);
			// only the media wrapper clips (#132), so a popover in the card is not cut off
			const cs = await h.stage.locator('.media').evaluate((n) => { const s = getComputedStyle(n); return { o: s.overflow, r: s.borderTopLeftRadius }; });
			expect(cs.o).toBe('hidden');
			expect(await card.evaluate((n) => getComputedStyle(n).overflow)).toBe('visible');
			expect(parseFloat(cs.r)).toBeGreaterThan(0);
			// media sits above the body
			const bb = (await h.stage.locator('.bd').boundingBox())!;
			expect(bb.y).toBeGreaterThanOrEqual(mb.y + mb.height);
		});

		test('an href card keeps inner actions valid and clickable', async ({ h }) => {
			await h.mount('CardGrid', { href: true }, { width: 800 });
			const card = h.stage.getByTestId('card-1');
			await expect(card).toHaveJSProperty('tagName', 'DIV');
			const link = card.locator('a.lnk');
			await expect(link).toHaveAttribute('href', '#card-1');
			// no interactive content inside the link, and the action is a sibling of it, not a descendant
			await expect(link.locator(interactiveSel)).toHaveCount(0);
			const btn = card.getByRole('button', { name: 'Open 1' });
			await expect(btn).toHaveCount(1);
			expect(await btn.evaluate((n) => !!n.closest('a'))).toBe(false);
			// the action receives the click (not the link overlay)
			await btn.click();
			expect((await h.events('action')).map((e) => e.args[0])).toEqual([1]);
			await expect.poll(() => h.page.evaluate(() => location.hash)).not.toBe('#card-1');
			// everywhere else on the card follows the link, including the empty part of the action bar
			const act = (await card.locator('.act').boundingBox())!;
			await h.page.mouse.click(act.x + 8, act.y + act.height / 2);
			await expect.poll(() => h.page.evaluate(() => location.hash)).toBe('#card-1');
			await h.stage.getByTestId('card-2').locator('.bd').click();
			await expect.poll(() => h.page.evaluate(() => location.hash)).toBe('#card-2');
		});

		test('keyboard: the link then the action are separate tab stops', async ({ h }) => {
			await h.mount('CardGrid', { href: true }, { width: 800 });
			await h.stage.getByTestId('card-0').locator('a.lnk').focus();
			await h.page.keyboard.press('Tab');
			await expect(h.stage.getByRole('button', { name: 'Open 0' })).toBeFocused();
		});

		test('forwards class and rest props to the card root', async ({ h }) => {
			await h.mount('Card', { kind: 'static', elevation: 1, padding: 'md', children: true, rest: { class: 'extra', id: 'cid', 'aria-label': 'Project', 'data-x': '1' } });
			const card = h.stage.locator('.card');
			await expect(card).toHaveClass(/extra/);
			await expect(card).toHaveAttribute('id', 'cid');
			await expect(card).toHaveAttribute('aria-label', 'Project');
			await expect(card).toHaveAttribute('data-x', '1');
			await h.mount('Card', { kind: 'button', elevation: 1, padding: 'md', children: true, rest: { 'aria-label': 'Open', 'data-x': '1' } });
			await expect(h.stage.locator('button.card')).toHaveAttribute('data-x', '1');
		});

		test('an href card sends link attributes to the link and the rest to the card', async ({ h }) => {
			await h.mount('Card', { kind: 'link', elevation: 1, padding: 'md', children: true, rest: { class: 'extra', target: '_blank', rel: 'noopener', 'aria-label': 'Open project', id: 'cid' } });
			const card = h.stage.locator('.card');
			const link = h.stage.locator('a.lnk');
			await expect(card).toHaveClass(/extra/);
			await expect(card).toHaveAttribute('id', 'cid');
			await expect(link).toHaveAttribute('target', '_blank');
			await expect(link).toHaveAttribute('rel', 'noopener');
			await expect(link).toHaveAttribute('aria-label', 'Open project');
			await expect(card).not.toHaveAttribute('target', /.*/);
		});
	});

// ───────────────────────────── Hero
if (wanted('Hero'))
	test.describe('Hero', () => {
		for (const [i, c] of sample('Hero').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Hero', c, { width: 1000 });
				const hero = h.stage.getByTestId('hero');
				const heading = hero.getByRole('heading', { level: c.level as number });
				await expect(heading).toHaveText('Ship the interface');
				await expect(hero.getByRole('heading')).toHaveCount(1);
				await expect(hero).toHaveAttribute('aria-labelledby', (await heading.getAttribute('id'))!);
				await expect(hero.getByText('New release')).toHaveCount(c.eyebrow ? 1 : 0);
				await expect(hero.getByText('A short supporting sentence.')).toHaveCount(c.lede ? 1 : 0);
				await expect(hero.getByRole('button', { name: 'Start' })).toHaveCount(c.actions ? 1 : 0);
				await expect(h.stage.getByTestId('hero-media')).toHaveCount(c.media ? 1 : 0);
				const ai = await hero.evaluate((n) => getComputedStyle(n.querySelector('.txt')!).alignItems);
				// newer Chromium serialises the start keyword differently (flex-start / flow-start / start)
				if (c.align === 'center') expect(ai).toBe('center');
				else expect(ai).toMatch(/^(flex-start|flow-start|start)$/);
				if (c.media) {
					const t = (await hero.locator('.txt').boundingBox())!;
					const m = (await h.stage.getByTestId('hero-media').boundingBox())!;
					if (c.align === 'center') expect(m.y).toBeGreaterThanOrEqual(t.y + t.height - 1); // stacked below
					else expect(m.x).toBeGreaterThanOrEqual(t.x + t.width - 1); // beside, on a wide screen
				}
				expect(await h.audit()).toEqual([]);
			});
		}
		test('the heading uses the display font tokens', async ({ h }) => {
			await h.mount('Hero', { align: 'start', level: 1 });
			await h.page.evaluate(() => {
				const r = document.documentElement.style;
				r.setProperty('--tr-font-display', 'Georgia, serif');
				r.setProperty('--tr-display-tracking', '0.05em');
				r.setProperty('--tr-display-transform', 'uppercase');
			});
			const cs = await h.stage.getByRole('heading').evaluate((n) => { const s = getComputedStyle(n); return { f: s.fontFamily, t: s.textTransform, l: s.letterSpacing }; });
			expect(cs.f).toContain('Georgia');
			expect(cs.t).toBe('uppercase');
			expect(parseFloat(cs.l)).toBeGreaterThan(0);
			await h.page.evaluate(() => ['--tr-font-display', '--tr-display-tracking', '--tr-display-transform'].forEach((k) => document.documentElement.style.removeProperty(k)));
		});
		test('stacks and does not overflow at 320px', async ({ h }) => {
			await h.mount('Hero', { align: 'start', level: 1, eyebrow: true, lede: true, actions: true, media: true }, { width: 320 });
			const hero = h.stage.getByTestId('hero');
			const t = (await hero.locator('.txt').boundingBox())!;
			const m = (await h.stage.getByTestId('hero-media').boundingBox())!;
			expect(m.y).toBeGreaterThanOrEqual(t.y + t.height - 1);
			expect(await hero.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
		});
		test('is a labelled section by default', async ({ h }) => {
			await h.mount('Hero', { align: 'start', level: 2 });
			await expect(h.stage.getByTestId('hero')).toHaveJSProperty('tagName', 'SECTION');
		});
	});

// ───────────────────────────── Band
if (wanted('Band'))
	test.describe('Band', () => {
		const resolve = (h: any, token: string) => h.page.evaluate((t: string) => { const e = document.createElement('i'); e.style.color = `var(${t})`; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; }, token);
		for (const [i, c] of sample('Band').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Band', c, { width: 1200 });
				const band = h.stage.getByTestId('band');
				await expect(band).toHaveJSProperty('tagName', 'SECTION');
				const cs = await band.evaluate((n) => { const s = getComputedStyle(n); return { bg: s.backgroundColor, fg: s.color, pt: s.paddingTop, pb: s.paddingBottom }; });
				const token = { surface: '--tr-surface', container: '--tr-surface-container', primary: '--tr-primary' }[c.background as string]!;
				expect(cs.bg).toBe(await resolve(h, token));
				if (c.background === 'primary') expect(cs.fg).toBe(await resolve(h, '--tr-on-primary'));
				expect(parseFloat(cs.pt)).toBe(space(c.padding as number));
				expect(parseFloat(cs.pb)).toBe(space(c.padding as number));
				// the content sits in a Container: capped width, centred
				const inner = band.locator('.tr-container');
				await expect(inner).toHaveAttribute('data-size', c.size as string);
				const bb = (await band.boundingBox())!;
				const ib = (await inner.boundingBox())!;
				if (c.size === 'md') {
					expect(Math.round(ib.width)).toBe(896);
					expect(Math.round(ib.x - bb.x)).toBe(Math.round(bb.x + bb.width - (ib.x + ib.width)));
				}
				expect(await h.audit()).toEqual([]);
			});
		}
	});
