import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';
import { FR } from '../src/harness/french';

// ───────────────────────────── DataTable
if (wanted('DataTable'))
	test.describe('DataTable', () => {
		for (const [i, c] of sample('DataTable').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('DataTable', { ...c, labels: false }); // the English texts are asserted here; the French run is tests/i18n-274-data.spec.ts
				const T = h.stage;
				const rows = T.locator('tbody tr[data-index]');
				const total = c.rows as number;
				const wrap = T.locator('.tr-table-wrap');

				// ── how many rows are in the DOM
				if (total === 0) {
					await expect(rows).toHaveCount(0);
					await expect(T.getByText('No matching rows')).toBeVisible();
				} else if (c.pagination) await expect(rows).toHaveCount(Math.min(c.pageSize as number, total));
				else if (c.virtual && total > 20) { const n = await rows.count(); expect(n).toBeLessThan(total); expect(n).toBeGreaterThan(6); }
				else await expect(rows).toHaveCount(total);

				// ── structure
				await expect(T.locator('table')).toHaveAttribute('role', c.tree ? 'treegrid' : 'grid');
				await expect(T.getByTestId('toolbar')).toHaveCount(c.toolbar ? 1 : 0);
				await expect(T.locator('nav[aria-label="Pagination"]')).toHaveCount(c.pagination ? 1 : 0);
				// `filterable`: false | 'row' (filter row) | 'menu' (column-heading menu only) | 'both'
				const rowUI = c.filterable === 'row' || c.filterable === 'both';
				const menuUI = c.filterable === 'menu' || c.filterable === 'both';
				await expect(T.locator('tr.filters')).toHaveCount(rowUI ? 1 : 0);
				await expect(T.locator('button.hf')).toHaveCount(menuUI ? 3 : 0); // a funnel on each filterable column heading
				await expect(T.getByRole('button', { name: 'Columns' })).toHaveCount(c.columnMenu ? 1 : 0);
				await expect(T.getByRole('textbox', { name: 'Search rows' })).toHaveCount(c.searchable ? 1 : 0);
				await expect(T.locator('thead th.chk')).toHaveCount(c.selectable ? (rowUI ? 2 : 1) : 0); // header cell (+ filter-row cell)
				if (c.virtual) await expect(T.locator('table')).toHaveAttribute('aria-rowcount', String(total + 1));
				if (c.cell && total > 0) await expect(T.getByTestId('cell-team').first()).toBeVisible();
				if (total === 0) return;

				// ── sorting (client sorts the rows we have; remote leaves order to the data source)
				const names = () => T.locator('tbody tr[data-index] td:nth-child(' + (c.selectable ? 3 : 2) + ')').allInnerTexts();
				const nameHead = T.getByRole('columnheader', { name: /Name/ });
				await nameHead.locator('button.head').click();
				await expect(nameHead).toHaveAttribute('aria-sort', 'ascending');
				await nameHead.locator('button.head').click();
				await expect(nameHead).toHaveAttribute('aria-sort', 'descending');
				if (!c.remote && !c.tree) {
					const desc = await names();
					expect([...desc].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))).toEqual(desc);
				}
				await nameHead.locator('button.head').click();
				await expect(nameHead).toHaveAttribute('aria-sort', 'none');

				// ── selection column
				if (c.selectable) {
					const first = rows.first();
					await first.locator('input[type="checkbox"]').click();
					expect((await h.val('checked')).length).toBe(1);
					await expect(T.locator('.sel')).toContainText('1 selected');
					const all = T.getByRole('checkbox', { name: c.pagination ? 'Select all rows on this page' : 'Select all rows' });
					await T.locator('thead th.chk').first().locator('input[type="checkbox"]').click();
					const expected = c.pagination ? Math.min(c.pageSize as number, total) : total;
					expect((await h.val('checked')).length).toBe(expected);
					await expect(all).toHaveJSProperty('checked', true);
					await T.locator('thead th.chk').first().locator('input[type="checkbox"]').click();
					expect((await h.val('checked')).length).toBe(0);
				}

				// ── row activation + keyboard
				await rows.first().click({ position: { x: 120, y: 10 } }); // past the checkbox column, which swallows clicks
				expect(await h.val('selected')).toBeTruthy();
				await expect(rows.first()).toHaveAttribute('aria-selected', 'true');
				await rows.first().focus();
				await rows.first().press('ArrowDown');
				expect(await h.page.evaluate(() => (document.activeElement as HTMLElement).dataset.index)).toBe('1');
				await h.page.keyboard.press('ArrowUp');
				expect(await h.page.evaluate(() => (document.activeElement as HTMLElement).dataset.index)).toBe('0');
				await h.page.keyboard.press('End');
				const lastIdx = await h.page.evaluate(() => (document.activeElement as HTMLElement).dataset.index);
				expect(Number(lastIdx)).toBeGreaterThanOrEqual(c.pagination ? Math.min(c.pageSize as number, total) - 1 : total - 1);
				await h.page.keyboard.press('Home');
				expect(await h.page.evaluate(() => (document.activeElement as HTMLElement).dataset.index)).toBe('0');

				// ── column menu
				if (c.columnMenu) {
					await T.getByRole('button', { name: 'Columns' }).click();
					await T.getByRole('list', { name: 'Visible columns' }).getByLabel('Score').uncheck({ force: true });
					await expect(T.getByRole('columnheader', { name: 'Score' })).toHaveCount(0);
					await T.getByRole('list', { name: 'Visible columns' }).getByLabel('Score').check({ force: true });
					await expect(T.getByRole('columnheader', { name: 'Score' })).toHaveCount(1);
					await h.page.keyboard.press('Escape');
				}

				// ── tree rows expand in place
				if (c.tree) {
					const before = await rows.count();
					await T.getByRole('button', { name: 'Expand' }).first().click();
					await expect(T.getByText('kid-of-1')).toBeVisible();
					if (!c.virtual) expect(await rows.count()).toBeGreaterThan(before - 1);
					await T.getByRole('button', { name: 'Collapse' }).first().click();
					await expect(T.getByText('kid-of-1')).toHaveCount(0);
				}

				// ── pagination
				if (c.pagination && total > (c.pageSize as number)) {
					await expect(T.locator('.count')).toContainText(`1–${c.pageSize} of ${total}`);
					await T.getByRole('button', { name: 'Next page' }).click();
					await expect(T.locator('.count')).toContainText(`${(c.pageSize as number) + 1}–`);
					await expect(T.getByRole('button', { name: 'Previous page' })).toBeEnabled();
					await T.getByRole('button', { name: 'Previous page' }).click();
					await expect(T.getByRole('button', { name: 'Previous page' })).toBeDisabled();
				}

				// ── virtual window follows the scroll position
				if (c.virtual && total > 20) {
					const firstBefore = Number(await rows.first().getAttribute('data-index'));
					await wrap.evaluate((el) => (el.scrollTop = 600));
					await expect.poll(async () => Number(await rows.first().getAttribute('data-index'))).toBeGreaterThan(firstBefore);
					await expect(rows.first()).toHaveAttribute('aria-rowindex', /\d+/);
					await wrap.evaluate((el) => (el.scrollTop = 0));
				}

				// ── infinite loading asks for more near the end (and is silent otherwise)
				if (c.infinite) {
					await wrap.evaluate((el) => (el.scrollTop = el.scrollHeight));
					await expect.poll(async () => (await h.events('loadmore')).length).toBeGreaterThan(0);
				} else expect((await h.events('loadmore')).length).toBe(0);

				// ── filters
				const cleared = () => expect.poll(async () => Object.values(await h.val('filters')).every((v: any) => v == null), { timeout: 2000 }).toBe(true);
				const narrowed = async () => {
					if (c.remote) return; // the data source filters; the table keeps the rows we gave it
					const shown = await names();
					expect(shown.length).toBeGreaterThan(0);
					expect(shown.every((n) => n.includes('row-1') || n.startsWith('kid-of-'))).toBe(true);
				};

				// (a) the filter row
				if (rowUI) {
					const fr = T.locator('tr.filters');
					await fr.getByLabel('Filter Name').fill('row-1');
					await expect.poll(async () => (await h.val('filters')).name, { timeout: 3000 }).toBe('row-1');
					await narrowed();
					await expect(T.getByRole('button', { name: /Clear (\d+ )?filters?/ })).toBeVisible();
					await fr.getByLabel('# minimum').fill('2');
					await expect.poll(async () => (await h.val('filters'))['id']?.min, { timeout: 3000 }).toBe(2);
					// select filter in a popover that escapes the table
					await fr.getByRole('button', { name: /Filter Team/ }).click();
					const list = h.page.getByRole('list', { name: 'Team values' });
					await expect(list).toBeVisible();
					expect(await list.evaluate((el) => !el.closest('.tr-table-wrap'))).toBe(true);
					await list.getByLabel('red').check({ force: true });
					await expect.poll(async () => (await h.val('filters')).team, { timeout: 3000 }).toEqual(['red']);
					await h.page.keyboard.press('Escape');
					await T.getByRole('button', { name: /Clear (\d+ )?filters?/ }).click();
					await cleared();
				}

				// (b) the column-heading menu: right-click, the funnel button, or the keyboard
				if (menuUI) {
					const head = T.getByRole('columnheader', { name: /Name/ });
					await head.click({ button: 'right' });
					const menu = h.page.getByRole('dialog', { name: 'Name column menu' });
					await expect(menu).toBeVisible();
					expect(await menu.evaluate((el) => !el.closest('.tr-table-wrap'))).toBe(true); // escapes the scroll container
					// filter from the menu
					await menu.getByLabel('Filter Name').fill('row-1');
					await expect.poll(async () => (await h.val('filters')).name, { timeout: 3000 }).toBe('row-1');
					await narrowed();
					await expect(head.locator('button.hf')).toHaveAttribute('data-on', 'true'); // the funnel shows it is active
					// sort from the menu
					await menu.getByRole('button', { name: 'Sort descending' }).click();
					await expect(head).toHaveAttribute('aria-sort', 'descending');
					await menu.getByRole('button', { name: 'Sort ascending' }).click();
					await expect(head).toHaveAttribute('aria-sort', 'ascending');
					await menu.getByRole('button', { name: 'Clear sort' }).click();
					await expect(head).toHaveAttribute('aria-sort', 'none');
					// clear just this column's filter
					await menu.getByRole('button', { name: 'Clear filter' }).click();
					await cleared();
					await expect(head.locator('button.hf')).toHaveAttribute('data-on', 'false');
					// hide a column from the menu
					if (c.columnMenu) {
						await menu.getByRole('button', { name: 'Hide column' }).click();
						await expect(T.getByRole('columnheader', { name: /Name/ })).toHaveCount(0);
						await T.getByRole('button', { name: 'Columns' }).click();
						await T.getByRole('list', { name: 'Visible columns' }).getByLabel('Name').check({ force: true });
						await h.page.keyboard.press('Escape');
						await expect(T.getByRole('columnheader', { name: /Name/ })).toHaveCount(1);
					}
					await h.page.keyboard.press('Escape');
					await expect(h.page.getByRole('dialog', { name: 'Name column menu' })).toHaveCount(0);

					// numeric range + inline select list
					await T.getByRole('button', { name: 'Team column menu' }).click();
					const tm = h.page.getByRole('dialog', { name: 'Team column menu' });
					await tm.getByRole('list', { name: 'Team values' }).getByLabel('red').check({ force: true });
					await expect.poll(async () => (await h.val('filters')).team, { timeout: 3000 }).toEqual(['red']);
					await h.page.keyboard.press('Escape');
					await T.getByRole('button', { name: '# column menu' }).click();
					await h.page.getByRole('dialog', { name: '# column menu' }).getByLabel('# maximum').fill('5');
					await expect.poll(async () => (await h.val('filters'))['id']?.max, { timeout: 3000 }).toBe(5);
					await h.page.keyboard.press('Escape');
					await expect(T.getByRole('button', { name: /Clear 2 filters/ })).toBeVisible();
					await T.getByRole('button', { name: /Clear 2 filters/ }).click();
					await cleared();
					// keyboard: Shift+F10 on a heading opens its menu; Escape closes and returns focus
					const sortBtn = head.locator('button.head');
					await sortBtn.focus();
					await sortBtn.press('Shift+F10');
					await expect(h.page.getByRole('dialog', { name: 'Name column menu' })).toBeVisible();
					await h.page.keyboard.press('Escape');
					await expect(h.page.getByRole('dialog', { name: 'Name column menu' })).toHaveCount(0);
					// a column with neither sorting nor a filter keeps the browser's own context menu (no custom menu)
					await T.getByRole('columnheader', { name: /Score/ }).click({ button: 'right' });
					await expect(h.page.getByRole('dialog')).toHaveCount(0);
				}
			});
		}
	});

