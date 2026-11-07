/** A single parsed key combination, e.g. `mod+shift+k`. `mod` is Cmd on Apple platforms and Ctrl elsewhere. */
export type Combo = { key: string; mod: boolean; ctrl: boolean; meta: boolean; alt: boolean; shift: boolean };

const ALIASES: Record<string, string> = {
	esc: 'escape', return: 'enter', space: ' ', spacebar: ' ', del: 'delete', up: 'arrowup', down: 'arrowdown', left: 'arrowleft', right: 'arrowright',
	plus: '+', comma: ',', period: '.', slash: '/', cmd: 'meta', command: 'meta', win: 'meta', super: 'meta', control: 'ctrl', option: 'alt', opt: 'alt'
};
const MODIFIERS = new Set(['mod', 'ctrl', 'meta', 'alt', 'shift']);

/** True on macOS and iOS. SSR-safe: false when there is no `navigator`. */
export function isApple(): boolean {
	if (typeof navigator === 'undefined') return false;
	const p = (navigator as any).userAgentData?.platform ?? navigator.platform ?? navigator.userAgent ?? '';
	return /mac|iphone|ipad|ipod/i.test(p);
}

/** Parse `'mod+shift+k'` (case-insensitive; `esc`, `space`, `up`... are accepted). A lone `+` key is written `plus`. */
export function parseCombo(combo: string): Combo {
	const c: Combo = { key: '', mod: false, ctrl: false, meta: false, alt: false, shift: false };
	const parts = combo.trim().split('+');
	for (let i = 0; i < parts.length; i++) {
		let p = parts[i].trim().toLowerCase();
		if (!p && i === parts.length - 1 && i > 0) p = '+'; // "ctrl++": the key is "+"
		if (!p) continue;
		p = ALIASES[p] ?? p;
		if (MODIFIERS.has(p) && i < parts.length - 1) (c as any)[p] = true;
		else c.key = p;
	}
	return c;
}

/** Split a shortcut into its steps: `'g h'` is a two-step sequence, `'mod+k'` a single step. */
export const parseSequence = (shortcut: string): Combo[] => shortcut.trim().split(/\s+/).filter(Boolean).map(parseCombo);

/** Whether a keyboard event is exactly this combo. Shift is not required for symbol keys such as `?`. */
export function matches(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>, combo: Combo | string, apple = isApple()): boolean {
	const c = typeof combo === 'string' ? parseCombo(combo) : combo;
	if (!c.key) return false;
	const wantCtrl = c.ctrl || (c.mod && !apple);
	const wantMeta = c.meta || (c.mod && apple);
	if (e.ctrlKey !== wantCtrl || e.metaKey !== wantMeta || e.altKey !== c.alt) return false;
	const symbol = c.key.length === 1 && !/[a-z0-9]/i.test(c.key) && c.key !== ' ';
	if (!symbol && e.shiftKey !== c.shift) return false;
	if (symbol && c.shift && !e.shiftKey) return false;
	return (ALIASES[e.key.toLowerCase()] ?? e.key.toLowerCase()) === c.key;
}

/** `KeyboardEvent.key` spellings that are camel-cased, which `aria-keyshortcuts` expects verbatim (`ArrowUp`, not `Arrowup`). */
const ARIA_KEYS: Record<string, string> = { arrowup: 'ArrowUp', arrowdown: 'ArrowDown', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight', pageup: 'PageUp', pagedown: 'PageDown', capslock: 'CapsLock', numlock: 'NumLock', scrolllock: 'ScrollLock', printscreen: 'PrintScreen' };
const GLYPHS: Record<string, string> = { arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→', enter: '↵', escape: 'Esc', ' ': 'Space', backspace: '⌫', delete: 'Del', tab: 'Tab' };
type Platform = 'apple' | 'other' | boolean;
const isMac = (p: Platform) => p === true || p === 'apple';

/** The labels to show for a combo, one per key: `['⌘', '⇧', 'K']` on Apple, `['Ctrl', 'Shift', 'K']` elsewhere. */
export function formatCombo(combo: Combo | string, platform: Platform = isApple()): string[] {
	const c = typeof combo === 'string' ? parseCombo(combo) : combo;
	const apple = isMac(platform);
	const out: string[] = [];
	if (c.ctrl || (c.mod && !apple)) out.push(apple ? '⌃' : 'Ctrl');
	if (c.alt) out.push(apple ? '⌥' : 'Alt');
	if (c.shift) out.push(apple ? '⇧' : 'Shift');
	if (c.meta || (c.mod && apple)) out.push(apple ? '⌘' : 'Win');
	if (c.key) out.push(GLYPHS[c.key] ?? (c.key.length === 1 ? c.key.toUpperCase() : c.key));
	return out;
}

/** Format a whole shortcut: one array of key labels per sequence step. */
export const formatShortcut = (shortcut: string, platform?: Platform): string[][] => parseSequence(shortcut).map((c) => formatCombo(c, platform));

/** The `aria-keyshortcuts` value for a shortcut (`Control+K`, `Meta+Shift+K`), or undefined for sequences, which ARIA cannot express. */
export function ariaKeyShortcuts(shortcut: string, platform: Platform = isApple()): string | undefined {
	const steps = parseSequence(shortcut);
	if (steps.length !== 1 || !steps[0].key) return undefined;
	const c = steps[0];
	const apple = isMac(platform);
	const out: string[] = [];
	if (c.ctrl || (c.mod && !apple)) out.push('Control');
	if (c.meta || (c.mod && apple)) out.push('Meta');
	if (c.alt) out.push('Alt');
	if (c.shift) out.push('Shift');
	out.push(c.key === ' ' ? 'Space' : c.key.length === 1 ? c.key.toUpperCase() : (ARIA_KEYS[c.key] ?? c.key[0].toUpperCase() + c.key.slice(1)));
	return out.join('+');
}
