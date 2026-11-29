import { longPress } from '@ruckc/truss-ui';

/**
 * @internal The Map's context-menu gestures (#303): a right-click (`contextmenu`) and a touch long-press (the core's `longPress`, the gesture
 * the tooltips use). The keyboard (ContextMenu key, Shift+F10) is handled by the Map's own key handler, which calls `keyboard()` so the
 * native `contextmenu` event some platforms send after the key is not reported twice.
 */
export function wireContextMenu(el: HTMLElement, fire: (x: number, y: number, source: 'mouse' | 'touch') => void, touchOk: () => boolean) {
	let kb = -Infinity;
	const menu = (e: MouseEvent) => {
		e.preventDefault();
		// a long-press in progress reports itself; a key press just did
		if (el.hasAttribute('data-tr-pressing') || performance.now() - kb < 800) return;
		fire(e.clientX, e.clientY, 'mouse');
	};
	el.addEventListener('contextmenu', menu);
	const press = longPress(el, ({ x, y }) => { if (touchOk()) fire(x, y, 'touch'); }, () => {});
	return {
		keyboard() { kb = performance.now(); },
		dispose() { el.removeEventListener('contextmenu', menu); press.dispose(); }
	};
}