// ───────────────────────────── Timeline / Tag / Badge / Avatar(+Group) / Callout
if (wanted('Timeline'))
	test.describe('Timeline', () => {
		for (const [i, c] of sample('Timeline').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Timeline', { ...c, labels: false });
				const items = h.stage.locator('ol.tl > li');
				await expect(items).toHaveCount(c.count as number);
				if (!c.count) return;
				await expect(h.stage.getByRole('list', { name: 'Timeline' })).toHaveCount(1);
				await expect(items.first().locator('time')).toHaveText(c.longTime ? '2026-11-14 10:00:00 UTC' : '00:00');
				await expect(items.first()).toHaveAttribute('data-kind', c.kinds ? 'primary' : 'neutral');
				await expect(h.stage.locator('.mk svg')).toHaveCount(c.icons ? (c.count as number) : 0);
				await expect(h.stage.getByText('Details here')).toHaveCount(c.descriptions ? (c.count as number) : 0);
				await expect(h.stage.getByTestId('tl-body')).toHaveCount(c.body ? (c.count as number) : 0);
			});
		}
	});

if (wanted('Tag'))
	test.describe('Tag', () => {
		for (const [i, c] of sample('Tag').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Tag', c);
				const tag = h.stage.locator('.tag');
				await expect(tag).toHaveAttribute('data-intent', c.intent as string);
				await expect(tag).toHaveAttribute('data-variant', c.variant as string);
				await expect(tag).toHaveAttribute('data-size', c.size as string);
				expect(Math.round((await tag.boundingBox())!.height)).toBe(c.size === 'sm' ? 20 : 24);
				await expect(tag.locator('> svg, .main > svg')).toHaveCount(c.icon ? 1 : 0);
				// `href` makes the label a link and wins over `onclick`; the actions are siblings of it, so the exact name is the label itself
				if (c.href) { await expect(tag.getByRole('link', { name: 'Label', exact: true })).toHaveAttribute('href', '#tag'); await expect(tag.locator('button.main')).toHaveCount(0); }
				else if (c.clickable) { await tag.getByRole('button', { name: 'Label', exact: true }).click(); expect((await h.events('click')).length).toBe(1); }
				else await expect(tag.locator('.main')).toHaveCount(0);
				const actionCount = c.actions === 'none' ? 0 : 3;
				await expect(tag.getByRole('button', { name: /^(Settings|Pin|Add) Label$/ })).toHaveCount(actionCount);
				if (actionCount) {
					await expect(tag.getByRole('button', { name: 'Pin Label' })).toHaveAttribute('aria-pressed', c.actions === 'pressed' ? 'true' : 'false');
					await expect(tag.getByRole('button', { name: 'Add Label' })).toBeDisabled();
					await tag.getByRole('button', { name: 'Settings Label' }).click();
					expect((await h.events('act-settings')).length).toBe(1);
				}
				expect(await tag.locator('a, button').evaluateAll((els) => els.filter((e) => e.querySelector('a, button')).length)).toBe(0); // nothing interactive inside another
				expect(await h.audit()).toEqual([]);
				const removeName = c.extras ? 'Dismiss' : 'Remove'; // `extras` customises removeLabel
				if (c.removable) { await tag.getByRole('button', { name: removeName }).click(); expect((await h.events('remove')).length).toBe(1); }
				else await expect(tag.getByRole('button', { name: removeName })).toHaveCount(0);
				if (c.removable && c.clickable && !c.href) expect((await h.events('click')).length).toBe(1); // remove doesn't also click the tag
			});
		}
	});

