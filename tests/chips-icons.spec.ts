import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';
import { icons } from '../src/lib/icons/paths';

// ───────────────────────────── Button: anchor attributes
if (wanted('Button'))
	test.describe('Button anchors', () => {
		const base = { variant: 'filled', intent: 'primary', size: 'md', icon: false, rightIcon: false, loading: false, disabled: false, href: true, label: true };

		test('target, rel and download reach the rendered <a>; _blank gets a default rel', async ({ h }) => {
			await h.mount('Button', { ...base, anchor: 'blank' });
			const a = h.stage.locator('a.tr-btn');
			await expect(a).toHaveAttribute('target', '_blank');
			await expect(a).toHaveAttribute('rel', 'noopener noreferrer');
			expect(await h.audit()).toEqual([]);
		});
		test('an explicit rel wins over the default; download is forwarded', async ({ h }) => {
			await h.mount('Button', { ...base, anchor: 'blank', rel: 'noopener' });
			await expect(h.stage.locator('a.tr-btn')).toHaveAttribute('rel', 'noopener');
			await h.mount('Button', { ...base, anchor: 'download' });
			const a = h.stage.locator('a.tr-btn');
			await expect(a).toHaveAttribute('download', 'file.txt');
			await expect(a).not.toHaveAttribute('rel', /.*/);
			await expect(a).not.toHaveAttribute('target', /.*/);
		});
		test('a disabled or loading link is a <button> without anchor attributes', async ({ h }) => {
			for (const state of [{ disabled: true }, { loading: true }]) {
				await h.mount('Button', { ...base, anchor: 'blank', ...state });
				const el = h.stage.locator('.tr-btn');
				await expect(el).toHaveJSProperty('tagName', 'BUTTON');
				await expect(el).not.toHaveAttribute('target', /.*/);
				await expect(el).not.toHaveAttribute('rel', /.*/);
			}
		});
		test('class is forwarded in both forms', async ({ h }) => {
			await h.mount('Button', { ...base, klass: true });
			await expect(h.stage.locator('a.tr-btn.x-extra')).toHaveCount(1);
			await h.mount('Button', { ...base, klass: true, href: false });
			await expect(h.stage.locator('button.tr-btn.x-extra')).toHaveCount(1);
		});
	});

// ───────────────────────────── Intent "secondary"
if (wanted('Button') || wanted('Tag') || wanted('Badge') || wanted('ToggleChip'))
	test.describe('secondary intent', () => {
		const tokens = { color: '--tr-on-secondary-container', bg: '--tr-secondary-container' };
		const resolve = (h: any, v: string) => h.page.evaluate((n: string) => { const p = document.createElement('i'); p.style.color = `var(${n})`; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; }, v);

		test('Tag and Badge use the secondary container pair', async ({ h }) => {
			for (const [name, sel] of [['Tag', '.tag'], ['Badge', '.tr-badge']] as const) {
				await h.mount(name, { intent: 'secondary', variant: 'tonal', size: 'md', dot: true });
				const el = h.stage.locator(sel);
				await expect(el).toHaveAttribute('data-intent', 'secondary');
				const [fg, bg] = await el.evaluate((e) => { const s = getComputedStyle(e); return [s.color, s.backgroundColor]; });
				expect(fg).toBe(await resolve(h, tokens.color));
				expect(bg).toBe(await resolve(h, tokens.bg));
			}
		});
		test('Button filled uses --tr-secondary / --tr-on-secondary', async ({ h }) => {
			await h.mount('Button', { variant: 'filled', intent: 'secondary', size: 'md', label: true });
			const [fg, bg] = await h.stage.locator('.tr-btn').evaluate((e) => { const s = getComputedStyle(e); return [s.color, s.backgroundColor]; });
			expect(fg).toBe(await resolve(h, '--tr-on-secondary'));
			expect(bg).toBe(await resolve(h, '--tr-secondary'));
		});
		test('contrast of the secondary pairs stays readable in both themes', async ({ h }) => {
			await h.mount('Tag', { intent: 'secondary', variant: 'tonal', size: 'md' });
			for (const t of ['light', 'dark'] as const) {
				await h.theme(t);
				expect(await h.audit()).toEqual([]);
			}
		});
	});

