import { onThemeChange } from '@ruckc/truss-ui';

/**
 * An attachment that reads a numeric theme hook (e.g. the chart bar radius) at the element, now and whenever the theme there
 * changes, and hands it to `set` (`null` when the hook is unset or not a number). For geometry drawn from script, where a CSS
 * `var()` cannot reach (#291). The server and the first paint keep the caller's default.
 */
export const themeNumber = (name: string, set: (v: number | null) => void) => (el: Element) => {
	const read = () => {
		const v = Number.parseFloat(getComputedStyle(el).getPropertyValue(name));
		set(Number.isFinite(v) ? v : null);
	};
	read();
	return onThemeChange(el, read);
};