if (wanted('Badge'))
	test.describe('Badge', () => {
		for (const [i, c] of sample('Badge').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Badge', c);
				const b = h.stage.locator('.tr-badge');
				await expect(b).toHaveAttribute('data-intent', c.intent as string);
				await expect(b).toContainText('Status');
				await expect(b.locator('.dot')).toHaveCount(c.dot && !c.icon ? 1 : 0); // an icon replaces the dot
				await expect(b.locator('svg')).toHaveCount(c.icon ? 1 : 0);
			});
		}
	});

if (wanted('Avatar'))
	test.describe('Avatar', () => {
		const initials = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
		for (const [i, c] of sample('Avatar').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Avatar', c);
				const av = h.stage.getByRole('img', { name: c.name as string });
				await expect(av).toHaveCount(1);
				const px = { sm: 24, md: 32, lg: 40 }[c.size as 'sm'];
				expect(Math.round((await av.boundingBox())!.width)).toBe(px);
				await expect(av.locator('.st')).toHaveCount(c.status === 'none' ? 0 : 1);
				if (c.status !== 'none') await expect(av.locator('.st')).toHaveAttribute('data-status', c.status as string);
				if (c.src === 'inline') await expect(av.locator('img')).toHaveCount(1);
				else if (c.src === 'broken') { await expect(av.locator('.ini')).toHaveText(initials(c.name as string), { timeout: 4000 }); await expect(av.locator('img')).toHaveCount(0); }
				else await expect(av.locator('.ini')).toHaveText(initials(c.name as string));
				// the colour is stable for a given name
				const bg = await av.evaluate((e) => getComputedStyle(e).backgroundColor);
				await h.mount('Avatar', c);
				expect(await h.stage.getByRole('img', { name: c.name as string }).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(bg);
			});
		}
	});

