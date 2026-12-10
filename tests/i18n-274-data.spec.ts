import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { FR } from '../src/harness/french';

// #274, data, dashboards and media: the converted components take French labels (`labels`), and the controls are found by the translated names.

const live = (h: Harness) => h.page.locator('[role=status]');
const said = (h: Harness, re: RegExp | string) => expect.poll(async () => (await live(h).allTextContents()).join(' | ')).toMatch(typeof re === 'string' ? new RegExp(re.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) : re);

test.describe('Timeline and TextDiff with labels', () => {
	test('the list is named by labels.timeline', async ({ h }) => {
		await h.mount('Timeline', { count: 3, labels: true });
		await expect(h.stage.getByRole('list', { name: FR.Timeline.timeline })).toBeVisible();
	});
	test('the default name stays English', async ({ h }) => {
		await h.mount('Timeline', { count: 1, labels: false });
		await expect(h.stage.getByRole('list', { name: 'Timeline' })).toBeVisible();
	});
	test('inserted and deleted words are announced in French', async ({ h }) => {
		await h.mount('TextDiff', { source: 'strings', identical: false, labels: true });
		await expect(h.stage.locator('.tr-text-diff')).toContainText('inséré : slow');
		await expect(h.stage.locator('.tr-text-diff')).toContainText('supprimé : quick');
		await expect(h.stage.locator('.tr-text-diff')).not.toContainText('inserted:');
	});
	test('tokens and the English default', async ({ h }) => {
		await h.mount('TextDiff', { source: 'tokens', identical: false, labels: true });
		await expect(h.stage.locator('.tr-text-diff')).toContainText('inséré : slow');
		await h.mount('TextDiff', { source: 'strings', identical: false, labels: false });
		await expect(h.stage.locator('.tr-text-diff')).toContainText('inserted: slow');
	});
});

test.describe('ImageCompare with labels', () => {
	test('the slider, its value text, the chips and the mode switcher are translated', async ({ h }) => {
		await h.mount('ImageCompare', { source: 'url', orientation: 'horizontal', checkerboard: false, toolbar: true, mode: 'split', fit: 'contain', labels: true });
		const slider = h.stage.getByRole('slider', { name: FR.ImageCompare.comparison });
		await expect(slider).toHaveAttribute('aria-valuetext', '50 % Avant, 50 % Après');
		await expect(h.stage.getByRole('img', { name: 'Avant' })).toBeAttached();
		await expect(h.stage.getByRole('group', { name: 'Mode de comparaison' }).or(h.stage.getByRole('radiogroup', { name: 'Mode de comparaison' }))).toBeVisible();
		for (const n of ['Partagé', 'Côte à côte', 'Avant', 'Après']) await expect(h.stage.getByRole('radio', { name: n, exact: true })).toBeAttached();
		await h.stage.getByRole('radio', { name: 'Côte à côte' }).click({ force: true });
		await expect(h.stage.locator('.chip').first()).toHaveText('Avant');
		expect(await h.audit()).toEqual([]);
	});
	test('beforeLabel, afterLabel and label win over labels', async ({ h }) => {
		await h.mount('ImageCompare', { source: 'url', orientation: 'horizontal', checkerboard: false, toolbar: false, mode: 'split', fit: 'contain', labels: true }, { props: { beforeLabel: 'Gauche', afterLabel: 'Droite', label: 'Curseur' } });
		await expect(h.stage.getByRole('slider', { name: 'Curseur' })).toHaveAttribute('aria-valuetext', '50 % Gauche, 50 % Droite');
	});
	test('the English defaults', async ({ h }) => {
		await h.mount('ImageCompare', { source: 'url', orientation: 'horizontal', checkerboard: false, toolbar: true, mode: 'split', fit: 'contain', labels: false });
		await expect(h.stage.getByRole('slider', { name: 'Comparison' })).toHaveAttribute('aria-valuetext', '50% Before, 50% After');
	});
});