// ───────────────────────────── Tag / Badge
if (wanted('Tag'))
	test.describe('Tag props', () => {
		for (const [i, c] of sample('Tag').filter((c) => c.extras).entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Tag', c);
				const tag = h.stage.locator('.tag');
				await expect(tag).toHaveClass(/x-extra/);
				await expect(tag).toHaveAttribute('data-x', 'y');
				await expect(tag).toHaveAttribute('aria-label', 'Custom tag');
				await expect(tag).toHaveAttribute('title', 'Tip');
				if (c.removable) await expect(tag.getByRole('button', { name: 'Dismiss' })).toHaveCount(1);
			});
		}
		test('removeLabel defaults to Remove', async ({ h }) => {
			await h.mount('Tag', { intent: 'neutral', variant: 'tonal', size: 'md', removable: true });
			await expect(h.stage.getByRole('button', { name: 'Remove' })).toHaveCount(1);
		});
		test('iconSnippet renders custom content before the label', async ({ h }) => {
			await h.mount('Tag', { intent: 'neutral', variant: 'tonal', size: 'md', iconSnippet: true });
			await expect(h.stage.locator('.tag [data-testid="custom-icon"]')).toHaveCount(1);
			expect(await h.audit()).toEqual([]);
		});
		for (const kind of ['name', 'def', 'snippet']) {
			test(`icon as ${kind}`, async ({ h }) => {
				await h.mount('Tag', { intent: 'neutral', variant: 'tonal', size: 'md', icon: true, iconKind: kind });
				await expect(h.stage.locator('.tag svg')).toHaveCount(1);
			});
		}
	});

if (wanted('Badge'))
	test.describe('Badge props', () => {
		test('class, aria and data attributes land on the root', async ({ h }) => {
			await h.mount('Badge', { intent: 'primary', dot: true, extras: true });
			const b = h.stage.locator('.tr-badge');
			await expect(b).toHaveClass(/x-extra/);
			await expect(b).toHaveAttribute('data-x', 'y');
			await expect(b).toHaveAttribute('aria-label', 'Custom badge');
			await expect(b).toHaveAttribute('title', 'Tip');
		});
		test('an icon replaces the dot', async ({ h }) => {
			await h.mount('Badge', { intent: 'primary', dot: true, icon: true });
			await expect(h.stage.locator('.tr-badge .dot')).toHaveCount(0);
			await expect(h.stage.locator('.tr-badge svg')).toHaveCount(1);
		});
		test('iconSnippet replaces the dot', async ({ h }) => {
			await h.mount('Badge', { intent: 'primary', dot: true, iconSnippet: true });
			await expect(h.stage.locator('.tr-badge .dot')).toHaveCount(0);
			await expect(h.stage.locator('.tr-badge [data-testid="custom-icon"]')).toHaveCount(1);
		});
		for (const kind of ['name', 'def', 'snippet']) {
			test(`icon as ${kind}`, async ({ h }) => {
				await h.mount('Badge', { intent: 'primary', dot: false, icon: true, iconKind: kind });
				await expect(h.stage.locator('.tr-badge svg')).toHaveCount(1);
			});
		}
	});

// ───────────────────────────── Display font tokens (#8)
if (wanted('Tag') || wanted('Badge'))
	test('Tag and Badge consume the display tokens', async ({ h }) => {
		await h.mount('Tag', { intent: 'neutral', variant: 'tonal', size: 'md' });
		await h.page.evaluate(() => {
			const s = document.documentElement.style;
			s.setProperty('--tr-display-transform', 'uppercase');
			s.setProperty('--tr-display-tracking', '0.1em');
			s.setProperty('--tr-font-display', 'monospace');
		});
		const css = (sel: string) => h.stage.locator(sel).evaluate((e) => { const s = getComputedStyle(e); return [s.textTransform, s.letterSpacing !== 'normal', s.fontFamily]; });
		const tag = await css('.tag');
		expect(tag[0]).toBe('uppercase');
		expect(tag[1]).toBe(true);
		expect(String(tag[2])).toContain('monospace');
		await h.mount('Badge', { intent: 'neutral', dot: true });
		const badge = await css('.tr-badge');
		expect(badge[0]).toBe('uppercase');
		expect(badge[1]).toBe(true);
		expect(String(badge[2])).toContain('monospace');
		await h.page.evaluate(() => ['--tr-display-transform', '--tr-display-tracking', '--tr-font-display'].forEach((p) => document.documentElement.style.removeProperty(p)));
	});

