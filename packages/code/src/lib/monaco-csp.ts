/**
 * Strict-CSP support for Monaco (`style-src 'self' 'nonce-…'`, no `'unsafe-inline'`). Monaco 0.57 knows no nonce: it creates `<style>`
 * elements with `document.createElement('style')`, sets `style` attributes with `setAttribute('style', …)`, and renders every text line
 * through `innerHTML` / `insertAdjacentHTML` strings that carry `style="top:…"`. All three are blocked by such a policy.
 *
 * `installMonacoCsp(nonce)` wraps those entry points (only once a nonce is known; without one nothing is touched):
 * - `document.createElement('style')` gives the element the nonce before Monaco fills or inserts it;
 * - `Element.setAttribute('style', v)` becomes `el.style.cssText = v` (CSSOM, which CSP allows);
 * - `innerHTML = …` and `insertAdjacentHTML(…)` strings holding `style="…"` are parsed in an policy-free document (`DOMParser`),
 *   each style attribute is moved to the CSSOM, and the finished nodes are inserted.
 * A `<template>` (frameworks fill those through `innerHTML`) gets the converted nodes in its `content`. Everything else, including HTML without a style attribute, passes straight through.
 */

import { cspNonce } from './csp.js';

interface Patches {
	setAttribute: Element['setAttribute'];
	innerHTML: PropertyDescriptor;
	insertAdjacentHTML: Element['insertAdjacentHTML'];
}
let current: { nonce: string; undo: Patches } | undefined;

const HAS_STYLE = /\sstyle\s*=/i;

/** Parses `html` in a policy-free document and replaces every `style="…"` attribute with the equivalent CSSOM declarations. */
function toFragment(html: string): DocumentFragment {
	// DOMParser documents have no browsing context, so no CSP applies to the attributes while parsing (a <template> in the page is not exempt)
	const body = new DOMParser().parseFromString(`<!doctype html><body>${html}`, 'text/html').body;
	for (const el of body.querySelectorAll<HTMLElement | SVGElement>('[style]')) {
		const css = el.getAttribute('style') ?? '';
		el.removeAttribute('style');
		el.style.cssText = css;
	}
	const frag = document.createDocumentFragment();
	frag.append(...body.childNodes);
	return frag;
}

/** Wraps Monaco's style creation so that it works under a nonce-only `style-src`. Idempotent; a later call replaces the nonce. Returns `uninstallMonacoCsp`. */
export function installMonacoCsp(nonce: string | undefined): () => void {
	if (!nonce || typeof document === 'undefined') return uninstallMonacoCsp;
	if (current) {
		current.nonce = nonce;
		return uninstallMonacoCsp;
	}
	const undo: Patches = {
		setAttribute: Element.prototype.setAttribute,
		innerHTML: Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML')!,
		insertAdjacentHTML: Element.prototype.insertAdjacentHTML
	};
	const state = (current = { nonce, undo });
	const rawSet = undo.innerHTML.set as (this: Element, v: unknown) => void;
	const create = document.createElement;
	(document as { createElement: unknown }).createElement = function (this: Document, ...args: Parameters<Document['createElement']>) {
		const el = create.apply(this, args);
		if (String(args[0]).toLowerCase() === 'style' && !(el as HTMLStyleElement).nonce) (el as HTMLStyleElement).nonce = state.nonce;
		return el;
	} as Document['createElement'];
	Element.prototype.setAttribute = function (this: Element, name: string, value: string) {
		if (String(name).toLowerCase() === 'style' && 'style' in this) (this as HTMLElement).style.cssText = String(value);
		else undo.setAttribute.call(this, name, value);
	};
	Object.defineProperty(Element.prototype, 'innerHTML', {
		...undo.innerHTML,
		set(this: Element, v: unknown) {
			const html = String(v);
			if (!HAS_STYLE.test(html)) rawSet.call(this, v);
			else (this instanceof HTMLTemplateElement ? this.content : this).replaceChildren(toFragment(html));
		}
	});
	Element.prototype.insertAdjacentHTML = function (this: Element, where: InsertPosition, v: string) {
		const html = String(v);
		if (!HAS_STYLE.test(html)) return undo.insertAdjacentHTML.call(this, where, v);
		const frag = toFragment(html);
		switch (String(where).toLowerCase()) {
			case 'beforebegin': this.before(frag); break;
			case 'afterbegin': this.prepend(frag); break;
			case 'beforeend': this.append(frag); break;
			default: this.after(frag);
		}
	};
	return uninstallMonacoCsp;
}

/** Restores the browser's own functions. Meant for tests; Monaco is global, so the editors leave the wrappers installed. */
export function uninstallMonacoCsp(): void {
	if (!current) return;
	const { undo } = current;
	current = undefined;
	delete (document as { createElement?: unknown }).createElement;
	Element.prototype.setAttribute = undo.setAttribute;
	Object.defineProperty(Element.prototype, 'innerHTML', undo.innerHTML);
	Element.prototype.insertAdjacentHTML = undo.insertAdjacentHTML;
}

/** Whether the wrappers are installed. */
export const monacoCspInstalled = (): boolean => !!current;

/** Called while a component initialises: installs the wrappers when the page has a CSP nonce (`setCspNonce`, `configureCsp` or the `csp-nonce` meta tag). A no-op without one. */
export function prepareMonacoCsp(): void {
	installMonacoCsp(cspNonce());
}