if (wanted('AvatarGroup'))
	test.describe('AvatarGroup', () => {
		for (const [i, c] of sample('AvatarGroup').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('AvatarGroup', c);
				const n = c.count as number, max = c.max as number;
				await expect(h.stage.getByRole('group', { name: c.labels ? `${n} personnes` : `${n} people` })).toHaveCount(1);
				await expect(h.stage.locator('.grp .slot')).toHaveCount(Math.min(n, max) + (n > max ? 1 : 0));
				if (n > max) await expect(h.stage.getByLabel(c.labels ? `${n - max} de plus` : `${n - max} more`)).toHaveText(`+${n - max}`);
				else await expect(h.stage.locator('.more')).toHaveCount(0);
			});
		}
	});

if (wanted('Callout'))
	test.describe('Callout', () => {
		for (const [i, c] of sample('Callout').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Callout', c);
				const co = h.stage.locator('.co');
				await expect(co).toHaveAttribute('data-intent', c.intent as string);
				await expect(co).toHaveAttribute('role', c.intent === 'danger' || c.intent === 'warning' ? 'alert' : 'note');
				await expect(h.stage.getByText('Heads up')).toHaveCount(c.title ? 1 : 0);
				await expect(h.stage.getByText('Body text')).toHaveCount(c.children ? 1 : 0);
				await expect(h.stage.getByRole('button', { name: 'Act' })).toHaveCount(c.actions ? 1 : 0);
				await expect(h.stage.getByRole('button', { name: c.labels ? FR.Callout.dismiss : 'Dismiss' })).toHaveCount(c.onclose ? 1 : 0);
				await expect(co.locator('.ic svg')).toHaveCount(1);
				if (c.onclose) { await h.stage.getByRole('button', { name: c.labels ? FR.Callout.dismiss : 'Dismiss' }).click(); expect((await h.events('close')).length).toBe(1); }
			});
		}
	});

