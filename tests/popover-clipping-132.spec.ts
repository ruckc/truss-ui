import { test, expect, type Harness } from './fixtures';
import type { Locator } from '@playwright/test';

// #132: field and menu popovers are not clipped by overflow: hidden / scrolling ancestors.

type Open = (h: Harness) => Locator;
const OPEN: Record<string, Open> = {
	Select: (h) => h.page.getByRole('combobox', { name: 'Type' }),
	SplitButton: (h) => h.page.getByRole('button', { name: /More Run options/ }),
	ColorPicker: (h) => h.page.getByRole('button', { name: 'Open Foreground color picker', exact: true }),
	Combobox: (h) => h.page.getByRole('combobox', { name: 'Person' }),
	MultiSelect: (h) => h.page.getByRole('combobox', { name: 'Tags' }),
	DatePicker: (h) => h.page.getByRole('button', { name: 'Choose date', exact: true }),
	DateRangePicker: (h) => h.page.getByRole('button', { name: 'Choose date range' }),
	DateTimeRangePicker: (h) => h.page.getByRole('button', { name: 'Choose date and time range' }),
	TimePicker: (h) => h.page.getByRole('button', { name: 'Choose time' }),
	DurationInput: (h) => h.page.getByRole('button', { name: 'Edit duration' }),
	MenuButton: (h) => h.page.getByRole('button', { name: 'Actions' }),
	DataTable: (h) => h.page.getByRole('button', { name: 'Copy / Export' })
};
const HOSTS = ['card', 'scroller', 'drawer', 'dialog'] as const;

const popover = (h: Harness) => h.page.locator('.tr-popover[data-tr-popover]').last();
const open = async (h: Harness, comp: string, host: string, extra: Record<string, unknown> = {}) => {
	await h.mount('ClipLab', { comp, host, ...extra });
	const trigger = OPEN[comp](h);
	await trigger.click();
	const pop = popover(h);
	await expect(pop).toBeVisible();
	await h.animations(); // the rise animation
	return { trigger, pop };
};
/** The popover is fully inside the viewport and the topmost thing at a point near its bottom edge. */
const expectUnclipped = async (h: Harness, pop: Locator) => {
	const b = (await pop.boundingBox())!;
	const vp = h.page.viewportSize()!;
	expect(b.x).toBeGreaterThanOrEqual(0);
	expect(b.y).toBeGreaterThanOrEqual(0);
	expect(b.x + b.width).toBeLessThanOrEqual(vp.width + 0.5);
	expect(b.y + b.height).toBeLessThanOrEqual(vp.height + 0.5);
	for (const fx of [0.5, 0.1, 0.9]) {
		const inside = await pop.evaluate((el, [x, y]) => {
			const t = document.elementFromPoint(x, y);
			return !!t && el.contains(t);
		}, [b.x + b.width * fx, b.y + b.height - 4] as const);
		expect(inside).toBe(true);
	}
	return b;
};

