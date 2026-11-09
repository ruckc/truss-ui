import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';
import { colours, contrast, resolvedIn } from './color-util';

const css = (loc: any, prop: string): Promise<string> => loc.evaluate((n: HTMLElement, p: string) => getComputedStyle(n).getPropertyValue(p), prop);

if (wanted('Prose'))
	test.describe('Prose', () => {
		for (const [i, c] of sample('Prose').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Prose', c);
				const prose = h.stage.getByTestId('lp');
				await expect(prose).toHaveJSProperty('tagName', (c.as as string).toUpperCase());
				await expect(prose).toHaveClass(/prose/);
				await expect(prose).toHaveCSS('font-size', await resolvedIn(prose, 'font-size', `var(--tr-text-${c.size})`));
				if (c.maxWidth !== 'none') expect((await prose.boundingBox())!.width).toBeLessThan(600);
				else await expect(prose).toHaveCSS('max-width', 'none');
				await expect(prose.locator('pre')).toHaveCSS('white-space', c.wrap ? 'pre-wrap' : 'pre');
				// the page never widens, whatever is inside
				expect(await prose.evaluate((n) => n.scrollWidth <= n.clientWidth + 1)).toBe(true);
				// table semantics survive the scrolling box
				await expect(h.stage.getByRole('table')).toHaveCount(1);
				await expect(h.stage.getByRole('columnheader')).toHaveCount(7);
				await expect(h.stage.getByRole('cell')).toHaveCount(7);
				expect(await h.audit()).toEqual([]);
			});
		}

		test('headings use the display font and the text scale, with rhythm from the spacing scale', async ({ h }) => {
			await h.mount('Prose', { size: 'md' });
			const prose = h.stage.getByTestId('lp');
			for (const [tag, token] of [['h1', '3xl'], ['h2', '2xl'], ['h3', 'xl'], ['h4', 'lg']] as const) {
				const el = prose.locator(tag).first();
				expect(parseFloat(await css(el, 'font-size'))).toBeCloseTo(parseFloat(await resolvedIn(prose, 'font-size', `var(--tr-text-${token})`)), 1);
				expect(await css(el, 'font-family')).toBe(await resolvedIn(prose, 'font-family', 'var(--tr-font-display)'));
				await expect(el).toHaveCSS('font-weight', '700');
			}
			await expect(prose.locator('h1')).toHaveCSS('margin-top', '0px'); // first child
			await expect(prose.locator('h2')).toHaveCSS('margin-top', '32px'); // --tr-space-7 above a heading
			await expect(prose.locator('h2 + p')).toHaveCSS('margin-top', '8px'); // tight under a heading
			await expect(prose.locator('p').first()).toHaveCSS('margin-top', '8px'); // follows the h1
			await expect(prose.locator('hr')).toHaveCSS('margin-top', '32px');
		});

		test('lists match List, links match Link, inline code and pre use the mono font and container fills', async ({ h }) => {
			await h.mount('Prose', {});
			const prose = h.stage.getByTestId('lp');
			await expect(prose.locator('ul').first()).toHaveCSS('padding-left', '20px');
			await expect(prose.locator('ul').first()).toHaveCSS('list-style-type', 'disc');
			await expect(prose.locator('ol')).toHaveCSS('list-style-type', 'decimal');
			expect(await prose.locator('li').first().evaluate((el) => getComputedStyle(el, '::marker').color)).toBe(await resolvedIn(prose, 'color', 'var(--tr-primary)'));
			await expect(prose.locator('li + li').first()).toHaveCSS('margin-top', '8px');
			await expect(prose.locator('li li').first()).toHaveCSS('margin-top', '0px');
			await expect(prose.locator('ul ul')).toHaveCSS('margin-top', '8px');

			const link = prose.locator('a');
			await expect(link).toHaveCSS('text-decoration-line', 'underline');
			await expect(link).toHaveCSS('color', await resolvedIn(prose, 'color', 'var(--tr-primary-text, var(--tr-primary))'));
			await link.focus();
			await expect(link).toHaveCSS('outline-style', 'solid');
			await expect(prose.locator('strong')).toHaveCSS('font-weight', '700');
			await expect(prose.locator('em')).toHaveCSS('font-style', 'italic');

			const code = prose.locator('p code');
			expect(await css(code, 'font-family')).toBe(await resolvedIn(prose, 'font-family', 'var(--tr-font-mono)'));
			await expect(code).toHaveCSS('background-color', await resolvedIn(prose, 'background-color', 'var(--tr-surface-container)'));
			const pre = prose.locator('pre');
			await expect(pre).toHaveCSS('overflow-x', 'auto');
			await expect(pre).toHaveCSS('background-color', await resolvedIn(prose, 'background-color', 'var(--tr-surface-container-low)'));
			await expect(pre.locator('code')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
			await expect(prose.locator('blockquote')).toHaveCSS('border-left-color', await resolvedIn(prose, 'color', 'var(--tr-outline-variant)'));
			await expect(prose.locator('hr')).toHaveCSS('border-top-width', '1px');
			await expect(prose.locator('img')).toHaveCSS('border-top-left-radius', '8px');
		});

		test('tables: hairlines, header fill, scroll as a block and keep their table semantics', async ({ h }) => {
			await h.mount('Prose', {}, { width: 500 });
			const prose = h.stage.getByTestId('lp');
			const table = prose.locator('table');
			await expect(table).toHaveCSS('display', 'block');
			await expect(table).toHaveCSS('overflow-x', 'auto');
			await expect(table).toHaveCSS('border-top-color', await resolvedIn(prose, 'color', 'var(--tr-outline-variant)'));
			await expect(prose.locator('th').first()).toHaveCSS('background-color', await resolvedIn(prose, 'background-color', 'var(--tr-surface-container)'));
			await expect(prose.locator('td').first()).toHaveCSS('border-bottom-width', '1px');
			await expect(prose.locator('caption')).toHaveText('Pieces');
			expect(await table.evaluate((n) => n.scrollWidth > n.clientWidth)).toBe(true); // too wide for 500px: it scrolls
			expect((await table.boundingBox())!.width).toBeLessThanOrEqual((await prose.boundingBox())!.width);
			// the accessibility tree still has a table with headers and a row
			const tree = await table.ariaSnapshot();
			expect(tree).toContain('table');
			expect(tree).toContain('columnheader "Composer"');
			expect(tree).toContain('cell "Anonymous"');
			await expect(h.stage.getByRole('table', { name: 'Pieces' })).toHaveCount(1);
		});

		test('375px phone: tables and code scroll inside their box, nothing widens the page', async ({ h }) => {
			await h.page.setViewportSize({ width: 375, height: 700 });
			await h.mount('Prose', { narrow: true }, { width: 375 });
			const prose = h.stage.getByTestId('lp');
			expect((await prose.boundingBox())!.width).toBeLessThanOrEqual(375);
			expect(await h.page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
			for (const sel of ['table', 'pre']) {
				const el = prose.locator(sel);
				expect(await el.evaluate((n) => n.scrollWidth > n.clientWidth), `${sel} scrolls`).toBe(true);
				expect((await el.boundingBox())!.width).toBeLessThanOrEqual(375);
			}
			await prose.locator('table').evaluate((n) => { n.scrollLeft = 100; });
			expect(await prose.locator('table').evaluate((n) => n.scrollLeft)).toBeGreaterThan(0);
			// wrapping removes the horizontal scroll from pre
			await h.mount('Prose', { narrow: true, wrap: true }, { width: 375 });
			expect(await h.stage.locator('pre').evaluate((n) => n.scrollWidth <= n.clientWidth + 1)).toBe(true);
			// the long word still breaks instead of overflowing
			expect(await h.stage.getByTestId('lp').evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
		});

		test('maxWidth caps the measure; unset it fills the container; class, style and rest props are forwarded', async ({ h }) => {
			await h.mount('Prose', { maxWidth: '40ch' }, { width: 900, props: { class: 'extra', style: 'margin-left: 3px', 'aria-label': 'Doc' } });
			const prose = h.stage.getByTestId('lp');
			await expect(prose).toHaveCSS('max-width', /px$/);
			expect((await prose.boundingBox())!.width).toBeLessThan(600);
			await expect(prose).toHaveClass(/extra/);
			await expect(prose).toHaveCSS('margin-left', '3px');
			await expect(prose).toHaveAttribute('aria-label', 'Doc');
			await h.mount('Prose', {}, { width: 900 });
			await expect(h.stage.getByTestId('lp')).toHaveCSS('max-width', 'none');
		});

		test('text, links, code, quotes and table headers are readable in light and dark and in every density', async ({ h }) => {
			for (const theme of ['light', 'dark'] as const)
				for (const density of ['compact', 'default', 'comfortable'] as const) {
					await h.mount('Prose', { theme, density });
					const prose = h.stage.getByTestId('lp');
					for (const sel of ['p', 'h2', 'a', 'p code', 'pre', 'blockquote', 'th', 'td', 'strong']) {
						const { fg, bg } = await colours(prose.locator(sel).first());
						expect(contrast(fg, bg), `${theme}/${density} ${sel}`).toBeGreaterThanOrEqual(4.5);
					}
				}
		});

		test('with no children it renders an empty element, and null class and style are tolerated', async ({ h }) => {
			await h.mount('Prose', { empty: true }, { props: { class: null, style: null } });
			const prose = h.stage.getByTestId('lp');
			await expect(prose).toHaveCount(1);
			await expect(prose).toBeEmpty();
		});

		test('the component never inserts HTML itself', () => {
			const src = readFileSync(new URL('../src/lib/components/Prose.svelte', import.meta.url), 'utf8');
			expect(src.replace(/\/\*\*[\s\S]*?\*\//g, '')).not.toContain('{@html');
		});
	});
