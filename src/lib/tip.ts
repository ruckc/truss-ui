import { mount, unmount } from 'svelte';
import TooltipTip from './components/TooltipTip.svelte';
import { consumeEscape } from './popover.js';

/**
 * Shows a TooltipTip beside `node` on hover (after a delay) and focus (at once), hides it on leave, blur, press and Escape.
 * The tip is mounted into <body> (or the enclosing <dialog>, which sits in the top layer) instead of wrapping the node, so the
 * node keeps its place in the DOM (a direct child of ButtonGroup, say). Returns the cleanup.
 *
 * Escape hides the tip and is consumed (it does not also close an enclosing dialog), unless `keepEscape` is set: the automatic name-only tooltip of an
 * icon-only button (a dialog's close button has focus when it opens) must not swallow the Escape that closes the dialog.
 *
 * `text` is read each time the tip opens. When it is the node's own accessible name the name is not read twice: the tip's text is
 * hidden from assistive tech, and the node only gets `aria-describedby` (pointing at the keys) when there is a `shortcut` to describe.
 */
export function attachTip(node: HTMLElement, o: { id: string; text?: () => string | undefined; shortcut?: string; keepEscape?: boolean }): () => void {
	let timer: ReturnType<typeof setTimeout>;
	let tip: ReturnType<typeof mount> | undefined;
	let before: string | null = null;
	let describing = false;
	const show = (now: boolean) => {
		clearTimeout(timer);
		timer = setTimeout(() => {
			if (tip) return;
			const name = node.getAttribute('aria-label') ?? node.textContent!.trim(); // an element's textContent is never null
			const text = o.text?.() ?? name;
			if (!text && !o.shortcut) return;
			const sameAsName = text === name;
			describing = !sameAsName || !!o.shortcut;
			if (describing) {
				before = node.getAttribute('aria-describedby');
				node.setAttribute('aria-describedby', before ? `${before} ${o.id}-tip` : `${o.id}-tip`);
			}
			tip = mount(TooltipTip, { target: node.closest('dialog') ?? document.body, props: { anchor: node, id: `${o.id}-tip`, text: text || undefined, shortcut: o.shortcut, textHidden: sameAsName } });
		}, now ? 0 : 350);
	};
	const hide = () => {
		clearTimeout(timer);
		if (!tip) return;
		unmount(tip);
		tip = undefined;
		if (!describing) return;
		if (before) node.setAttribute('aria-describedby', before); else node.removeAttribute('aria-describedby');
	};
	const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && tip) { if (!o.keepEscape) consumeEscape(e); hide(); } };
	const enter = () => show(false), focus = () => show(true);
	node.addEventListener('pointerenter', enter);
	node.addEventListener('pointerleave', hide);
	node.addEventListener('pointerdown', hide);
	node.addEventListener('focusin', focus);
	node.addEventListener('focusout', hide);
	addEventListener('keydown', esc);
	return () => {
		hide();
		node.removeEventListener('pointerenter', enter);
		node.removeEventListener('pointerleave', hide);
		node.removeEventListener('pointerdown', hide);
		node.removeEventListener('focusin', focus);
		node.removeEventListener('focusout', hide);
		removeEventListener('keydown', esc);
	};
}
