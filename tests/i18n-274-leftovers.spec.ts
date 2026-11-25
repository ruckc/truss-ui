import { test, expect, type Harness } from './fixtures';
import { FR } from '../src/harness/french';

// #274, leftovers: Rating, Wizard and FloatingPanel take `labels`; the helpers that build English words outside a component
// (password strength, key names in shortcut hints, the dialogs' default titles and buttons) read the app-wide labels.

const lib = <T>(h: Harness, mod: string, body: string, arg?: unknown) =>
	h.page.evaluate(([m, src, a]) => new Function('w', 'arg', 'L', `return (${src})(w, arg, L)`)((window as any).__h.lib[m], a, (window as any).__h.lib.labelsMod), [mod, `(w, arg, L) => { ${body} }`, arg] as const) as Promise<T>;
/** Runs `body` with app-wide labels configured, and always clears them again. */
const withConfig = <T>(h: Harness, mod: string, config: string, body: string) =>
	lib<T>(h, mod, `L.configureLabels(${config}); try { ${body} } finally { L.resetLabels(); }`);

test.describe('Rating with labels', () => {
	test('the name and the spoken value are translated, and `label` still wins', async ({ h }) => {
		await h.mount('Rating', { labels: true, value: 3 });
		const r = h.stage.getByRole('slider', { name: FR.Rating.label });
		await expect(r).toHaveAttribute('aria-valuetext', '3 sur 5');
		await h.mount('Rating', { labels: true, value: 2.5, half: true, readonly: true });
		await expect(h.stage.getByRole('img', { name: 'Évaluation: 2.5 sur 5' })).toBeVisible();
		await h.mount('Rating', { labels: true, value: 3, label: true });
		await expect(h.stage.getByRole('slider', { name: 'Quality' })).toHaveAttribute('aria-valuetext', '3 sur 5');
	});
	test('without labels the English texts are unchanged', async ({ h }) => {
		await h.mount('Rating', { value: 4 });
		await expect(h.stage.getByRole('slider', { name: 'Rating' })).toHaveAttribute('aria-valuetext', '4 of 5');
	});
});

test.describe('Wizard with labels', () => {
	const next = (h: Harness) => h.stage.getByTestId('wizard-next');
	test('the buttons, the required error and the error summary are translated', async ({ h }) => {
		await h.mount('Wizard', { labels: true, cancel: true, orientation: 'horizontal', initial: false });
		const t = FR.Wizard;
		await expect(next(h)).toHaveText(t.next);
		await expect(h.stage.getByTestId('wizard-cancel')).toHaveText(t.cancel);
		await next(h).click();
		await expect(h.stage.locator('[data-error="true"]').filter({ hasText: 'Name est obligatoire' })).toBeVisible();
		await expect(h.stage.getByRole('status')).toContainText('1 erreur :');
		await h.stage.getByTestId('wizard-field-name').fill('Ada');
		await next(h).click();
		await expect(h.stage.getByTestId('wizard-back')).toHaveText(t.back);
		await h.stage.getByTestId('wizard-back').click();
		await h.stage.getByTestId('wizard-field-name').fill('');
		await h.stage.getByTestId('wizard-field-email').fill('nope');
		await next(h).click();
		await expect(h.stage.getByRole('status')).toContainText('2 erreurs :');
	});
	test('the last step names its button, and the button props win', async ({ h }) => {
		await h.mount('Wizard', { labels: true, initial: true }, { props: { current: 2 } });
		await expect(h.stage.getByTestId('wizard-submit')).toHaveText(FR.Wizard.submit);
		await h.mount('Wizard', { labels: true, initial: true, cancel: true }, { props: { current: 2, submitLabel: 'Go', backLabel: 'Prev', cancelLabel: 'Stop', nextLabel: 'More' } });
		await expect(h.stage.getByTestId('wizard-submit')).toHaveText('Go');
		await expect(h.stage.getByTestId('wizard-back')).toHaveText('Prev');
		await expect(h.stage.getByTestId('wizard-cancel')).toHaveText('Stop');
		await h.mount('Wizard', { labels: true, initial: true }, { props: { nextLabel: 'More' } });
		await expect(next(h)).toHaveText('More');
	});
	test('validateFields and ratingText read the app-wide labels', async ({ h }) => {
		expect(await withConfig(h, 'wizard', '{ Wizard: { required: (l) => l + "!" } }', `return w.validateFields([{ name: 'a', type: 'text', label: 'A', required: true }], { a: '' });`)).toEqual({ a: 'A!' });
		expect(await withConfig(h, 'rating', '{ Rating: { text: (v, m) => v + "/" + m } }', `return w.ratingText(2, 5);`)).toBe('2/5');
	});
});

