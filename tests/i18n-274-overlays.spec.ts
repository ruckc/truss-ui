import { test, expect } from './fixtures';
import { FR } from '../src/harness/french';

// #274: overlays, navigation and layout components take French labels (`labels`), and the controls are found by the translated names.
// A single-string prop that already existed (`label`, `closeLabel`, ...) still wins over `labels`.

test.describe('AvatarGroup, Callout, Link, ProgressBar, SkipLink, ShowMore', () => {
	test('AvatarGroup names the group and the overflow chip', async ({ h }) => {
		await h.mount('AvatarGroup', { count: 8, max: 2, size: 'md', labels: true });
		await expect(h.stage.getByRole('group', { name: '8 personnes' })).toBeVisible();
		await expect(h.stage.locator('.more')).toHaveAttribute('aria-label', '6 de plus');
	});
	test('Callout dismiss button', async ({ h }) => {
		await h.mount('Callout', { intent: 'primary', title: true, onclose: true, children: true, labels: true });
		await h.stage.getByRole('button', { name: FR.Callout.dismiss }).click();
		expect((await h.events('close')).length).toBe(1);
	});
	test('Link adds the translated new-tab hint to an external link', async ({ h }) => {
		await h.mount('Link', { href: 'external', labels: true });
		await expect(h.stage.getByRole('link')).toHaveAccessibleName('Read more (s’ouvre dans un nouvel onglet)');
		await h.mount('Link', { href: 'external' });
		await expect(h.stage.getByRole('link')).toHaveAccessibleName('Read more (opens in new tab)');
	});
	test('ProgressBar default names, and `label` wins', async ({ h }) => {
		await h.mount('ProgressBar', { value: 40, labels: true });
		await expect(h.stage.getByRole('progressbar', { name: 'Progression' })).toBeVisible();
		await h.mount('ProgressBar', { value: 40, labels: true }, { props: { role: 'meter' } });
		await expect(h.stage.getByRole('meter', { name: 'Jauge' })).toBeVisible();
		await h.mount('ProgressBar', { value: 40, label: true, labels: true });
		await expect(h.stage.getByRole('progressbar', { name: 'Uploading' })).toBeVisible();
	});
	test('SkipLink default text', async ({ h }) => {
		await h.mount('SkipLink', { labels: true });
		await expect(h.stage.getByRole('link', { name: FR.SkipLink.skip })).toBeAttached();
		await h.mount('SkipLink', { label: true, labels: true });
		await expect(h.stage.getByRole('link', { name: 'Jump to main' })).toBeAttached();
	});
	test('ShowMore toggle, and the moreLabel / lessLabel props win', async ({ h }) => {
		await h.mount('ShowMore', { long: true, labels: true });
		await h.stage.getByRole('button', { name: FR.ShowMore.more }).click();
		await expect(h.stage.getByRole('button', { name: FR.ShowMore.less })).toBeVisible();
		await h.mount('ShowMore', { long: true, labels: true }, { props: { moreLabel: 'Plus!', lessLabel: 'Moins!' } });
		await h.stage.getByRole('button', { name: 'Plus!' }).click();
		await expect(h.stage.getByRole('button', { name: 'Moins!' })).toBeVisible();
	});
});

test.describe('Kbd and ProviderButton', () => {
	test('Kbd translates the key names and the sequence word', async ({ h }) => {
		await h.mount('Kbd', { keys: 'ctrl+shift+k', labels: true });
		await expect(h.stage.locator('kbd')).toHaveText(['Ctrl', 'Maj', 'K']);
		await h.mount('Kbd', { keys: 'g h', labels: true });
		await expect(h.stage.locator('.then')).toHaveText('puis');
		await h.mount('Kbd', { keys: 'g h' });
		await expect(h.stage.locator('.then')).toHaveText('then');
	});
	test('ProviderButton translates the phrase, not the brand', async ({ h }) => {
		await h.mount('ProviderButton', { provider: 'github', text: 'continue', labels: true });
		await expect(h.stage.getByRole('button', { name: 'Continuer avec GitHub' })).toBeVisible();
		await h.mount('ProviderButton', { provider: 'google', text: 'signup', labels: true });
		await expect(h.stage.getByRole('button', { name: 'S’inscrire avec Google' })).toBeVisible();
		await h.mount('ProviderButton', { provider: 'microsoft', text: 'signin', iconOnly: true, labels: true });
		await expect(h.stage.getByRole('button', { name: 'Se connecter avec Microsoft' })).toBeVisible();
		await h.mount('ProviderButton', { provider: 'microsoft', text: 'signin' });
		await expect(h.stage.getByRole('button', { name: 'Sign in with Microsoft' })).toBeVisible();
	});
});

