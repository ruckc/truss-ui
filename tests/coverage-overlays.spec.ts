import { test, expect, type Harness } from './fixtures';
import { wanted } from './helpers';

/**
 * Edge paths of the keyboard infrastructure (keys, hotkeys, commands), the dialog and toast stores, and the overlay / shell
 * components (Shell, SplitButton, Accordion, HoverCard, Toaster, ShortcutSheet, Tooltip, CommandPalette, ContextMenu, Drawer, Popover).
 */
const ran = async (h: Harness) => (await h.events('ran')).map((e: any) => e.args[0]);
const api = <T>(h: Harness, f: (api: any) => T | Promise<T>): Promise<T> =>
	h.page.evaluate(`(async () => { const api = window.__h.api; return await (${f.toString()})(api); })()`) as Promise<T>;

if (wanted('CoverageOverlays')) {
	// ───────────────────────────── keys.ts
	test.describe('keys: edge cases', () => {
		test('parseCombo handles a literal "+", empty parts, modifier-only strings and aliases', async ({ h }) => {
			expect(await h.lib('keys.parseCombo', 'ctrl++')).toMatchObject({ key: '+', ctrl: true });
			expect(await h.lib('keys.parseCombo', 'mod+plus')).toMatchObject({ key: '+', mod: true });
			expect(await h.lib('keys.parseCombo', '')).toMatchObject({ key: '', ctrl: false });
			expect(await h.lib('keys.parseCombo', '+')).toMatchObject({ key: '+' });
			expect(await h.lib('keys.parseCombo', 'a++b')).toMatchObject({ key: 'b' }); // an empty middle part is skipped
			expect(await h.lib('keys.parseCombo', 'shift')).toMatchObject({ key: 'shift', shift: false }); // a lone modifier is the key
			expect(await h.lib('keys.parseCombo', 'cmd+opt+del')).toMatchObject({ key: 'delete', meta: true, alt: true });
			expect(await h.lib('keys.parseSequence', '   ')).toEqual([]);
		});

		test('matches: empty combos never match; symbol keys only need shift when the combo says so', async ({ h }) => {
			const ev = (o: object) => ({ key: 'k', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...o });
			expect(await h.lib('keys.matches', ev({ key: 'a' }), '', false)).toBe(false);
			expect(await h.lib('keys.matches', ev({ key: '/' }), 'shift+/', false)).toBe(false);
			expect(await h.lib('keys.matches', ev({ key: '/', shiftKey: true }), 'shift+/', false)).toBe(true);
			expect(await h.lib('keys.matches', ev({ key: '/', shiftKey: true }), '/', false)).toBe(true);
			expect(await h.lib('keys.matches', ev({ key: ' ', shiftKey: true }), 'space', false)).toBe(false); // space is not a symbol
			expect(await h.lib('keys.matches', ev({ key: ' ' }), 'space', false)).toBe(true);
			expect(await h.lib('keys.matches', ev({ key: 'k', altKey: true }), 'k', false)).toBe(false);
		});

		test('isApple reads userAgentData, then platform, then userAgent', async ({ h }) => {
			const r = await h.page.evaluate(() => {
				const isApple = (window as any).__h.lib.keys.isApple as () => boolean;
				const def = (o: Record<string, unknown>) => { for (const [p, v] of Object.entries(o)) Object.defineProperty(navigator, p, { value: v, configurable: true }); };
				const undef = () => { for (const p of ['userAgentData', 'platform', 'userAgent']) delete (navigator as any)[p]; };
				const out: Record<string, boolean> = {};
				def({ userAgentData: { platform: 'macOS' } }); out.uad = isApple(); undef();
				def({ userAgentData: undefined, platform: 'iPhone' }); out.platform = isApple(); undef();
				def({ userAgentData: undefined, platform: undefined, userAgent: 'Mozilla/5.0 (Macintosh)' }); out.ua = isApple(); undef();
				def({ userAgentData: undefined, platform: undefined, userAgent: undefined }); out.none = isApple(); undef();
				def({ userAgentData: undefined, platform: 'Win32' }); out.win = isApple(); undef();
				return out;
			});
			expect(r).toEqual({ uad: true, platform: true, ua: true, none: false, win: false });
		});

		test('formatCombo: every modifier on both platforms, glyphs and multi-letter keys', async ({ h }) => {
			expect(await h.lib('keys.formatCombo', 'ctrl+alt+shift+meta+f5', 'apple')).toEqual(['⌃', '⌥', '⇧', '⌘', 'f5']);
			expect(await h.lib('keys.formatCombo', 'ctrl+alt+shift+meta+x', 'other')).toEqual(['Ctrl', 'Alt', 'Shift', 'Win', 'X']);
			expect(await h.lib('keys.formatCombo', 'alt+enter', true)).toEqual(['⌥', '↵']);
			expect(await h.lib('keys.formatCombo', 'esc', 'other')).toEqual(['Esc']);
			expect(await h.lib('keys.formatCombo', 'space', 'other')).toEqual(['Space']);
			expect(await h.lib('keys.formatCombo', { key: '', mod: false, ctrl: false, meta: false, alt: false, shift: false }, 'other')).toEqual([]);
			expect(await h.lib('keys.formatShortcut', 'g h', 'other')).toEqual([['G'], ['H']]);
		});

		test('ariaKeyShortcuts: alt, space, function and navigation keys, and unusable shortcuts', async ({ h }) => {
			expect(await h.lib('keys.ariaKeyShortcuts', 'alt+space', 'other')).toBe('Alt+Space');
			expect(await h.lib('keys.ariaKeyShortcuts', 'shift+f5', 'other')).toBe('Shift+F5');
			expect(await h.lib('keys.ariaKeyShortcuts', 'ctrl+up', 'other')).toBe('Control+ArrowUp');
			expect(await h.lib('keys.ariaKeyShortcuts', 'meta+pagedown', 'other')).toBe('Meta+PageDown');
			expect(await h.lib('keys.ariaKeyShortcuts', 'enter', 'other')).toBe('Enter');
			expect(await h.lib('keys.ariaKeyShortcuts', '', 'other')).toBeUndefined();
		});
	});

	// ───────────────────────────── hotkeys.svelte.ts
	test.describe('hotkeys store', () => {
		test.beforeEach(async ({ h }) => {
			await h.page.evaluate(() => { (window as any).__hk = { hits: [] as string[], offs: [] as (() => void)[] }; });
		});
		test.afterEach(async ({ h }) => {
			await h.page.evaluate(() => { (window as any).__hk.offs.forEach((f: () => void) => f()); delete (window as any).__hk; });
		});
		const hits = (h: Harness) => h.page.evaluate(() => (window as any).__hk.hits as string[]);

		test('an invalid shortcut throws; a duplicate warns and the latest binding wins', async ({ h }) => {
			const msgs = await api(h, (a) => {
				const out: string[] = [];
				for (const s of ['', '   ']) { try { a.hotkeys.register(s, () => {}); out.push('no throw'); } catch (e) { out.push((e as Error).message); } }
				return out;
			});
			expect(msgs).toEqual(['Invalid shortcut: ""', 'Invalid shortcut: "   "']);

			await api(h, (a) => {
				const w = window as any;
				w.__hk.offs.push(a.hotkeys.register('alt+1', () => w.__hk.hits.push('first')));
				w.__hk.offs.push(a.hotkeys.register('alt+1', () => w.__hk.hits.push('second')));
			});
			expect(h.warnings.join('\n')).toContain('shortcut "alt+1" is already bound in scope "global"');
			h.warnings.length = 0;
			await h.page.keyboard.press('Alt+1');
			expect(await hits(h)).toEqual(['second']);
		});

		test('unregistering twice is harmless, and the last binding removes the listener', async ({ h }) => {
			await api(h, (a) => {
				const w = window as any;
				const off = a.hotkeys.register('alt+2', () => w.__hk.hits.push('x'));
				off();
				off(); // second call: nothing left to remove or uninstall
			});
			await h.page.keyboard.press('Alt+2');
			expect(await hits(h)).toEqual([]);
			expect(await api(h, (a) => a.hotkeys.bindings.length)).toBe(0);
		});

		test('preventDefault can be turned off, and `when` gates a binding on every press', async ({ h }) => {
			await api(h, (a) => {
				const w = window as any;
				w.__on = false;
				w.__hk.offs.push(a.hotkeys.register('alt+3', (e: KeyboardEvent) => w.__hk.hits.push(`plain:${e.defaultPrevented}`), { preventDefault: false }));
				w.__hk.offs.push(a.hotkeys.register('alt+4', (e: KeyboardEvent) => w.__hk.hits.push(`gated:${e.defaultPrevented}`), { when: () => w.__on }));
			});
			await h.page.keyboard.press('Alt+3');
			await h.page.keyboard.press('Alt+4');
			expect(await hits(h)).toEqual(['plain:false']);
			await h.page.evaluate(() => { (window as any).__on = true; });
			await h.page.keyboard.press('Alt+4');
			expect(await hits(h)).toEqual(['plain:false', 'gated:true']);
		});

		test('typing targets: text fields, textareas, selects and contenteditable swallow plain keys; checkboxes and the window do not', async ({ h }) => {
			await api(h, (a) => {
				const w = window as any;
				w.__hk.offs.push(a.hotkeys.register('q', () => w.__hk.hits.push('q')));
				w.__hk.offs.push(a.hotkeys.register('alt+q', () => w.__hk.hits.push('alt+q'), { allowInInput: true }));
				document.getElementById('stage')!.innerHTML =
					'<input id="t-text" /><textarea id="t-area"></textarea><select id="t-sel"><option>a</option></select><div id="t-ce" contenteditable="true" tabindex="0">x</div><input id="t-check" type="checkbox" /><input id="t-btn" type="button" value="b" />';
			});
			for (const id of ['t-text', 't-area', 't-sel', 't-ce']) {
				await h.page.locator(`#${id}`).focus();
				await h.page.keyboard.press('q');
			}
			expect(await hits(h)).toEqual([]);
			await h.page.locator('#t-ce').focus();
			await h.page.keyboard.press('Alt+q'); // allowInInput
			expect(await hits(h)).toEqual(['alt+q']);
			for (const id of ['t-check', 't-btn']) {
				await h.page.locator(`#${id}`).focus();
				await h.page.keyboard.press('q');
			}
			await h.page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'q' }))); // target is the window itself
			expect(await hits(h)).toEqual(['alt+q', 'q', 'q', 'q']);
		});

		test('composing, auto-repeat and bare modifier presses are ignored; modifiers do not break a sequence', async ({ h }) => {
			await api(h, (a) => {
				const w = window as any;
				w.__hk.offs.push(a.hotkeys.register('q', () => w.__hk.hits.push('q')));
				w.__hk.offs.push(a.hotkeys.register('g h', () => w.__hk.hits.push('g h')));
			});
			await h.page.evaluate(() => {
				window.dispatchEvent(new KeyboardEvent('keydown', { key: 'q', isComposing: true }));
				window.dispatchEvent(new KeyboardEvent('keydown', { key: 'q', repeat: true }));
				window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift' }));
			});
			expect(await hits(h)).toEqual([]);
			await h.page.keyboard.press('g');
			await h.page.keyboard.press('Shift'); // a modifier on its own leaves the pending sequence alone
			await h.page.keyboard.press('h');
			expect(await hits(h)).toEqual(['g h']);
		});

		test('scopes: a modal scope pauses global bindings, nested scopes unwind in order, stale pops are harmless', async ({ h }) => {
			await api(h, (a) => {
				const w = window as any;
				w.__hk.offs.push(a.hotkeys.register('q', () => w.__hk.hits.push('global')));
				w.__hk.offs.push(a.hotkeys.register('q', () => w.__hk.hits.push('modal'), { scope: 'modal' }));
				w.__hk.offs.push(a.hotkeys.register('q', () => w.__hk.hits.push('inner'), { scope: 'inner' }));
				w.__pop = [a.hotkeys.pushScope('modal'), a.hotkeys.pushScope('inner')];
			});
			expect(await api(h, (a) => a.hotkeys.scope)).toBe('inner');
			await h.page.keyboard.press('q');
			await h.page.evaluate(() => (window as any).__pop[1]());
			expect(await api(h, (a) => a.hotkeys.scope)).toBe('modal');
			await h.page.keyboard.press('q');
			await h.page.evaluate(() => { (window as any).__pop[0](); (window as any).__pop[0](); (window as any).__pop[1](); }); // popping again does nothing
			expect(await api(h, (a) => a.hotkeys.scope)).toBe('global');
			await h.page.keyboard.press('q');
			expect(await hits(h)).toEqual(['inner', 'modal', 'global']);
		});

		test('a sequence whose prefix is also a binding fires the short one; described bindings are listed', async ({ h }) => {
			await api(h, (a) => {
				const w = window as any;
				w.__hk.offs.push(a.hotkeys.register('g', () => w.__hk.hits.push('g'), { description: 'Just g' }));
				w.__hk.offs.push(a.hotkeys.register('g x', () => w.__hk.hits.push('g x')));
			});
			await h.page.keyboard.press('g');
			await h.page.keyboard.press('x');
			expect(await hits(h)).toEqual(['g']); // the exact match wins immediately; "x" alone is not bound
			expect(await api(h, (a) => a.hotkeys.described.map((b: any) => b.description))).toEqual(['Just g']);
		});
	});

	// ───────────────────────────── commands.svelte.ts
	test.describe('command registry', () => {
		test('run: by id, async, unknown id, and regardless of `when`', async ({ h }) => {
			const r = await api(h, async (a) => {
				const log: string[] = [];
				const off = [
					a.commands.register({ id: 'c-a', label: 'A', run: () => { log.push('a'); } }),
					a.commands.register({ id: 'c-b', label: 'B', when: () => false, run: async () => { await Promise.resolve(); log.push('b'); } })
				];
				const found = await a.commands.run('c-a');
				const hidden = await a.commands.run('c-b');
				const missing = await a.commands.run('nope');
				const avail = a.commands.available.map((c: any) => c.id).filter((i: string) => i.startsWith('c-'));
				const all = a.commands.all.map((c: any) => c.id).filter((i: string) => i.startsWith('c-'));
				off.forEach((f: () => void) => f());
				return { log, found, hidden, missing, avail, all, left: a.commands.all.filter((c: any) => c.id.startsWith('c-')).length };
			});
			expect(r).toEqual({ log: ['a', 'b'], found: true, hidden: true, missing: false, avail: ['c-a'], all: ['c-a', 'c-b'], left: 0 });
		});

		test('re-registering an id replaces it (and its shortcut); the stale unregister does not remove the replacement', async ({ h }) => {
			const r = await api(h, (a) => {
				const before = a.hotkeys.bindings.length;
				const offA = a.commands.register({ id: 'c-r', label: 'First', shortcut: 'alt+8', run: () => {} });
				const withShortcut = a.hotkeys.bindings.length;
				const offB = a.commands.register({ id: 'c-r', label: 'Second', run: () => {} });
				const replaced = a.hotkeys.bindings.length; // the old shortcut was unbound
				offA(); // stale: must not remove the newer command
				const survived = a.commands.all.some((c: any) => c.label === 'Second');
				offB();
				return { before, withShortcut, replaced, survived, gone: !a.commands.all.some((c: any) => c.id === 'c-r') };
			});
			expect(r).toEqual({ before: 0, withShortcut: 1, replaced: 0, survived: true, gone: true });
		});

		test('fuzzyScore: empty query scores 0, misses score -1, prefixes beat scattered matches', async ({ h }) => {
			expect(await api(h, (a) => a.fuzzyScore('', 'anything'))).toBe(0);
			expect(await api(h, (a) => a.fuzzyScore('zq', 'anything'))).toBe(-1);
			const [prefix, loose] = await api(h, (a) => [a.fuzzyScore('go', 'Go home'), a.fuzzyScore('go', 'a big orange')]);
			expect(prefix).toBeGreaterThan(loose);
		});
	});

	// ───────────────────────────── dialogs.svelte.ts / toast.svelte.ts
	test.describe('dialog and toast stores', () => {
		test('dialogs: defaults, custom options, FIFO queue, settling unknown ids and clearing every kind', async ({ h }) => {
			const r = await api(h, async (a) => {
				const d = a.dialogs;
				const al = d.alert('a');
				const co = d.confirm('c', { title: 'Sure?', intent: 'danger', okLabel: 'Yes', cancelLabel: 'No' });
				const pr = d.prompt('p', { defaultValue: 'x' });
				const queue = d.queue.map((q: any) => [q.kind, q.title, q.intent, q.okLabel, q.cancelLabel]);
				const current = d.current.kind;
				d.settle(99999, 'ignored'); // unknown id: nothing happens
				const lengthAfterUnknown = d.queue.length;
				d.settle(d.queue[0].id, undefined);
				const afterFirst = d.current.kind;
				d.clear();
				return { queue, current, lengthAfterUnknown, afterFirst, al: await al, co: await co, pr: await pr, empty: d.queue.length, none: d.current };
			});
			expect(r).toEqual({
				queue: [['alert', 'Notice', 'primary', 'OK', 'Cancel'], ['confirm', 'Sure?', 'danger', 'Yes', 'No'], ['prompt', 'Input', 'primary', 'OK', 'Cancel']],
				current: 'alert', lengthAfterUnknown: 3, afterFirst: 'confirm', al: undefined, co: false, pr: null, empty: 0, none: undefined
			});
		});

		test('toasts: helpers set the intent; pause/resume/dismiss tolerate unknown or already-paused ids', async ({ h }) => {
			const r = await api(h, (a) => {
				const t = a.toasts;
				const ids = [t.success('s', 0), t.warning('w', 0), t.danger('d', 0), t.push('p', { timeout: 0 })];
				const intents = t.items.map((x: any) => x.intent);
				t.pause(424242); t.resume(424242); t.dismiss(424242); // unknown ids
				t.pause(ids[0]); t.resume(ids[0]); // not timed: nothing to pause or resume
				ids.forEach((id: number) => t.dismiss(id));
				return { intents, left: t.items.length };
			});
			expect(r).toEqual({ intents: ['success', 'warning', 'danger', 'primary'], left: 0 });
		});

		test('toasts: a paused timer holds the toast, resume restarts it with the time left, double pause/resume are no-ops', async ({ h }) => {
			await h.mount('Toaster', { count: 0 });
			await api(h, (a) => {
				const w = window as any;
				w.__id = a.toasts.push('Timed', { timeout: 500 });
				a.toasts.pause(w.__id); a.toasts.pause(w.__id); // second pause: already paused
			});
			const toast = h.page.locator('.toast');
			await expect(toast).toHaveCount(1);
			await h.page.waitForTimeout(800);
			await expect(toast).toHaveCount(1); // held
			await api(h, (a) => { const w = window as any; a.toasts.resume(w.__id); a.toasts.resume(w.__id); }); // second resume: already running
			await expect(toast).toHaveCount(0, { timeout: 3000 });
			// an undoable keeps its default timeout when none is given
			await api(h, (a) => a.toasts.undoable({ message: 'm', run: () => {}, undo: () => {} }));
			expect(await api(h, (a) => a.toasts.items.find((t: any) => t.action)?.timeout)).toBe(8000);
			await api(h, (a) => a.toasts.items.forEach((t: any) => a.toasts.dismiss(t.id)));
		});

		test('Toaster: focus moving inside a toast keeps it paused; leaving resumes unless the pointer is still over it', async ({ h }) => {
			await h.mount('Toaster', { count: 0 });
			await h.page.mouse.move(0, 0);
			const toast = h.page.locator('.toast');
			await api(h, (a) => a.toasts.push('Focusy', { timeout: 900, action: { label: 'Retry', run: () => {} } }));
			await toast.getByRole('button', { name: 'Retry' }).focus();
			await h.page.keyboard.press('Tab'); // Retry -> Dismiss: still inside the toast
			await expect(toast.getByRole('button', { name: 'Dismiss' })).toBeFocused();
			await h.page.waitForTimeout(1200);
			await expect(toast).toHaveCount(1);
			await h.page.evaluate(() => (document.activeElement as HTMLElement).blur()); // focus leaves, pointer is elsewhere: resumes
			await expect(toast).toHaveCount(0, { timeout: 3000 });

			// pointer still over the toast when focus leaves: stays paused until the pointer goes too
			await api(h, (a) => a.toasts.push('Hovered', { timeout: 700, action: { label: 'Retry', run: () => {} } }));
			await toast.hover();
			await toast.getByRole('button', { name: 'Retry' }).focus();
			await h.page.evaluate(() => (document.activeElement as HTMLElement).blur());
			await h.page.waitForTimeout(1000);
			await expect(toast).toHaveCount(1);
			await h.page.mouse.move(0, 0);
			await expect(toast).toHaveCount(0, { timeout: 3000 });

			// pointer leaves while focus is inside: stays paused
			await api(h, (a) => a.toasts.push('Held', { timeout: 600, action: { label: 'Retry', run: () => {} } }));
			await toast.hover();
			await toast.getByRole('button', { name: 'Retry' }).focus();
			await h.page.mouse.move(0, 0);
			await h.page.waitForTimeout(900);
			await expect(toast).toHaveCount(1);
			await toast.getByRole('button', { name: 'Dismiss' }).click();
			await expect(toast).toHaveCount(0);
		});
	});

	// ───────────────────────────── Drawer
	test.describe('Drawer', () => {
		test('closes on a backdrop click and on Escape, not on a click inside; a stray close event while open is ignored', async ({ h }) => {
			await h.mount('Drawer', { position: 'right', size: 'md', footer: true });
			const dlg = h.page.getByRole('dialog', { name: 'Settings' });
			await expect(dlg).toBeVisible();
			await dlg.getByText('Drawer body').click();
			await expect(dlg).toBeVisible();
			await h.page.evaluate(() => document.querySelector('dialog')!.dispatchEvent(new Event('close'))); // the dialog is still open
			await expect(dlg).toBeVisible();
			expect(await h.val('open')).toBe(true);
			await h.page.mouse.click(40, 450); // the backdrop, left of a right-hand drawer
			await expect(dlg).toHaveCount(0);
			expect(await h.val('open')).toBe(false);
			await h.mount('Drawer', { position: 'bottom', size: 'sm', footer: false });
			await h.page.keyboard.press('Escape');
			await expect(h.page.getByRole('dialog', { name: 'Settings' })).toHaveCount(0);
			await h.mount('Drawer', { position: 'left', size: 'lg', footer: false });
			await h.page.getByRole('button', { name: 'Close drawer' }).click();
			await expect(h.page.getByRole('dialog', { name: 'Settings' })).toHaveCount(0);
		});
	});

	// ───────────────────────────── Accordion
	test.describe('Accordion', () => {
		test('arrow keys, Home and End move between enabled headers (wrapping); other keys are left alone', async ({ h }) => {
			await h.mount('Accordion', { multiple: false, open: [], disabledItem: true });
			const hd = (n: string) => h.stage.getByRole('button', { name: n });
			await hd('Alpha').focus();
			await h.page.keyboard.press('ArrowDown');
			await expect(hd('Charlie')).toBeFocused(); // Bravo is disabled
			await h.page.keyboard.press('ArrowDown');
			await expect(hd('Alpha')).toBeFocused(); // wraps
			await h.page.keyboard.press('ArrowUp');
			await expect(hd('Charlie')).toBeFocused();
			await h.page.keyboard.press('Home');
			await expect(hd('Alpha')).toBeFocused();
			await h.page.keyboard.press('End');
			await expect(hd('Charlie')).toBeFocused();
			const prevented = await hd('Charlie').evaluate((el) => { const e = new KeyboardEvent('keydown', { key: 'x', bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; });
			expect(prevented).toBe(false);
		});

		test('single mode replaces the open item, multiple keeps several; closing collapses and makes the panel inert', async ({ h }) => {
			await h.mount('Accordion', { multiple: false, open: ['a'], disabledItem: false });
			const hd = (n: string) => h.stage.getByRole('button', { name: n });
			await hd('Charlie').click();
			await expect(hd('Alpha')).toHaveAttribute('aria-expanded', 'false');
			await expect(hd('Charlie')).toHaveAttribute('aria-expanded', 'true');
			await hd('Charlie').click();
			await expect(hd('Charlie')).toHaveAttribute('aria-expanded', 'false');
			expect(await h.val('open')).toEqual([]);
			await h.mount('Accordion', { multiple: true, open: ['a', 'b'], disabledItem: false });
			await hd('Charlie').click();
			expect(await h.val('open')).toEqual(['a', 'b', 'c']);
			await hd('Alpha').click();
			expect(await h.val('open')).toEqual(['b', 'c']);
			await expect(h.stage.getByRole('region', { name: 'Alpha' })).toHaveAttribute('inert', '');
		});
	});

	// ───────────────────────────── SplitButton
	test.describe('SplitButton', () => {
		const open = async (h: Harness, c: Record<string, unknown> = {}) => {
			await h.mount('SplitButton', { variant: 'filled', intent: 'primary', size: 'md', ...c });
			await h.stage.getByRole('button', { name: 'More Run options' }).click();
			return h.page.getByRole('menu');
		};

		test('keyboard: arrows wrap, Home/End jump, Escape returns focus to the trigger, Tab closes without being prevented', async ({ h }) => {
			const menu = await open(h, { itemIcons: true });
			const items = menu.getByRole('menuitem');
			await expect(items.first()).toBeFocused();
			await expect(items.first().locator('svg')).toHaveCount(1); // the icon
			await h.page.keyboard.press('ArrowDown');
			await expect(items.nth(1)).toBeFocused();
			await h.page.keyboard.press('ArrowDown');
			await expect(items.first()).toBeFocused(); // wraps
			await h.page.keyboard.press('ArrowUp');
			await expect(items.nth(1)).toBeFocused(); // wraps backwards
			await h.page.keyboard.press('Home');
			await expect(items.first()).toBeFocused();
			await h.page.keyboard.press('End');
			await expect(items.nth(1)).toBeFocused();
			const prevented = await items.first().evaluate((el) => {
				const f = (key: string) => { const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; };
				return { letter: f('a'), down: f('ArrowDown') };
			});
			expect(prevented).toEqual({ letter: false, down: true });
			await expect(menu).toBeVisible(); // a letter does not close it
			await h.page.keyboard.press('Escape');
			await expect(menu).toHaveCount(0);
			await expect(h.stage.getByRole('button', { name: 'More Run options' })).toBeFocused();
			await h.stage.getByRole('button', { name: 'More Run options' }).click();
			const tabPrevented = await menu.getByRole('menuitem').first().evaluate((el) => { const e = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; });
			expect(tabPrevented).toBe(false);
			await expect(menu).toHaveCount(0);
		});

		test('disabled items are skipped; selecting runs onselect and closes; the trigger toggles; outside presses close, inside ones do not', async ({ h }) => {
			const menu = await open(h, { disabledItem: true });
			await expect(menu.getByRole('menuitem', { name: 'Schedule' })).toBeDisabled();
			await h.page.keyboard.press('ArrowDown');
			await expect(menu.getByRole('menuitem', { name: 'With debug' })).toBeFocused(); // the only enabled item
			await menu.locator('xpath=..').evaluate((el) => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); // inside the component
			await expect(menu).toBeVisible();
			await h.page.mouse.click(5, 5); // outside
			await expect(menu).toHaveCount(0);
			await h.page.mouse.click(6, 6); // nothing open: a no-op
			await h.stage.getByRole('button', { name: 'More Run options' }).click();
			await h.stage.getByRole('button', { name: 'More Run options' }).click(); // toggles closed
			await expect(menu).toHaveCount(0);
			await h.stage.getByRole('button', { name: 'More Run options' }).click();
			await menu.getByRole('menuitem', { name: 'With debug' }).click();
			await expect(menu).toHaveCount(0);
			expect((await h.events('debug')).length).toBe(1);
			await h.stage.getByRole('button', { name: 'Run', exact: true }).click();
			expect((await h.events('click')).length).toBe(1);
		});
	});

	// ───────────────────────────── ContextMenu
	test.describe('ContextMenu', () => {
		const fire = (h: Harness, x: number, y: number) =>
			h.stage.getByTestId('ctx-target').evaluate((el, [cx, cy]) => el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: cx, clientY: cy })), [x, y]);

		test('opens inside the viewport even when invoked in the far corner', async ({ h }) => {
			await h.mount('ContextMenu', { nested: false, icons: false, disabled: false });
			const vp = h.page.viewportSize()!;
			await fire(h, vp.width - 2, vp.height - 2);
			const box = h.page.locator('.pop');
			await expect(box).toBeVisible();
			const b = (await box.boundingBox())!;
			expect(b.x + b.width).toBeLessThanOrEqual(vp.width);
			expect(b.y + b.height).toBeLessThanOrEqual(vp.height);
		});

		test('the context-menu key and Shift+F10 open it at the focused element; window blur and scroll close it', async ({ h }) => {
			await h.mount('ContextMenu', { nested: false, icons: false, disabled: false });
			const target = h.stage.getByTestId('ctx-target');
			await target.focus();
			await h.page.keyboard.press('ContextMenu');
			const box = h.page.locator('.pop');
			await expect(box).toBeVisible();
			await h.page.evaluate(() => window.dispatchEvent(new Event('blur')));
			await expect(box).toHaveCount(0);
			await target.focus();
			await h.page.keyboard.press('Shift+F10');
			await expect(box).toBeVisible();
			await h.page.evaluate(() => window.dispatchEvent(new Event('scroll')));
			await expect(box).toHaveCount(0);
			await target.focus();
			await h.page.keyboard.press('Shift+F10');
			await expect(box).toBeVisible();
			await box.evaluate((el) => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); // inside: stays
			await expect(box).toBeVisible();
			await h.page.keyboard.press('Escape');
			await expect(box).toHaveCount(0);
			await expect(target).toBeFocused(); // focus returns to where it was
			await h.page.keyboard.press('Escape'); // closed: ignored
			await target.press('a'); // other keys are not the menu key
			await expect(box).toHaveCount(0);
		});
	});

	// ───────────────────────────── Tooltip placement flips
	test.describe('Tooltip: flips to stay on screen', () => {
		const tip = async (h: Harness, placement: string, place: (stage: HTMLElement) => void) => {
			await h.page.mouse.move(2, 2);
			await h.mount('Tooltip', { placement, delay: 0, shortcut: false, rich: false });
			await h.stage.evaluate(place);
			const target = h.stage.getByTestId('tip-target');
			await target.hover();
			const t = h.page.getByRole('tooltip');
			await expect(t).toBeVisible();
			return { t: (await t.boundingBox())!, a: (await target.boundingBox())! };
		};
		test('top -> bottom at the top edge', async ({ h }) => {
			const { t, a } = await tip(h, 'top', () => {});
			expect(t.y).toBeGreaterThanOrEqual(a.y + a.height);
		});
		test('bottom -> top at the bottom edge', async ({ h }) => {
			const { t, a } = await tip(h, 'bottom', (s) => { s.style.paddingTop = '860px'; s.style.minHeight = '0'; });
			expect(t.y + t.height).toBeLessThanOrEqual(a.y);
		});
		test('left -> right at the left edge', async ({ h }) => {
			const { t, a } = await tip(h, 'left', () => {});
			expect(t.x).toBeGreaterThanOrEqual(a.x + a.width);
		});
		test('right -> left at the right edge', async ({ h }) => {
			const { t, a } = await tip(h, 'right', (s) => { s.style.width = '1060px'; s.style.textAlign = 'right'; });
			expect(t.x + t.width).toBeLessThanOrEqual(a.x);
		});
	});

	// ───────────────────────────── Popover
	test.describe('Popover', () => {
		const pop = async (h: Harness, c: Record<string, unknown>) => {
			await h.mount('PopoverLab', c);
			await h.stage.getByTestId('pop-trigger').click();
			const body = h.page.getByTestId('pop-body');
			await expect(body).toBeVisible();
			return { el: h.page.locator('.tr-popover'), body };
		};

		for (const [placement, x, y, expected] of [
			['top', 'center', 'top', 'bottom'],
			['bottom', 'center', 'bottom', 'top'],
			['left', 'left', 'middle', 'right'],
			['right', 'right', 'middle', 'left'],
			['top', 'center', 'middle', 'top'],
			['bottom', 'center', 'middle', 'bottom'],
			['left', 'center', 'middle', 'left'],
			['right', 'center', 'middle', 'right']
		] as const)
			test(`fixed ${placement} popover with the anchor at ${x}/${y} opens ${expected}`, async ({ h }) => {
				const { el, body } = await pop(h, { placement, x, y });
				await expect(el).toHaveAttribute('data-placement', expected);
				const vp = h.page.viewportSize()!;
				const b = (await body.boundingBox())!;
				expect(b.x).toBeGreaterThanOrEqual(0);
				expect(b.y).toBeGreaterThanOrEqual(0);
				expect(b.x + b.width).toBeLessThanOrEqual(vp.width);
				expect(b.y + b.height).toBeLessThanOrEqual(vp.height);
			});

		test('stays on the requested side, clamped to the viewport, when neither side has room', async ({ h }) => {
			for (const [placement, x, y, size] of [['bottom', 'center', 'bottom', { height: 880 }], ['top', 'center', 'top', { height: 880 }], ['left', 'left', 'middle', { width: 1050 }], ['right', 'right', 'middle', { width: 1050 }]] as const) {
				const { el } = await pop(h, { placement, x, y, ...size });
				await expect(el).toHaveAttribute('data-placement', placement);
				const b = (await el.boundingBox())!;
				expect(b.x).toBeGreaterThanOrEqual(0);
				expect(b.y).toBeGreaterThanOrEqual(0);
			}
		});

		test('align end lines the popover up with the trigger\'s right edge', async ({ h }) => {
			const { el } = await pop(h, { placement: 'bottom', align: 'end', x: 'center', y: 'top' });
			const a = (await h.stage.getByTestId('pop-trigger').boundingBox())!, b = (await el.boundingBox())!;
			expect(Math.round(b.x + b.width)).toBe(Math.round(a.x + a.width));
		});

		test('fixed without a placement opens below, flips above near the bottom, honours align and clamps horizontally', async ({ h }) => {
			let { el } = await pop(h, { x: 'center', y: 'middle' });
			let a = (await h.stage.getByTestId('pop-trigger').boundingBox())!, b = (await el.boundingBox())!;
			expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
			({ el } = await pop(h, { x: 'center', y: 'bottom' }));
			a = (await h.stage.getByTestId('pop-trigger').boundingBox())!; b = (await el.boundingBox())!;
			expect(b.y + b.height).toBeLessThanOrEqual(a.y);
			({ el } = await pop(h, { x: 'right', y: 'middle', align: 'end' }));
			a = (await h.stage.getByTestId('pop-trigger').boundingBox())!; b = (await el.boundingBox())!;
			expect(Math.round(b.x + b.width)).toBe(Math.round(a.x + a.width));
			({ el } = await pop(h, { x: 'left', y: 'middle', align: 'end', width: 400 }));
			expect((await el.boundingBox())!.x).toBeGreaterThanOrEqual(3); // would start off-screen: clamped
		});

		test('repositions when the viewport changes while open', async ({ h }) => {
			const { el } = await pop(h, { placement: 'bottom', x: 'right', y: 'middle' });
			const before = (await el.boundingBox())!;
			await h.page.setViewportSize({ width: 800, height: 900 });
			await expect.poll(async () => (await el.boundingBox())!.x).not.toBe(before.x);
			await h.page.setViewportSize({ width: 1100, height: 900 });
		});

		test('in-flow popovers flip above near the bottom; Escape closes them; presses outside close, presses inside do not', async ({ h }) => {
			let { el, body } = await pop(h, { fixed: false, x: 'center', y: 'bottom' });
			await expect(el).toHaveAttribute('data-flip', 'true');
			await body.click();
			await expect(body).toBeVisible();
			await h.page.keyboard.press('Escape'); // the listener is on the host: focus the trigger first
			await expect(body).toBeVisible();
			await h.stage.getByTestId('pop-trigger').focus();
			await h.page.keyboard.press('Escape');
			await expect(body).toHaveCount(0);
			({ el, body } = await pop(h, { fixed: false, x: 'center', y: 'top' }));
			await expect(el).toHaveAttribute('data-flip', 'false');
			await h.page.mouse.click(5, 500);
			await expect(body).toHaveCount(0);
			await expect(h.page.getByTestId('pop-open')).toHaveText('false');
		});

		test('fixed popovers close on a global Escape', async ({ h }) => {
			const { body } = await pop(h, { placement: 'bottom', x: 'center', y: 'middle' });
			await h.page.keyboard.press('Escape');
			await expect(body).toHaveCount(0);
		});
	});

	// ───────────────────────────── HoverCard
	test.describe('HoverCard: edge paths', () => {
		const roomy = async (h: Harness) => {
			await h.page.mouse.move(2, 2);
			await h.page.evaluate(() => { document.getElementById('stage')!.style.padding = '220px 320px'; });
		};
		const cardOf = (h: Harness) => h.page.getByRole('dialog', { name: 'Record preview' });
		const trig = (h: Harness) => h.stage.getByTestId('hc-trigger');
		const touch = (h: Harness, type: string, dx = 5, dy = 5, on = 'hc-trigger') =>
			h.stage.getByTestId(on).evaluate((el, [t, x, y]) => {
				const r = el.getBoundingClientRect();
				el.dispatchEvent(new PointerEvent(t as string, { pointerType: 'touch', pointerId: 7, bubbles: true, clientX: r.x + (x as number), clientY: r.y + (y as number) }));
			}, [type, dx, dy] as const);

		test('a non-focusable trigger gets a tab stop, and Enter opens the card', async ({ h }) => {
			await roomy(h);
			await h.mount('HoverCard', { placement: 'bottom', plain: true, timing: 'fast' });
			const host = h.stage.locator('.tr-hovercard .host');
			await expect(host).toHaveAttribute('tabindex', '0');
			await expect(host).toHaveAttribute('aria-haspopup', 'dialog');
			await host.focus();
			await h.page.keyboard.press('Enter');
			await expect(cardOf(h)).toBeVisible();
			await expect(host).toHaveAttribute('aria-controls', /.+/);
		});

		test('a card without focusable content takes focus itself on keyboard open', async ({ h }) => {
			await roomy(h);
			await h.mount('HoverCard', { placement: 'bottom', bare: true, timing: 'fast' });
			await trig(h).focus();
			await h.page.keyboard.press('Enter');
			await expect(cardOf(h)).toBeFocused();
		});

		test('openKeys is configurable; other keys, modified keys and Enter on an open card do not hijack the trigger', async ({ h }) => {
			await roomy(h);
			await h.mount('HoverCard', { placement: 'bottom', openKeys: ['ArrowDown'], timing: 'fast' });
			await trig(h).focus();
			await h.page.keyboard.press('Enter');
			await expect(cardOf(h)).toHaveCount(0);
			await h.page.keyboard.press('Control+ArrowDown');
			await expect(cardOf(h)).toHaveCount(0);
			await h.page.keyboard.press('ArrowDown');
			await expect(cardOf(h)).toBeVisible();
			// already open: the key is not intercepted
			await trig(h).focus();
			const prevented = await trig(h).evaluate((el) => { const e = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; });
			expect(prevented).toBe(false);
		});

		test('Enter on a hover-opened card still activates the link', async ({ h }) => {
			await roomy(h);
			await h.mount('HoverCard', { placement: 'bottom', timing: 'fast' });
			await trig(h).hover();
			await expect(cardOf(h)).toBeVisible();
			await trig(h).focus();
			await h.page.keyboard.press('Enter');
			await expect.poll(() => h.page.evaluate(() => location.hash)).toBe('#rec');
			await h.page.evaluate(() => { location.hash = ''; });
		});

		test('hovering again while open, or leaving before it opened, changes nothing; a keyboard-opened card ignores the pointer leaving', async ({ h }) => {
			await roomy(h);
			await h.mount('HoverCard', { placement: 'bottom', timing: 'fast' });
			// enter and leave before the delay: never opens
			await trig(h).hover();
			await h.page.mouse.move(2, 2);
			await h.page.waitForTimeout(250);
			await expect(cardOf(h)).toHaveCount(0);
			// open, then re-enter
			await trig(h).hover();
			await expect(cardOf(h)).toBeVisible();
			await trig(h).evaluate((el) => el.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse', bubbles: false })));
			await expect(cardOf(h)).toBeVisible();
			await h.page.mouse.move(2, 2);
			await expect(cardOf(h)).toHaveCount(0);
			// pinned by the keyboard
			await trig(h).focus();
			await h.page.keyboard.press('Enter');
			await expect(cardOf(h)).toBeVisible();
			await trig(h).hover();
			await h.page.mouse.move(2, 2);
			await h.page.waitForTimeout(500);
			await expect(cardOf(h)).toBeVisible();
		});

		test('focus leaving to nowhere closes the card; a focusout while focus is still inside does not', async ({ h }) => {
			await roomy(h);
			await h.mount('HoverCard', { placement: 'bottom', timing: 'fast' });
			await trig(h).focus();
			await h.page.keyboard.press('Enter');
			await expect(cardOf(h)).toBeVisible();
			await trig(h).focus();
			await trig(h).evaluate((el) => el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))); // no relatedTarget, but focus is still inside
			await h.page.waitForTimeout(100);
			await expect(cardOf(h)).toBeVisible();
			await h.page.evaluate(() => (document.activeElement as HTMLElement).blur()); // focus to the page
			await expect(cardOf(h)).toHaveCount(0);
		});

		test('touch: hover events are ignored, a drag cancels the long-press, a tiny wobble does not, the context menu is held back', async ({ h }) => {
			await roomy(h);
			await h.mount('HoverCard', { placement: 'bottom', timing: 'fast' });
			// touch pointerenter/leave do not open or schedule anything
			await touch(h, 'pointerenter');
			await touch(h, 'pointerleave');
			await h.page.waitForTimeout(200);
			await expect(cardOf(h)).toHaveCount(0);
			// moving without a press does nothing
			await touch(h, 'pointermove', 40, 40);
			// a press moved more than 10px is cancelled
			await touch(h, 'pointerdown');
			await touch(h, 'pointermove', 40, 40);
			await h.page.waitForTimeout(700);
			await expect(cardOf(h)).toHaveCount(0);
			// a pointerdown outside the trigger (on the wrapper) starts nothing
			await h.stage.locator('.tr-hovercard').evaluate((el) => el.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true })));
			await h.page.waitForTimeout(700);
			await expect(cardOf(h)).toHaveCount(0);
			// the context menu is suppressed while a press is pending, and after it opened, but not otherwise
			const ctx = () => trig(h).evaluate((el) => { const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; });
			expect(await ctx()).toBe(false);
			await touch(h, 'pointerdown');
			await touch(h, 'pointermove', 8, 8); // within 10px
			expect(await ctx()).toBe(true);
			await expect(cardOf(h)).toBeVisible({ timeout: 1500 });
			expect(await ctx()).toBe(true); // the long-press that just opened it
			await touch(h, 'pointercancel');
			// a touch leaving a pinned card does not close it
			await touch(h, 'pointerleave');
			await h.page.waitForTimeout(400);
			await expect(cardOf(h)).toBeVisible();
		});

		test('a failing load shows the default message and retries on reopen; a custom error snippet gets the reason', async ({ h }) => {
			await roomy(h);
			await h.mount('HoverCard', { placement: 'bottom', fail: 'always', timing: 'fast' });
			await trig(h).hover();
			await expect(cardOf(h).getByRole('alert')).toHaveText('Could not load this preview.');
			await h.page.mouse.move(2, 2);
			await expect(cardOf(h)).toHaveCount(0);
			await trig(h).hover();
			await expect(cardOf(h).getByRole('alert')).toBeVisible();
			expect((await h.events('load')).length).toBe(2);

			await h.mount('HoverCard', { placement: 'bottom', fail: 'once', errorSnippet: true, loadingSnippet: true, timing: 'fast' });
			await trig(h).hover();
			await expect(cardOf(h).getByTestId('hc-loading')).toHaveText('Fetching…');
			await expect(cardOf(h).getByTestId('hc-error')).toHaveText('Failed: nope');
			await h.page.mouse.move(2, 2);
			await expect(cardOf(h)).toHaveCount(0);
			await trig(h).hover();
			await expect(cardOf(h).getByTestId('hc-body')).toContainText('Ada Lovelace'); // the retry succeeded and is kept
			await h.page.mouse.move(2, 2);
			await trig(h).hover();
			await expect(cardOf(h).getByTestId('hc-body')).toContainText('Ada Lovelace');
			expect((await h.events('load')).length).toBe(2);
		});

		test('closing mid-load drops the stale result; reopening loads again', async ({ h }) => {
			await roomy(h);
			await h.mount('HoverCard', { placement: 'bottom', load: true, slow: true, timing: 'fast' });
			await trig(h).hover();
			await expect(cardOf(h)).toBeVisible();
			await h.page.mouse.move(2, 2);
			await expect(cardOf(h)).toHaveCount(0);
			await h.page.waitForTimeout(600); // the first load resolves while closed: ignored
			await trig(h).hover();
			await expect(cardOf(h).getByTestId('hc-body')).toContainText('Ada Lovelace', { timeout: 2000 });
			expect((await h.events('load')).length).toBe(2);
			// the same for a load that fails after the card was closed: the stale failure is not shown on reopen
			await h.mount('HoverCard', { placement: 'bottom', fail: 'once', slow: true, timing: 'fast' });
			await trig(h).hover();
			await expect(cardOf(h)).toBeVisible();
			await h.page.mouse.move(2, 2);
			await expect(cardOf(h)).toHaveCount(0);
			await h.page.waitForTimeout(600);
			await trig(h).hover();
			await expect(cardOf(h).getByTestId('hc-body')).toContainText('Ada Lovelace', { timeout: 2000 });
		});
	});

	// ───────────────────────────── CommandPalette / ShortcutSheet
	test.describe('CommandPalette and ShortcutSheet: edge paths', () => {
		const dlg = (h: Harness) => h.page.locator('dialog[open]');
		const box = (h: Harness) => h.page.getByRole('combobox', { name: 'Command palette' });
		const openPalette = async (h: Harness, c: Record<string, unknown> = {}) => {
			await h.page.evaluate(() => localStorage.removeItem('truss-lab-recents'));
			await h.mount('PaletteLab', c);
			await h.stage.getByTestId('open-palette').click();
			await expect(box(h)).toBeFocused();
		};

		test('recents tolerate corrupt storage: bad JSON, non-arrays, non-strings and ids that no longer exist', async ({ h }) => {
			for (const [stored, expectedRecent] of [['not json', 0], ['{"a":1}', 0], ['[1,"plain",null,"ghost"]', 1]] as const) {
				await h.page.evaluate((v) => localStorage.setItem('truss-lab-recents', v), stored);
				await h.mount('PaletteLab', {});
				await h.stage.getByTestId('open-palette').click();
				await expect(h.page.getByRole('group', { name: 'Recent' })).toHaveCount(expectedRecent);
				await h.page.keyboard.press('Escape');
				await expect(dlg(h)).toHaveCount(0);
			}
		});

		test('recents survive a storage that throws, and recents=0 remembers nothing', async ({ h }) => {
			await h.page.evaluate(() => {
				const orig = Storage.prototype.setItem, get = Storage.prototype.getItem;
				(window as any).__restore = () => { Storage.prototype.setItem = orig; Storage.prototype.getItem = get; };
				Storage.prototype.setItem = () => { throw new Error('quota'); };
				Storage.prototype.getItem = () => { throw new Error('denied'); };
			});
			try {
				await openPalette(h);
				await box(h).fill('plain');
				await h.page.keyboard.press('Enter');
				await expect.poll(() => ran(h)).toEqual(['plain']);
			} finally {
				await h.page.evaluate(() => (window as any).__restore());
			}
			await openPalette(h, { recents: 0 });
			await h.page.keyboard.press('Enter'); // runs the first row
			await expect.poll(() => ran(h)).toEqual(['plain']);
			await h.stage.getByTestId('open-palette').click();
			await expect(h.page.getByRole('group', { name: 'Recent' })).toHaveCount(0);
		});

		test('a null shortcut disables the global toggle but the palette still opens programmatically', async ({ h }) => {
			await h.mount('PaletteLab', { paletteShortcut: null, sheetShortcut: null });
			await h.page.keyboard.press('Control+k');
			await h.page.keyboard.press('?');
			await expect(dlg(h)).toHaveCount(0);
			await h.stage.getByTestId('open-palette').click();
			await expect(dlg(h)).toHaveCount(1);
		});

		test('empty results: status, empty message, no active descendant, and Enter/arrows do nothing', async ({ h }) => {
			await openPalette(h);
			await box(h).fill('zzzz');
			await expect(h.page.getByRole('status')).toHaveText('No results');
			await expect(h.page.getByText('No matching commands')).toBeVisible();
			await expect(box(h)).not.toHaveAttribute('aria-activedescendant', /.+/);
			await h.page.keyboard.press('ArrowDown');
			await h.page.keyboard.press('ArrowUp');
			await h.page.keyboard.press('Enter');
			await expect(dlg(h)).toHaveCount(1);
			expect(await ran(h)).toEqual([]);
		});

		test('Enter while composing text is ignored', async ({ h }) => {
			await openPalette(h);
			const prevented = await box(h).evaluate((el) => { const e = new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; });
			expect(prevented).toBe(false);
			await expect(dlg(h)).toHaveCount(1);
		});

		test('keywords and groups are searchable, singular status, arrows wrap, rows follow the pointer and click runs the command', async ({ h }) => {
			await openPalette(h);
			await box(h).fill('zebra');
			await expect(h.page.getByRole('option')).toHaveText([/Another/]);
			await expect(h.page.getByRole('status')).toHaveText('1 result');
			await box(h).fill('misc');
			await expect(h.page.getByRole('option')).toHaveText([/Async command/, /Another/]);
			await box(h).fill('');
			const opts = h.page.getByRole('option');
			await expect(opts).toHaveCount(3);
			await expect(opts.nth(0)).toHaveAttribute('aria-selected', 'true');
			await h.page.keyboard.press('ArrowUp'); // wraps to the last
			await expect(opts.nth(2)).toHaveAttribute('aria-selected', 'true');
			await h.page.keyboard.press('ArrowDown'); // and forward again
			await expect(opts.nth(0)).toHaveAttribute('aria-selected', 'true');
			await opts.nth(1).hover();
			await expect(opts.nth(1)).toHaveAttribute('aria-selected', 'true');
			await opts.nth(1).hover({ position: { x: 20, y: 6 } }); // moving within the active row changes nothing
			await expect(opts.nth(1)).toHaveAttribute('aria-selected', 'true');
			await opts.nth(1).click();
			await expect(dlg(h)).toHaveCount(0);
			await expect.poll(() => ran(h)).toEqual(['later']); // an async command, awaited
		});

		test('providers: a failing one is skipped, the rest still answer; singular/plural status follows', async ({ h }) => {
			await openPalette(h, { providers: 'fail' });
			await box(h).fill('x');
			await expect(h.page.getByRole('group', { name: 'Good' }).getByRole('option')).toHaveText([/Good x/]);
			await expect(h.page.getByRole('group', { name: 'Broken' })).toHaveCount(0);
			await expect(h.page.getByRole('status')).toHaveText('1 result');
			await h.page.keyboard.press('Enter');
			await expect.poll(() => ran(h)).toEqual(['good:x']);
		});

		test('providers: a superseded search is aborted and its late answer discarded; "Searching…" shows meanwhile', async ({ h }) => {
			await openPalette(h, { providers: 'slow' });
			await box(h).fill('q'); // one character: this provider takes 250ms
			await expect(h.page.getByRole('status')).toHaveText('Searching…');
			await expect(h.page.getByText('No matching commands')).toHaveCount(0); // not while searching
			await h.page.waitForTimeout(60);
			await box(h).fill('qq'); // two characters: 20ms; the first search is aborted
			await expect(h.page.getByRole('option', { name: /Slow qq/ })).toBeVisible();
			await h.page.waitForTimeout(450);
			await expect(h.page.getByRole('option', { name: /Slow q$/ })).toHaveCount(0);
			await expect(h.page.getByRole('option')).toHaveCount(1);
			await box(h).fill('');
			await expect(h.page.getByRole('option')).toHaveCount(3); // a provider below minLength is not queried
		});

		test('providers with minLength 0 answer the empty box; items may carry their own group, icon and shortcut', async ({ h }) => {
			await openPalette(h, { providers: 'min0' });
			await expect(h.page.getByRole('group', { name: 'Everything' }).getByRole('option')).toHaveText([/Entry \(empty\)/]);
			await expect(h.page.getByRole('group', { name: 'Everything' }).locator('kbd')).toHaveCount(2); // Ctrl, E
			await h.page.keyboard.press('Escape');
			await openPalette(h, { providers: 'one' });
			await box(h).fill('one');
			const g = h.page.getByRole('group', { name: 'Custom' });
			await expect(g.getByRole('option')).toHaveText([/Exactly one/]);
			await expect(g.locator('svg')).toHaveCount(1);
			await box(h).fill('two'); // this provider answers an empty list
			await expect(h.page.getByText('No matching commands')).toBeVisible();
		});

		test('ShortcutSheet: default group, hidden (`when`) and non-global bindings are not listed; opens without its key; empty state', async ({ h }) => {
			await h.mount('PaletteLab', {});
			await api(h, (a) => {
				const w = window as any;
				w.__offs = [
					a.hotkeys.register('alt+1', () => {}, { description: 'Ungrouped thing' }),
					a.hotkeys.register('alt+2', () => {}, { description: 'Hidden thing', when: () => false }),
					a.hotkeys.register('alt+3', () => {}, { description: 'Visible thing', when: () => true, group: 'Extra' }),
					a.hotkeys.register('alt+4', () => {}, { description: 'Modal thing', scope: 'other' })
				];
			});
			try {
				await h.stage.getByTestId('open-sheet').click();
				const sheet = h.page.getByRole('dialog', { name: 'Keyboard shortcuts' });
				await expect(sheet.getByRole('heading', { name: 'General' })).toBeVisible();
				await expect(sheet.getByText('Ungrouped thing')).toBeVisible();
				await expect(sheet.getByText('Visible thing')).toBeVisible();
				await expect(sheet.getByText('Hidden thing')).toHaveCount(0);
				await expect(sheet.getByText('Modal thing')).toHaveCount(0);
			} finally {
				await h.page.evaluate(() => (window as any).__offs.forEach((f: () => void) => f()));
			}
			await h.mount('PaletteLab', { paletteShortcut: null, sheetShortcut: null, withCommands: false });
			await h.stage.getByTestId('open-sheet').click();
			await expect(h.page.getByText('No shortcuts are registered.')).toBeVisible();
		});
	});

	// ───────────────────────────── Shell
	test.describe('Shell', () => {
		const grip = (h: Harness) => h.stage.getByRole('separator', { name: /Resize/ });
		const width = async (h: Harness) => Number(await grip(h).getAttribute('aria-valuenow'));

		test('the aside resizes with the arrow keys within 240-720px; other keys do nothing', async ({ h }) => {
			await h.mount('Shell', { asideLabel: 'Inspector' });
			await expect(grip(h)).toHaveAttribute('aria-label', 'Resize inspector panel');
			expect(await width(h)).toBe(320);
			await grip(h).focus();
			await h.page.keyboard.press('ArrowLeft');
			expect(await width(h)).toBe(336);
			await h.page.keyboard.press('ArrowRight');
			await h.page.keyboard.press('ArrowRight');
			expect(await width(h)).toBe(304);
			const prevented = await grip(h).evaluate((el) => { const e = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; });
			expect(prevented).toBe(false);
			expect(await width(h)).toBe(304);
			for (let i = 0; i < 8; i++) await h.page.keyboard.press('ArrowRight');
			expect(await width(h)).toBe(240); // clamped
			for (let i = 0; i < 32; i++) await h.page.keyboard.press('ArrowLeft');
			expect(await width(h)).toBe(720);
		});

		test('dragging the grip resizes the aside, clamped, and stops when released', async ({ h }) => {
			await h.mount('Shell', {});
			const b = (await grip(h).boundingBox())!;
			const x = b.x + b.width / 2, y = b.y + b.height / 2;
			await h.page.mouse.move(x, y);
			await h.page.mouse.down();
			await expect(h.stage.locator('.shell')).toHaveAttribute('data-resizing', 'true');
			await h.page.mouse.move(x - 100, y, { steps: 4 });
			expect(await width(h)).toBe(420);
			await h.page.mouse.move(x + 600, y, { steps: 4 });
			expect(await width(h)).toBe(240);
			await h.page.mouse.move(x - 900, y, { steps: 4 });
			expect(await width(h)).toBe(720);
			await h.page.mouse.up();
			await expect(h.stage.locator('.shell')).toHaveAttribute('data-resizing', 'false');
			await h.page.mouse.move(x - 50, y);
			expect(await width(h)).toBe(720); // no longer tracking
		});

		test('narrow: the sidebar lives in a drawer, and the aside only appears as a bottom drawer when opened', async ({ h }) => {
			await h.mount('Shell', { narrow: true });
			await expect(h.stage.locator('.shell')).toHaveAttribute('data-narrow', 'true');
			await expect(grip(h)).toHaveCount(0);
			await h.stage.getByRole('button', { name: 'Toggle navigation' }).click();
			const nav = h.page.getByRole('dialog', { name: 'Navigation' });
			await expect(nav).toBeVisible();
			await expect(nav.getByRole('navigation')).toBeVisible();
			await h.page.keyboard.press('Escape');
			await expect(nav).toHaveCount(0);
			await h.stage.getByTestId('open-aside').click();
			const aside = h.page.getByRole('dialog', { name: 'Details' });
			await expect(aside).toBeVisible();
			await expect(aside.getByTestId('aside-content')).toBeVisible();
			await aside.getByRole('button', { name: 'Close drawer' }).click();
			await expect(aside).toHaveCount(0);
			await expect(h.stage.getByTestId('aside-state')).toHaveText('false');
		});

		test('crossing the breakpoint swaps layouts: narrow closes the aside, wide closes the drawer', async ({ h }) => {
			await h.mount('Shell', { breakpoint: 900 });
			await h.page.setViewportSize({ width: 700, height: 900 });
			await expect(h.stage.locator('.shell')).toHaveAttribute('data-narrow', 'true');
			await expect(h.stage.getByTestId('aside-state')).toHaveText('false');
			await h.stage.getByRole('button', { name: 'Toggle navigation' }).click();
			await expect(h.page.getByRole('dialog', { name: 'Navigation' })).toBeVisible();
			await h.page.setViewportSize({ width: 1100, height: 900 });
			await expect(h.stage.locator('.shell')).toHaveAttribute('data-narrow', 'false');
			await expect(h.page.getByRole('dialog', { name: 'Navigation' })).toHaveCount(0);
		});

		test('density is applied to <html> and the previous value is restored on unmount', async ({ h }) => {
			await h.page.evaluate(() => { document.documentElement.dataset.density = 'compact'; });
			await h.mount('Shell', { density: 'comfortable' });
			expect(await h.page.evaluate(() => document.documentElement.dataset.density)).toBe('comfortable');
			await h.clear();
			expect(await h.page.evaluate(() => document.documentElement.dataset.density)).toBe('compact');
			await h.page.evaluate(() => { delete document.documentElement.dataset.density; });
			await h.mount('Shell', { density: 'compact' });
			expect(await h.page.evaluate(() => document.documentElement.dataset.density)).toBe('compact');
			await h.clear();
			expect(await h.page.evaluate(() => document.documentElement.dataset.density)).toBeUndefined();
		});

		test('the theme toggle flips from the effective theme: system follows the OS, explicit themes swap', async ({ h }) => {
			const theme = () => h.page.evaluate(() => document.documentElement.dataset.theme);
			await h.page.emulateMedia({ colorScheme: 'dark' });
			await h.mount('Shell', { theme: 'system' });
			expect(await theme()).toBeUndefined();
			await h.stage.getByRole('button', { name: 'Toggle theme' }).click();
			await expect.poll(theme).toBe('light'); // the OS is dark, so toggling goes light
			await h.stage.getByRole('button', { name: 'Toggle theme' }).click();
			await expect.poll(theme).toBe('dark');
			await h.page.emulateMedia({ colorScheme: 'light' });
			await h.mount('Shell', { theme: 'system' });
			await h.stage.getByRole('button', { name: 'Toggle theme' }).click();
			await expect.poll(theme).toBe('dark');
			await h.page.emulateMedia({ colorScheme: null });
		});

		test('wide: the sidebar toggle collapses it', async ({ h }) => {
			await h.mount('Shell', {});
			const btn = h.stage.getByRole('button', { name: 'Toggle navigation' });
			await btn.click();
			await btn.click();
			await expect(h.stage.locator('.shell')).toHaveAttribute('data-narrow', 'false');
		});
	});
}
