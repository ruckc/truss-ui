import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';
import { icons } from '../src/lib/icons/paths';

const HEIGHT = { sm: 24, md: 32, lg: 40 } as const;

// ───────────────────────────── Button
if (wanted('Button'))
	test.describe('Button', () => {
		for (const [i, c] of sample('Button').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Button', c);
				// an href renders a link (unless disabled, when a real button is the safer element)
				const asLink = c.href && !c.disabled && !c.loading; // a loading link must not navigate
				const el = h.stage.locator('.tr-btn');
				await expect(el).toHaveCount(1);
				await expect(el).toHaveJSProperty('tagName', asLink ? 'A' : 'BUTTON');
				if (asLink) await expect(el).toHaveAttribute('href', '#go');
				// extra attributes must reach the element in *both* forms (regression: links used to drop aria-label)
				// a count (#205) is appended to the name: "Action, 3", capped at 99+
				const count = typeof c.count === 'number' ? (c.count > 99 ? '99+' : String(c.count)) : '';
				if (!c.label) await expect(el).toHaveAttribute('aria-label', count ? `Action, ${count}` : 'Action');
				await expect(el).toHaveAttribute('data-variant', c.variant as string);
				await expect(el).toHaveAttribute('data-intent', c.intent as string);
				await expect(el).toHaveAttribute('data-size', c.size as string);
				// sizing
				const b = (await el.boundingBox())!;
				expect(Math.round(b.height)).toBe(HEIGHT[c.size as keyof typeof HEIGHT]);
				if (!c.label) expect(Math.round(b.width)).toBeGreaterThanOrEqual(HEIGHT[c.size as keyof typeof HEIGHT]); // icon-only is at least square
				// content
				if (c.label) await expect(el).toContainText('Label');
				const svgs = await el.locator('svg').count();
				expect(svgs).toBe((c.icon && !c.loading ? 1 : 0) + (c.rightIcon ? 1 : 0));
				await expect(el.locator('.spinner')).toHaveCount(c.loading ? 1 : 0);
				// state
				if (c.loading) await expect(el).toHaveAttribute('aria-busy', 'true');
				const inert = c.disabled || (c.loading && !asLink);
				if (inert) await expect(el).toBeDisabled();
				// events
				if (inert) await el.click({ force: true });
				else { await el.click(); }
				expect((await h.events('click')).length).toBe(inert ? 0 : 1);
				// keyboard activation
				if (!inert && !asLink) { await el.focus(); await el.press('Enter'); await el.press('Space'); expect((await h.events('click')).length).toBe(3); }
				// focus-visible ring
				if (!inert) { await h.page.keyboard.press('Tab'); await el.focus(); await h.page.keyboard.press('Shift+Tab'); await h.page.keyboard.press('Tab'); }
			});
		}
		test('press effect scales the button down', async ({ h }) => {
			await h.mount('Button', { variant: 'filled', intent: 'primary', size: 'md', icon: false, rightIcon: false, loading: false, disabled: false, href: false, label: true });
			const el = h.stage.getByRole('button');
			const bb = (await el.boundingBox())!;
			await h.page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
			await h.page.mouse.down();
			// the :active transform is transitioned and sampled on whatever frame the machine gets to: poll until the
			// scale has actually dropped below 1 rather than reading once after a fixed wait
			const scale = () => el.evaluate((e) => { const m = getComputedStyle(e).transform.match(/^matrix\(([-\d.]+)/); return m ? Number(m[1]) : 1; });
			await expect.poll(scale).toBeLessThan(1);
			await h.page.mouse.up();
		});
	});

// ───────────────────────────── FormGroup
if (wanted('FormGroup'))
	test.describe('FormGroup', () => {
		for (const [i, c] of sample('FormGroup').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('FormGroup', c);
				const label = h.stage.locator('label.tr-label');
				await expect(label).toContainText('Email');
				if (c.labelFor) { await expect(label).toHaveAttribute('for', 'fg-ctl'); await expect(h.stage.getByLabel('Email', { exact: false }).first()).toBeVisible(); }
				await expect(label.locator('.req')).toHaveCount(c.required ? 1 : 0);
				if (c.error) { await expect(h.stage.getByRole('alert')).toHaveText('Required'); await expect(h.stage.getByText('We never share it')).toHaveCount(0); } // an error replaces the helper text
				else if (c.helper) await expect(h.stage.getByText('We never share it')).toBeVisible();
				await expect(h.stage.locator('.fg')).toHaveAttribute('data-inline', String(!!c.inline));
				if (c.inline) { const lb = (await label.boundingBox())!, ctl = (await h.stage.locator('.ctl').boundingBox())!; expect(ctl.x).toBeGreaterThan(lb.x + 100); } // label and control side by side
			});
		}
	});

// ───────────────────────────── Icon
test.describe('Icon', () => {
	const names = Object.keys(icons);
	test('the icon set is non-trivial', () => expect(names.length).toBeGreaterThan(30));
	for (const name of names) {
		test(`${name}: 16 and 20px, decorative vs titled`, async ({ h }) => {
			for (const size of [16, 20]) {
				await h.mount('Icon', { name, size, title: false });
				const svg = h.stage.locator('svg.tr-icon');
				await expect(svg).toHaveAttribute('width', String(size));
				await expect(svg).toHaveAttribute('aria-hidden', 'true');
				expect(await svg.evaluate((e) => e.children.length)).toBeGreaterThan(0);
				const b = (await svg.boundingBox())!;
				expect(Math.round(b.width)).toBe(size);
				await h.mount('Icon', { name, size, title: true });
				await expect(h.stage.getByRole('img', { name: 'Icon title' })).toHaveCount(1);
			}
		});
	}
});
