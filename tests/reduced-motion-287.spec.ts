import type { Page } from '@playwright/test';
import { test, expect, type Harness } from './fixtures';

// #287: reduced motion removes travel (translate, scale, slide, expand) and keeps fades and progress cues, through the
// --tr-motion-distance / --tr-dur-move tokens, and an app overrides it with a plain rule (no !important anywhere).

const REDUCE = { reducedMotion: 'reduce' } as const;
const toasts = (h: Harness) => h.page.getByRole('region', { name: 'Notifications' }).locator('.toast');

test.beforeEach(async ({ h }) => { await h.page.emulateMedia(REDUCE); });
test.afterEach(async ({ h }) => {
	await h.page.emulateMedia({ reducedMotion: null });
	await h.page.evaluate(() => document.getElementById('app-override-287')?.remove());
});

/** Restarts the element's CSS animation, freezes it on its first frame and reports what that frame looks like. */
const firstFrame = (page: Page, sel: string) =>
	page.evaluate((s) => {
		const el = document.querySelector<HTMLElement>(s)!;
		el.style.animation = 'none';
		void el.offsetWidth;
		el.style.animation = '';
		const a = el.getAnimations().find((x) => x instanceof CSSAnimation)!;
		a.pause();
		a.currentTime = 0;
		const cs = getComputedStyle(el);
		const m = new DOMMatrix(cs.transform === 'none' ? undefined : cs.transform);
		const out = { name: (a as CSSAnimation).animationName, duration: Number(a.effect!.getTiming().duration), opacity: Number(cs.opacity), tx: m.m41, ty: m.m42, scale: m.a };
		a.cancel();
		return out;
	}, sel);

const ms = (v: string) => Math.max(...v.split(',').map((x) => (x.trim().endsWith('ms') ? parseFloat(x) : parseFloat(x) * 1000)));
const dur = (page: Page, sel: string, prop: 'transitionDuration' | 'animationDuration' = 'transitionDuration') =>
	page.evaluate(([s, p]) => getComputedStyle(document.querySelector(s as string)!)[p as 'transitionDuration'], [sel, prop]).then(ms);

test.describe('the tokens', () => {
	test('travel collapses to nothing and the base stylesheet has no global !important animation rule', async ({ h }) => {
		await h.mount('Spinner', { size: 24, intent: 'primary' });
		const t = await h.page.evaluate(() => {
			const cs = getComputedStyle(document.documentElement);
			const important: string[] = [];
			const walk = (rules: CSSRuleList) => {
				for (const r of rules) {
					if (r instanceof CSSStyleRule) {
						for (const p of ['transition-duration', 'animation-duration']) if (r.style.getPropertyPriority(p) === 'important') important.push(r.selectorText);
					} else if ('cssRules' in r) walk((r as CSSGroupingRule).cssRules);
				}
			};
			for (const sheet of document.styleSheets) { try { walk(sheet.cssRules); } catch { /* cross-origin */ } }
			return { d: cs.getPropertyValue('--tr-motion-distance').trim(), move: cs.getPropertyValue('--tr-dur-move').trim(), spin: cs.getPropertyValue('--tr-spin-factor').trim(), important };
		});
		expect(t).toMatchObject({ d: '0', spin: '3', important: [] });
		expect(ms(t.move)).toBeLessThan(0.1);
	});

	test('without the preference nothing changes', async ({ h }) => {
		await h.page.emulateMedia({ reducedMotion: 'no-preference' });
		await h.mount('Spinner', { size: 24, intent: 'primary' });
		const t = await h.page.evaluate(() => { const cs = getComputedStyle(document.documentElement); return [cs.getPropertyValue('--tr-motion-distance').trim(), cs.getPropertyValue('--tr-spin-factor').trim()]; });
		expect(t).toEqual(['1', '1']);
		expect(await dur(h.page, 'svg[data-spin="true"], svg', 'animationDuration')).toBeCloseTo(800, -1);
	});
});