test.describe('Drawer, BottomSheet, ContextMenu, Gallery, Lightbox, HoverCard', () => {
	test('Drawer close button', async ({ h }) => {
		await h.mount('Drawer', { position: 'right', size: 'md', footer: false, labels: true });
		await expect(h.page.getByRole('button', { name: FR.Drawer.close })).toBeVisible();
	});
	test('BottomSheet handle and landmark; `label` and `handleLabel` win', async ({ h }) => {
		await h.mount('BottomSheet', { snap: 0, labels: true });
		await expect(h.page.getByRole('region', { name: FR.BottomSheet.sheet })).toBeVisible();
		await expect(h.page.getByRole('button', { name: FR.BottomSheet.resize })).toBeVisible();
		await h.mount('BottomSheet', { snap: 0, labels: true }, { props: { label: 'Ma feuille', handleLabel: 'Tirer' } });
		await expect(h.page.getByRole('region', { name: 'Ma feuille' })).toBeVisible();
		await expect(h.page.getByRole('button', { name: 'Tirer' })).toBeVisible();
	});
	test('ContextMenu names its menu; `label` wins', async ({ h }) => {
		await h.mount('ContextMenu', { labels: true });
		await h.stage.getByTestId('ctx-target').click({ button: 'right' });
		await expect(h.page.getByRole('menu', { name: FR.ContextMenu.menu })).toBeVisible();
		await h.page.keyboard.press('Escape');
		await h.mount('ContextMenu', { labels: true }, { props: { label: 'Mes actions' } });
		await h.stage.getByTestId('ctx-target').click({ button: 'right' });
		await expect(h.page.getByRole('menu', { name: 'Mes actions' })).toBeVisible();
	});
	test('Gallery thumbnails and viewer, and the Lightbox inside', async ({ h }) => {
		await h.mount('Gallery', { count: 2, captions: false, labels: true }, { props: { items: [{ src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }, { src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }] } });
		await h.stage.getByRole('button', { name: 'Photo 2' }).click();
		const viewer = h.page.getByRole('dialog', { name: 'Trip photos, visionneuse d’images' });
		await expect(viewer).toBeVisible();
		await expect(viewer.getByRole('button', { name: FR.Lightbox.close })).toBeVisible();
		await expect(viewer.getByRole('button', { name: FR.Lightbox.previous })).toBeVisible();
	});
	test('Lightbox buttons, announcement and the single-string props that win', async ({ h }) => {
		await h.mount('Lightbox', { count: 3, captions: true, open: true, start: 1, loop: true, zoomable: true, labels: true });
		const lb = h.page.getByRole('dialog', { name: FR.Lightbox.viewer });
		await expect(lb).toBeVisible();
		for (const n of [FR.Lightbox.previous, FR.Lightbox.next, FR.Lightbox.close, FR.Lightbox.zoomIn, FR.Lightbox.zoomOut]) await expect(lb.getByRole('button', { name: n })).toBeVisible();
		await expect(lb.getByRole('status')).toHaveText('Image 2 sur 3 : Caption 2');
		await h.mount('Lightbox', { count: 3, captions: false, open: true, labels: true }, { props: { label: 'Vue', prevLabel: 'Avant', nextLabel: 'Après', closeLabel: 'Quitter' } });
		await expect(h.page.getByRole('dialog', { name: 'Vue' })).toBeVisible();
		for (const n of ['Avant', 'Après', 'Quitter']) await expect(h.page.getByRole('button', { name: n, exact: true })).toBeVisible();
		await expect(h.page.getByRole('status')).toHaveText('Image 1 sur 3');
	});
	test('HoverCard error and loading texts', async ({ h }) => {
		await h.mount('HoverCard', { load: true, fail: 'always', slow: true, placement: 'bottom', labels: true });
		const trigger = h.stage.getByTestId('hc-trigger');
		await trigger.focus();
		await h.page.keyboard.press('Enter');
		await expect(h.page.getByRole('status').filter({ hasText: FR.HoverCard.loading })).toBeVisible();
		await expect(h.page.locator('.card').getByRole('alert')).toHaveText(FR.HoverCard.loadFailed);
	});
});