// ───────────────────────────── Spinner / ProgressBar / Skeleton / EmptyState / Toaster
if (wanted('Spinner'))
	test.describe('Spinner', () => {
		for (const [i, c] of sample('Spinner').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Spinner', c);
				const sp = h.stage.getByRole('progressbar', { name: 'Loading' });
				await expect(sp).toHaveCount(1);
				await expect(sp).toHaveAttribute('data-intent', c.intent as string);
				const svg = sp.locator('svg');
				expect(Number(await svg.getAttribute('width'))).toBe(c.size); // not boundingBox(): it spins, so the rotated box varies with the animation phase
				expect(await svg.evaluate((e) => (e as unknown as SVGSVGElement).clientWidth)).toBe(c.size); // layout size is unaffected by transforms
				if (c.value === 'none') { await expect(sp).not.toHaveAttribute('aria-valuenow', /.*/); await expect(svg).toHaveAttribute('data-spin', 'true'); }
				else { await expect(sp).toHaveAttribute('aria-valuenow', String(c.value)); await expect(svg).toHaveAttribute('data-spin', 'false'); }
			});
		}
	});

if (wanted('ProgressBar'))
	test.describe('ProgressBar', () => {
		for (const [i, c] of sample('ProgressBar').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('ProgressBar', c);
				const bar = h.stage.getByRole('progressbar');
				await expect(bar).toHaveCount(1);
				await expect(h.stage.locator('.pb')).toHaveAttribute('data-intent', c.intent as string);
				await expect(h.stage.locator('.pb')).toHaveAttribute('data-size', c.size as string);
				if (c.label) await expect(h.stage.getByRole('progressbar', { name: 'Uploading' })).toHaveCount(1);
				const fill = h.stage.locator('.fill');
				if (c.value === 'none' || c.indeterminate) { await expect(bar).toHaveAttribute('aria-busy', 'true'); await expect(bar).not.toHaveAttribute('aria-valuenow', /.*/); await expect(fill).toHaveAttribute('data-indeterminate', 'true'); await expect(h.stage.getByText('%')).toHaveCount(0); }
				else {
					await expect(bar).toHaveAttribute('aria-valuenow', String(c.value));
					const w = await fill.evaluate((e) => e.getBoundingClientRect().width / e.parentElement!.getBoundingClientRect().width);
					expect(Math.abs(w * 100 - (c.value as number))).toBeLessThan(1);
					if (c.showValue) await expect(h.stage.locator('.num')).toHaveText(`${c.value}%`);
				}
			});
		}
	});

