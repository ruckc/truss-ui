import { test, expect } from './fixtures';
import type { Harness } from './fixtures';

// A press held on a link belongs to the browser (its link menu), and a tip that has nothing to show must not swallow the click after a slow tap.

/** Holds a finger on `sel` for 560 ms, then lifts it; which of the browser's own actions did the page prevent? */
const hold = (h: Harness, sel: string) =>
	h.stage.locator(sel).evaluate(async (el) => {
		const ev = (type: string) => new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true, pointerId: 5, clientX: 20, clientY: 20 });
		el.addEventListener('click', (e) => { (window as any).__clickPrevented = e.defaultPrevented; e.preventDefault(); });
		(window as any).__clickPrevented = 'swallowed';
		el.dispatchEvent(ev('pointerdown'));
		await new Promise((r) => setTimeout(r, 560));
		const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
		el.dispatchEvent(menu);
		el.dispatchEvent(ev('pointerup'));
		el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
		return { menu: menu.defaultPrevented, click: (window as any).__clickPrevented, tips: document.querySelectorAll('[role=tooltip]').length };
	});
const untouched = { menu: false, click: false, tips: 0 };

test.describe('a long touch press on a link or an uncut label', () => {
	test('NavLink with an icon, its label shown or collapsed', async ({ h }) => {
		await h.mount('NavLink', { glyph: true, variant: 'tab' });
		expect(await hold(h, 'a')).toEqual(untouched);
		await h.page.setViewportSize({ width: 400, height: 800 });
		await h.mount('AppShell', {}, { width: 380, props: { navRow: true } });
		expect(await hold(h, '.nav-row a >> nth=1')).toEqual(untouched);
	});

	test('a link Button: with a label, a tooltip, or only an icon', async ({ h }) => {
		for (const props of [{}, { tooltip: 'Opens the docs' }]) {
			await h.mount('Button', { label: true }, { props: { href: '#x', ...props } });
			expect(await hold(h, 'a')).toEqual(untouched);
		}
		await h.mount('Button', { icon: true }, { props: { href: '#x' } });
		expect(await hold(h, 'a')).toEqual(untouched);
	});

	test('a Button whose label fits still clicks after a slow press; one with a tip still shows it instead', async ({ h }) => {
		await h.mount('Button', { label: true });
		expect(await hold(h, 'button')).toEqual(untouched);
		await h.mount('Button', { icon: true });
		expect(await hold(h, 'button')).toEqual({ menu: true, click: 'swallowed', tips: 1 });
	});
});