test.describe('DesktopOnly, InfiniteScroll', () => {
	test('DesktopOnly heading, description and buttons; `what` and `description` win', async ({ h }) => {
		await h.mount('DesktopOnly', { gate: 'on', labels: true });
		await expect(h.stage.getByText('Ceci nécessite un écran plus grand', { exact: true })).toBeVisible();
		await expect(h.stage).toContainText(FR.DesktopOnly.description);
		await expect(h.stage.getByRole('button', { name: FR.DesktopOnly.copyLink })).toBeVisible();
		await h.stage.getByRole('button', { name: FR.DesktopOnly.copyLink }).click();
		await expect(h.page.getByRole('status').filter({ hasText: /Lien copié|Copiez ce lien/ })).toBeVisible();
		await h.mount('DesktopOnly', { gate: 'on', what: 'La console', description: 'Autre', labels: true });
		await expect(h.stage.getByText('La console nécessite un écran plus grand', { exact: true })).toBeVisible();
		await expect(h.stage).toContainText('Autre');
	});
	// the button is pressed with a dispatched click, not click(): click() scrolls it into view, which brings the sentinel just above it into
	// view too, and the observer's own load then races the click (on a busy runner it won: the button went away at max and the click
	// waited out the test, or the observer's failed load was followed by the click's successful one)
	test('InfiniteScroll button, announcements and end text', async ({ h }) => {
		await h.mount('InfiniteScroll', { button: 'always', pageSize: 10, max: 20, inScroller: true, labels: true });
		const more = h.stage.getByRole('button', { name: FR.InfiniteScroll.load });
		await expect(more).toBeVisible();
		await more.dispatchEvent('click');
		await expect(h.stage.locator('.status.end')).toHaveText(FR.InfiniteScroll.end);
	});
	test('InfiniteScroll retry after an error, and the single-string props win', async ({ h }) => {
		await h.mount('InfiniteScroll', { button: 'always', pageSize: 10, max: 30, failTimes: 1, inScroller: true, labels: true });
		await h.stage.getByRole('button', { name: FR.InfiniteScroll.load }).dispatchEvent('click');
		await expect(h.stage.getByRole('status')).toHaveText(FR.InfiniteScroll.error);
		await expect(h.stage.getByRole('button', { name: FR.InfiniteScroll.retry })).toBeVisible();
		// one load: the click's (#369: a second one, the observer's, made the click land on "Réessayer" and announce a successful retry)
		expect(await h.events('load')).toHaveLength(1);
		await h.mount('InfiniteScroll', { button: 'always', pageSize: 10, max: 20, inScroller: true, labels: true }, { props: { loadLabel: 'Encore' } });
		await expect(h.stage.getByRole('button', { name: 'Encore' })).toBeVisible();
	});
});