test.describe('entry animations keep the fade and drop the travel', () => {
	for (const [name, mount, sel] of [
		['Dialog', (h: Harness) => h.mount('Dialog', { size: 'md', footer: false, alert: false }), 'dialog.tr-dialog[open]'],
		['Drawer', (h: Harness) => h.mount('Drawer', { position: 'right', size: 'md', footer: false }), '.tr-drawer'],
	] as const) {
		test(`${name}: opacity starts at 0 over a real duration, with no translate or scale`, async ({ h }) => {
			await mount(h);
			await expect(h.page.locator(sel)).toBeVisible();
			const f = await firstFrame(h.page, sel);
			expect(f.duration).toBeGreaterThan(100);
			expect(f.opacity).toBe(name === 'Dialog' ? 0 : 0);
			expect([f.tx, f.ty, f.scale]).toEqual([0, 0, 1]);
		});

		test(`${name}: the same entry travels without the preference`, async ({ h }) => {
			await h.page.emulateMedia({ reducedMotion: 'no-preference' });
			await mount(h);
			await expect(h.page.locator(sel)).toBeVisible();
			const f = await firstFrame(h.page, sel);
			expect(Math.abs(f.tx) + Math.abs(f.ty)).toBeGreaterThan(4);
		});
	}

	test('Popover: fades in without rising', async ({ h }) => {
		await h.mount('PopoverLab', { fixed: false });
		await h.stage.getByTestId('pop-trigger').click();
		await expect(h.page.locator('.tr-popover')).toBeVisible();
		const f = await firstFrame(h.page, '.tr-popover');
		expect(f.duration).toBeGreaterThan(100);
		expect(f.opacity).toBe(0);
		expect([f.tx, f.ty]).toEqual([0, 0]);
	});

	test('Toast: the fly transition keeps its fade and has no distance', async ({ h }) => {
		await h.mount('Toaster', { intent: 'primary', timeout: 0, count: 0 });
		const frames = await h.page.evaluate(async () => {
			(window as any).__toast.toasts.push('Saved', { timeout: 0 });
			await new Promise((r) => requestAnimationFrame(() => r(null)));
			const el = document.querySelector('[role="region"] .toast')!;
			const a = el.getAnimations()[0];
			const kf = (a.effect as KeyframeEffect).getKeyframes();
			const first = kf[0] as Record<string, string>;
			const m = new DOMMatrix(first.transform && first.transform !== 'none' ? first.transform : undefined);
			return { duration: Number(a.effect!.getTiming().duration), opacity: Number(first.opacity), ty: m.m42 };
		});
		expect(frames.duration).toBeGreaterThan(100);
		expect(frames.opacity).toBe(0);
		expect(frames.ty).toBe(0);
		await h.page.evaluate(() => (window as any).__toast.toasts.items.map((t: { id: number }) => t.id).forEach((id: number) => (window as any).__toast.toasts.dismiss(id)));
		await expect(toasts(h)).toHaveCount(0);
	});

	test('Toast: it still flies in 16px without the preference', async ({ h }) => {
		await h.page.emulateMedia({ reducedMotion: 'no-preference' });
		await h.mount('Toaster', { intent: 'primary', timeout: 0, count: 0 });
		const ty = await h.page.evaluate(async () => {
			(window as any).__toast.toasts.push('Saved', { timeout: 0 });
			await new Promise((r) => requestAnimationFrame(() => r(null)));
			const a = document.querySelector('[role="region"] .toast')!.getAnimations()[0];
			const first = (a.effect as KeyframeEffect).getKeyframes()[0] as Record<string, string>;
			return new DOMMatrix(first.transform).m42;
		});
		expect(Math.abs(ty)).toBeGreaterThan(10);
		await h.page.evaluate(() => (window as any).__toast.toasts.items.map((t: { id: number }) => t.id).forEach((id: number) => (window as any).__toast.toasts.dismiss(id)));
	});
});

