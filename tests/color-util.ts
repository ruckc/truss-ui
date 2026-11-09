import type { Locator, Page } from '@playwright/test';

/** Relative luminance of an `rgb(...)` / `rgba(...)` string. */
const luminance = (rgb: string) => {
	const [r, g, b] = rgb.match(/[\d.]+/g)!.slice(0, 3).map((v) => {
		const c = Number(v) / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast ratio between two `rgb(...)` colours. */
export const contrast = (a: string, b: string) => {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
};

/** The element's text colour and the first non-transparent background behind it. */
export const colours = (el: Locator): Promise<{ fg: string; bg: string }> =>
	el.evaluate((n) => {
		let bg = 'rgb(255, 255, 255)';
		for (let e: Element | null = n; e; e = e.parentElement) {
			const c = getComputedStyle(e).backgroundColor;
			if (c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') { bg = c; break; }
		}
		return { fg: getComputedStyle(n).color, bg };
	});

/** Resolve a CSS expression (`var(--tr-text-2xl)`) to its computed value in the page. */
export const computedOf = (page: Page, prop: string, value: string) =>
	page.evaluate(([p, v]: [string, string]) => {
		const probe = document.createElement('div');
		probe.style.setProperty(p, v);
		document.body.appendChild(probe);
		const out = getComputedStyle(probe).getPropertyValue(p);
		probe.remove();
		return out;
	}, [prop, value] as [string, string]);

/** Resolve a CSS expression the way it resolves inside `el`'s parent, so theme and density wrappers apply. */
export const resolvedIn = (el: Locator, prop: string, value: string): Promise<string> =>
	el.evaluate((n, [p, v]) => {
		const probe = document.createElement('div');
		probe.style.setProperty(p, v);
		(n.parentElement ?? document.body).appendChild(probe);
		const out = getComputedStyle(probe).getPropertyValue(p);
		probe.remove();
		return out;
	}, [prop, value] as [string, string]);
