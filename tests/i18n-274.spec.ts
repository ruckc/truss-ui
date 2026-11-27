import { test, expect } from './fixtures';
import { FR } from '../src/harness/french';

// #274: the converted components take French labels (`labels`), and the controls are found by the translated names.

test.describe('Pagination with labels', () => {
	test('landmark, buttons, summary and page-size select use the translated texts', async ({ h }) => {
		await h.mount('Pagination', { total: 250, page: 5, sizes: true, labels: true });
		const nav = h.page.getByRole('navigation', { name: FR.Pagination.navigation });
		await expect(nav.locator('.count')).toHaveText('41–50 sur 250');
		await expect(nav.getByRole('button', { name: 'Page 5', exact: true })).toHaveAttribute('aria-current', 'page');
		await expect(nav.getByRole('button', { name: 'Page précédente' })).toBeVisible();
		await nav.getByRole('button', { name: 'Page suivante' }).click();
		expect(await h.val('page')).toBe(6);
		await expect(nav.getByLabel('Lignes par page')).toBeVisible();
		expect(await h.audit()).toEqual([]);
	});
	test('the label prop wins over labels.navigation', async ({ h }) => {
		await h.mount('Pagination', { total: 25, labels: true }, { props: { label: 'Mes pages' } });
		await expect(h.page.getByRole('navigation', { name: 'Mes pages' })).toBeVisible();
	});
});

test.describe('Dialog with labels', () => {
	test('the close button is named by labels.close', async ({ h }) => {
		await h.mount('Dialog', { size: 'md', footer: false, alert: false, labels: true });
		await h.stage.getByRole('button', { name: FR.Dialog.close }).click();
		await expect.poll(() => h.val('open')).toBe(false);
	});
});

test.describe('ToolCall with labels', () => {
	const base = { name: 'plain', status: 'completed', summary: true, variant: 'row', data: 'full', mode: 'inline', open: true, labels: true };
	test('status, sections and buttons are translated', async ({ h }) => {
		const lots = Array.from({ length: 60 }, (_, i) => `line ${i}`).join('\n');
		await h.mount('ToolCall', base, { props: { input: lots, output: lots } }); // long enough to scroll, so the sections are regions (#284)
		const d = h.stage.locator('.details');
		await expect(d).toContainText('Statut: Terminé');
		await expect(d).toContainText('Résultat: 3 rows');
		await expect(d.getByRole('region', { name: 'Entrée' })).toBeVisible();
		await expect(d.getByRole('region', { name: 'Sortie' })).toBeVisible();
		await d.getByRole('button', { name: 'Copier entrée' }).click();
		await expect(d.getByRole('status')).toHaveText(/Copié|Échec de la copie/);
		expect(await h.audit()).toEqual([]);
	});
	test('a chip is named by the translated status', async ({ h }) => {
		await h.mount('ToolCall', { ...base, variant: 'chip', mode: 'dialog', open: false });
		await expect(h.stage.locator('button.chip')).toHaveAccessibleName('Read file, Terminé, 3 rows');
	});
	test('the folded input and the cut output have translated buttons', async ({ h }) => {
		await h.mount('ToolCall', { ...base, status: 'skipped' }, { props: { inputOpen: false, maxOutputLines: 1 } });
		await expect(h.stage.getByRole('button', { name: 'Afficher l’entrée' })).toBeVisible();
		await h.stage.getByRole('button', { name: 'Afficher l’entrée' }).click();
		await expect(h.stage.getByRole('button', { name: 'Masquer l’entrée' })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: /^Tout afficher \(\d+ lignes? de plus\)$/ }).first()).toBeVisible();
		await h.stage.getByRole('button', { name: /^Tout afficher/ }).first().click();
		await expect(h.stage.getByRole('button', { name: 'Afficher moins' }).first()).toBeVisible();
		await expect(h.stage.locator('.row')).toContainText('Non exécuté');
	});
	test('a partial labels object keeps the English rest', async ({ h }) => {
		await h.mount('ToolCall', { ...base, labels: false }, { props: { labels: { completed: 'Fertig' } } });
		await expect(h.stage.locator('.details')).toContainText('Status: Fertig');
	});
});

test.describe('MergeView with labels', () => {
	const mount = async (h: any, combo: Record<string, unknown> = {}) => {
		await h.mount('MergeView', { theme: 'light', narrow: false, sample: 'conflicts', language: 'none', labels: true, ...combo });
		await expect(h.stage.locator('.mv')).toBeVisible();
	};
	test('the view, toolbar, headings and conflict actions are translated and the announcements follow', async ({ h }) => {
		await mount(h);
		await expect(h.stage.getByRole('group', { name: 'Fusion' })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Conflit suivant' })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Conflit précédent' })).toBeVisible();
		await expect(h.stage.getByRole('region', { name: 'Base, nôtre et leur' })).toBeVisible();
		await expect(h.stage.locator('thead th').first()).toContainText('Base');
		await expect(h.stage.locator('thead th').nth(1)).toContainText('Nôtre');
		await h.stage.locator('.result').evaluate((e) => { e.style.maxHeight = '30px'; }); // it scrolls, so it is a named region (#284)
		await expect(h.stage.getByRole('region', { name: 'Résultat' })).toBeVisible();
		await expect(h.stage.getByTestId('status')).toHaveText(/^0 sur \d+ conflits? résolus?$/);
		await expect(h.stage.locator('tr.hunk').first()).toContainText(/Conflit 1 sur \d+ : non résolu/);
		await h.stage.getByRole('button', { name: 'Accepter le nôtre (conflit 1)' }).click();
		await expect(h.stage.getByTestId('announce')).toContainText('Conflit 1 résolu avec le nôtre.');
		await expect(h.stage.locator('tr.hunk').first()).toContainText('résolu avec le nôtre');
		await h.stage.getByRole('button', { name: 'Modifier (conflit 1)' }).click();
		await expect(h.stage.getByRole('textbox', { name: 'Résolution personnalisée du conflit 1' })).toBeVisible();
		await h.stage.getByRole('button', { name: 'Annuler la modification (conflit 1)' }).click();
		await h.stage.getByRole('button', { name: 'Réinitialiser (conflit 1)' }).click();
		await expect(h.stage.getByTestId('announce')).toContainText('Conflit 1 réinitialisé.');
		expect(await h.audit()).toEqual([]);
	});
	test('a narrow view translates the pane switcher', async ({ h }) => {
		await mount(h, { narrow: true });
		await expect(h.stage.getByRole('radio', { name: 'Résultat' })).toBeVisible();
	});
	test('a modify/delete conflict is translated', async ({ h }) => {
		await h.mount('MergeView', { theme: 'light', narrow: false, sample: 'conflicts', language: 'none', labels: true }, { props: { base: undefined, ours: undefined, theirs: undefined, deleted: 'ours' }, fns: { loadAll: '() => async () => ({ base: "", ours: "", theirs: "" })' } });
		await expect(h.stage.getByRole('group', { name: 'Conflit modification/suppression' })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Conserver le modifié' })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Supprimer le fichier' }).first()).toBeVisible();
	});
});