test.describe('popovers escape clipping ancestors (#132)', () => {
	for (const comp of Object.keys(OPEN)) {
		for (const host of HOSTS) {
			test(`${comp} in a ${host}`, async ({ h }) => {
				const { pop } = await open(h, comp, host);
				await expectUnclipped(h, pop);
				await h.page.keyboard.press('Escape');
			});
		}
	}

	test('a Select listbox hangs below a short card, wider than nothing, and matches the field width', async ({ h }) => {
		const { trigger, pop } = await open(h, 'Select', 'card');
		const hb = (await h.page.getByTestId('host').boundingBox())!;
		const t = (await trigger.boundingBox())!;
		const b = (await pop.boundingBox())!;
		expect(b.y + b.height).toBeGreaterThan(hb.y + hb.height);
		expect(Math.abs(b.width - t.width)).toBeLessThan(1.5);
		expect(Math.abs(b.x - t.x)).toBeLessThan(1.5);
	});

	test('Select inside a modal dialog: the listbox is on top and an option can be picked', async ({ h }) => {
		const { trigger } = await open(h, 'Select', 'dialog');
		await h.page.getByRole('option', { name: 'Option 3' }).click();
		await expect(trigger).toContainText('Option 3');
		await expect(popover(h)).toHaveCount(0);
		await expect(trigger).toBeFocused();
	});

	for (const comp of Object.keys(OPEN)) {
		test(`${comp} flips above near the viewport bottom`, async ({ h }) => {
			const vp = h.page.viewportSize()!;
			await h.mount('ClipLab', { comp, host: 'bare', hostH: 40 });
			const y0 = (await OPEN[comp](h).boundingBox())!.y;
			await h.mount('ClipLab', { comp, host: 'bare', hostH: 40, pad: vp.height - y0 - 60 });
			const trigger = OPEN[comp](h);
			await trigger.click();
			const pop = popover(h);
			await expect(pop).toBeVisible();
			await h.settle(120);
			const t = (await trigger.boundingBox())!;
			const b = await expectUnclipped(h, pop);
			expect(b.y + b.height).toBeLessThanOrEqual(t.y + t.height + 2); // above the trigger, not below it
		});
	}

	for (const comp of ['Select', 'ColorPicker', 'MenuButton', 'DatePicker']) {
		test(`${comp} follows its anchor while an ancestor scrolls`, async ({ h }) => {
			const { trigger, pop } = await open(h, comp, 'scrollbox', { hostH: 300 });
			const gap = async () => (await pop.boundingBox())!.y - (await trigger.boundingBox())!.y;
			const before = await gap();
			const y0 = (await trigger.boundingBox())!.y;
			await h.page.getByTestId('host').evaluate((el) => (el.scrollTop = 30));
			await expect.poll(async () => (await trigger.boundingBox())!.y).toBeCloseTo(y0 - 30, 0);
			await expect.poll(async () => Math.abs((await gap()) - before)).toBeLessThan(1.5);
		});
	}

	test('the popover keeps its markers and owner chain', async ({ h }) => {
		const { pop } = await open(h, 'Select', 'card');
		await expect(pop).toHaveAttribute('data-tr-popover', '');
		await expect(pop).toHaveAttribute('popover', 'manual');
		const owner = await pop.getAttribute('data-tr-owner');
		expect(await h.page.evaluate((id) => !!document.getElementById(id!), owner)).toBe(true);
	});
});

test.describe('Card clips only its media (#132)', () => {
	test('the card no longer clips, the media wrapper keeps the rounded top corners', async ({ h }) => {
		await h.mount('Card', { kind: 'static', elevation: 1, padding: 'md', media: true, children: true });
		expect(await h.stage.locator('.card').evaluate((el) => getComputedStyle(el).overflow)).toBe('visible');
		const m = await h.stage.locator('.media').evaluate((el) => {
			const s = getComputedStyle(el);
			return { o: s.overflow, tl: s.borderTopLeftRadius, tr: s.borderTopRightRadius, bl: s.borderBottomLeftRadius, br: s.borderBottomRightRadius };
		});
		expect(m.o).toBe('hidden');
		expect(parseFloat(m.tl)).toBeGreaterThan(0);
		expect(m.tr).toBe(m.tl);
		expect(m.bl).toBe('0px');
		expect(m.br).toBe('0px');
		expect(await h.audit()).toEqual([]);
	});
});

test.describe('ColorPicker swatch name (#132)', () => {
	test('includes the label and falls back without one', async ({ h }) => {
		await h.mount('ColorPicker', { label: true, value: '#336699' });
		await expect(h.stage.getByRole('button', { name: 'Open Color color picker', exact: true })).toBeVisible();
		await h.mount('ColorPicker', { label: false, value: '#336699' });
		await expect(h.stage.getByRole('button', { name: 'Open color picker', exact: true })).toBeVisible();
	});
});