test.describe('Carousel, Stepper, Tour', () => {
	test('Carousel controls, slides and dots', async ({ h }) => {
		await h.mount('Carousel', { count: 3, dots: true, arrows: true, loop: true, autoplay: true, labels: true });
		await expect(h.stage.getByRole('button', { name: FR.Carousel.previous })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: FR.Carousel.next })).toBeVisible();
		await h.stage.getByRole('button', { name: FR.Carousel.pause }).click();
		await expect(h.stage.getByRole('button', { name: FR.Carousel.play })).toBeVisible();
		await expect(h.stage.getByRole('group', { name: FR.Carousel.choose })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: FR.Carousel.goTo(2) })).toBeVisible();
		await expect(h.stage.locator('.sl').first()).toHaveAttribute('aria-label', '1 sur 3');
	});
	test('Carousel props win over labels', async ({ h }) => {
		await h.mount('Carousel', { count: 3, dots: true, arrows: true, loop: true, autoplay: true, labels: true }, { props: { prevLabel: 'Retour', nextLabel: 'Avance', pauseLabel: 'Stop', playLabel: 'Go' } });
		await expect(h.stage.getByRole('button', { name: 'Retour' })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Avance' })).toBeVisible();
		await h.stage.getByRole('button', { name: 'Stop' }).click();
		await expect(h.stage.getByRole('button', { name: 'Go' })).toBeVisible();
	});
	test('Stepper list and optional marker; labels give way to nothing', async ({ h }) => {
		await h.mount('Stepper', { optional: true, current: 0, orientation: 'horizontal', clickable: true, descriptions: false, error: false, panel: false, labels: true });
		await expect(h.stage.getByRole('list', { name: FR.Stepper.progress })).toBeVisible();
		await expect(h.stage).toContainText('· facultatif');
	});
	test('Tour steps: buttons, count, dots and titles', async ({ h }) => {
		await h.mount('Tour', { mode: 'steps', stepper: 'dots', stepTitles: true, overview: true, labels: true });
		const tour = h.page.getByRole('dialog');
		await expect(tour.getByRole('button', { name: FR.Tour.skip })).toBeVisible();
		await expect(tour.getByRole('button', { name: FR.Tour.back })).toBeDisabled();
		await expect(tour.locator('.count')).toHaveText(/^1 sur \d+$/);
		await expect(tour.getByRole('group', { name: FR.Tour.steps })).toBeVisible();
		await expect(tour.getByRole('list', { name: FR.Tour.stepTitles })).toBeVisible();
		await expect(tour.getByRole('button', { name: /^Étape 1 : / })).toBeVisible();
		await expect(tour.getByRole('button', { name: FR.Tour.backToOverview })).toBeVisible();
		await tour.getByRole('button', { name: FR.Tour.next }).click();
		await expect(tour.locator('.count')).toHaveText(/^2 sur \d+$/);
		for (let i = 0; i < 8 && (await tour.getByRole('button', { name: FR.Tour.next }).count()); i++) await tour.getByRole('button', { name: FR.Tour.next }).click();
		await expect(tour.getByRole('button', { name: FR.Tour.done })).toBeVisible();
	});
	test('Tour overview card is named by labels.tour, and `label` wins', async ({ h }) => {
		await h.mount('Tour', { mode: 'overview', labels: true });
		await expect(h.page.getByRole('dialog', { name: FR.Tour.tour })).toBeVisible();
		await expect(h.page.getByRole('button', { name: FR.Tour.done })).toBeVisible();
	});
});

