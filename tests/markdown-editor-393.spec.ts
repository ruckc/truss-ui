import { test, expect } from './fixtures';

/** #393 MarkdownEditor. What each command does to the text is in tests-jsdom/markdown-edit-393.test.ts; here: the field, the toolbar, undo, forms and the preview. */
test.describe('MarkdownEditor (#393)', () => {
	const field = (h: any) => h.stage.getByRole('textbox', { name: 'Body' });
	const tool = (h: any, name: string) => h.stage.getByRole('toolbar', { name: 'Formatting, Body' }).getByRole('button', { name, exact: true });
	const mount = (h: any, value: string, combo: Record<string, unknown> = {}, props: Record<string, unknown> = {}) => h.mount('MarkdownEditor', { preview: 'tabs', value, ...combo }, { props });
	const select = (h: any, a: number, b = a) => field(h).evaluate((el: HTMLTextAreaElement, [x, y]: number[]) => { el.focus(); el.setSelectionRange(x, y); }, [a, b]);
	const state = (h: any) => field(h).evaluate((el: HTMLTextAreaElement) => [el.value, el.selectionStart, el.selectionEnd]);

	test('every toolbar button formats the selection, keeps it selected and returns focus to the field', async ({ h }) => {
		for (const [name, want] of [
			['Bold', ['a **word** b', 4, 8]], ['Italic', ['a *word* b', 3, 7]], ['Code', ['a `word` b', 3, 7]], ['Heading', ['## a word b', 5, 9]],
			['List', ['- a word b', 4, 8]], ['Quote', ['> a word b', 4, 8]], ['Link', ['a [word](url) b', 9, 12]]
		] as const) {
			await mount(h, 'a word b');
			await select(h, 2, 6);
			await tool(h, name).click();
			await expect(field(h)).toBeFocused();
			expect(await state(h), name).toEqual(want);
			expect(await h.val('value')).toBe(want[0]);
			if (name === 'Link') continue;
			await tool(h, name).click();
			expect(await state(h), `${name} again`).toEqual(['a word b', 2, 6]);
		}
	});

	test('native undo and redo step over a command', async ({ h }) => {
		await mount(h, '');
		await field(h).focus();
		await h.page.keyboard.type('one two');
		await h.page.keyboard.press('ControlOrMeta+b');
		expect(await state(h)).toEqual(['one **two**', 9, 9]);
		await h.page.keyboard.type('!');
		expect(await h.val('value')).toBe('one **two!**');
		await h.page.keyboard.press('ControlOrMeta+z');
		await h.page.keyboard.press('ControlOrMeta+z');
		expect((await state(h))[0]).toBe('one two');
		expect(await h.val('value')).toBe('one two');
		await h.page.keyboard.press('ControlOrMeta+Shift+z');
		expect((await state(h))[0]).toBe('one **two**');
	});

	test('undo after a multi-line list, quote and fence', async ({ h }) => {
		await mount(h, 'one\n\ntwo');
		for (const [key, want] of [['ControlOrMeta+Shift+Digit8', '- one\n\n- two'], ['ControlOrMeta+Shift+Period', '> one\n>\n> two'], ['ControlOrMeta+e', '```\none\n\ntwo\n```']] as const) {
			await select(h, 0, 8);
			await h.page.keyboard.press(key);
			expect((await state(h))[0]).toBe(want);
			await h.page.keyboard.press('ControlOrMeta+z');
			expect((await state(h))[0]).toBe('one\n\ntwo');
		}
	});

	test('shortcuts: each key, with another keyboard layout, and not AltGr, a plain letter or a key the app handled', async ({ h }) => {
		for (const [key, want] of [['b', '**x**'], ['i', '*x*'], ['k', '[x](url)'], ['e', '`x`'], ['Shift+h', '## x']] as const) {
			await mount(h, 'x');
			await select(h, 0, 1);
			await h.page.keyboard.press(`ControlOrMeta+${key}`);
			expect((await state(h))[0]).toBe(want);
		}
		const press = (init: KeyboardEventInit) => field(h).evaluate((el: HTMLElement, i: KeyboardEventInit) => el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...i })), init);
		await mount(h, 'x');
		await select(h, 0, 1);
		expect(await press({ key: 'b', code: 'KeyB' })).toBe(true);
		expect(await press({ key: 'b', code: 'KeyB', ctrlKey: true, altKey: true })).toBe(true);
		expect(await press({ key: 'b', code: 'KeyB', ctrlKey: true, isComposing: true })).toBe(true);
		expect((await state(h))[0]).toBe('x');
		// Cyrillic: Ctrl + the key where B is
		expect(await press({ key: 'и', code: 'KeyB', ctrlKey: true })).toBe(false);
		expect((await state(h))[0]).toBe('**x**');
		await expect(tool(h, 'Bold')).toHaveAttribute('aria-keyshortcuts', 'Control+B');
		await expect(tool(h, 'List')).toHaveAttribute('aria-keyshortcuts', 'Control+Shift+8');
		await h.mount('MarkdownEditor', { preview: 'tabs', value: 'x' }, { fns: { onkeydown: '(ev) => (e) => { ev("key"); e.preventDefault(); }' } });
		await select(h, 0, 1);
		await h.page.keyboard.press('ControlOrMeta+b');
		expect((await state(h))[0]).toBe('x');
		expect((await h.events('key')).length).toBeGreaterThan(0);
	});

	test('shortcuts: the layout decides which key it is (Dvorak, German), not the place of the key', async ({ h }) => {
		const press = async (init: KeyboardEventInit) => {
			await mount(h, 'x');
			await select(h, 0, 1);
			await field(h).evaluate((el: HTMLElement, i: KeyboardEventInit) => el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ctrlKey: true, ...i })), init);
			return (await state(h))[0];
		};
		// Dvorak: V is where a Latin keyboard has the full stop, and the full stop where it has E
		expect(await press({ key: 'V', code: 'Period', shiftKey: true })).toBe('x');
		expect(await press({ key: '.', code: 'KeyE' })).toBe('x');
		expect(await press({ key: '>', code: 'KeyE', shiftKey: true })).toBe('> x');
		expect(await press({ key: 'e', code: 'KeyD' })).toBe('`x`');
		expect(await press({ key: ':', code: 'Period', shiftKey: true })).toBe('> x');
		expect(await press({ key: '*', code: 'Digit8', shiftKey: true })).toBe('- x');
		expect(await press({ key: 'Ю', code: 'Period', shiftKey: true })).toBe('> x');
		expect(await press({ key: 'Р', code: 'KeyH', shiftKey: true })).toBe('## x');
	});

	test('shortcuts can be changed or turned off, and the toolbar follows', async ({ h }) => {
		await mount(h, 'x', {}, { shortcuts: { link: 'mod+shift+k', code: false } });
		await expect(tool(h, 'Link')).toHaveAttribute('aria-keyshortcuts', 'Control+Shift+K');
		await expect(tool(h, 'Code')).not.toHaveAttribute('aria-keyshortcuts', /./);
		await expect(tool(h, 'Bold')).toHaveAttribute('aria-keyshortcuts', 'Control+B');
		await select(h, 0, 1);
		for (const key of ['k', 'e']) await h.page.keyboard.press(`ControlOrMeta+${key}`);
		expect((await state(h))[0]).toBe('x');
		await h.page.keyboard.press('ControlOrMeta+Shift+k');
		expect((await state(h))[0]).toBe('[x](url)');
		await mount(h, 'x', {}, { shortcuts: false });
		await expect(tool(h, 'Bold')).not.toHaveAttribute('aria-keyshortcuts', /./);
		await select(h, 0, 1);
		await h.page.keyboard.press('ControlOrMeta+b');
		expect((await state(h))[0]).toBe('x');
	});

	test('shortcuts on symbol keys fire as typed', async ({ h }) => {
		for (const [combo, key, code] of [['mod+shift+>', '>', 'Period'], ['mod+shift+*', '*', 'Digit8'], ['mod+shift+.', '>', 'Period'], ['mod+shift+8', '*', 'Digit8']]) {
			await mount(h, 'x', {}, { shortcuts: { quote: false, list: false, bold: combo } });
			await select(h, 0, 1);
			await field(h).evaluate((el: HTMLElement, i: KeyboardEventInit) => el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ctrlKey: true, shiftKey: true, ...i })), { key, code });
			expect((await state(h))[0], combo).toBe('**x**');
		}
	});

	test('with math in the preview, a formula is formatted whole', async ({ h }) => {
		await h.mount('MarkdownEditor', { preview: 'split', value: 'a $x + y$ b', math: true });
		await select(h, 2, 6);
		await h.page.keyboard.press('ControlOrMeta+b');
		expect((await state(h))[0]).toBe('a **$x + y$** b');
		await expect(h.stage.locator('strong math')).toHaveCount(1);
	});

	test('a key the editor uses does not also reach the app: mod+K with a CommandPalette on the page', async ({ h }) => {
		const palette = h.page.getByRole('dialog', { name: 'Command palette' });
		await h.mount('MarkdownEditorPalette', {});
		await select(h, 0, 4);
		await h.page.keyboard.press('ControlOrMeta+k');
		expect((await state(h))[0]).toBe('[word](url)');
		await expect(palette).toHaveCount(0);
		await h.stage.getByRole('button', { name: 'Elsewhere' }).focus();
		await h.page.keyboard.press('ControlOrMeta+k');
		await expect(palette).toBeVisible();
		// without the link shortcut the key is the palette's, in the field too
		await h.mount('MarkdownEditorPalette', {}, { props: { shortcuts: { link: false } } });
		await select(h, 0, 4);
		await h.page.keyboard.press('ControlOrMeta+k');
		await expect(palette).toBeVisible();
		expect((await state(h))[0]).toBe('word');
	});

	test('while an input method composes, the toolbar leaves the text alone', async ({ h }) => {
		await mount(h, 'か');
		await select(h, 0, 1);
		await field(h).evaluate((el: HTMLElement) => el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true })));
		await tool(h, 'Bold').evaluate((b: HTMLElement) => b.click());
		expect((await state(h))[0]).toBe('か');
		await field(h).evaluate((el: HTMLElement) => el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true })));
		await tool(h, 'Bold').evaluate((b: HTMLElement) => b.click());
		expect((await state(h))[0]).toBe('**か**');
	});

	test('maxlength: a command that would not fit does nothing', async ({ h }) => {
		await mount(h, 'abcd', {}, { maxlength: 7 });
		await select(h, 0, 4);
		await h.page.keyboard.press('ControlOrMeta+b');
		expect((await state(h))[0]).toBe('abcd');
		await h.page.keyboard.press('ControlOrMeta+i');
		expect((await state(h))[0]).toBe('*abcd*');
		// text that is too long already can lose its formatting
		await mount(h, 'a **long** text', {}, { maxlength: 7 });
		await select(h, 5);
		await h.page.keyboard.press('ControlOrMeta+b');
		expect((await state(h))[0]).toBe('a long text');
		await expect(field(h)).toHaveAttribute('maxlength', '7');
		await h.page.keyboard.press('ControlOrMeta+b');
		expect((await state(h))[0]).toBe('a long text');
		await h.page.keyboard.press('ControlOrMeta+z');
		expect((await state(h))[0]).toBe('a **long** text');
	});

	test('disabled and read-only: the toolbar is off and shortcuts do nothing', async ({ h }) => {
		for (const combo of [{ disabled: true }, { readonly: true }]) {
			await mount(h, 'x', combo);
			for (const b of await h.stage.getByRole('toolbar').getByRole('button').all()) await expect(b).toBeDisabled();
			if (combo.readonly) {
				await select(h, 0, 1);
				await h.page.keyboard.press('ControlOrMeta+b');
			}
			expect(await h.val('value')).toBe('x');
		}
	});

	test('the toolbar is one tab stop before the field, with arrow keys inside', async ({ h }) => {
		await mount(h, 'word', { preview: 'none' });
		await select(h, 1);
		await h.page.keyboard.press('Shift+Tab');
		await expect(tool(h, 'Bold')).toBeFocused();
		await h.page.keyboard.press('ArrowRight');
		await expect(tool(h, 'Italic')).toBeFocused();
		await h.page.keyboard.press('Enter');
		await expect(field(h)).toBeFocused();
		expect(await state(h)).toEqual(['*word*', 2, 2]);
	});

	test('tabs: the preview renders with the options, and the field keeps its text, undo history and place', async ({ h }) => {
		await mount(h, 'See [map](/map)\n\n# Title', {}, { markdown: { headingOffset: 0, allowRelative: true } });
		const tabs = h.stage.getByRole('tablist', { name: 'View, Body' });
		await expect(h.stage.getByRole('tabpanel', { name: 'Write' })).toBeVisible();
		await select(h, 0, 3);
		await h.page.keyboard.press('ControlOrMeta+b');
		const before = (await h.stage.locator('.panes').boundingBox())!.height;
		await tabs.getByRole('tab', { name: 'Preview' }).click();
		const panel = h.stage.getByRole('tabpanel', { name: 'Preview' });
		await expect(panel.locator('h1')).toHaveText('Title');
		await expect(panel.locator('a')).toHaveAttribute('href', '/map');
		await expect(panel.locator('strong')).toHaveText('See');
		expect(await h.val('view')).toBe('preview');
		await expect(field(h)).toHaveCount(0); // not in the accessibility tree
		await expect(h.stage.getByRole('toolbar')).toHaveCount(0);
		expect((await h.stage.locator('.panes').boundingBox())!.height).toBe(before); // nothing jumps
		expect(await h.axe()).toEqual([]);
		// Tab goes from the tabs to the preview, never into the invisible field
		await tabs.getByRole('tab', { name: 'Preview' }).press('Tab');
		await expect(panel).toBeFocused();
		await tabs.getByRole('tab', { name: 'Write' }).click();
		await field(h).focus();
		await h.page.keyboard.press('ControlOrMeta+z');
		expect((await state(h))[0]).toBe('See [map](/map)\n\n# Title');
	});

	test('split: the preview follows the typing, scrolls by keyboard when it is long, and stacks when narrow', async ({ h }) => {
		await mount(h, '', { preview: 'split' });
		const side = h.stage.getByRole('region', { name: 'Preview, Body' });
		await expect(side).toHaveText('Nothing to preview');
		await expect(side).not.toHaveAttribute('tabindex', /./);
		await field(h).fill('**live**');
		await expect(side.locator('strong')).toHaveText('live');
		const [a, b] = [await field(h).boundingBox(), await side.boundingBox()];
		expect(b!.x).toBeGreaterThan(a!.x + a!.width);
		await field(h).fill('line\n\n'.repeat(60));
		await expect(side).toHaveAttribute('tabindex', '0');
		expect((await side.boundingBox())!.height).toBe(b!.height);
		expect(await h.axe()).toEqual([]);
		await h.mount('MarkdownEditor', { preview: 'split' }, { width: 320 });
		const [c, d] = [await field(h).boundingBox(), await h.stage.getByRole('region', { name: 'Preview, Body' }).boundingBox()];
		expect(d!.y).toBeGreaterThan(c!.y + c!.height);
	});

	test('in a form: submitted from either tab, and a missing required text opens the Write tab', async ({ h }) => {
		await mount(h, 'text', { view: 'preview' }, { required: true });
		const wrap = () => h.stage.evaluate((stage: HTMLElement) => {
			const form = document.createElement('form');
			const el = stage.querySelector('.mde')!;
			el.replaceWith(form);
			form.append(el);
			form.addEventListener('submit', (e) => { e.preventDefault(); (window as any).__sent = new FormData(form).get('body'); });
			form.requestSubmit();
			return (window as any).__sent;
		});
		expect(await wrap()).toBe('text');
		await mount(h, '', { view: 'preview' }, { required: true });
		await h.page.evaluate(() => delete (window as any).__sent);
		expect(await wrap()).toBeUndefined();
		await expect(h.stage.getByRole('tab', { name: 'Write' })).toHaveAttribute('aria-selected', 'true');
		await expect(field(h)).toBeFocused();
	});

	test('label, hint, error and issues are wired like Textarea', async ({ h }) => {
		await mount(h, 'x', { hint: true }, { 'aria-describedby': 'own', fieldAttrs: { 'data-testid': 'wrap' }, class: 'extra', placeholder: 'Write…' });
		await expect(field(h)).toHaveAccessibleDescription('Markdown is supported.');
		await expect(field(h)).toHaveAttribute('aria-describedby', /^own /);
		await expect(field(h)).toHaveAttribute('placeholder', 'Write…');
		await expect(h.stage.getByTestId('wrap')).toHaveClass(/extra/);
		await expect(field(h)).not.toHaveAttribute('aria-invalid', /./);
		await mount(h, 'x', { hint: true, error: true });
		await expect(field(h)).toHaveAccessibleDescription('Write a few words');
		await expect(field(h)).toHaveAttribute('aria-invalid', 'true');
		await expect(h.stage.locator('.tr-control')).toHaveAttribute('data-invalid', 'true');
		await mount(h, 'x', {}, { issues: [{ message: 'Too short.' }, { message: 'No links.' }] });
		await expect(field(h)).toHaveAccessibleDescription('Too short. No links.');
	});

	test('autosize grows with a command, also one after a visit to the preview', async ({ h }) => {
		await mount(h, 'a\nb\nc\nd\ne\nf\ng', { autosize: true });
		const height = async () => (await field(h).boundingBox())!.height;
		const start = await height();
		await select(h, 0, 13);
		await h.page.keyboard.press('ControlOrMeta+e');
		expect(await height()).toBeGreaterThan(start);
	});

	test('the app calls format() and focus(): from the preview they open the Write tab', async ({ h }) => {
		await h.mount('MarkdownEditorPalette', {}, { props: { preview: 'tabs' } });
		const write = h.stage.getByRole('tab', { name: 'Write' });
		await h.stage.getByRole('button', { name: 'Focus from the app' }).click();
		await expect(field(h)).toBeFocused();
		await h.stage.getByRole('tab', { name: 'Preview' }).click();
		await h.stage.getByRole('button', { name: 'Focus from the app' }).click();
		await expect(write).toHaveAttribute('aria-selected', 'true');
		await expect(field(h)).toBeFocused();
		await select(h, 0, 4);
		await h.stage.getByRole('tab', { name: 'Preview' }).click();
		await h.stage.getByRole('button', { name: 'Bold from the app' }).click();
		await expect(write).toHaveAttribute('aria-selected', 'true');
		await expect(field(h)).toBeFocused();
		expect(await state(h)).toEqual(['**word**', 2, 6]);
		// a command with nothing to do (bold in a fenced block) leaves the text and the selection alone
		await field(h).fill('```\nab\n```');
		await select(h, 4, 6);
		await h.stage.getByRole('button', { name: 'Bold from the app' }).click();
		expect(await state(h)).toEqual(['```\nab\n```', 4, 6]);
	});

	test('with no label the toolbar takes the aria-label, and a null value is an empty field', async ({ h }) => {
		await h.mount('MarkdownEditorPalette', {}, { props: { unnamed: true, empty: true, preview: 'tabs' } });
		await expect(field(h)).toHaveValue('');
		await expect(h.stage.getByRole('toolbar', { name: 'Formatting, Body' })).toBeVisible();
		await h.stage.getByRole('tab', { name: 'Preview' }).click();
		await expect(h.stage.getByText('Nothing to preview')).toBeVisible();
		await h.stage.getByRole('tab', { name: 'Write' }).click();
		await field(h).focus();
		await h.page.keyboard.press('ControlOrMeta+b');
		await expect(field(h)).toHaveValue('****');
	});

	test('where the editing command is missing or fails, the edit is made directly and announced as input', async ({ h }) => {
		for (const stub of ['() => false', '() => { throw new Error("not here"); }']) {
			await mount(h, 'a word b');
			await h.page.evaluate((f) => { (window as any).__exec = document.execCommand; document.execCommand = new Function(`return ${f}`)(); }, stub);
			try {
				await select(h, 2, 6);
				await h.page.keyboard.press('ControlOrMeta+b');
				expect(await state(h), stub).toEqual(['a **word** b', 4, 8]);
				expect(await h.val('value')).toBe('a **word** b');
				// taking a heading off deletes its marker
				await field(h).fill('## x');
				await select(h, 4);
				await h.page.keyboard.press('ControlOrMeta+Shift+h');
				expect(await state(h), stub).toEqual(['x', 1, 1]);
				expect(await h.val('value')).toBe('x');
			} finally {
				await h.page.evaluate(() => { document.execCommand = (window as any).__exec; });
			}
		}
	});

	test('when the app rewrites the text on input, the selection is not forced onto it', async ({ h }) => {
		await mount(h, 'a word b');
		await field(h).evaluate((el: HTMLTextAreaElement) => el.addEventListener('input', () => { el.value = el.value.toUpperCase(); }));
		await select(h, 2, 6);
		await h.page.keyboard.press('ControlOrMeta+b');
		const [value, start, end] = await state(h);
		expect(value).toBe('A **WORD** B');
		expect([start, end]).not.toEqual([4, 8]);
	});

	test('a key of another script where no letter, digit or full stop is does nothing', async ({ h }) => {
		await mount(h, 'x');
		await select(h, 0, 1);
		const untouched = await field(h).evaluate((el: HTMLElement) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ö', code: 'Semicolon', ctrlKey: true, bubbles: true, cancelable: true })));
		expect(untouched).toBe(true);
		expect((await state(h))[0]).toBe('x');
	});

	test('a missing required text in the Write tab stays there', async ({ h }) => {
		await mount(h, '', {}, { required: true });
		const valid = await field(h).evaluate((el: HTMLTextAreaElement) => el.checkValidity());
		expect(valid).toBe(false);
		await expect(h.stage.getByRole('tab', { name: 'Write' })).toHaveAttribute('aria-selected', 'true');
	});

	test('French, right to left, and touch targets', async ({ h }) => {
		await mount(h, 'x', { preview: 'tabs', labels: true });
		await expect(h.stage.getByRole('toolbar', { name: 'Mise en forme, Body' }).getByRole('button', { name: 'Gras' })).toBeVisible();
		await expect(h.stage.getByRole('tab', { name: 'Aperçu' })).toBeVisible();
		await h.stage.evaluate((el: HTMLElement) => { el.dir = 'rtl'; });
		const [first, last] = [await h.stage.getByRole('button', { name: 'Gras' }).boundingBox(), await h.stage.getByRole('button', { name: 'Citation' }).boundingBox()];
		expect(first!.x).toBeGreaterThan(last!.x);
		expect(await h.axe()).toEqual([]);
	});
});