// ───────────────────────────── Icons
test.describe('Icon sources', () => {
	test('the six new glyphs render at 16 and 20px', async ({ h }) => {
		for (const name of ['external-link', 'arrow-right', 'lock', 'cloud-off', 'mail', 'github'] as const) {
			expect(icons[name]).toBeTruthy();
			for (const size of [16, 20]) {
				await h.mount('Icon', { name, size, title: false });
				const svg = h.stage.locator('svg.tr-icon');
				expect(Math.round((await svg.boundingBox())!.width)).toBe(size);
			}
		}
	});
	test('a custom { path, viewBox } definition renders', async ({ h }) => {
		await h.mount('Icon', { kind: 'def', size: 20, viewBox: '0 0 24 24' });
		const svg = h.stage.locator('svg.tr-icon');
		await expect(svg).toHaveAttribute('viewBox', '0 0 24 24');
		await expect(svg.locator('circle')).toHaveCount(1);
	});
	test('a definition without viewBox defaults to 16x16', async ({ h }) => {
		await h.mount('Icon', { kind: 'def', size: 16 });
		await expect(h.stage.locator('svg.tr-icon')).toHaveAttribute('viewBox', '0 0 16 16');
	});
	test('a snippet renders inside a sized, aria-hidden wrapper', async ({ h }) => {
		await h.mount('Icon', { kind: 'snippet', size: 20 });
		const w = h.stage.locator('.tr-icon-custom');
		await expect(w).toHaveAttribute('aria-hidden', 'true');
		expect(Math.round((await w.boundingBox())!.width)).toBe(20);
		await expect(w.locator('svg')).toHaveCount(1);
	});
	for (const kind of ['name', 'def', 'snippet']) {
		test(`Button icon and rightIcon as ${kind}`, async ({ h }) => {
			await h.mount('Button', { variant: 'filled', intent: 'primary', size: 'md', icon: true, rightIcon: true, loading: false, disabled: false, href: false, label: true, iconKind: kind });
			await expect(h.stage.locator('.tr-btn svg')).toHaveCount(2);
			expect(await h.audit()).toEqual([]);
		});
	}
});

// ───────────────────────────── ToggleChip
if (wanted('ToggleChip'))
	test.describe('ToggleChip', () => {
		for (const [i, c] of sample('ToggleChip').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('ToggleChip', c);
				const chip = h.stage.getByRole('button', { name: 'Rust' });
				await expect(chip).toHaveAttribute('aria-pressed', String(!!c.pressed));
				await expect(chip).toHaveAttribute('data-intent', c.intent as string);
				await expect(chip).toHaveAttribute('data-size', c.size as string);
				await expect(chip.locator('svg')).toHaveCount(c.icon || (c.check && c.pressed) ? 1 : 0);
				if (c.disabled) { await expect(chip).toBeDisabled(); return; }
				await chip.click();
				await expect(chip).toHaveAttribute('aria-pressed', String(!c.pressed));
				expect(await h.val('pressed')).toBe(!c.pressed);
				// keyboard: Space and Enter both toggle
				await chip.focus();
				await chip.press('Space');
				await expect(chip).toHaveAttribute('aria-pressed', String(!!c.pressed));
				await chip.press('Enter');
				await expect(chip).toHaveAttribute('aria-pressed', String(!c.pressed));
				expect((await h.events('change')).length).toBe(3);
			});
		}
		test('pressed state is visible in both themes', async ({ h }) => {
			await h.mount('ToggleChip', { intent: 'primary', size: 'md', pressed: true, icon: false, check: true, disabled: false });
			for (const t of ['light', 'dark'] as const) { await h.theme(t); expect(await h.audit()).toEqual([]); }
		});
	});