if (wanted('Skeleton'))
	test.describe('Skeleton', () => {
		for (const [i, c] of sample('Skeleton').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Skeleton', c);
				const parts = h.stage.locator('.sk');
				const bar = ['text', 'rect', 'circle'].includes(c.variant as string);
				if (bar) await expect(parts).toHaveCount(c.variant === 'text' ? (c.lines as number) : 1);
				else await expect(parts.first()).toBeVisible(); // layout presets: see density-skeleton.spec.ts
				await expect(h.stage.locator('.sk-wrap')).toHaveAttribute('aria-hidden', 'true');
				const b = (await parts.first().boundingBox())!;
				if (bar && c.width) expect(Math.round(b.width)).toBe(120);
				if (bar && c.height) expect(Math.round(b.height)).toBe(24);
				if (c.variant === 'circle' && !c.width && !c.height) expect(Math.round(b.width)).toBe(Math.round(b.height));
				if (c.variant === 'text' && (c.lines as number) > 1 && !c.width) { const last = (await parts.last().boundingBox())!; expect(last.width).toBeLessThan(b.width); } // last line is shorter
			});
		}
	});

if (wanted('EmptyState'))
	test.describe('EmptyState', () => {
		for (const [i, c] of sample('EmptyState').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('EmptyState', c);
				await expect(h.stage.getByText('Nothing here')).toBeVisible();
				await expect(h.stage.locator('.es')).toHaveAttribute('data-intent', c.intent as string);
				await expect(h.stage.getByText('Try something else.')).toHaveCount(c.description ? 1 : 0);
				await expect(h.stage.getByRole('button', { name: 'Create' })).toHaveCount(c.actions ? 1 : 0);
				await expect(h.stage.locator('.ic svg')).toHaveCount(1);
			});
		}
	});

if (wanted('Toaster'))
	test.describe('Toaster', () => {
		for (const [i, c] of sample('Toaster').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Toaster', c);
				const region = h.page.getByRole('region', { name: c.labels ? FR.Toaster.notifications : 'Notifications' });
				await expect(region).toHaveCount(1);
				const toasts = region.locator('.toast');
				await expect(toasts).toHaveCount(c.count as number);
				await expect(toasts.first()).toHaveAttribute('data-intent', c.intent as string);
				// announced through the two persistent live regions (#271), so the visible toast carries no live role
				await expect(toasts.first()).not.toHaveAttribute('role', /.+/);
				await expect(region.locator(`[data-toast-live="${c.intent === 'danger' ? 'assertive' : 'polite'}"]`)).toContainText('Toast message 1');
				// fixed to the viewport, bottom centre
				const b = (await region.boundingBox())!, vp = h.page.viewportSize()!;
				expect(Math.abs(b.x + b.width / 2 - vp.width / 2)).toBeLessThan(2);
				expect(b.y + b.height).toBeLessThanOrEqual(vp.height);
				// dismiss
				await toasts.first().getByRole('button', { name: c.labels ? FR.Toaster.dismiss : 'Dismiss' }).click();
				await expect(toasts).toHaveCount((c.count as number) - 1);
			});
		}
		test('toasts auto-dismiss after their timeout', async ({ h }) => {
			await h.mount('Toaster', { intent: 'success', timeout: 300, count: 2 });
			await expect(h.page.locator('.toast')).toHaveCount(2);
			await expect(h.page.locator('.toast')).toHaveCount(0, { timeout: 2000 });
		});
	});