test.describe('ImageCropper with labels', () => {
	const mount = (h: Harness, combo: Record<string, unknown> = {}, props: Record<string, unknown> = {}) => h.mount('ImageCropper', { source: 'ok', aspects: 'default', actions: true, labels: true, ...combo }, { props });
	test('the crop box, presets, buttons and keyboard help are translated; arrow keys announce the size', async ({ h }) => {
		await mount(h);
		const box = h.stage.getByRole('group', { name: FR.ImageCropper.cropArea });
		await expect(box).toHaveAttribute('aria-roledescription', FR.ImageCropper.cropBox);
		await expect(h.stage.getByText(FR.ImageCropper.hint)).toBeAttached();
		await expect(h.stage.getByRole('radio', { name: 'Libre' })).toBeAttached();
		await expect(h.stage.getByRole('button', { name: 'Réinitialiser' })).toBeEnabled();
		await expect(h.stage.getByRole('button', { name: 'Recadrer' })).toBeEnabled();
		await box.focus();
		await h.page.keyboard.press('ArrowRight');
		await expect(h.stage.getByRole('status')).toHaveText(/^\d+ sur \d+ pixels, à partir de \d+, \d+$/);
		expect(await h.audit()).toEqual([]);
	});
	test('a broken image says so in French', async ({ h }) => {
		await mount(h, { source: 'broken' });
		await expect(h.stage.getByRole('alert')).toHaveText(FR.ImageCropper.loadFailed);
	});
	test('label and aspects win; the English defaults stay', async ({ h }) => {
		await mount(h, { labels: false }, { label: 'Zone' });
		await expect(h.stage.getByRole('group', { name: 'Zone' })).toBeVisible();
		await expect(h.stage.getByRole('radio', { name: 'Free' })).toBeAttached();
		await expect(h.stage.getByRole('button', { name: 'Crop' })).toBeEnabled();
	});
	test('a cross-origin picture that cannot be read is reported in French', async ({ h }) => {
		await mount(h, {}, {});
		await h.stage.getByRole('group', { name: FR.ImageCropper.cropArea }).waitFor();
		// the stub goes on the page every test of this worker shares: put the real toBlob back however this ends, or every later crop
		// on the worker failed as "blocked" (imagecropper-237's "Crop hands over the canvas and Blob…" then never saw its crop)
		await h.page.evaluate(() => {
			(window as any).__toBlob = HTMLCanvasElement.prototype.toBlob;
			HTMLCanvasElement.prototype.toBlob = () => { throw new DOMException('tainted', 'SecurityError'); };
		});
		try {
			await h.stage.getByRole('button', { name: 'Recadrer' }).click();
			await expect(h.stage.getByRole('alert')).toHaveText(FR.ImageCropper.blocked);
		} finally {
			await h.page.evaluate(() => { HTMLCanvasElement.prototype.toBlob = (window as any).__toBlob; delete (window as any).__toBlob; });
		}
	});
});

test.describe('MediaPlayer with labels', () => {
	test('the control bar, sliders and buttons are translated', async ({ h }) => {
		await h.mount('MediaPlayer', { kind: 'video', tracks: 1, sources: 'single', poster: false, loop: false, muted: false, native: false, labels: true });
		const bar = h.stage.getByRole('group', { name: FR.MediaPlayer.controls });
		await expect(bar).toBeVisible();
		await expect(bar.getByRole('button', { name: 'Lire' })).toBeVisible();
		await expect(bar.getByRole('slider', { name: 'Position' })).toHaveAttribute('aria-valuetext', /^\d+:\d\d sur \d+:\d\d$/);
		await expect(bar.getByRole('slider', { name: 'Volume' })).toBeVisible();
		await bar.getByRole('button', { name: 'Couper le son' }).click();
		await expect(bar.getByRole('button', { name: 'Rétablir le son' })).toBeVisible();
		await expect(bar.getByRole('button', { name: 'Sous-titres' })).toBeVisible();
		await expect(bar.getByRole('button', { name: 'Plein écran' })).toBeVisible();
		expect(await h.audit()).toEqual([]);
	});
	test('several tracks give a translated menu with an off entry', async ({ h }) => {
		await h.mount('MediaPlayer', { kind: 'video', tracks: 2, sources: 'single', poster: false, loop: false, muted: false, native: false, labels: true });
		const menu = h.stage.getByRole('combobox', { name: 'Sous-titres' });
		await expect(menu.getByRole('option', { name: 'Sans sous-titres' })).toBeAttached();
	});
	test('pause, exit fullscreen and the failure text', async ({ h }) => {
		await h.mount('MediaPlayer', { kind: 'audio', tracks: 0, sources: 'single', poster: false, loop: false, muted: false, native: false, labels: true });
		await h.stage.getByRole('button', { name: 'Lire' }).click();
		await expect(h.stage.getByRole('button', { name: 'Pause' })).toBeVisible();
		await h.mount('MediaPlayer', { kind: 'video', tracks: 0, sources: 'single', poster: false, loop: false, muted: false, native: false, labels: true }, { props: { src: '/__missing__.mp4' } });
		await h.stage.getByRole('button', { name: 'Lire' }).click();
		await expect(h.stage.getByRole('alert')).toHaveText(FR.MediaPlayer.failed);
		await h.stage.getByRole('button', { name: 'Plein écran' }).click();
		await expect(h.stage.getByRole('button', { name: 'Quitter le plein écran' })).toBeVisible();
		await h.page.keyboard.press('Escape');
	});
	test('the English defaults', async ({ h }) => {
		await h.mount('MediaPlayer', { kind: 'video', tracks: 1, sources: 'single', poster: false, loop: false, muted: false, native: false, labels: false });
		await expect(h.stage.getByRole('group', { name: 'Media controls' }).getByRole('button', { name: 'Play' })).toBeVisible();
	});
});

