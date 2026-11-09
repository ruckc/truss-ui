/**
 * Optional DOM stubs for unit tests in jsdom or happy-dom (`@ruckc/truss-ui/testing`).
 *
 * Truss components already feature-detect the browser APIs below (see `env.ts`), so Select, Popover and Dialog mount
 * and open in jsdom without this file. Install it when you want closer-to-browser behaviour (a `<dialog>` that fires
 * `close`, popovers that record `data-popover-open`) or when other code needs `ResizeObserver` / `matchMedia` (for
 * example `@ruckc/truss-code`'s DiffView). Every stub is added only when the API is missing, so importing this in a
 * real browser changes nothing.
 *
 * Vitest: `test: { environment: 'jsdom', setupFiles: ['@ruckc/truss-ui/testing'] }`. Importing the module installs the
 * stubs; call `installDomStubs()` yourself to control when.
 */

type Win = typeof globalThis;

function define(target: object, name: string, value: unknown): void {
	if ((target as Record<string, unknown>)[name] === undefined) Object.defineProperty(target, name, { value, configurable: true, writable: true });
}

/** Installs a stub for each missing browser API. Idempotent. Pass another global (e.g. a jsdom window) to target it. */
export function installDomStubs(g: Win = globalThis): void {
	const dialog = g.HTMLDialogElement?.prototype;
	if (dialog) {
		define(dialog, 'show', function (this: HTMLDialogElement) { this.setAttribute('open', ''); });
		define(dialog, 'showModal', function (this: HTMLDialogElement) { this.setAttribute('open', ''); });
		define(dialog, 'close', function (this: HTMLDialogElement, returnValue?: string) {
			if (!this.hasAttribute('open')) return;
			this.removeAttribute('open');
			if (returnValue !== undefined) this.returnValue = returnValue;
			this.dispatchEvent(new Event('close'));
		});
	}
	const html = g.HTMLElement?.prototype;
	if (html) {
		define(html, 'showPopover', function (this: HTMLElement) { this.setAttribute('data-popover-open', ''); });
		define(html, 'hidePopover', function (this: HTMLElement) { this.removeAttribute('data-popover-open'); });
		define(html, 'togglePopover', function (this: HTMLElement) {
			const open = !this.hasAttribute('data-popover-open');
			if (open) this.setAttribute('data-popover-open', '');
			else this.removeAttribute('data-popover-open');
			return open;
		});
	}
	const el = g.Element?.prototype;
	if (el) {
		define(el, 'scrollIntoView', function () {});
		define(el, 'getAnimations', function () { return []; });
	}
	define(g, 'ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
	define(g, 'IntersectionObserver', class {
		root = null; rootMargin = ''; thresholds = [];
		observe() {} unobserve() {} disconnect() {} takeRecords() { return []; }
	});
	define(g, 'matchMedia', (query: string) => ({
		matches: false, media: query, onchange: null,
		addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false
	}));
}

installDomStubs();
