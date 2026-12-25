import { test, expect } from './fixtures';

// #412: a text glyph (an emoji, a letter) as an icon, `{ text: '📜' }`, anywhere an IconSource is accepted.

const glyph = (h: any) => h.stage.locator('svg.tr-icon-text').first();

test.describe('Icon with a text glyph (#412)', () => {
	for (const size of [16, 20, 32])
		test(`renders at the icon size (${size}px), centred in its box, decorative`, async ({ h }) => {
			await h.mount('Icon', { kind: 'text', size });
			const svg = glyph(h);
			await expect(svg).toHaveAttribute('aria-hidden', 'true');
			await expect(svg).not.toHaveAttribute('role', /./);
			await expect(svg.locator('text')).toHaveText('📜');
			const b = (await svg.boundingBox())!;
			expect(b.width).toBe(size);
			expect(b.height).toBe(size);
			// the glyph is centred on the 16-unit grid and sized from it
			const g = await svg.locator('text').evaluate((t: SVGTextElement) => { const r = t.getBBox(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2, w: r.width }; });
			expect(Math.abs(g.cx - 8)).toBeLessThanOrEqual(0.75);
			expect(Math.abs(g.cy - 8)).toBeLessThanOrEqual(2);
			expect(g.w).toBeGreaterThan(8);
			expect(await h.audit()).toEqual([]);
		});

	test('with a title it is an image named by the title', async ({ h }) => {
		await h.mount('Icon', { kind: 'text', title: true });
		const svg = glyph(h);
		await expect(svg).toHaveAttribute('role', 'img');
		await expect(svg).not.toHaveAttribute('aria-hidden', /./);
		await expect(h.stage.getByRole('img', { name: 'Icon title' })).toHaveCount(1);
	});

	test('a letter takes the text colour, and the text is escaped (never markup)', async ({ h }) => {
		await h.mount('Icon', { kind: 'text', text: 'A' });
		const fill = await glyph(h).locator('text').evaluate((t: SVGTextElement) => [getComputedStyle(t).fill, getComputedStyle(t).color]);
		expect(fill[0]).toBe(fill[1]);
		await h.mount('Icon', { kind: 'text', text: '<b data-x>x</b>' });
		await expect(glyph(h).locator('text')).toHaveText('<b data-x>x</b>');
		await expect(h.stage.locator('[data-x]')).toHaveCount(0);
	});

	test('lines up with a drawn icon of the same size in a button', async ({ h }) => {
		await h.mount('Button', { icon: true, iconKind: 'text', label: true });
		const svg = h.stage.locator('svg.tr-icon-text');
		await expect(svg).toHaveCount(1);
		const b = (await svg.boundingBox())!;
		await h.mount('Button', { icon: true, label: true });
		const d = (await h.stage.locator('svg.tr-icon').first().boundingBox())!;
		expect(b).toEqual(d);
	});
});

test.describe('NavList with text-glyph icons (#412)', () => {
	const items = [
		{ label: 'Charters', href: '#charters', icon: { text: '📜' }, current: true },
		{ label: 'People', href: '#people', icon: { text: '👤' } },
		{ label: 'Places', href: '#places', icon: 'home' }
	];
	const link = (h: any, name: string) => h.stage.getByRole('link', { name, exact: true });

	test('each link shows its glyph at icon size before the label, which is the name', async ({ h }) => {
		await h.page.setViewportSize({ width: 1000, height: 600 });
		await h.mount('NavList', {}, { props: { label: 'Types', items, collapseLabelBelow: 640 } });
		await expect(link(h, 'Charters').locator('svg.tr-icon-text text')).toHaveText('📜');
		await expect(link(h, 'People')).toHaveAccessibleName('People');
		const glyphBox = (await link(h, 'Charters').locator('svg.tr-icon-text').boundingBox())!;
		const drawn = (await link(h, 'Places').locator('svg.tr-icon').boundingBox())!;
		expect(glyphBox.width).toBe(drawn.width);
		expect(glyphBox.height).toBe(drawn.height);
		expect(Math.abs(glyphBox.y - drawn.y)).toBeLessThanOrEqual(0.5);
		expect((await link(h, 'Charters').locator('.lbl').boundingBox())!.width).toBeGreaterThan(20);
	});

	test('compact mode (icon only below collapseLabelBelow) works with a glyph: the label stays the name and becomes the tooltip', async ({ h }) => {
		await h.page.setViewportSize({ width: 500, height: 600 });
		await h.mount('NavList', {}, { props: { label: 'Types', items, collapseLabelBelow: 640 } });
		const charters = link(h, 'Charters');
		expect((await charters.locator('.lbl').boundingBox())!.width).toBeLessThanOrEqual(1);
		await expect(charters.locator('svg.tr-icon-text')).toBeVisible();
		await expect(charters).toHaveAccessibleName('Charters');
		await expect(link(h, 'People')).toHaveAccessibleName('People');
		await charters.focus();
		await h.page.keyboard.press('Tab');
		await expect(h.page.locator('.tr-tip, [role=tooltip]').first()).toContainText('People');
		// the glyph is centred in the square link like a drawn icon
		const l = (await charters.boundingBox())!, g = (await charters.locator('svg.tr-icon-text').boundingBox())!;
		expect(Math.abs(l.x + l.width / 2 - (g.x + g.width / 2))).toBeLessThanOrEqual(1);
		expect(await h.audit()).toEqual([]);
	});
});