test.describe('FloatingPanel with labels', () => {
	test('the tuck button and the fallback name are translated', async ({ h }) => {
		await h.mount('FloatingPanel', { labels: true, title: true, toggle: 'always', open: true, anchor: 'top-left', padding: 'md', count: 1 });
		await h.stage.getByRole('button', { name: 'Masquer Panel 1' }).click();
		await expect(h.stage.getByRole('button', { name: 'Afficher Panel 1' })).toBeVisible();
		await h.mount('FloatingPanel', { labels: true, title: false, toggle: 'always', open: true, anchor: 'top-left', padding: 'md', count: 1 }, { props: { label: null } });
		await expect(h.stage.getByRole('button', { name: 'Masquer Panneau' })).toBeVisible();
	});
	test('without labels the English texts are unchanged', async ({ h }) => {
		await h.mount('FloatingPanel', { title: true, toggle: 'always', open: true, anchor: 'top-left', padding: 'md', count: 1 });
		await expect(h.stage.getByRole('button', { name: 'Hide Panel 1' })).toBeVisible();
	});
});

test.describe('PasswordInput strength words', () => {
	test('the labels name the strength, and the helper falls back to the app-wide labels', async ({ h }) => {
		await h.mount('PasswordInput', { labels: true, strength: true, value: 'Tr0ub4dor&3xyz!' });
		await expect(h.stage.getByRole('meter', { name: /^Robustesse du mot de passe : Bon$/ })).toBeVisible();
		await h.mount('PasswordInput', { labels: true, strength: true, value: '' });
		await expect(h.stage.getByRole('meter', { name: 'Robustesse du mot de passe : Très faible' })).toBeVisible();
		expect(await lib(h, 'password', `return [w.passwordStrength('').label, w.passwordStrength('abc').label, w.passwordStrength('Tr0ub4dor&3xyz!').label, w.passwordStrength('abc', (s) => 'n' + s).label]`)).toEqual(['Too weak', 'Too weak', 'Good', 'n0']);
		expect(await withConfig(h, 'password', '{ PasswordStrength: { level: (s) => "niveau " + s } }', `return w.passwordStrength('Tr0ub4dor&3xyz!').label;`)).toBe('niveau 3');
	});
});

test.describe('key names in shortcut hints', () => {
	test('English words by default, `names` or the app-wide `Keys` labels translate them', async ({ h }) => {
		expect(await lib(h, 'keys', `return [w.formatCombo('mod+alt+shift+esc', 'other'), w.formatCombo('meta+space', 'other'), w.formatCombo('ctrl+del', 'other'), w.formatCombo('tab', 'other'), w.formatCombo('mod+k', 'apple')]`))
			.toEqual([['Ctrl', 'Alt', 'Shift', 'Esc'], ['Win', 'Space'], ['Ctrl', 'Del'], ['Tab'], ['⌘', 'K']]);
		expect(await lib(h, 'keys', `return [w.formatCombo('ctrl+shift+tab', 'other', { ctrl: 'Strg', shift: 'Umschalt' }), w.formatShortcut('g h', 'other'), w.formatShortcut('ctrl+esc', 'other', { esc: 'Éch' }), w.ariaKeyShortcuts('ctrl+space', 'other')]`))
			.toEqual([['Strg', 'Umschalt', 'Tab'], [['G'], ['H']], [['Ctrl', 'Éch']], 'Control+Space']);
		expect(await withConfig(h, 'keys', "{ Keys: { ctrl: 'Strg', win: 'Super', del: 'Entf', space: 'Leertaste' } }", `return [w.formatCombo('ctrl+del', 'other'), w.formatCombo('meta+space', 'other')];`))
			.toEqual([['Strg', 'Entf'], ['Super', 'Leertaste']]);
	});
});

test.describe('dialogs default texts', () => {
	test('titles and buttons come from the app-wide DialogHost labels, with English defaults', async ({ h }) => {
		const run = (cfg: unknown) => h.page.evaluate((c) => {
			const { api, lib } = (window as any).__h;
			const dialogs = api.dialogs;
			const L = lib.labelsMod;
			if (c) L.configureLabels(c);
			try {
				const out: (string | null)[][] = [];
				const peek = () => { const r = dialogs.current; out.push([r.title ?? null, r.okLabel, r.cancelLabel]); dialogs.clear(); };
				dialogs.alert('m'); peek();
				dialogs.confirm('m'); peek();
				dialogs.prompt('m'); peek();
				dialogs.form({ fields: [] }); peek();
				return out;
			} finally { L.resetLabels(); }
		}, cfg);
		expect(await run(null)).toEqual([['Notice', 'OK', 'Cancel'], ['Confirm', 'OK', 'Cancel'], ['Input', 'OK', 'Cancel'], [null, 'Save', 'Cancel']]);
		expect(await run({ DialogHost: { alert: 'Hinweis', confirm: 'Bestätigen', prompt: 'Eingabe', ok: 'Gut', cancel: 'Nein', save: 'Sichern' } }))
			.toEqual([['Hinweis', 'Gut', 'Nein'], ['Bestätigen', 'Gut', 'Nein'], ['Eingabe', 'Gut', 'Nein'], [null, 'Sichern', 'Nein']]);
	});
});