// ───────────────────────────── ChipGroup
if (wanted('ChipGroup'))
	test.describe('ChipGroup', () => {
		for (const [i, c] of sample('ChipGroup').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('ChipGroup', c);
				await expect(h.stage.getByRole('group', { name: 'Technology' })).toHaveCount(1);
				const chips = h.stage.getByRole('button');
				await expect(chips).toHaveCount(8);
				const initial = c.value === 'rust' ? ['rust'] : [];
				await expect(h.stage.getByRole('button', { pressed: true })).toHaveCount(initial.length);
				if (c.disabledOption) await expect(h.stage.getByRole('button', { name: 'Svelte' })).toBeDisabled();
				const empty = c.allowEmpty === 'none' ? !!c.multiple : !!c.allowEmpty;
				const pressed = h.stage.getByRole('button', { pressed: true });

				await h.stage.getByRole('button', { name: 'Go' }).click();
				await expect(h.stage.getByRole('button', { name: 'Go' })).toHaveAttribute('aria-pressed', 'true');
				if (c.multiple) {
					expect(await h.val('value')).toEqual([...initial, 'go']); // option order is kept
					await expect(pressed).toHaveCount(initial.length + 1);
					for (const n of [...initial.map((x) => x[0].toUpperCase() + x.slice(1)), 'Go']) await h.stage.getByRole('button', { name: n }).click();
					if (empty) { expect(await h.val('value')).toEqual([]); await expect(pressed).toHaveCount(0); }
					else { expect(await h.val('value')).toEqual(['go']); await expect(pressed).toHaveCount(1); } // the last one cannot be released
				} else {
					expect(await h.val('value')).toBe('go');
					await expect(pressed).toHaveCount(1); // single: selecting replaces
					await h.stage.getByRole('button', { name: 'Go' }).click(); // try to deselect
					if (empty) { expect(await h.val('value')).toBeUndefined(); await expect(pressed).toHaveCount(0); }
					else { expect(await h.val('value')).toBe('go'); await expect(h.stage.getByRole('button', { name: 'Go' })).toHaveAttribute('aria-pressed', 'true'); }
				}
				// keyboard: Space/Enter toggle a (so far unpressed) chip
				const ts = h.stage.getByRole('button', { name: 'TypeScript' });
				await ts.focus();
				await ts.press('Space');
				await expect(ts).toHaveAttribute('aria-pressed', 'true');
				if (c.multiple) { await ts.press('Enter'); await expect(ts).toHaveAttribute('aria-pressed', 'false'); }
			});
		}
		test('single mode: pressing another chip moves the selection', async ({ h }) => {
			await h.mount('ChipGroup', { multiple: false, allowEmpty: 'none', value: 'rust', icons: false, check: false, size: 'md', disabledOption: false });
			await h.stage.getByRole('button', { name: 'Go' }).click();
			expect(await h.val('value')).toBe('go');
			await expect(h.stage.getByRole('button', { name: 'Rust' })).toHaveAttribute('aria-pressed', 'false');
		});
		test('wraps without horizontal overflow at 320px', async ({ h }) => {
			await h.mount('ChipGroup', { multiple: true, allowEmpty: 'none', value: 'none', icons: true, check: true, size: 'md', disabledOption: false }, { width: 320 });
			const g = h.stage.getByRole('group', { name: 'Technology' });
			const box = (await g.boundingBox())!;
			const stage = (await h.stage.boundingBox())!;
			expect(box.width).toBeLessThanOrEqual(320);
			expect(await g.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
			expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
			const tops = await h.stage.getByRole('button').evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size);
			expect(tops).toBeGreaterThan(1); // actually wrapped
			expect(box.x + box.width).toBeLessThanOrEqual(stage.x + stage.width + 1);
		});
	});