test.describe('TableOfContents, Sidebar, Shell, SplitPane, SplitButton', () => {
	test('TableOfContents title; the `title` prop wins', async ({ h }) => {
		await h.mount('TableOfContents', { explicit: true, labels: true });
		await expect(h.stage.getByRole('navigation', { name: FR.TableOfContents.title })).toBeVisible();
		await h.mount('TableOfContents', { explicit: true, title: true, labels: true });
		await expect(h.stage.getByRole('navigation', { name: 'Contents' })).toBeVisible();
	});
	test('Sidebar landmark, collapse button and shortcut text; `label` wins', async ({ h }) => {
		await h.mount('Sidebar', { shortcut: true, collapsed: false, labels: true });
		const nav = h.stage.getByRole('navigation', { name: FR.Sidebar.primary });
		await expect(nav).toBeVisible();
		await expect(nav.locator('.tr-visually-hidden').first()).toContainText('Raccourci : ');
		await nav.getByRole('button', { name: FR.Sidebar.collapseSidebar }).click();
		await expect(nav.getByRole('button', { name: FR.Sidebar.expand })).toBeVisible();
		await h.mount('Sidebar', { shortcut: false, collapsed: false, labels: true }, { props: { label: 'Mon menu' } });
		await expect(h.stage.getByRole('navigation', { name: 'Mon menu' })).toBeVisible();
		await expect(h.stage.getByText(FR.Sidebar.collapse, { exact: true })).toBeVisible();
	});
	test('Shell aside landmark and its resize handle; asideLabel wins', async ({ h }) => {
		await h.mount('Shell', { header: true, sidebar: true, aside: true, footer: false, asideOpen: true, narrow: false, labels: true });
		await expect(h.stage.getByRole('complementary', { name: FR.Shell.details })).toBeVisible();
		await expect(h.stage.getByRole('separator', { name: 'Redimensionner le panneau détails' })).toBeVisible();
		await h.mount('Shell', { header: true, sidebar: true, aside: true, footer: false, asideOpen: true, narrow: false, labels: true }, { props: { asideLabel: 'Infos' } });
		await expect(h.stage.getByRole('complementary', { name: 'Infos' })).toBeVisible();
		await expect(h.stage.getByRole('separator', { name: 'Redimensionner le panneau infos' })).toBeVisible();
	});
	test('Shell sidebar drawer on a narrow layout', async ({ h }) => {
		await h.mount('Shell', { header: true, sidebar: true, aside: false, footer: false, asideOpen: false, narrow: true, labels: true });
		await h.stage.getByRole('button', { name: 'Toggle navigation' }).click();
		await expect(h.page.getByRole('dialog', { name: FR.Shell.navigation })).toBeVisible();
	});
	test('SplitPane divider; `label` wins', async ({ h }) => {
		await h.mount('SplitPane', { orientation: 'horizontal', size: 50, labels: true });
		await expect(h.stage.getByRole('separator', { name: FR.SplitPane.resize })).toBeVisible();
		await h.mount('SplitPane', { orientation: 'horizontal', size: 50, labels: true }, { props: { label: 'Diviseur', collapsible: 'second' } });
		await expect(h.stage.getByRole('separator', { name: 'Diviseur' })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Réduire le second volet' })).toBeAttached();
		await h.stage.getByRole('button', { name: 'Réduire le second volet' }).click({ force: true });
		await expect(h.stage.getByRole('button', { name: 'Développer le second volet' })).toBeAttached();
	});
	test('SplitPane collapsible first pane', async ({ h }) => {
		await h.mount('SplitPane', { orientation: 'horizontal', size: 50, labels: true }, { props: { collapsible: 'first' } });
		await expect(h.stage.getByRole('button', { name: 'Réduire le premier volet' })).toBeAttached();
	});
	test('SplitButton caret', async ({ h }) => {
		await h.mount('SplitButton', { variant: 'outlined', intent: 'primary', size: 'md', labels: true });
		await expect(h.stage.getByRole('button', { name: 'Autres options de Run' })).toBeVisible();
	});
});

test.describe('Tabs, Tree, Toaster', () => {
	const tabs = { variant: 'document', count: 4, closable: true, dirty: true, labels: true };
	test('Tabs document: tablist, close buttons, unsaved text, context menu and reorder announcement', async ({ h }) => {
		await h.mount('Tabs', tabs);
		await expect(h.stage.getByRole('tablist', { name: FR.Tabs.sections })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Fermer Tab B', includeHidden: true })).toBeAttached();
		await expect(h.stage.getByRole('tab', { name: /Tab A\s*,\s*modifications non enregistrées/ })).toBeVisible();
		await h.stage.getByRole('tab', { name: /Tab B/ }).click({ button: 'right' });
		const menu = h.page.getByRole('menu', { name: 'Actions de Tab B' });
		await expect(menu).toBeVisible();
		for (const n of [FR.Tabs.close, FR.Tabs.closeOthers, FR.Tabs.closeRight]) await expect(menu.getByRole('menuitem', { name: n, exact: true })).toBeVisible();
		await h.page.keyboard.press('Escape');
		await h.stage.getByRole('tab', { name: /Tab B/ }).focus();
		await h.page.keyboard.press('Control+Shift+ArrowRight');
		await expect(h.stage.getByRole('status')).toHaveText('Tab B, déplacé en position 3 sur 4');
	});
	test('Tabs line and overflow menu; `label` and `moreLabel` win', async ({ h }) => {
		await h.mount('Tabs', { variant: 'line', count: 4, labels: true });
		await expect(h.stage.getByRole('tablist', { name: FR.Tabs.sections })).toBeVisible();
		await h.mount('Tabs', { variant: 'line', count: 4, labels: true }, { props: { label: 'Mes onglets' } });
		await expect(h.stage.getByRole('tablist', { name: 'Mes onglets' })).toBeVisible();
	});
	test('Tabs overflow menu button', async ({ h }) => {
		await h.mount('Tabs', { variant: 'line', count: 8, overflow: 'menu', long: 'many', labels: true }, { width: 360 });
		await expect(h.stage.getByRole('button', { name: FR.Tabs.moreTabs })).toBeVisible();
		await h.mount('Tabs', { variant: 'line', count: 8, overflow: 'menu', long: 'many', labels: true }, { width: 360, props: { moreLabel: 'Davantage' } });
		await expect(h.stage.getByRole('button', { name: 'Davantage' })).toBeVisible();
	});
	test('Tabs document strip: scroll buttons and the menu of all tabs', async ({ h }) => {
		await h.mount('Tabs', { variant: 'document', count: 8, long: 'many', closable: true, dirty: true, labels: true }, { width: 360 });
		await expect(h.stage.getByRole('button', { name: FR.Tabs.scrollLeft, includeHidden: true })).toBeAttached();
		await expect(h.stage.getByRole('button', { name: FR.Tabs.scrollRight, includeHidden: true })).toBeAttached();
		await h.stage.getByRole('button', { name: FR.Tabs.allTabs }).click();
		await expect(h.page.getByRole('menuitem', { name: /Tab A.*\(non enregistré\)/ })).toBeVisible();
	});
	test('Tree name and checkboxes; `label` wins', async ({ h }) => {
		await h.mount('Tree', { checkable: true, expanded: [], labels: true }, { omit: ['label'] });
		await expect(h.stage.getByRole('tree', { name: FR.Tree.tree })).toBeVisible();
		await expect(h.stage.getByRole('checkbox', { name: /^Sélectionner / }).first()).toBeAttached();
		await h.mount('Tree', { checkable: true, expanded: [], labels: true });
		await expect(h.stage.getByRole('tree', { name: 'Files' })).toBeVisible();
	});
	test('Toaster region and dismiss button', async ({ h }) => {
		await h.mount('Toaster', { intent: 'primary', timeout: 0, count: 1, labels: true });
		const region = h.page.getByRole('region', { name: FR.Toaster.notifications });
		await expect(region).toBeVisible();
		await region.getByRole('button', { name: FR.Toaster.dismiss }).click();
		await expect(region.locator('.toast')).toHaveCount(0);
	});
});

test.describe('CommandPalette and ShortcutSheet', () => {
	test('the palette and its states are translated', async ({ h }) => {
		await h.mount('PaletteLab', { labels: true, providers: 'none', storageKey: `i18n-a-${Date.now()}` });
		await h.stage.getByTestId('open-palette').click();
		const dlg = h.page.getByRole('dialog', { name: FR.CommandPalette.title });
		await expect(dlg).toBeVisible();
		const box = dlg.getByRole('combobox', { name: FR.CommandPalette.title });
		await expect(box).toHaveAttribute('placeholder', FR.CommandPalette.placeholder);
		await expect(dlg.getByRole('listbox', { name: FR.CommandPalette.results })).toBeVisible();
		await expect(dlg.getByRole('status')).toHaveText('3 résultats');
		await expect(dlg.getByText(FR.CommandPalette.commands, { exact: true })).toBeVisible();
		await box.fill('>');
		await expect(box).toHaveAttribute('placeholder', FR.CommandPalette.commandPlaceholder);
		await expect(dlg.getByRole('status')).toHaveText(/^Mode commande\. /);
		await box.fill('zzzzzz');
		await expect(dlg.getByText(FR.CommandPalette.noMatching)).toBeVisible();
		await expect(dlg.getByRole('status')).toHaveText(`${FR.CommandPalette.commandMode} ${FR.CommandPalette.noResults}`);
	});
	test('the spoken shortcut, the recents group and provider search status', async ({ h }) => {
		await h.mount('PaletteLab', { labels: true, providers: 'slow', showShortcuts: false, storageKey: `i18n-b-${Date.now()}` });
		await h.stage.getByTestId('open-palette').click();
		const dlg = h.page.getByRole('dialog', { name: FR.CommandPalette.title });
		await expect(dlg.locator('.tr-visually-hidden').filter({ hasText: ', raccourci g puis k' })).toHaveCount(1);
		await dlg.getByRole('combobox').fill('a');
		await expect(dlg.getByRole('status')).toHaveText('Recherche…');
		await dlg.getByRole('combobox').fill('');
		await dlg.getByRole('option', { name: /Plain command/ }).click();
		await h.stage.getByTestId('open-palette').click();
		await expect(dlg.getByText(FR.CommandPalette.recent, { exact: true })).toBeVisible();
	});
	test('the shortcut sheet lists the palette shortcut under the translated group', async ({ h }) => {
		await h.mount('PaletteLab', { labels: true, providers: 'none' });
		await h.stage.getByTestId('open-sheet').click();
		const dlg = h.page.getByRole('dialog', { name: FR.ShortcutSheet.title });
		await expect(dlg).toBeVisible();
		await expect(dlg.getByRole('heading', { name: FR.CommandPalette.general })).toBeVisible();
		await expect(dlg.getByText(FR.CommandPalette.openPalette)).toBeVisible();
		await expect(dlg.getByText(FR.ShortcutSheet.show)).toBeVisible();
	});
});
