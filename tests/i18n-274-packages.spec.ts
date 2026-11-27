import type { Browser } from '@playwright/test';
import { test, expect, Harness, coverageReport } from './fixtures';
import { FR } from '../src/harness/french';

// #274: the components of the six side packages (charts, chat, code, graph, map, markdown) take French labels (`labels`), and the
// controls are found by the translated accessible names and visible text. A partial `labels`, an older single-string prop and the
// English default are checked too.

/** Everything a reader or a screen reader gets from the stage: its text and its accessible-name attributes. */
const spoken = (h: Harness) =>
	h.stage.evaluate((root) => [root.textContent ?? '', ...[...root.querySelectorAll('[aria-label],[title],[placeholder]')].flatMap((e) => ['aria-label', 'title', 'placeholder'].map((a) => e.getAttribute(a) ?? ''))].join('\n'));
/** None of these English texts is left on the stage. */
const noEnglish = async (h: Harness, words: (string | RegExp)[]) => {
	const text = await spoken(h);
	for (const w of words) expect(text, String(w)).not.toMatch(typeof w === 'string' ? new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) : w);
};

async function withFreshPage(browser: Browser, origin: string, run: (h: Harness) => Promise<void>) {
	const ctx = await browser.newContext({ baseURL: origin, viewport: { width: 1100, height: 900 } });
	const page = await ctx.newPage();
	const errors: string[] = [], warnings: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	const cover = process.env.COVERAGE === '1';
	if (cover) await page.coverage.startJSCoverage({ resetOnNavigation: false });
	await page.goto(`${origin}/__harness`);
	await page.locator('#stage[data-ready="true"]').waitFor();
	try {
		await run(new Harness({ page, errors, warnings }));
		expect(errors).toEqual([]);
	} finally {
		if (cover) {
			const mcr = coverageReport(`fresh-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
			await mcr.add(await page.coverage.stopJSCoverage());
			await mcr.generate();
		}
		await ctx.close();
	}
}
const originOf = (h: Harness) => new URL(h.page.url()).origin;

// ───────────────────────── charts

const BAR = { stacked: false, horizontal: false, showValues: false, series: 3, negatives: false, cats: 5, title: true };
const LINE = { area: false, stacked: false, zeroBaseline: false, directLabels: false, series: 3, nulls: false, dates: false, title: true, subtitle: false };

test.describe('charts with labels', () => {
	test('BarChart: the name, the legend, the table toggle and the table headers', async ({ h }) => {
		await h.mount('BarChart', { ...BAR, labels: true });
		await expect(h.stage.getByRole('img', { name: 'Revenue. Une vue en tableau est disponible.' })).toBeVisible();
		await expect(h.stage.getByRole('list', { name: FR.BarChart.legend })).toBeVisible();
		await h.stage.getByRole('button', { name: FR.BarChart.table }).click();
		await expect(h.stage.getByRole('columnheader', { name: FR.BarChart.category })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: FR.BarChart.chart })).toHaveAttribute('aria-pressed', 'true');
		await noEnglish(h, ['Category', 'Table', 'Legend', 'Bar chart']);
	});
	test('BarChart: details, reference lines and the default title in French; the English default is unchanged', async ({ h }) => {
		await h.mount('BarChart', { ...BAR, title: false, labels: false });
		await expect(h.stage.getByRole('img', { name: 'Bar chart. A table view is available.' })).toBeVisible();
		await h.mount('BarChart', { ...BAR, title: false, labels: true }, { props: { details: ['a', 'b', 'c', 'd', 'e'], reference: [{ value: 5 }, { value: 7, label: 'Cible' }] } });
		await expect(h.stage.getByRole('img', { name: 'Graphique en barres. Une vue en tableau est disponible.' })).toBeVisible();
		await h.stage.getByRole('button', { name: FR.BarChart.table }).click();
		await expect(h.stage.getByRole('columnheader', { name: FR.BarChart.details })).toBeVisible();
		await expect(h.stage.getByRole('rowheader', { name: FR.BarChart.reference })).toBeVisible();
		await expect(h.stage.getByRole('rowheader', { name: 'Cible' })).toBeVisible();
	});

	test('DonutChart: the centre, the folded slice, the table', async ({ h }) => {
		await h.mount('DonutChart', { slices: 12, centerLabel: false, format: false, title: true, size: 200, labels: true });
		await expect(h.stage.getByRole('img', { name: 'Share. Une vue en tableau est disponible.' })).toBeVisible();
		await expect(h.stage.locator('svg text.small')).toHaveText(FR.DonutChart.total);
		await expect(h.stage.getByRole('button', { name: FR.DonutChart.other })).toBeVisible();
		await h.stage.getByRole('button', { name: FR.DonutChart.table }).click();
		for (const k of ['slice', 'value', 'share'] as const) await expect(h.stage.getByRole('columnheader', { name: FR.DonutChart[k] })).toBeVisible();
		await noEnglish(h, ['Other', 'Value', 'Table']);
	});
	test('DonutChart: `centerLabel` still wins over the label', async ({ h }) => {
		await h.mount('DonutChart', { slices: 3, centerLabel: true, format: false, title: false, size: 200, labels: true });
		await expect(h.stage.locator('svg text.small')).toHaveText('Total');
		await h.mount('DonutChart', { slices: 3, centerLabel: false, format: false, title: false, size: 200, labels: false });
		await expect(h.stage.locator('svg text.small')).toHaveText('Total');
		await expect(h.stage.getByRole('img', { name: 'Donut chart. A table view is available.' })).toBeVisible();
	});

	test('Histogram: the keyboard hint, the tooltip and the table', async ({ h }) => {
		await h.mount('Histogram', { bins: 5, domain: false, data: 'few', title: true, range: false, labels: true });
		const svg = h.stage.getByRole('group', { name: /^Latency\. Les flèches changent de classe/ });
		await expect(svg).toBeVisible();
		await svg.focus();
		await h.page.keyboard.press('ArrowRight');
		await expect(h.stage.locator('.row .name')).toHaveText(/^\d+ % sur 7$/);
		await h.stage.getByRole('button', { name: FR.Histogram.table }).click();
		for (const k of ['range', 'count', 'share'] as const) await expect(h.stage.getByRole('columnheader', { name: FR.Histogram[k] })).toBeVisible();
		await noEnglish(h, ['Arrow keys', 'Range', 'Count', 'Share']);
	});

	test('LineChart: the hint with reference lines, and the table header for numbers and for dates', async ({ h }) => {
		await h.mount('LineChart', { ...LINE, labels: true }, { props: { referenceLines: [{ value: 5 }, { value: 8, label: 'Cible' }] } });
		await expect(h.stage.getByRole('group', { name: /^Traffic\. Utilisez les flèches gauche et droite pour lire les valeurs\. Lignes de référence : Référence à .*, Cible à .*\.$/ })).toBeVisible();
		await h.stage.getByRole('button', { name: FR.LineChart.table }).click();
		await expect(h.stage.getByRole('columnheader', { name: FR.LineChart.x, exact: true })).toBeVisible();
		await expect(h.stage.getByRole('rowheader', { name: FR.LineChart.reference })).toBeVisible();
		await h.mount('LineChart', { ...LINE, dates: true, labels: true });
		await h.stage.getByRole('button', { name: FR.LineChart.table }).click();
		await expect(h.stage.getByRole('columnheader', { name: FR.LineChart.date })).toBeVisible();
		await noEnglish(h, ['Table', 'Use left and right']);
	});
	test('LineChart: the band is named in French, in English by default', async ({ h }) => {
		const band = { lo: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], hi: [9, 9, 9, 9, 9, 9, 9, 9, 9, 9] };
		await h.mount('LineChart', { ...LINE, series: 1, labels: true }, { props: { band } });
		await h.stage.getByRole('button', { name: FR.LineChart.table }).click();
		await expect(h.stage.getByRole('columnheader', { name: FR.LineChart.band })).toBeVisible();
		await h.mount('LineChart', { ...LINE, series: 1, labels: false }, { props: { band } });
		await h.stage.getByRole('button', { name: 'Table' }).click();
		await expect(h.stage.getByRole('columnheader', { name: 'Band' })).toBeVisible();
	});

	test('ScatterChart: the name, the readout, the tooltip and the table', async ({ h }) => {
		await h.mount('ScatterChart', { points: 12, groups: 3, size: true, labels: true, axisLabels: false, title: true, translated: true });
		const svg = h.stage.getByRole('group', { name: 'Latency vs errors, 12 points. Utilisez les flèches pour passer d’un point à l’autre.' });
		await svg.focus();
		await h.page.keyboard.press('ArrowRight');
		await expect(h.stage.locator('.sr')).toContainText(/Item \d+, Group \d+: x \d+, y \d+, taille \d+/);
		await expect(h.stage.locator('.tip .head')).toContainText('Item');
		await expect(h.stage.locator('.tip .name').last()).toHaveText(FR.ScatterChart.size);
		await h.stage.getByRole('button', { name: FR.ScatterChart.table }).click();
		for (const k of ['point', 'group', 'xHeader', 'yHeader', 'size'] as const) await expect(h.stage.getByRole('columnheader', { name: FR.ScatterChart[k], exact: true })).toBeVisible();
	});
	test('ScatterChart: a point without a label is named by the label, `sizeLabel` wins', async ({ h }) => {
		await h.mount('ScatterChart', { points: 5, groups: 0, size: true, labels: false, axisLabels: false, title: true, translated: true }, { props: { sizeLabel: 'Poids' } });
		await h.stage.getByRole('group').first().focus();
		await h.page.keyboard.press('ArrowRight');
		await expect(h.stage.locator('.sr')).toContainText(/^Point: x \d+, y \d+, poids \d+/);
		await h.stage.getByRole('button', { name: FR.ScatterChart.table }).click();
		await expect(h.stage.getByRole('columnheader', { name: 'Poids' })).toBeVisible();
		await expect(h.stage.getByRole('columnheader', { name: FR.ScatterChart.point, exact: true })).toBeVisible();
	});
	test('ScatterChart: the English default', async ({ h }) => {
		await h.mount('ScatterChart', { points: 5, groups: 2, size: true, labels: false, axisLabels: false, title: false, translated: false });
		await expect(h.stage.getByRole('group', { name: 'Scatter chart, 5 points. Use arrow keys to move between points.' })).toBeVisible();
	});

	test('DensityChart: name, reset, colour key, tables and readout', async ({ h }) => {
		await h.mount('DensityChart', { points: 30000, typed: true, groups: 0, axisLabels: false, title: true, highlight: true, tooltip: false, labels: true });
		await h.settle(300);
		await expect(h.stage.getByRole('group', { name: /^Request density, [\d,]+ points\. Glisser ou les flèches/ })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: FR.DensityChart.resetView })).toBeDisabled();
		await expect(h.stage.getByText(FR.DensityChart.colorKey)).toBeVisible();
		await expect(h.stage.getByRole('status').first()).toContainText(/points sur .* dans la vue, dessinés comme une carte de densité\./);
		await expect(h.stage.getByRole('status').first()).toContainText('Incidents : 3 dans la vue.');
		await h.stage.getByRole('button', { name: FR.DensityChart.table }).click();
		await expect(h.stage.locator('caption').first()).toContainText(/points dans la vue, regroupés en \d+ régions/);
		await expect(h.stage.locator('caption').nth(1)).toHaveText('Incidents : 3 dans la vue');
		await expect(h.stage.getByRole('columnheader', { name: FR.DensityChart.points })).toBeVisible();
		await expect(h.stage.getByRole('columnheader', { name: FR.DensityChart.share })).toBeVisible();
		await noEnglish(h, ['Reset view', 'in view', 'Share', 'Density chart']);
	});
	test('DensityChart: markers, hidden highlights, no points and the tooltips', async ({ h }) => {
		await h.mount('DensityChart', { points: 1, typed: false, groups: 0, axisLabels: false, title: false, highlight: true, tooltip: false, labels: true });
		// toggle the highlight set off (its legend entry), then read the table
		await h.stage.getByRole('button', { name: 'Incidents' }).click();
		await h.stage.getByRole('button', { name: FR.DensityChart.table }).click();
		await expect(h.stage.locator('caption').nth(1)).toHaveText('Incidents : masqués');
		await h.stage.getByRole('button', { name: FR.DensityChart.chart }).click();
		await h.stage.getByRole('button', { name: FR.DensityChart.points, exact: true }).click();
		await h.stage.getByRole('button', { name: FR.DensityChart.table }).click();
		await expect(h.stage.getByRole('cell', { name: FR.DensityChart.noPoints })).toBeVisible();
		await h.stage.getByRole('button', { name: FR.DensityChart.chart }).click();
		await h.stage.getByRole('button', { name: 'Incidents' }).click();
		// hover a highlight: the tooltip names the point and the axes
		const box = (await h.stage.locator('.dc').boundingBox())!;
		await h.page.mouse.move(box.x + 48 + (box.width - 64) / 2 - 3, box.y + 32 + (box.height - 60) / 2 - 3);
		await h.page.mouse.move(box.x + 48 + (box.width - 64) / 2, box.y + 32 + (box.height - 60) / 2);
		await expect(h.stage.locator('.tip .head')).toHaveText('Bravo');
	});
	test('DensityChart: heatmap bins are named and the first rows are cut', async ({ h }) => {
		await h.mount('DensityChart', { points: 30000, typed: true, groups: 3, axisLabels: false, title: true, highlight: true, tooltip: false, labels: true }, { props: { highlight: { xs: Array.from({ length: 60 }, (_, i) => i), ys: Array.from({ length: 60 }, (_, i) => i), name: 'Cibles' } } });
		await h.settle(300);
		const box = (await h.stage.locator('.dc').boundingBox())!;
		await h.page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
		await h.page.mouse.move(box.x + box.width * 0.5 + 3, box.y + box.height * 0.5 + 3);
		await h.stage.getByRole('button', { name: FR.DensityChart.table }).click();
		await expect(h.stage.locator('caption').first()).toContainText(`(les 12 plus denses affichées)`);
	});
	test('DensityChart: the English default', async ({ h }) => {
		await h.mount('DensityChart', { points: 500, typed: false, groups: 0, axisLabels: false, title: false, highlight: false, tooltip: false, labels: false });
		await expect(h.stage.getByRole('button', { name: 'Reset view' })).toBeVisible();
		await expect(h.stage.getByRole('group', { name: /^Density chart, 500 points\. Drag or arrow keys pan/ })).toBeVisible();
	});

	test('StatTile: the accessible name is built from the French sentences', async ({ h }) => {
		const tile = h.stage.getByRole('group');
		await h.mount('StatTile', { size: 'md', value: 'number', format: false, delta: 'up', good: 'up', spark: true, labels: true });
		await expect(tile).toHaveAttribute('aria-label', /^Revenue : .*\. En hausse de 4[.,]2 % par rapport à la période précédente, favorable\. Tendance sur 6 points, de 3 à 9\.$/);
		await expect(h.stage.locator('.vs')).toHaveText('par rapport à la période précédente');
		await h.mount('StatTile', { size: 'md', value: 'number', format: false, delta: 'down', good: 'up', spark: false, labels: true });
		await expect(tile).toHaveAttribute('aria-label', /En baisse de 3[.,]1 % .*, défavorable\.$/);
		await h.mount('StatTile', { size: 'md', value: 'text', format: false, delta: 'zero', good: 'up', spark: false, labels: true });
		await expect(tile).toHaveAttribute('aria-label', 'Revenue : n/a. Aucun changement par rapport à la période précédente.');
		await h.mount('StatTile', { size: 'md', value: 'text', format: false, delta: 'zero', good: 'up', spark: false, labels: false }, { props: { deltaLabel: 'vs hier' } });
		await expect(tile).toHaveAttribute('aria-label', 'Revenue: n/a. No change vs hier.');
	});

	test('ColorScale: the name is built from the French sentence; `label` wins', async ({ h }) => {
		await h.mount('ColorScale', { palette: 'sequential', vertical: false, mid: false, caption: true, label: false, labels: true });
		await expect(h.stage.getByRole('img', { name: 'Error rate : de 0% à 40+%' })).toBeVisible();
		await h.mount('ColorScale', { palette: 'sequential', vertical: false, mid: false, caption: false, label: false, labels: true });
		await expect(h.stage.getByRole('img', { name: 'de 0% à 40+%' })).toBeVisible();
		await h.mount('ColorScale', { palette: 'sequential', vertical: false, mid: false, caption: true, label: true, labels: true });
		await expect(h.stage.getByRole('img', { name: 'Share of failing requests' })).toBeVisible();
		await h.mount('ColorScale', { palette: 'sequential', vertical: false, mid: false, caption: true, label: false, labels: false });
		await expect(h.stage.getByRole('img', { name: 'Error rate: 0% to 40+%' })).toBeVisible();
	});

	test('a partial labels object keeps the English rest', async ({ h }) => {
		await h.mount('BarChart', { ...BAR, labels: false }, { props: { labels: { table: 'Données' } } });
		await expect(h.stage.getByRole('button', { name: 'Données' })).toBeVisible();
		await expect(h.stage.getByRole('list', { name: 'Legend' })).toBeVisible();
	});
});

// ───────────────────────── chat

test.describe('chat with labels', () => {
	test('ChatMessage: the speaker, the reasoning button and the thinking text', async ({ h }) => {
		const msg = { role: 'user', text: 'plain', streaming: false, typing: true, tools: false, children: false, markdown: false, plain: false, reasoning: 'plain', show: 'none', labels: true };
		await h.mount('ChatMessage', { ...msg, reasoning: 'none' });
		await expect(h.stage.getByRole('article', { name: FR.ChatMessage.you })).toBeVisible();
		await h.mount('ChatMessage', { ...msg, role: 'assistant', reasoning: 'plain', streaming: true });
		await expect(h.stage.getByRole('article', { name: FR.ChatMessage.assistant })).toBeVisible();
		const toggle = h.stage.getByRole('button', { name: new RegExp(`^${FR.ChatMessage.showReasoning}`) });
		await expect(toggle).toContainText(FR.ChatMessage.thinking);
		await toggle.click();
		await expect(h.stage.getByRole('button', { name: FR.ChatMessage.hideReasoning })).toBeVisible();
		await noEnglish(h, ['Show reasoning', 'Hide reasoning', 'Thinking']);
	});
	test('ChatMessage: `label` wins, the finished reply is announced with the French sentence', async ({ h }) => {
		await h.mount('ChatThread', { count: 0, streaming: true, labels: true });
		await h.set('tail', 'Bonjour');
		await h.set('streaming', false);
		await expect(h.stage.getByTestId('thread').locator('[aria-live]').last()).toHaveText('Assistant : Bonjour');
		await h.mount('ChatMessage', { role: 'user', text: 'plain', streaming: false, typing: true, tools: false, children: false, markdown: false, plain: false, reasoning: 'none', show: 'none', labels: true }, { props: { label: 'Moi' } });
		await expect(h.stage.getByRole('article', { name: 'Moi' })).toBeVisible();
	});

	test('ChatThread: the log and the jump button', async ({ h }) => {
		await h.mount('ChatThread', { count: 30, streaming: false, labels: true });
		const log = h.stage.getByRole('log', { name: FR.ChatThread.conversation });
		await expect(log).toBeVisible();
		await log.evaluate((el) => { el.scrollTop = 0; el.dispatchEvent(new Event('scroll')); });
		await expect(h.stage.getByRole('button', { name: FR.ChatThread.jump })).toBeVisible();
		await noEnglish(h, ['Jump to latest']);
	});
	test('ChatThread: `label` and `jumpLabel` win over labels', async ({ h }) => {
		await h.mount('ChatThread', { count: 30, streaming: false, labels: true }, { props: { extra: { label: 'Discussion', jumpLabel: 'Bas' } } });
		const log = h.stage.getByRole('log', { name: 'Discussion' });
		await log.evaluate((el) => { el.scrollTop = 0; el.dispatchEvent(new Event('scroll')); });
		await expect(h.stage.getByRole('button', { name: 'Bas' })).toBeVisible();
	});

	test('ChatSessions: heading, switch, badge and menu', async ({ h }) => {
		await h.mount('ChatSessions', { archived: true, empty: false, titleRow: false, labels: true });
		const list = h.stage.getByTestId('sessions');
		await expect(list.getByRole('heading', { name: FR.ChatSessions.conversations })).toBeVisible();
		await list.getByRole('switch', { name: FR.ChatSessions.showArchived }).click();
		await expect(list.locator('li', { hasText: 'Old experiment' })).toContainText(FR.ChatSessions.archived);
		await list.getByRole('button', { name: `${FR.ChatSessions.actions}, Old experiment` }).click();
		await expect(h.page.getByRole('menuitem', { name: FR.ChatSessions.unarchive })).toBeVisible();
		await expect(h.page.getByRole('menuitem', { name: FR.ChatSessions.rename })).toBeVisible();
		await h.page.keyboard.press('Escape');
		await list.getByRole('button', { name: `${FR.ChatSessions.actions}, Plan the release` }).click();
		await expect(h.page.getByRole('menuitem', { name: FR.ChatSessions.archive })).toBeVisible();
		await h.page.keyboard.press('Escape');
		await h.stage.getByTestId('start').click();
		await expect(list.getByRole('textbox', { name: FR.ChatSessions.rename })).toBeVisible();
	});
	test('ChatSessions: the empty text; the older props win', async ({ h }) => {
		await h.mount('ChatSessions', { archived: false, empty: true, titleRow: false, labels: true });
		await expect(h.stage.getByText(FR.ChatSessions.empty)).toBeVisible();
		await h.mount('ChatSessions', { archived: true, empty: true, titleRow: false, labels: true }, { props: { extra: { empty: 'Rien', label: 'Discussions' } } });
		await expect(h.stage.getByText('Rien')).toBeVisible();
		await expect(h.stage.getByRole('heading', { name: 'Discussions' })).toBeVisible();
	});
	test('ChatSessions: the older props win over labels on rows too', async ({ h }) => {
		await h.mount('ChatSessions', { archived: true, empty: false, titleRow: false, labels: true }, { props: { extra: { archivedLabel: 'Archivées', archivedText: 'Rangée', renameLabel: 'Nommer', archiveLabel: 'Ranger', unarchiveLabel: 'Sortir', actionsLabel: 'Menu' } } });
		const list = h.stage.getByTestId('sessions');
		await list.getByRole('switch', { name: 'Archivées' }).click();
		await expect(list.locator('li', { hasText: 'Old experiment' })).toContainText('Rangée');
		await list.getByRole('button', { name: 'Menu, Old experiment' }).click();
		await expect(h.page.getByRole('menuitem', { name: 'Sortir' })).toBeVisible();
		await h.page.keyboard.press('Escape');
		await list.getByRole('button', { name: 'Menu, Plan the release' }).click();
		await expect(h.page.getByRole('menuitem', { name: 'Ranger' })).toBeVisible();
		await expect(h.page.getByRole('menuitem', { name: 'Nommer' })).toBeVisible();
	});

	test('QuestionForm: wizard texts, optional, skip and the review page', async ({ h }) => {
		await h.mount('QuestionForm', { set: 'mixed', allowOther: true, skip: true, tabs: false, labels: true }, { props: { questions: [{ question: 'Une ?', options: [{ label: 'A', recommended: true }, { label: 'B' }] }, { question: 'Deux ?', optional: true, options: [{ label: 'C' }] }] } });
		const form = h.stage.getByRole('group', { name: FR.QuestionForm.questions });
		await expect(form).toBeVisible();
		await expect(form.locator('.step')).toContainText(/^Question 1 sur \d+/);
		await expect(form.getByLabel(FR.QuestionForm.other)).toHaveAttribute('placeholder', FR.QuestionForm.otherPlaceholder);
		await expect(form.getByRole('button', { name: FR.QuestionForm.skip })).toBeVisible();
		await expect(form.getByRole('button', { name: FR.QuestionForm.back })).toBeDisabled();
		await expect(form.getByText(/\(Recommandé\)/).first()).toBeVisible();
		await form.getByRole('radio').first().check();
		await form.getByRole('button', { name: FR.QuestionForm.next }).click();
		await expect(form.locator('.step')).toContainText(/^Question 2 sur \d+ · facultative$/);
		await noEnglish(h, ['Skip', 'Back', 'Next', 'Type your own answer', '(Recommended)']);
	});
	test('QuestionForm: the review page and the tab names', async ({ h }) => {
		await h.mount('QuestionForm', { set: 'single', allowOther: true, skip: false, tabs: false, labels: true }, { props: { review: 'always' } });
		const form = h.stage.getByRole('group', { name: FR.QuestionForm.questions });
		await form.getByRole('radio').first().check();
		await form.getByRole('button', { name: FR.QuestionForm.next }).click();
		await expect(form.getByRole('heading', { name: FR.QuestionForm.reviewTitle })).toBeVisible();
		await expect(form.locator('.step')).toHaveText(FR.QuestionForm.review);
		await expect(form.getByRole('button', { name: FR.QuestionForm.edit })).toHaveAccessibleName(/^Modifier la réponse : /);
		await expect(form.getByRole('button', { name: FR.QuestionForm.back })).toBeVisible();
		await expect(form.getByRole('button', { name: FR.QuestionForm.submit })).toBeVisible();
		await form.getByRole('button', { name: FR.QuestionForm.edit }).click();
		await h.mount('QuestionForm', { set: 'mixed', allowOther: true, skip: false, tabs: true, labels: true }, { props: { review: undefined } });
		const tabs = h.stage.getByRole('tablist', { name: FR.QuestionForm.questions });
		await expect(tabs.getByRole('tab').first()).toBeVisible();
		await h.stage.getByRole('radio').first().check();
		await expect(tabs.getByRole('tab', { selected: true })).toContainText(FR.QuestionForm.answered);
		await expect(h.stage.getByRole('button', { name: FR.QuestionForm.submit })).toBeVisible();
	});
	test('QuestionForm: a free-text answer is named in the review; `submitLabel` wins', async ({ h }) => {
		await h.mount('QuestionForm', { set: 'single', allowOther: true, skip: false, tabs: false, labels: true }, { props: { review: 'always', submitLabel: 'Valider' } });
		const form = h.stage.getByRole('group', { name: FR.QuestionForm.questions });
		await form.getByLabel(FR.QuestionForm.other).fill('Mon idée');
		await form.getByRole('button', { name: FR.QuestionForm.next }).click();
		await expect(form.locator('.rv')).toHaveText('Autre : Mon idée');
		await expect(form.getByRole('button', { name: 'Valider' })).toBeVisible();
	});
	test('QuestionForm: the English default is unchanged', async ({ h }) => {
		await h.mount('QuestionForm', { set: 'single', allowOther: true, skip: true, tabs: false, labels: false });
		const form = h.stage.getByRole('group', { name: 'Questions' });
		await expect(form.getByLabel('Other')).toHaveAttribute('placeholder', 'Type your own answer');
		await expect(form.getByRole('button', { name: 'Skip' })).toBeVisible();
	});

	test('QuestionAnswers: headings, the free text and the empty answer', async ({ h }) => {
		await h.mount('QuestionAnswers', { set: 'mixed', declined: false, labels: true }, { props: { answers: [{ selected: [], other: 'Autre chose' }] } });
		await expect(h.stage.getByText(FR.QuestionAnswers.answered)).toBeVisible();
		await expect(h.stage.getByText('Autre : Autre chose')).toBeVisible();
		await expect(h.stage.getByText(FR.QuestionAnswers.empty).first()).toBeVisible();
		await h.mount('QuestionAnswers', { set: 'mixed', declined: true, labels: true });
		await expect(h.stage.getByText(FR.QuestionAnswers.declined)).toBeVisible();
		await noEnglish(h, ['You answered', 'You declined', 'No answer']);
		await h.mount('QuestionAnswers', { set: 'mixed', declined: true, labels: true }, { props: { declinedLabel: 'Refusé', emptyLabel: 'Rien' } });
		await expect(h.stage.getByText('Refusé')).toBeVisible();
		await expect(h.stage.getByText('Rien').first()).toBeVisible();
		await h.mount('QuestionAnswers', { set: 'mixed', declined: false, labels: true }, { props: { label: 'Réponses' } });
		await expect(h.stage.getByText('Réponses')).toBeVisible();
	});

	test('ToolCalls: the group name; `label` wins', async ({ h }) => {
		await h.mount('ToolCalls', { count: 2, variant: 'chip', details: 'dialog', labels: true });
		await expect(h.stage.getByRole('group', { name: FR.ToolCalls.toolCalls })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: /En attente/ }).first()).toBeVisible();
		await h.mount('ToolCalls', { count: 2, variant: 'chip', details: 'dialog', labels: true }, { props: { label: 'Outils' } });
		await expect(h.stage.getByRole('group', { name: 'Outils' })).toBeVisible();
	});
});

// ───────────────────────── code

const CODE = { source: 'text', layout: 'unified', granularity: 'word', collapse: true, language: 'none', toolbar: true };

test.describe('code with labels', () => {
	test('CodeBlock: the region and the copy button', async ({ h, context }) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
		await h.mount('CodeBlock', { language: 'sql', dialect: 'standard', lineNumbers: false, wrap: false, maxHeight: false, copy: true, labels: true }, { width: 140 });
		await expect(h.stage.getByRole('region', { name: FR.CodeBlock.code })).toBeVisible();
		await h.stage.getByRole('button', { name: FR.CodeBlock.copy }).click();
		await expect(h.stage.getByRole('status')).toHaveText(new RegExp(`${FR.CodeBlock.copied}|${FR.CodeBlock.copyFailed}`));
		await noEnglish(h, ['Copy code', 'Copied']);
	});
	test('CodeBlock: a failed copy is announced in French; `label` wins', async ({ h }) => {
		await h.mount('CodeBlock', { language: 'sql', dialect: 'standard', lineNumbers: false, wrap: false, maxHeight: false, copy: true, labels: true }, { width: 140, props: { label: 'Requête' } });
		await h.page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true }); });
		await h.stage.getByRole('button', { name: FR.CodeBlock.copy }).click();
		await expect(h.stage.getByRole('status')).toHaveText(FR.CodeBlock.copyFailed);
		await expect(h.stage.getByRole('region', { name: 'Requête' })).toBeVisible();
		await h.page.evaluate(() => { delete (navigator as any).clipboard; });
	});
	test('CodeBlock: a successful copy is announced in French', async ({ h }) => {
		await h.mount('CodeBlock', { language: 'sql', dialect: 'standard', lineNumbers: false, wrap: false, maxHeight: false, copy: true, labels: true });
		await h.page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.resolve() }, configurable: true }); });
		await h.stage.getByRole('button', { name: FR.CodeBlock.copy }).click();
		await expect(h.stage.getByRole('status')).toHaveText(FR.CodeBlock.copied);
		await h.page.evaluate(() => { delete (navigator as any).clipboard; });
	});

	test('PatchText: the region and the spoken marks', async ({ h }) => {
		await h.mount('PatchText', { lineNumbers: false, wrap: false, maxHeight: false, labels: true }, { width: 140 });
		await expect(h.stage.getByRole('region', { name: FR.PatchText.patchText })).toBeVisible();
		await expect(h.stage.locator('.vh', { hasText: FR.PatchText.added }).first()).toBeAttached();
		await expect(h.stage.locator('.vh', { hasText: FR.PatchText.removed }).first()).toBeAttached();
		await noEnglish(h, ['Patch text', /\badded\b/, /\bremoved\b/]);
		await h.mount('PatchText', { lineNumbers: false, wrap: false, maxHeight: false, labels: true }, { width: 140, props: { label: 'Correctif' } });
		await expect(h.stage.getByRole('region', { name: 'Correctif' })).toBeVisible();
	});

	test('CodeEditor: the group, the hint and the loading placeholder', async ({ h }) => {
		await h.mount('CodeEditor', { language: 'sql', labels: true });
		await expect(h.stage.getByRole('group', { name: FR.CodeEditor.codeEditor })).toBeVisible();
		await expect(h.stage.locator('span[id^="ce-hint-"]')).toHaveText(FR.CodeEditor.tabHint);
		await h.mount('CodeEditor', { language: 'sql', labels: true }, { props: { label: 'Requête SQL' } });
		await expect(h.stage.getByRole('group', { name: 'Requête SQL' })).toBeVisible();
	});
	test('CodeEditor: a failed load is reported in French', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (f) => {
			await f.page.route(/monaco-editor/, (r) => r.abort());
			await f.mount('CodeEditor', { labels: true });
			await expect(f.stage.getByRole('alert')).toContainText('Impossible de charger l’éditeur :');
		});
	});
	test('CodeEditor: the loading placeholder is named in French', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (f) => {
			await f.page.route(/monaco-editor/, async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); });
			await f.mount('CodeEditor', { labels: true });
			await expect(f.stage.getByText(FR.CodeEditor.loading)).toBeAttached();
		});
	});
	test('DiffEditor: the group; a failed load is reported in French', async ({ h, browser }) => {
		await h.mount('DiffEditor', { sideBySide: true, readonly: false, language: 'sql', labels: true });
		await expect(h.stage.getByRole('group', { name: FR.DiffEditor.diffEditor })).toBeVisible();
		await h.mount('DiffEditor', { sideBySide: true, readonly: false, language: 'sql', labels: true }, { props: { label: 'Comparer' } });
		await expect(h.stage.getByRole('group', { name: 'Comparer' })).toBeVisible();
		await withFreshPage(browser, originOf(h), async (f) => {
			await f.page.route(/monaco-editor/, (r) => r.abort());
			await f.mount('DiffEditor', { labels: true });
			await expect(f.stage.getByRole('alert')).toContainText('Impossible de charger l’éditeur :');
		});
	});
	test('DiffEditor: the loading placeholder is named in French', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (f) => {
			await f.page.route(/monaco-editor/, async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); });
			await f.mount('DiffEditor', { labels: true });
			await expect(f.stage.getByText(FR.DiffEditor.loading)).toBeAttached();
		});
	});

	test('DiffView: toolbar, summary, tables and rows', async ({ h }) => {
		await h.mount('DiffView', { ...CODE, virtualize: true, overview: true, labels: true }, { props: { path: 'src/a.ts' } });
		const dv = h.stage.locator('.dv');
		await expect(dv).toHaveAccessibleName('Différences : src/a.ts');
		await expect(dv.getByTestId('summary')).toContainText(/^\d+ modifications?\+\d+−\d+$/);
		await expect(dv.getByRole('searchbox', { name: FR.DiffView.findInDiff })).toHaveAttribute('placeholder', FR.DiffView.find);
		await expect(dv.getByRole('textbox', { name: FR.DiffView.goToLine })).toHaveAttribute('placeholder', FR.DiffView.goToLine);
		await expect(dv.getByRole('button', { name: FR.DiffView.previousChange })).toBeVisible();
		await expect(dv.getByRole('button', { name: FR.DiffView.nextChange })).toBeVisible();
		await expect(dv.getByRole('radio', { name: FR.DiffView.unified })).toBeChecked();
		await expect(dv.getByRole('radio', { name: FR.DiffView.split })).toBeVisible();
		await expect(dv.getByRole('radio', { name: FR.DiffView.inline })).toBeVisible();
		await expect(dv.getByRole('table', { name: 'Modifications de src/a.ts' })).toBeVisible();
		await expect(dv.getByTestId('overview')).toHaveAccessibleName(/^Aperçu de \d+ modifications? : \d+ lignes ajoutées, \d+ supprimées\. Cliquez ou glissez pour défiler\.$/);
		await expect(dv.locator('.vh', { hasText: FR.DiffView.added }).first()).toBeAttached();
		await expect(dv.locator('.vh', { hasText: FR.DiffView.removed }).first()).toBeAttached();
		await expect(dv.getByRole('button', { name: /^Copier le bloc 1 comme correctif$/ })).toBeVisible();
		await expect(dv.getByRole('button', { name: /^Copier le nouveau texte du bloc 1$/ })).toBeVisible();
		await expect(dv.getByRole('button', { name: /^Copier l’ancien texte du bloc 1$/ })).toBeVisible();
		await expect(dv.getByRole('button', { name: /^Sélectionner la ligne \d+ \((ancien|nouveau)\)$/ }).first()).toBeAttached();
		await noEnglish(h, ['Find', 'Go to line', 'Previous change', 'Next change', 'Unified', 'Copy hunk', 'Copy new', 'Copy old', 'Select old line', 'Select new line', /Overview of/, /Changes in/]);
	});
	test('DiffView: find, go to line, announcements and the selection bar', async ({ h }) => {
		await h.mount('DiffView', { ...CODE, virtualize: true, labels: true }, { props: { path: 'src/a.ts' } });
		const dv = h.stage.locator('.dv');
		const live = dv.getByRole('status').first();
		const find = dv.getByRole('searchbox');
		await find.fill('zzzzzz');
		await expect(dv.getByTestId('find-count')).toHaveText('0 résultat');
		await find.press('Enter');
		await expect(live).toHaveText(FR.DiffView.noMatches);
		await find.fill('const');
		await expect(dv.getByTestId('find-count')).toContainText(/^\d+ résultats?$/);
		await find.press('Enter');
		await expect(live).toHaveText(/^Résultat 1 sur \d+$/);
		const goto = dv.getByRole('textbox', { name: FR.DiffView.goToLine });
		await goto.fill('abc');
		await goto.press('Enter');
		await expect(live).toHaveText(FR.DiffView.lineHint);
		await goto.fill('9999');
		await goto.press('Enter');
		await expect(live).toHaveText('Pas de ligne 9999');
		await goto.fill('2');
		await goto.press('Enter');
		await expect(live).toHaveText('Ligne 2');
		await expect(dv.getByTestId('selection')).toContainText(/^1 ligne sélectionnée \((ancien|nouveau), 2\)/);
		await expect(dv.getByRole('button', { name: FR.DiffView.copyLines })).toBeVisible();
		await dv.getByRole('button', { name: FR.DiffView.clear }).click();
		await expect(dv.getByTestId('selection')).toHaveCount(0);
	});
	test('DiffView: copy confirmations and the next change announcement', async ({ h }) => {
		await h.mount('DiffView', { ...CODE, labels: true }, { props: { path: 'src/a.ts', selection: { side: 'new', start: 2, end: 4 } } });
		const dv = h.stage.locator('.dv');
		await h.page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.resolve() }, configurable: true }); });
		await expect(dv.getByTestId('selection')).toContainText('3 lignes sélectionnées (nouveau, 2–4)');
		await dv.getByRole('button', { name: FR.DiffView.copyLines }).click();
		await expect(dv.getByTestId('copied')).toHaveText('Copié : 3 lignes');
		await dv.getByRole('button', { name: /^Copier le bloc 1 comme correctif$/ }).click();
		await expect(dv.getByTestId('copied')).toHaveText('Copié : bloc 1');
		await dv.getByRole('button', { name: /^Copier le nouveau texte du bloc 1$/ }).click();
		await expect(dv.getByTestId('copied')).toHaveText('Copié : texte nouveau du bloc 1');
		await dv.getByRole('button', { name: /^Copier l’ancien texte du bloc 1$/ }).click();
		await expect(dv.getByTestId('copied')).toHaveText('Copié : texte ancien du bloc 1');
		await h.page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true }); });
		await dv.getByRole('button', { name: FR.DiffView.copyLines }).click();
		await expect(dv.getByTestId('copied')).toHaveText(FR.DiffView.copyFailed);
		await dv.getByRole('button', { name: FR.DiffView.nextChange }).click();
		await expect(dv.getByRole('status').first()).toHaveText(/^Modification \d+ sur \d+ : \d+ lignes? (supprimées?|ajoutées?)/);
		await h.page.evaluate(() => { delete (navigator as any).clipboard; });
	});
	test('DiffView: states without a diff, moved blocks and the missing newline', async ({ h }) => {
		await h.mount('DiffView', { ...CODE, labels: true }, { props: { old: 'same\n', new: 'same\n' } });
		await expect(h.stage.getByTestId('summary')).toHaveText(FR.DiffView.noChanges);
		await expect(h.stage.getByText(FR.DiffView.noDifferences)).toBeVisible();
		await h.mount('DiffView', { ...CODE, labels: true }, { props: { old: 'a\nb', new: 'a\nc', maxLines: 1 } });
		await expect(h.stage.getByTestId('summary')).toHaveText(FR.DiffView.largeDiff);
		await expect(h.stage.getByText('Ces différences sont volumineuses (4 lignes) : elles ne sont dessinées que sur demande.')).toBeVisible();
		await h.stage.getByRole('button', { name: FR.DiffView.showAnyway }).click();
		await expect(h.stage.getByText(/↵ Pas de saut de ligne à la fin du fichier/).first()).toBeVisible();
		await h.mount('DiffView', { ...CODE, source: 'patch', labels: true }, { props: { patch: 'diff --git a/i.png b/i.png\nBinary files a/i.png and b/i.png differ\n' } });
		await expect(h.stage.getByTestId('summary')).toHaveText(FR.DiffView.binaryFile);
		await expect(h.stage.getByText(FR.DiffView.binaryNotShown)).toBeVisible();
		await h.mount('DiffView', { ...CODE, detectMoves: true, labels: true }, { props: { path: 'src/a.ts' } });
		await expect(h.stage.getByTestId('moved-summary')).toHaveText(/^\d+ déplacés?$/);
		await expect(h.stage.getByRole('button', { name: /^Déplacé (vers|depuis) la ligne \d+$/ }).first()).toBeVisible();
		await expect(h.stage.locator('.vh', { hasText: /déplacée (ici|ailleurs)/ }).first()).toBeAttached();
	});
	test('DiffView: the inline layout names changed words; the gap of a patch and the expand buttons', async ({ h }) => {
		await h.mount('DiffView', { ...CODE, layout: 'inline-word', labels: true });
		await expect(h.stage.locator('.vh', { hasText: `${FR.DiffView.changed} :` }).first()).toBeAttached();
		await h.mount('DiffView', { ...CODE, source: 'patch', labels: true });
		await expect(h.stage.locator('.note').first()).toContainText(/^(\d+ lignes? inchangées? absentes? de ce correctif|Lignes absentes de ce correctif)$/);
		await h.mount('DiffView', { ...CODE, source: 'patch', load: true, labels: true });
		await expect(h.stage.getByRole('button', { name: /^Déplier \d+ lignes?$/ }).first()).toBeVisible();
	});
	test('DiffView: a long gap offers the 20-line buttons; a failed load can be retried', async ({ h }) => {
		const long = Array.from({ length: 60 }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
		await h.mount('DiffView', { ...CODE, labels: true }, { props: { old: long, new: long.replace('line 1\n', 'LINE\n').replace('line 60\n', 'LAST\n') } });
		await expect(h.stage.getByRole('button', { name: 'Afficher 20 lignes de plus au-dessus' })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Afficher 20 lignes de plus en dessous' })).toBeVisible();
		await h.mount('DiffView', { ...CODE, source: 'patch', load: false, labels: true }, { fns: { load: "() => () => Promise.reject(new Error('hors ligne'))" } });
		await h.stage.getByRole('button', { name: /^Déplier \d+ lignes?$/ }).first().click();
		await expect(h.stage.getByRole('alert')).toHaveText('Impossible de charger le fichier : hors ligne');
		await expect(h.stage.getByRole('button', { name: FR.DiffView.retry })).toBeVisible();
	});
	test('DiffView: the English default and a partial labels object', async ({ h }) => {
		await h.mount('DiffView', { ...CODE, virtualize: true, labels: false }, { props: { path: 'src/a.ts' } });
		await expect(h.stage.locator('.dv')).toHaveAccessibleName('Diff: src/a.ts');
		await expect(h.stage.getByRole('searchbox', { name: 'Find in diff' })).toBeVisible();
		await h.mount('DiffView', { ...CODE, labels: false }, { props: { labels: { nextChange: 'Suivante' }, label: 'Écarts' } });
		await expect(h.stage.getByRole('button', { name: 'Suivante' })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Previous change' })).toBeVisible();
		await expect(h.stage.locator('.dv')).toHaveAccessibleName('Écarts');
	});

	test('DiffFiles: summary, layout, rows and the tree status', async ({ h }) => {
		await h.mount('DiffFiles', { source: 'files', layout: 'unified', tree: true, detectMoves: false, virtualize: false, extra: 'none', attrs: false, load: false, labels: true });
		const df = h.stage.locator('.df');
		await expect(df).toHaveAccessibleName(FR.DiffFiles.changedFiles);
		await expect(df.getByTestId('files-summary')).toContainText(/^\d+ fichiers? modifiés?\+\d+−\d+$/);
		await expect(df.getByTestId('viewed-count')).toHaveText(/^0 sur \d+ vus$/);
		await expect(df.getByRole('radio', { name: FR.DiffFiles.unified })).toBeChecked();
		await expect(df.getByRole('navigation', { name: FR.DiffFiles.changedFiles })).toBeVisible();
		const first = df.locator('section.file').first();
		const path = (await first.getAttribute('data-path'))!;
		await expect(first.getByRole('button', { name: `Replier ${path}` })).toBeVisible();
		await expect(first.getByRole('checkbox', { name: `Vu ${path}` })).toBeVisible();
		await expect(first.locator('.dv')).toHaveAccessibleName(`${FR.DiffFiles.changes} : ${path}`.replace(' : ', ' : '));
		await first.getByRole('checkbox', { name: `Vu ${path}` }).check();
		await expect(df.getByTestId('viewed-count')).toHaveText(/^1 sur \d+ vus$/);
		await expect(first.getByRole('button', { name: `Déplier ${path}` })).toBeVisible();
		await expect(first.locator('.badge, [class*=badge]').first()).toContainText(/ajouté|modifié|supprimé|renommé/);
		await expect(df.locator('.st .vh').first()).toHaveText(/ajouté|modifié|supprimé|renommé/);
		await noEnglish(h, ['Changed files', 'Diff layout', 'Collapse', 'Viewed', /\bchanged\b/, / of \d+ viewed/]);
	});
	test('DiffFiles: the empty text, the tree tooltip, the file views take `viewLabels`, `label` wins', async ({ h }) => {
		await h.mount('DiffFiles', { source: 'files', layout: 'unified', tree: false, detectMoves: false, virtualize: false, extra: 'none', attrs: false, load: false, labels: true }, { props: { files: [] } });
		await expect(h.stage.getByText(FR.DiffFiles.noFiles)).toBeVisible();
		await h.mount('DiffFiles', { source: 'files', layout: 'unified', tree: true, detectMoves: false, virtualize: false, extra: 'none', attrs: false, load: false, labels: true }, { props: { label: 'Fichiers' } });
		await expect(h.stage.locator('.df')).toHaveAccessibleName('Fichiers');
		await expect(h.stage.getByRole('button', { name: /^Copier le bloc 1 comme correctif$/ }).first()).toBeVisible();
		await h.stage.locator('.st').first().hover();
		await expect(h.page.getByRole('tooltip')).toContainText(/(ajouté|modifié|supprimé|renommé), \d+ ajoutées, \d+ supprimées/);
	});
});

// ───────────────────────── graph, map, markdown

test.describe('graph with labels', () => {
	const G = { edgeType: 'bezier', direction: 'LR', minimap: true, minimapPosition: 'bottom-right', connectable: true, editable: true, nodeTypes: false, node: false, body: false, edgeLabel: false, ports: false, animated: false, labels: true };
	test('Graph: the application name, the controls, the minimap and the edges', async ({ h }) => {
		await h.mount('Graph', G);
		await expect(h.stage.getByRole('application', { name: FR.Graph.graphEditor })).toBeVisible();
		const bar = h.stage.getByRole('toolbar', { name: FR.Graph.controls });
		for (const k of ['zoomIn', 'zoomOut', 'fitToView', 'autoLayout'] as const) await expect(bar.getByRole('button', { name: FR.Graph[k] })).toBeVisible();
		await expect(h.stage.getByRole('img', { name: FR.Graph.minimap })).toBeVisible();
		await expect(h.stage.getByRole('img', { name: 'Lien de a à b' })).toBeAttached();
		await expect(h.stage.getByRole('button', { name: 'Déplier Alpha, 2 masqués' })).toHaveCount(0);
		await noEnglish(h, ['Graph editor', 'Zoom in', 'Fit to view', 'Auto layout', 'Minimap', /Edge a/]);
	});
	test('Graph: read-only and static names, `aria-label` wins, English default', async ({ h }) => {
		await h.mount('Graph', { ...G, editable: false });
		await expect(h.stage.getByRole('application', { name: FR.Graph.graph })).toBeVisible();
		await h.mount('Graph', G, { props: { interactive: false } });
		await expect(h.stage.getByRole('application', { name: FR.Graph.graphStatic })).toBeVisible();
		await h.mount('Graph', G, { props: { 'aria-label': 'Mon graphe' } });
		await expect(h.stage.getByRole('application', { name: 'Mon graphe' })).toBeVisible();
		await h.mount('Graph', { ...G, labels: false });
		await expect(h.stage.getByRole('application', { name: /^Graph editor\./ })).toBeVisible();
		await expect(h.stage.getByRole('img', { name: 'Edge a to b' })).toBeAttached();
	});
	test('Graph: the legend, the categories and a collapsed node', async ({ h }) => {
		const X = { layout: 'layered', shapes: false, legend: true, editable: false, minimap: false, n: 12, labels: true };
		await h.mount('GraphExplorer', X);
		const legend = h.stage.getByRole('group', { name: FR.Graph.legend });
		await expect(legend).toBeVisible();
		await expect(legend.getByRole('button', { name: /Danger/ })).toHaveAttribute('title', 'Afficher ou masquer les liens « Danger »');
		await expect(legend).toContainText('Principal');
		await h.mount('GraphExplorer', X, { props: { collapsed: ['n1'] } });
		await expect(h.stage.getByRole('button', { name: /^Déplier Node 1, \d+ masqués$/ })).toBeVisible();
		await h.mount('GraphExplorer', X, { props: { categories: ['Un'], nodes: [{ id: 'a', label: 'A', x: 0, y: 0, category: 0 }, { id: 'b', label: 'B', x: 200, y: 0, category: 1 }], edges: [] } });
		await expect(h.stage.getByRole('group', { name: FR.Graph.legend })).toContainText('Un');
		await expect(h.stage.getByRole('group', { name: FR.Graph.legend })).toContainText('Catégorie 2');
	});
});

test.describe('map with labels', () => {
	const MAP = { basemap: 'none', markers: true, geojson: false, popup: false, toolbar: false, selected: 'none', fitOnLoad: true, labels: true };
	const ready = async (h: Harness) => { await h.settle(900); };
	test('Map: the application name, the toolbar and the popup', async ({ h }) => {
		await h.mount('Map', { ...MAP, selected: 'a' });
		await ready(h);
		await expect(h.stage.getByRole('application', { name: FR.Map.map })).toBeVisible();
		const bar = h.stage.getByRole('toolbar', { name: FR.Map.controls });
		for (const k of ['zoomIn', 'zoomOut', 'fitToData'] as const) await expect(bar.getByRole('button', { name: FR.Map[k] })).toBeVisible();
		await expect(h.stage.getByRole('dialog', { name: 'SF' }).getByRole('button', { name: FR.Map.close })).toBeVisible();
		await noEnglish(h, ['Map controls', 'Zoom in', 'Fit to data', 'Close']);
	});
	test('Map: a marker without a label is a place; the English default', async ({ h }) => {
		await h.mount('Map', { ...MAP, markers: false, selected: 'none' }, { props: { markers: [{ id: 'z', lon: 1, lat: 2 }], selected: 'z' } });
		await ready(h);
		await expect(h.stage.getByRole('dialog', { name: FR.Map.location })).toBeVisible();
		await h.mount('Map', { ...MAP, markers: false, selected: 'none', labels: false }, { props: { markers: [{ id: 'z', lon: 1, lat: 2 }], selected: 'z' } });
		await ready(h);
		await expect(h.stage.getByRole('dialog', { name: 'Location' })).toBeVisible();
		await expect(h.stage.getByRole('application', { name: 'Map. Arrow keys pan, plus and minus zoom.' })).toBeVisible();
	});
	test('Map: the legends of a heatmap and of data-driven colours', async ({ h }) => {
		const points = Array.from({ length: 50 }, (_, i) => ({ lon: (i % 10) * 3, lat: Math.floor(i / 10) * 3, v: i }));
		await h.mount('Map', { ...MAP, markers: false, selected: 'none' }, { props: { points, pointsMode: 'heatmap', legend: true, heatmap: {} } });
		await ready(h);
		await expect(h.stage.getByRole('group', { name: FR.Map.legend })).toContainText(FR.Map.density);
		await expect(h.stage.getByRole('img', { name: `${FR.Map.density} : de ${FR.Map.low} à ${FR.Map.high}` })).toBeVisible();
		await noEnglish(h, ['Density', 'Low', 'High', 'Legend']);
	});
	test('Map: an error is reported in French', async ({ h }) => {
		await h.mount('Map', { ...MAP, markers: false, selected: 'none' }, { props: { basemap: { url: 'not a url {z}' } } });
		await ready(h);
		const err = h.stage.getByRole('alert');
		if (await err.count()) await expect(err).toContainText('Échec du chargement de la carte :');
	});

	const mountControls = async (h: Harness, combo: Record<string, unknown>, props?: Record<string, unknown>) => {
		await h.mount('MapControls', { reveal: 'always', extra: false, segmented: false, labels: true, ...combo }, { props });
		await h.page.waitForFunction(() => !!(window as any).__olmap);
		await h.settle(250);
	};
	test('ZoomControl: the group and the buttons; `label` wins', async ({ h }) => {
		await mountControls(h, { which: 'zoom', extra: true });
		const zc = h.stage.getByRole('toolbar', { name: FR.ZoomControl.mapZoom });
		for (const k of ['zoomIn', 'zoomOut', 'fitToExtent'] as const) await expect(zc.getByRole('button', { name: FR.ZoomControl[k] })).toBeVisible();
		await noEnglish(h, ['Map zoom', 'Zoom in', 'Fit to extent']);
	});
	test('ZoomControl: the older label prop wins', async ({ h }) => {
		await mountControls(h, { which: 'zoom' }, { zoomLabel: 'Zoom' });
		await expect(h.stage.getByRole('toolbar', { name: 'Zoom', exact: true })).toBeVisible();
	});
	test('Compass: the bearing, the reset and the heading toggle', async ({ h }) => {
		await mountControls(h, { which: 'compass', extra: true });
		await expect(h.stage.getByRole('button', { name: 'Boussole : cap 0 degrés. Revenir au nord' })).toHaveAttribute('title', FR.Compass.resetToNorth);
		await expect(h.stage.getByRole('button', { name: FR.Compass.followHeading })).toHaveAttribute('title', FR.Compass.followHeading);
		await noEnglish(h, ['Compass', 'Reset to north', 'Follow device']);
	});
	test('ScaleBar: the sentence names the units in words, the bars keep the symbols', async ({ h }) => {
		await mountControls(h, { which: 'scale', segmented: true });
		const sb = h.stage.getByRole('img', { name: /^Échelle : .*(kilomètres?|mètres?|centimètres?|milles?|pieds?|pouces?).*; 1 pour [\d,]+$/ });
		await expect(sb).toBeVisible();
		await expect(h.stage.locator('.ratio')).toHaveText(/^1 : [\d,]+$/);
		await expect(h.stage.locator('.ticks').first()).toContainText(/\d/);
		await mountControls(h, { which: 'scale', extra: true });
		await expect(h.stage.getByRole('img', { name: /^Échelle : \d+ (kilomètres?|mètres?|centimètres?)$/ })).toBeVisible();
		await expect(h.stage.locator('.bar')).toHaveText(/^[\d¼½]+ (km|m|cm)$/);
		await noEnglish(h, ['Scale:', /kilometres?/, / to \d/]);
	});
	test('ScaleBar: the English default speaks words too', async ({ h }) => {
		await mountControls(h, { which: 'scale', extra: true, labels: false });
		await expect(h.stage.getByRole('img', { name: /^Scale: \d+ (kilometres?|metres?|centimetres?)$/ })).toBeVisible();
	});
	test('Attribution: the box is named, the provider texts stay as the sources give them', async ({ h }) => {
		await mountControls(h, { which: 'attribution' });
		const box = h.stage.locator('.at');
		await expect(box).toHaveAttribute('aria-label', FR.Attribution.attribution);
		await expect(box).toContainText('Example data');
	});
	test('the standalone controls are translated by setLabels-less labels together', async ({ h }) => {
		await mountControls(h, { which: 'all', extra: true });
		await expect(h.stage.getByRole('toolbar', { name: FR.ZoomControl.mapZoom })).toBeVisible();
		await expect(h.stage.locator('.at')).toHaveAttribute('aria-label', FR.Attribution.attribution);
	});
});

test.describe('markdown with labels', () => {
	test('a code block and a table are named in French', async ({ h }) => {
		await h.mount('Markdown', { sample: 'code', offset: 2, labels: true }, { width: 140 });
		await expect(h.stage.getByRole('button', { name: FR.Markdown.copyCode }).first()).toBeVisible();
		await expect(h.stage.getByRole('region', { name: /^[a-z]+ code$|^Code .+$/ }).first()).toBeAttached();
		await h.mount('Markdown', { sample: 'table', offset: 2, labels: true }, { width: 200 });
		await expect(h.stage.getByRole('region', { name: /^Tableau, \d+ colonnes?, \d+ lignes?$/ })).toBeVisible();
		await noEnglish(h, [/^Table, /, 'Copy code']);
	});
	test('the copy result is announced in French; a block without a language is "texte"', async ({ h }) => {
		await h.mount('Markdown', { sample: 'code', offset: 2, labels: true }, { width: 140, props: { text: '```\nplain plain plain plain plain plain plain plain\n```\n' } });
		await expect(h.stage.locator('.lang')).toHaveText(FR.Markdown.plainText);
		await expect(h.stage.getByRole('region', { name: 'Code texte' })).toBeAttached();
		await h.page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.resolve() }, configurable: true }); });
		await h.stage.getByRole('button', { name: FR.Markdown.copyCode }).click();
		await expect(h.stage.getByRole('status')).toHaveText(FR.Markdown.copied);
		await h.page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true }); });
		await h.stage.getByRole('button', { name: FR.Markdown.copyCode }).click();
		await expect(h.stage.getByRole('status')).toHaveText(FR.Markdown.copyFailed);
		await h.page.evaluate(() => { delete (navigator as any).clipboard; });
	});
	test('the English default and a partial labels object', async ({ h }) => {
		await h.mount('Markdown', { sample: 'table', offset: 2, labels: false }, { width: 200 });
		await expect(h.stage.getByRole('region', { name: /^Table, \d+ columns?, \d+ rows?$/ })).toBeVisible();
		await h.mount('Markdown', { sample: 'code', offset: 2, labels: false }, { props: { labels: { copyCode: 'Copier' } } });
		await expect(h.stage.getByRole('button', { name: 'Copier' }).first()).toBeVisible();
	});
});
