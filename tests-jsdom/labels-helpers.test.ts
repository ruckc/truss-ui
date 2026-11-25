import { afterEach, expect, it, vi } from 'vitest';
import { configureLabels, resetLabels, toasts, copyText } from '#lib';

// #274: the helpers without a component (`toasts.undoable`, `copyText`) read the app-wide labels (`configureLabels`) and keep English otherwise.

afterEach(() => {
	resetLabels();
	toasts.items.splice(0).forEach((t) => toasts.dismiss(t.id));
	vi.restoreAllMocks();
});

it('toasts.undoable labels its action by Toaster.undo, English by default', () => {
	const a = toasts.undoable({ message: 'Done', run: () => {}, undo: () => {}, timeout: 0 });
	expect(toasts.items.find((t) => t.id === a)?.action?.label).toBe('Undo');
	configureLabels({ Toaster: { undo: 'Annuler' } });
	const b = toasts.undoable({ message: 'Fait', run: () => {}, undo: () => {}, timeout: 0 });
	expect(toasts.items.find((t) => t.id === b)?.action?.label).toBe('Annuler');
});

it('copyText toasts read Clipboard.copied and Clipboard.failed', async () => {
	Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true });
	await copyText('x');
	expect(toasts.items.at(-1)?.message).toBe('Copied to the clipboard');
	configureLabels({ Clipboard: { copied: 'Copié', failed: 'Copie impossible :' } });
	await copyText('x');
	expect(toasts.items.at(-1)?.message).toBe('Copié');
	Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('no'); } }, configurable: true });
	document.execCommand = () => false;
	await copyText('y');
	expect(toasts.items.at(-1)?.message).toBe('Copie impossible : y');
});