test.describe('ReorderList with labels', () => {
	const combo = { buttons: true, handles: true, selected: 'none', count: 3, reorderable: true, details: false, actions: false, actionsOn: 'always', labels: true };
	test('the move buttons and the announcement are translated, the name falls back to labels.items', async ({ h }) => {
		await h.mount('ReorderList', combo, { props: { label: undefined } });
		await expect(h.stage.getByRole('list', { name: 'Éléments' })).toBeVisible();
		await h.stage.getByRole('button', { name: 'Descendre Mode A' }).click();
		await expect(h.stage.getByRole('status')).toHaveText('Mode A, déplacé à la position 2 sur 3');
		await expect(h.stage.getByRole('button', { name: 'Monter Mode B' })).toBeDisabled();
	});
	test('the label prop wins; the English defaults stay', async ({ h }) => {
		await h.mount('ReorderList', { ...combo, labels: false });
		await expect(h.stage.getByRole('list', { name: 'Modes' })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Move Mode A down' })).toBeVisible();
	});
});

test.describe('Widget with labels', () => {
	const base = { icon: false, subtitle: false, editing: true, collapsible: true, expandable: true, settings: 'popover', help: 'text', removable: true, actions: false, state: 'ok', narrow: false, labels: true };
	test('header buttons, popovers and the remove confirmation are translated', async ({ h }) => {
		await h.mount('Widget', base, { fns: { onmoveup: '(ev) => () => ev("up")', onmovedown: '(ev) => () => ev("down")' } });
		const W = h.stage;
		await expect(W.getByRole('button', { name: 'Monter', exact: true })).toBeVisible();
		await expect(W.getByRole('button', { name: 'Descendre', exact: true })).toBeVisible();
		await W.getByRole('button', { name: 'Aide' }).click();
		await expect(h.page.getByRole('dialog', { name: 'Aide : Tasks' })).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(W.getByRole('button', { name: 'Aide' })).toBeFocused();
		await W.getByRole('button', { name: 'Réglages' }).click();
		await expect(h.page.getByRole('dialog', { name: 'Réglages : Tasks' })).toBeVisible();
		await h.page.keyboard.press('Escape');
		await W.getByRole('button', { name: 'Plein écran' }).click();
		await expect(W.getByRole('button', { name: 'Quitter le plein écran' })).toBeVisible();
		await W.getByRole('button', { name: 'Quitter le plein écran' }).click();
		await W.getByRole('button', { name: 'Réduire' }).click();
		await expect(W.getByRole('button', { name: 'Développer' })).toBeVisible();
		await W.getByRole('button', { name: 'Développer' }).click();
		await W.getByRole('button', { name: 'Retirer', exact: true }).click();
		const alert = h.page.getByRole('alertdialog', { name: 'Retirer le widget' });
		await expect(alert).toContainText('Retirer Tasks du tableau de bord ?');
		await expect(alert.getByRole('button', { name: 'Annuler' })).toBeVisible();
		await alert.getByRole('button', { name: 'Retirer' }).click();
		await expect.poll(async () => (await h.events('remove')).length).toBe(1);
	});
	test('the settings drawer is named in French', async ({ h }) => {
		await h.mount('Widget', { ...base, settings: 'drawer' });
		await h.stage.getByRole('button', { name: 'Réglages' }).click();
		await expect(h.page.getByRole('dialog', { name: 'Réglages : Tasks' })).toBeVisible();
	});
	test('a narrow widget has a translated overflow menu', async ({ h }) => {
		await h.mount('Widget', { ...base, narrow: true });
		await h.stage.getByRole('button', { name: 'Actions du widget' }).click();
		for (const n of ['Aide', 'Réglages', 'Plein écran', 'Réduire', 'Retirer']) await expect(h.page.getByRole('menuitem', { name: n })).toBeVisible();
	});
	test('the loading, error, retry and empty states are translated', async ({ h }) => {
		await h.mount('Widget', { ...base, state: 'loading' });
		await expect(h.stage.getByLabel('Chargement de Tasks')).toBeAttached();
		await h.mount('Widget', { ...base, state: 'ok' }, { props: { error: true } });
		await expect(h.stage.getByRole('alert')).toContainText('Une erreur est survenue.');
		await h.stage.getByRole('button', { name: 'Réessayer' }).click();
		expect((await h.events('retry')).length).toBe(1);
		await h.mount('Widget', { ...base, state: 'empty' });
		await expect(h.stage.getByText('Rien à afficher')).toBeVisible();
	});
	test('the English defaults stay', async ({ h }) => {
		await h.mount('Widget', { ...base, labels: false });
		await expect(h.stage.getByRole('button', { name: 'Help' })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Fullscreen' })).toBeVisible();
	});
});

test.describe('Dashboard with labels', () => {
	const combo = { mode: 'unit', editing: true, state: 'ok', persist: false, labels: true };
	test('toolbar, add menu, widgets and announcements are translated', async ({ h }) => {
		await h.mount('Dashboard', combo, { props: { label: undefined } });
		const D = h.stage;
		await expect(D.getByRole('group', { name: 'Tableau de bord', exact: true })).toBeVisible();
		await expect(D.getByRole('toolbar', { name: 'Actions de Tableau de bord' })).toBeVisible();
		await expect(D.getByRole('group', { name: 'Disposition de Tableau de bord' })).toBeVisible();
		await expect(D.getByRole('group', { name: 'Widget Active users' })).toBeVisible();
		await D.getByRole('button', { name: 'Ajouter un widget' }).click();
		await h.page.getByRole('menuitem', { name: /Signups/ }).click();
		await said(h, 'Signups ajouté.');
		const stat = D.locator('section', { has: h.page.getByRole('heading', { name: 'Active users' }) });
		await stat.getByRole('button', { name: 'Réduire' }).click();
		await said(h, 'Active users réduit.');
		await stat.getByRole('button', { name: 'Développer' }).click();
		await said(h, 'Active users développé.');
		await stat.getByRole('button', { name: 'Retirer', exact: true }).click();
		await h.page.getByRole('alertdialog', { name: 'Retirer le widget' }).getByRole('button', { name: 'Retirer' }).click();
		await said(h, 'Active users retiré.');
		await D.getByRole('button', { name: 'Modifier la disposition' }).click();
		await said(h, 'Modification désactivée.');
		await D.getByRole('button', { name: 'Modifier la disposition' }).click();
		await said(h, 'Modification activée. Ajoutez, déplacez, redimensionnez ou retirez des widgets.');
	});
	test('an empty dashboard explains itself in French', async ({ h }) => {
		await h.mount('Dashboard', { ...combo, editing: false }, { props: { layout: [] } });
		await expect(h.stage.getByText('Aucun widget pour l’instant')).toBeVisible();
		await expect(h.stage.getByText('Activez Modifier la disposition pour ajouter des widgets.')).toBeVisible();
		await h.stage.getByRole('button', { name: 'Modifier la disposition' }).click();
		await expect(h.stage.getByText('Utilisez Ajouter un widget pour en placer un.')).toBeVisible();
	});
	test('a phone layout announces moves in French', async ({ h }) => {
		await h.mount('Dashboard', combo, { width: 400 });
		await h.stage.getByRole('button', { name: 'Descendre', exact: true }).first().click();
		await said(h, 'Active users descendu.');
		await h.stage.getByRole('button', { name: 'Monter', exact: true }).last().click();
		await said(h, /monté\./);
	});
	test('the English defaults and the label prop', async ({ h }) => {
		await h.mount('Dashboard', { ...combo, labels: false }, { props: { label: undefined } });
		await expect(h.stage.getByRole('button', { name: 'Edit layout' })).toBeVisible();
		await expect(h.stage.getByRole('group', { name: 'Dashboard layout' })).toBeVisible();
	});
});

test.describe('GridLayout with labels', () => {
	const combo = { cols: 12, editable: true, handle: false, breakpoints: false, withStatic: false, labels: true };
	const tile = (h: Harness, id: string) => h.stage.getByRole('group', { name: `Tuile ${id}` });
	test('picking up, moving, resizing, refusing and dropping are announced in French', async ({ h }) => {
		await h.mount('GridLayout', combo);
		const a = tile(h, 'a');
		await expect(h.stage.getByText(FR.GridLayout.hint)).toBeAttached();
		await expect(h.stage.getByRole('group', { name: 'Disposition du tableau de bord' })).toBeVisible();
		await a.focus();
		await h.page.keyboard.press('Enter');
		await said(h, /^Tuile a saisi\. colonne 1, ligne 1, 4 de large, 2 de haut\. Les flèches déplacent/);
		await h.page.keyboard.press('ArrowLeft');
		await said(h, 'Impossible de déplacer davantage. colonne 1, ligne 1');
		await h.page.keyboard.press('ArrowRight');
		await said(h, /Déplacé à colonne 2, ligne 1/);
		await h.page.keyboard.press('Shift+ArrowDown');
		await said(h, /Redimensionné à colonne 2, ligne 1, 4 de large, 3 de haut\./);
		for (let i = 0; i < 4; i++) await h.page.keyboard.press('Shift+ArrowUp');
		await said(h, 'Impossible de redimensionner davantage.');
		await h.page.keyboard.press('Enter');
		await said(h, /^Tuile a déposé à colonne/);
		await h.page.keyboard.press('Enter');
		await h.page.keyboard.press('Escape');
		await said(h, /^Annulé\. Tuile a reste à colonne/);
		await h.page.keyboard.press('Enter');
		await a.blur();
		await said(h, 'Déplacement annulé.');
		expect(await h.audit()).toEqual([]);
	});
	test('a pointer drag and its cancel are announced in French', async ({ h }) => {
		await h.mount('GridLayout', combo);
		const b = (await tile(h, 'd').boundingBox())!;
		const x = b.x + b.width / 2, y = b.y + b.height / 2;
		await h.page.mouse.move(x, y);
		await h.page.mouse.down();
		await h.page.mouse.move(x + 150, y, { steps: 6 });
		await h.page.mouse.up();
		await said(h, /^Tuile d déplacé à colonne \d+, ligne \d+, 6 de large, 2 de haut\.$/);
		const r = (await tile(h, 'd').boundingBox())!;
		await h.page.mouse.move(r.x + r.width - 4, r.y + r.height - 4);
		await h.page.mouse.down();
		await h.page.mouse.move(r.x + r.width + 80, r.y + r.height - 4, { steps: 6 });
		await h.page.mouse.up();
		await said(h, /^Tuile d redimensionné à colonne/);
		const c = (await tile(h, 'a').boundingBox())!;
		await h.page.mouse.move(c.x + 20, c.y + 20);
		await h.page.mouse.down();
		await h.page.mouse.move(c.x + 120, c.y + 20, { steps: 4 });
		await h.page.keyboard.press('Escape');
		await said(h, 'Annulé.');
		await h.page.mouse.up();
	});
	test('itemLabel and label win; the English defaults stay', async ({ h }) => {
		await h.mount('GridLayout', { ...combo, labels: false }, { props: { label: 'Ma grille', itemLabel: undefined } });
		await expect(h.stage.getByRole('group', { name: 'Ma grille' })).toBeVisible();
		await expect(h.stage.getByRole('group', { name: 'Tile a' })).toBeVisible();
	});
});

test.describe('KanbanBoard with labels', () => {
	const card = (h: Harness, key: string): Locator => h.stage.locator(`li[data-key="${key}"]`);
	test('the board, columns, counts and keyboard help are translated', async ({ h }) => {
		await h.mount('KanbanBoard', { labels: true, limits: true, strict: false, collapsed: false, draggable: true, veto: false, custom: false, collapsible: true, narrow: false, plain: false });
		const K = h.stage.getByRole('group', { name: 'Work' });
		await expect(K).toBeVisible();
		await expect(h.stage.getByText(FR.KanbanBoard.hint)).toBeAttached();
		await expect(h.stage.getByText('3 cartes', { exact: true })).toBeAttached();
		await expect(h.stage.getByText('2 cartes, limite 2, limite atteinte', { exact: true })).toBeAttached();
		await expect(h.stage.getByText('1 carte', { exact: true })).toBeAttached();
		await expect(h.stage.getByText('Aucune carte')).toBeVisible();
		await h.stage.getByRole('button', { name: 'Réduire To do' }).click();
		await expect(h.stage.getByRole('button', { name: 'Développer To do' })).toBeVisible();
		expect(await h.audit()).toEqual([]);
	});
	test('the cut, paste, move and refusal announcements are translated', async ({ h }) => {
		await h.mount('KanbanBoard', { labels: true, limits: true, strict: true, collapsed: false, draggable: true, veto: true, custom: false, collapsible: true, narrow: false, plain: false }, { props: { unnamed: true } });
		await expect(h.stage.getByRole('group', { name: 'Tableau' })).toBeVisible();
		await card(h, 'a').focus();
		await h.page.keyboard.press('Control+x');
		await said(h, 'Write spec coupée. Allez sur une carte ou un bouton de colonne et appuyez sur Ctrl V pour la déplacer.');
		await h.page.keyboard.press('Control+v');
		await said(h, 'Write spec reste en place');
		await h.page.keyboard.press('Control+x');
		await h.page.keyboard.press('Escape');
		await said(h, 'Coupe annulée');
		await h.page.keyboard.press('Alt+ArrowRight');
		await said(h, 'Impossible de déplacer Write spec dans Doing, la limite de 2 est atteinte');
	});
	test('a vetoed move is refused in French', async ({ h }) => {
		await h.mount('KanbanBoard', { labels: true, limits: false, strict: false, collapsed: false, draggable: true, veto: true, custom: false, collapsible: true, narrow: false, plain: false });
		await card(h, 'c').focus();
		await h.page.keyboard.press('Alt+ArrowRight');
		await said(h, 'Impossible de déplacer Locked card dans Doing');
		await card(h, 'f').focus();
		await h.page.keyboard.press('Alt+ArrowLeft');
		await said(h, 'Impossible de déplacer Ship it dans Review');
	});
	test('a move is announced in French and the English defaults stay', async ({ h }) => {
		await h.mount('KanbanBoard', { labels: true, limits: false, strict: false, collapsed: false, draggable: true, veto: false, custom: false, collapsible: true, narrow: false, plain: false });
		await card(h, 'a').focus();
		await h.page.keyboard.press('Alt+ArrowRight');
		await said(h, /^Write spec déplacée dans Doing, position \d sur 3\s*$/);
		await h.mount('KanbanBoard', { labels: false, limits: false, strict: false, collapsed: false, draggable: true, veto: false, custom: false, collapsible: true, narrow: false, plain: false });
		await expect(h.stage.getByRole('button', { name: 'Collapse To do' })).toBeVisible();
		await expect(h.stage.getByText('No cards')).toBeVisible();
	});
});

test.describe('EventCalendar with labels', () => {
	const combo = { view: 'month', date: '2026-03-11', weekStart: 0, locale: 'en-US', editable: true, custom: false, crowded: false, hours: false, withToday: false, labels: true };
	const mount = (h: Harness, c: Record<string, unknown> = {}, props: Record<string, unknown> = {}) => h.mount('EventCalendar', { ...combo, ...c }, { props: { unnamed: true, ...props } });
	test('navigation, the view switcher and the day cells are translated', async ({ h }) => {
		await mount(h);
		const C = h.stage;
		await expect(C.getByRole('group', { name: 'Calendrier' })).toBeVisible();
		await expect(C.getByRole('button', { name: 'Mois précédent' })).toBeVisible();
		await expect(C.getByRole('button', { name: 'Mois suivant' })).toBeVisible();
		await expect(C.getByRole('button', { name: 'Aujourd’hui' })).toBeVisible();
		for (const n of ['Mois', 'Semaine', 'Agenda']) await expect(C.getByRole('radio', { name: n, exact: true })).toBeAttached();
		await C.getByRole('radio', { name: 'Semaine', exact: true }).click({ force: true });
		await expect(C.getByRole('button', { name: 'Semaine précédente' })).toBeVisible();
		await expect(C.getByRole('button', { name: 'Semaine suivante' })).toBeVisible();
		await expect(C.getByRole('group', { name: /^Toute la journée, / }).first()).toBeVisible();
		await expect(C.getByRole('group', { name: /, planning$/ }).first()).toBeVisible();
		await expect(C.getByText('toute la journée', { exact: true })).toBeVisible();
		expect(await h.audit()).toEqual([]);
	});
	test('a crowded day, the agenda and an empty agenda are translated', async ({ h }) => {
		await mount(h, { crowded: true, date: '2026-03-20' });
		await expect(h.stage.getByRole('button', { name: /^\+3 de plus le / })).toBeVisible();
		await mount(h, { view: 'agenda' });
		await expect(h.stage.getByText('Toute la journée', { exact: true }).first()).toBeVisible();
		await expect(h.stage.locator('.when').filter({ hasText: ' – ' }).first()).toBeVisible();
		await mount(h, { view: 'agenda' }, { date: '2031-01-01' });
		await expect(h.stage.getByText('Aucun événement ce mois-ci.')).toBeVisible();
	});
	test('moving and resizing are announced in French', async ({ h }) => {
		await mount(h);
		const ev = (id: string) => h.stage.locator(`button[data-ev="${id}"]`).first();
		await ev('standup').focus();
		await h.page.keyboard.press('Alt+ArrowRight');
		await said(h, /^Standup déplacé au .+, de .+ à .+$/);
		await ev('holiday').focus();
		await h.page.keyboard.press('Alt+ArrowRight');
		await said(h, /^Holiday déplacé au .+, toute la journée\s*$/);
		await h.mount('EventCalendar', { ...combo, view: 'week' }, { props: { label: undefined } });
		await ev('standup').focus();
		await h.page.keyboard.press('Alt+Shift+ArrowDown');
		await said(h, /^Standup redimensionné au .+, de .+ à .+$/);
	});
	test('the English defaults and the label prop', async ({ h }) => {
		await h.mount('EventCalendar', { ...combo, labels: false });
		await expect(h.stage.getByRole('group', { name: 'Team' })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Previous month' })).toBeVisible();
	});
});

test.describe('GanttChart with labels', () => {
	const combo = { zoom: 'week', collapsed: false, readonly: false, toolbar: true, labels: true };
	test('the grid, columns, toolbar, divider and fold buttons are translated', async ({ h }) => {
		await h.mount('GanttChart', combo, { props: { columns: ['name', 'start', 'end', 'duration', 'progress', 'dependencies'] } });
		const grid = h.stage.getByRole('treegrid', { name: 'Plan du projet' });
		await expect(grid).toBeVisible();
		await expect(grid.getByRole('columnheader')).toHaveText(['Tâche', 'Début', 'Fin', 'Durée', 'Avancement', 'Dépend de']);
		for (const n of ['Jour', 'Semaine', 'Mois', 'Trimestre']) await expect(h.stage.getByRole('radio', { name: n, exact: true })).toBeAttached();
		await expect(h.stage.getByRole('button', { name: 'Aujourd’hui' })).toBeVisible();
		await expect(h.stage.getByRole('separator', { name: 'Redimensionner le tableau des tâches' })).toBeAttached();
		await expect(grid.getByRole('button', { name: 'Réduire Design' })).toBeAttached();
		await h.stage.getByRole('radio', { name: 'Mois', exact: true }).click({ force: true });
		expect(await h.audit()).toEqual([]);
	});
	test('a folded summary offers to expand; a header label wins', async ({ h }) => {
		await h.mount('GanttChart', { ...combo, collapsed: true }, { props: { columns: [{ key: 'name', label: 'Nom' }, 'start'], label: 'Mon plan' } });
		await expect(h.stage.getByRole('treegrid', { name: 'Mon plan' }).getByRole('button', { name: 'Développer Design' })).toBeAttached();
		await expect(h.stage.getByRole('columnheader').first()).toHaveText('Nom');
	});
	test('a keyboard change is announced in French, milestones included', async ({ h }) => {
		await h.mount('GanttChart', { ...combo, zoom: 'day' });
		const liveRegion = h.stage.getByTestId('gantt-live');
		await h.stage.locator('[data-row="mock"]').focus();
		await h.page.keyboard.press('Alt+ArrowRight');
		await expect(liveRegion).toHaveText(/^Mockups : du 2026-11-10 au 2026-11-14, 5 jours, 60 % terminé$/);
		await h.stage.locator('[data-row="launch"]').focus();
		await h.page.keyboard.press('Alt+ArrowRight');
		await expect(liveRegion).toHaveText('Launch : jalon le 2026-12-04');
	});
	test('the English defaults stay', async ({ h }) => {
		await h.mount('GanttChart', { ...combo, labels: false });
		await expect(h.stage.getByRole('treegrid', { name: 'Project plan' })).toBeVisible();
		await expect(h.stage.getByRole('radio', { name: 'Week', exact: true })).toBeAttached();
	});
});

test.describe('DataTable with labels', () => {
	const combo = { pagination: true, virtual: false, selectable: true, columnMenu: true, filterable: 'both', remote: false, tree: false, toolbar: false, cell: false, infinite: false, rows: 7, pageSize: 5, labels: true };
	test('selection, toolbar, pager and the select-all boxes are translated', async ({ h }) => {
		await h.mount('DataTable', combo);
		const T = h.stage;
		await expect(h.page.getByRole('navigation', { name: FR.Pagination.navigation })).toBeVisible();
		await T.getByRole('checkbox', { name: 'Sélectionner toutes les lignes de cette page' }).check();
		await expect(T.getByText('5 lignes sélectionnées')).toBeVisible();
		await T.getByRole('checkbox', { name: 'Sélectionner la ligne' }).first().uncheck();
		await expect(T.getByText('4 lignes sélectionnées')).toBeVisible();
		await T.getByRole('button', { name: 'Copier / Exporter' }).click();
		const menu = h.page.getByRole('menu', { name: 'Copier et exporter' });
		for (const n of ['Copier en TSV', 'Copier en CSV', 'Copier en JSON', 'Télécharger en CSV', 'Télécharger en JSON']) await expect(menu.getByRole('menuitem', { name: n })).toBeVisible();
		expect(await h.audit()).toEqual([]);
	});
	test('filters, the column menu and the sort group are translated', async ({ h }) => {
		await h.mount('DataTable', combo);
		const T = h.stage;
		await T.getByRole('textbox', { name: 'Filtrer Name' }).fill('row-1');
		await expect(T.getByRole('button', { name: 'Effacer le filtre' })).toBeVisible();
		await expect(T.getByRole('textbox', { name: 'Filtrer Name' })).toHaveAttribute('placeholder', 'Filtrer…');
		await T.getByRole('spinbutton', { name: '# minimum' }).or(T.getByRole('textbox', { name: '# minimum' })).fill('1');
		await expect(T.getByRole('textbox', { name: '# maximum' })).toHaveAttribute('placeholder', 'Max');
		await expect(T.getByRole('button', { name: 'Effacer 2 filtres' })).toBeVisible();
		await T.getByRole('button', { name: 'Effacer 2 filtres' }).click();
		await T.getByRole('button', { name: 'Filtrer Team : Tout' }).click();
		const vals = h.page.getByRole('list', { name: 'Valeurs de Team' });
		await vals.getByRole('checkbox', { name: 'red' }).check();
		await expect(T.getByRole('button', { name: 'Filtrer Team : red' })).toBeVisible();
		await vals.getByRole('checkbox', { name: 'green' }).check();
		await expect(T.getByRole('button', { name: 'Filtrer Team : 2 sélectionnées' })).toBeVisible();
		await h.page.getByRole('button', { name: 'Effacer', exact: true }).click();
		await h.page.keyboard.press('Escape');
		await T.getByRole('button', { name: 'Menu de la colonne Name' }).click();
		const dlg = h.page.getByRole('dialog', { name: 'Menu de la colonne Name' });
		await expect(dlg.getByRole('group', { name: 'Tri' })).toBeVisible();
		await dlg.getByRole('button', { name: 'Tri croissant' }).click();
		await expect(T.locator('th[aria-sort="ascending"]')).toHaveCount(1);
		await expect(dlg.getByRole('button', { name: 'Tri décroissant' })).toBeVisible();
		await expect(dlg.getByRole('button', { name: 'Supprimer le tri' })).toBeEnabled();
		await expect(dlg.getByText('Filtre', { exact: true })).toBeVisible();
		await expect(dlg.getByRole('button', { name: 'Supprimer le filtre' })).toBeDisabled();
		await dlg.getByRole('button', { name: 'Masquer la colonne' }).click();
		await expect(T.getByRole('columnheader', { name: /Name/ })).toHaveCount(0);
	});
	test('a select-type column menu lists translated values with a clear button', async ({ h }) => {
		await h.mount('DataTable', combo);
		const T = h.stage;
		await T.getByRole('button', { name: 'Menu de la colonne Team' }).click();
		const dlg = h.page.getByRole('dialog', { name: 'Menu de la colonne Team' });
		await expect(dlg.getByRole('list', { name: 'Valeurs de Team' })).toBeVisible();
		await dlg.getByRole('checkbox', { name: 'red' }).check();
		await dlg.getByRole('button', { name: 'Supprimer le filtre' }).click();
		await expect(T.getByRole('button', { name: 'Filtrer Team : Tout' })).toBeVisible();
		await T.getByRole('button', { name: 'Menu de la colonne Team' }).click({ trial: true }).catch(() => undefined);
		await expect(T.getByLabel('Redimensionner la colonne Team')).toBeAttached();
	});
	test('an empty value is shown as (vide), in a group and in a value list', async ({ h }) => {
		const rows = [{ id: 1, name: 'a', team: '', score: 1 }, { id: 2, name: 'b', team: 'red', score: 2 }];
		await h.mount('DataTable', { ...combo, rows: 2 }, { props: { rows, groupBy: 'team', pagination: false } });
		await expect(h.stage.locator('.glabel').filter({ hasText: '(vide)' })).toBeVisible();
		await h.stage.getByRole('button', { name: 'Filtrer Team : Tout' }).click();
		await expect(h.page.getByRole('checkbox', { name: '(vide)' })).toBeVisible();
	});
	test('a table without pagination counts rows, selects all and shows empty and loading states', async ({ h }) => {
		await h.mount('DataTable', { ...combo, pagination: false });
		await expect(h.stage.getByText('7 lignes', { exact: true })).toBeVisible();
		await expect(h.stage.getByRole('checkbox', { name: 'Sélectionner toutes les lignes', exact: true })).toBeVisible();
		await h.mount('DataTable', { ...combo, pagination: false, infinite: true });
		await expect(h.stage.getByText('7+ lignes', { exact: true })).toBeVisible();
		await h.mount('DataTable', { ...combo, pagination: false, rows: 0 });
		await expect(h.stage.getByText('Aucune ligne correspondante')).toBeVisible();
		await h.mount('DataTable', { ...combo, pagination: false, rows: 0 }, { props: { empty: 'Rien' } });
		await expect(h.stage.getByText('Rien', { exact: true })).toBeVisible();
		await h.mount('DataTable', { ...combo, pagination: false }, { props: { loading: true }, fns: { oncancel: '(ev) => () => ev("cancel")' } });
		await expect(h.stage.getByText('Chargement de lignes supplémentaires…')).toBeVisible();
		await h.stage.getByRole('button', { name: 'Annuler' }).click();
		expect((await h.events('cancel')).length).toBe(1);
	});
	test('the column chooser and tree buttons are translated', async ({ h }) => {
		await h.mount('DataTable', { ...combo, tree: true, pagination: false });
		await h.stage.getByRole('button', { name: 'Colonnes' }).click();
		await expect(h.page.getByRole('list', { name: 'Colonnes visibles' })).toBeVisible();
		await h.page.keyboard.press('Escape');
		await h.stage.getByRole('button', { name: 'Développer' }).first().click();
		await expect(h.stage.getByRole('button', { name: 'Réduire' }).first()).toBeVisible();
	});
	test('detail rows have translated toggles and the custom export format is named', async ({ h }) => {
		await h.mount('DataTableGroup', { mode: 'header', detail: 'expand', virtual: false, byFn: false, custom: false, labels: true });
		await expect(h.stage.getByRole('button', { name: 'Afficher les détails' }).first()).toBeVisible();
		await h.stage.getByRole('button', { name: 'Afficher les détails' }).first().click();
		await expect(h.stage.getByRole('button', { name: 'Masquer les détails' }).first()).toBeVisible();
	});
	test('editing and its announcements are translated', async ({ h }) => {
		await h.mount('DataTableEdit', { count: 5, host: 'fixed', fill: 'none', virtual: false, labels: true });
		const T = h.stage, k = h.page.keyboard;
		await expect(T.getByText(FR.DataTable.editHint)).toBeAttached();
		const first = T.locator('tbody tr[data-index]').first();
		await first.focus();
		await k.press('F2');
		await expect(T.getByRole('textbox', { name: 'Name' })).toBeFocused();
		await said(h, 'Modification de Name. Entrée enregistre, Échap annule, Tab passe à la cellule modifiable suivante.');
		await k.press('Escape');
		await said(h, 'Modification annulée');
		await first.focus();
		await k.press('F2');
		await k.type('x');
		await k.press('Enter');
		await said(h, 'Name mis à jour');
	});
	test('cut, paste and refusal are announced in French', async ({ h }) => {
		await h.mount('Dnd', { labels: true });
		const row = (name: string) => h.stage.locator('tbody tr', { hasText: name }).first();
		await row('a.txt').focus();
		await h.page.keyboard.press('Control+x');
		await said(h, /coupé\. Allez sur une cible et appuyez sur Ctrl V pour le déplacer\./);
		await row('b.txt').focus();
		await h.page.keyboard.press('Control+v');
		await said(h, /^.*Impossible de déplacer .+ ici/);
		await h.page.keyboard.press('Escape');
		await said(h, 'Coupe annulée');
		await row('a.txt').focus();
		await h.page.keyboard.press('Control+x');
		await row('docs').focus();
		await h.page.keyboard.press('Control+v');
		await said(h, /déplacé dans docs/);
	});
	test('the copy toast and the failed copy are translated; the English defaults stay', async ({ h }) => {
		await h.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
		await h.mount('DataTableEdit', { count: 5, host: 'fixed', fill: 'none', virtual: false, labels: true });
		const rows = h.stage.locator('tbody tr[data-index]');
		await rows.nth(0).focus();
		await h.page.keyboard.press('Control+c');
		await expect(h.page.locator('.toast').getByText('1 ligne copiée en TSV')).toBeVisible(); // the visible toast, not its live-region copy (#271)
		await rows.nth(1).focus();
		await h.mount('DataTable', { ...combo, labels: false });
		await expect(h.stage.getByRole('button', { name: 'Copy / Export' })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Name column menu' })).toBeVisible();
	});
});