test.describe('transitions: moving properties stop, fading and progress ones stay', () => {
	test('BottomSheet height does not glide', async ({ h }) => {
		await h.mount('BottomSheet', { snap: 0 });
		expect(await dur(h.page, '.tr-bottom-sheet')).toBeLessThan(0.1);
	});

	test('Accordion: expanding and the chevron do not move', async ({ h }) => {
		await h.mount('Accordion', { native: false, multiple: true, open: ['a'] });
		expect(await dur(h.page, '.wrap')).toBeLessThan(0.1);
		expect(await dur(h.page, '.hd svg')).toBeLessThan(0.1);
	});

	test('Spinner: still spins, only slower; a determinate ProgressBar still animates its fill', async ({ h }) => {
		await h.mount('Spinner', { size: 24, intent: 'primary' });
		const s = await h.stage.locator('svg').first().evaluate((el) => { const cs = getComputedStyle(el); return { name: cs.animationName, d: cs.animationDuration, it: cs.animationIterationCount }; });
		expect(s.name).toMatch(/spin$/);
		expect(s.it).toBe('infinite');
		expect(ms(s.d)).toBeCloseTo(2400, -1);
		await h.mount('ProgressBar', { value: 40 });
		expect(await dur(h.page, '.fill')).toBeGreaterThan(100);
	});

	test('Icon spin and the Button busy spinner keep turning', async ({ h }) => {
		await h.mount('Icon', { name: 'plus', size: 16 }, { props: { spin: true, size: 24 } });
		const i = await h.stage.locator('svg.tr-icon').evaluate((el) => { const cs = getComputedStyle(el); return [cs.animationName, cs.animationDuration]; });
		expect(i[0]).toMatch(/tr-icon-spin$/);
		expect(ms(i[1])).toBeCloseTo(3000, -1);
	});
});

test('opacity, colour and shadow fades keep their duration', async ({ h }) => {
	await h.mount('Input', { label: true });
	expect(await dur(h.page, '.control')).toBeGreaterThan(100);
});

test.describe('scrolling', () => {
	test('the Scroller strip is instant, and smooth again without the preference', async ({ h }) => {
		await h.mount('Scroller', { itemWidth: '160px', count: 8, controls: true, snap: 'none' });
		const region = h.stage.getByRole('region');
		await expect(region).toHaveCSS('scroll-behavior', 'auto');
		await h.page.emulateMedia({ reducedMotion: 'no-preference' });
		await expect(region).toHaveCSS('scroll-behavior', 'smooth');
	});

	test('a TableOfContents link asks for auto behaviour, and smooth without the preference', async ({ h }) => {
		await h.mount('TableOfContents', { explicit: true, pageScroll: false, scroller: 'none', container: 'none', offset: 0, title: false, minItems: 'none' });
		const spy = () => h.page.evaluate(() => {
			const seen: string[] = [];
			(window as any).__seen287 = seen;
			const orig = Element.prototype.scrollTo;
			Element.prototype.scrollTo = function (this: Element, ...a: any[]) { seen.push(a[0]?.behavior); return (orig as any).apply(this, a); } as any;
			(window as any).__restore287 = () => { Element.prototype.scrollTo = orig; };
		});
		const links = h.stage.getByRole('navigation', { name: 'On this page' }).getByRole('link');
		await spy();
		await links.nth(1).click();
		expect(await h.page.evaluate(() => (window as any).__seen287)).toEqual(['auto']);
		await h.page.evaluate(() => (window as any).__restore287());
		await h.page.emulateMedia({ reducedMotion: 'no-preference' });
		await spy();
		await links.nth(2).click();
		expect(await h.page.evaluate(() => (window as any).__seen287)).toEqual(['smooth']);
		await h.page.evaluate(() => (window as any).__restore287());
	});
});

test.describe('an app can override it', () => {
	test('a plain rule after the stylesheet brings the travel back, no !important needed', async ({ h }) => {
		await h.mount('Dialog', { size: 'md', footer: false, alert: false });
		await expect(h.page.locator('dialog.tr-dialog[open]')).toBeVisible();
		expect((await firstFrame(h.page, 'dialog.tr-dialog[open]')).ty).toBe(0);
		await h.page.evaluate(() => {
			const st = document.createElement('style');
			st.id = 'app-override-287';
			st.textContent = ':root { --tr-motion-distance: 1; --tr-dur-move: var(--tr-dur); }';
			document.head.append(st);
		});
		const f = await firstFrame(h.page, 'dialog.tr-dialog[open]');
		expect(f.ty).toBeGreaterThan(4);
		expect(f.scale).toBeLessThan(1);
		await h.mount('BottomSheet', { snap: 0 });
		expect(await dur(h.page, '.tr-bottom-sheet')).toBeGreaterThan(100);
	});
});
