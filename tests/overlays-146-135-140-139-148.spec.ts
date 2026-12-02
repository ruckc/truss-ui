import { test, expect } from './fixtures';

// #146 guards (a browser with the APIs removed behaves like jsdom), #135 Dialog opt-outs, #140 Select groups + label,
// #139 Callout rest/role, #148 ProgressBar meter.

/** Removes the browser APIs jsdom lacks, remembering them so `restore` can put them back. */
const REMOVE = () => {
	const w = window as any;
	const saved: [object, string, PropertyDescriptor][] = [];
	const drop = (target: object, name: string) => {
		const d = Object.getOwnPropertyDescriptor(target, name);
		if (d) { saved.push([target, name, d]); delete (target as any)[name]; }
	};
	drop(HTMLDialogElement.prototype, 'showModal');
	drop(HTMLDialogElement.prototype, 'close');
	drop(HTMLElement.prototype, 'showPopover');
	drop(Element.prototype, 'scrollIntoView');
	drop(window, 'ResizeObserver');
	drop(window, 'matchMedia');
	w.__saved = saved;
};
const RESTORE = () => {
	const w = window as any;
	for (const [t, n, d] of w.__saved ?? []) Object.defineProperty(t, n, d);
	delete w.__saved;
};

const groups = [
	{ group: 'Lifecycle', options: [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Bravo', disabled: true }] },
	{ value: 'solo', label: 'Solo' },
	{ group: 'Minimal', disabled: false, options: [{ value: 'c', label: 'Charlie' }, { value: 'd', label: 'Delta' }] },
	{ group: 'Locked', disabled: true, options: [{ value: 'e', label: 'Echo' }] }
];

test.describe('#146 components mount and open without the browser APIs jsdom lacks', () => {
	test.beforeEach(async ({ h }) => { await h.page.evaluate(REMOVE); });
	test.afterEach(async ({ h }) => { await h.page.evaluate(RESTORE); });

	test('Select opens, filters, picks and closes', async ({ h }) => {
		await h.mount('Select', {}, { props: { ariaLabel: 'Pick', value: undefined } });
		await h.stage.getByRole('combobox').click();
		// a real browser without the Popover API would not hide the element; this one still does, so assert on the DOM
		await expect(h.stage.locator('[role=listbox]')).toBeAttached();
		await h.stage.getByRole('option', { name: 'Alpha', includeHidden: true }).dispatchEvent('click');
		await expect(h.stage.locator('[role=listbox]')).toHaveCount(0);
	});

	test('Popover opens (fixed and in-flow) and closes on Escape', async ({ h }) => {
		for (const fixed of [true, false]) {
			await h.mount('PopoverLab', { fixed });
			await h.stage.getByTestId('pop-trigger').click();
			await expect(h.stage.getByTestId('pop-body')).toBeAttached();
			await h.page.keyboard.press('Escape');
			await expect(h.stage.getByTestId('pop-body')).toHaveCount(0);
		}
	});

	test('Dialog opens, fires close and reopens through the open attribute', async ({ h }) => {
		await h.mount('Dialog', {}, { fns: { onclose: "(ev) => () => ev('closed')" } });
		const d = h.stage.locator('dialog');
		await expect(d).toHaveAttribute('open', '');
		await h.stage.getByRole('button', { name: 'Close dialog' }).click();
		await expect(d).not.toHaveAttribute('open', '');
		await expect.poll(async () => (await h.events('closed')).length).toBe(1);
		await h.set('open', true);
		await expect(d).toHaveAttribute('open', '');
	});

	test('Dialog closes on Escape through its own keydown when there is no native modal', async ({ h }) => {
		await h.mount('Dialog', {}, { bind: ['open'] });
		await h.stage.locator('dialog').evaluate((d) => d.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })));
		await expect(h.stage.locator('dialog')).not.toHaveAttribute('open', '');
		expect(await h.val('open')).toBe(false);
	});

	test('the env helpers fall back quietly', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const env = (window as any).__h.lib.env;
			const el = document.createElement('div');
			document.body.append(el);
			let calls = 0;
			const stop = env.observeResize(el, () => calls++);
			stop();
			const unwatch = env.watchMedia('(min-width: 1px)', () => {});
			unwatch();
			env.scrollIntoViewIfPossible(el);
			env.scrollIntoViewIfPossible(null);
			env.showTopLayer(el);
			const d = document.createElement('dialog');
			env.closeModal(d); // closed dialog without close(): nothing happens
			el.remove();
			return { media: env.mediaMatches('(min-width: 1px)'), calls };
		});
		expect(r).toEqual({ media: false, calls: 0 });
	});
});

test.describe('env helpers with the browser APIs present', () => {
	test('observe, watch and match through the real APIs', async ({ h }) => {
		const r = await h.page.evaluate(async () => {
			const env = (window as any).__h.lib.env;
			const el = document.createElement('div');
			el.style.width = '10px';
			document.body.append(el);
			let sizes = 0;
			const stop = env.observeResize(el, () => sizes++);
			// the first observation arrives after a layout: wait for it (a fixed 50ms was not enough on a busy CI runner)
			for (let t = 0; t < 100 && !sizes; t++) await new Promise((res) => setTimeout(res, 20));
			stop();
			const seen: boolean[] = [];
			const unwatch = env.watchMedia('(min-width: 1px)', (m: boolean) => seen.push(m));
			unwatch();
			const d = document.createElement('dialog');
			document.body.append(d);
			env.openModal(d);
			// a change event reaches the subscriber
			const real = window.matchMedia;
			let fire: any;
			(window as any).matchMedia = () => ({ addEventListener: (_: string, f: any) => (fire = f), removeEventListener: () => {} });
			const got: boolean[] = [];
			const off = env.watchMedia('(x)', (m: boolean) => got.push(m));
			fire({ matches: true });
			off();
			window.matchMedia = real;
			seen.push(...got);
			const wasOpen = d.open;
			env.closeModal(d);
			d.remove();
			el.remove();
			return { seen, sizes: sizes > 0, media: env.mediaMatches('(min-width: 1px)'), wasOpen, isOpen: d.open };
		});
		expect(r).toEqual({ seen: [true], sizes: true, media: true, wasOpen: true, isOpen: false });
	});
});

test.describe('#146 the testing setup (installDomStubs)', () => {
	test('stubs a bare global, and leaves real APIs alone', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { installDomStubs } = (window as any).__h.lib.testing;
			const g: any = { HTMLDialogElement: { prototype: {} }, HTMLElement: { prototype: {} }, Element: { prototype: {} } };
			installDomStubs(g);
			installDomStubs(g); // idempotent
			const d = document.createElement('dialog');
			let closed = 0;
			d.addEventListener('close', () => closed++);
			g.HTMLDialogElement.prototype.showModal.call(d);
			const openAfterShow = d.hasAttribute('open');
			g.HTMLDialogElement.prototype.show.call(d);
			g.HTMLDialogElement.prototype.close.call(d, 'done');
			g.HTMLDialogElement.prototype.close.call(d); // already closed: no second event
			g.HTMLDialogElement.prototype.show.call(d);
			g.HTMLDialogElement.prototype.close.call(d); // no return value given: it is left alone
			const p = document.createElement('div');
			g.HTMLElement.prototype.showPopover.call(p);
			const shown = p.hasAttribute('data-popover-open');
			const toggledOff = g.HTMLElement.prototype.togglePopover.call(p);
			const toggledOn = g.HTMLElement.prototype.togglePopover.call(p);
			g.HTMLElement.prototype.hidePopover.call(p);
			const ro = new g.ResizeObserver(() => {});
			ro.observe(); ro.unobserve(); ro.disconnect();
			const io = new g.IntersectionObserver(() => {});
			io.observe(); io.unobserve(); io.disconnect();
			const mm = g.matchMedia('(x)');
			mm.addEventListener(); mm.removeEventListener(); mm.addListener(); mm.removeListener();
			return {
				openAfterShow, closed, rv: d.returnValue, shown, toggledOff, toggledOn, hidden: !p.hasAttribute('data-popover-open'),
				scroll: g.Element.prototype.scrollIntoView(), anims: g.Element.prototype.getAnimations(), io: io.takeRecords(), mm: [mm.matches, mm.media, mm.dispatchEvent()],
				bare: (() => { const b: any = {}; installDomStubs(b); return typeof b.matchMedia; })(),
				realKept: window.matchMedia === (window as any).matchMedia && typeof HTMLDialogElement.prototype.showModal === 'function'
			};
		});
		expect(r).toEqual({
			openAfterShow: true, closed: 2, rv: 'done', shown: true, toggledOff: false, toggledOn: true, hidden: true,
			scroll: undefined, anims: [], io: [], mm: [false, '(x)', false], bare: 'function', realKept: true
		});
	});
});

test.describe('#135 Dialog opt-outs', () => {
	const esc = (h: any) => h.page.keyboard.press('Escape');
	const veto = { beforeclose: "(ev) => (reason) => { ev('beforeclose', reason); return false; }" };
	const allow = { beforeclose: "(ev) => (reason) => { ev('beforeclose', reason); }" };

	test('closable={false} hides the X button', async ({ h }) => {
		await h.mount('Dialog', {}, { props: { closable: false } });
		await expect(h.stage.getByRole('button', { name: 'Close dialog' })).toHaveCount(0);
		await h.mount('Dialog', {});
		await expect(h.stage.getByRole('button', { name: 'Close dialog' })).toHaveCount(1);
	});

	test('closeOnBackdrop={false} ignores backdrop clicks; the default closes', async ({ h }) => {
		await h.mount('Dialog', {}, { props: { closeOnBackdrop: false }, bind: ['open'] });
		await h.page.mouse.click(5, 5);
		await expect(h.stage.locator('dialog')).toHaveAttribute('open', '');
		expect(await h.val('open')).toBe(true);
		await h.mount('Dialog', {}, { bind: ['open'] });
		await h.page.mouse.click(5, 5);
		await expect(h.stage.locator('dialog')).not.toHaveAttribute('open', '');
	});

	test('closeOnEscape={false} keeps the dialog open and still uses up the Escape', async ({ h }) => {
		await h.mount('Dialog', {}, { props: { closeOnEscape: false }, bind: ['open'] });
		await esc(h);
		await esc(h);
		await h.settle(100);
		await expect(h.stage.locator('dialog')).toHaveAttribute('open', '');
		expect(await h.val('open')).toBe(true);
	});

	test('Escape closes by default', async ({ h }) => {
		await h.mount('Dialog', {}, { bind: ['open'] });
		await esc(h);
		await expect(h.stage.locator('dialog')).not.toHaveAttribute('open', '');
		await expect.poll(() => h.val('open')).toBe(false);
	});

	test('beforeclose can veto Escape, the X button and the backdrop; each reports its reason', async ({ h }) => {
		await h.mount('Dialog', {}, { bind: ['open'], fns: veto });
		await esc(h);
		await esc(h);
		await h.stage.getByRole('button', { name: 'Close dialog' }).click();
		await h.page.mouse.click(5, 5);
		await h.settle(100);
		await expect(h.stage.locator('dialog')).toHaveAttribute('open', '');
		expect(await h.val('open')).toBe(true);
		expect((await h.events('beforeclose')).map((e) => e.args[0])).toEqual(['escape', 'escape', 'close-button', 'backdrop']);
	});

	test('beforeclose returning nothing lets the close through', async ({ h }) => {
		await h.mount('Dialog', {}, { bind: ['open'], fns: allow });
		await h.stage.getByRole('button', { name: 'Close dialog' }).click();
		await expect(h.stage.locator('dialog')).not.toHaveAttribute('open', '');
		expect((await h.events('beforeclose')).map((e) => e.args[0])).toEqual(['close-button']);
	});

	test('a non-keyboard close request (the cancel event) honours closeOnEscape and beforeclose', async ({ h }) => {
		await h.mount('Dialog', {}, { props: { closeOnEscape: false }, bind: ['open'] });
		const cancelled = await h.page.evaluate(() => {
			const e = new Event('cancel', { cancelable: true });
			document.querySelector('dialog')!.dispatchEvent(e);
			return e.defaultPrevented;
		});
		expect(cancelled).toBe(true);
		await h.mount('Dialog', {}, { bind: ['open'], fns: veto });
		const vetoed = await h.page.evaluate(() => {
			const e = new Event('cancel', { cancelable: true });
			document.querySelector('dialog')!.dispatchEvent(e);
			return e.defaultPrevented;
		});
		expect(vetoed).toBe(true);
		await h.mount('Dialog', {}, { bind: ['open'] });
		const allowed = await h.page.evaluate(() => {
			const e = new Event('cancel', { cancelable: true });
			document.querySelector('dialog')!.dispatchEvent(e);
			return e.defaultPrevented;
		});
		expect(allowed).toBe(false);
	});
});

test.describe('#140 Select option groups and label + ariaLabel', () => {
	test('groups render role=group labelled by their heading; plain options mix in', async ({ h }) => {
		await h.mount('Select', {}, { props: { options: groups, ariaLabel: 'Kind', value: undefined } });
		await h.stage.getByRole('combobox').click();
		const lb = h.stage.getByRole('listbox');
		await expect(lb.getByRole('group')).toHaveCount(3);
		await expect(lb.getByRole('group', { name: 'Lifecycle' }).getByRole('option')).toHaveText(['Alpha', 'Bravo']);
		await expect(lb.getByRole('group', { name: 'Minimal' }).getByRole('option')).toHaveText(['Charlie', 'Delta']);
		await expect(lb.getByRole('option', { name: 'Solo' })).toBeVisible();
		expect(await h.audit()).toEqual([]);
	});

	test('keyboard navigation skips headers and disabled options, and spans groups', async ({ h }) => {
		await h.mount('Select', {}, { props: { options: groups, ariaLabel: 'Kind', value: undefined, searchable: false } });
		await h.stage.getByRole('combobox').click();
		const active = () => h.stage.locator('[role=option][data-active=true]');
		await expect(active()).toHaveText('Alpha');
		await h.page.keyboard.press('ArrowDown'); // Bravo is disabled
		await expect(active()).toHaveText('Solo');
		await h.page.keyboard.press('ArrowDown');
		await expect(active()).toHaveText('Charlie');
		await h.page.keyboard.press('End');
		await expect(active()).toHaveText('Echo');
		await h.page.keyboard.press('Home');
		await expect(active()).toHaveText('Alpha');
		await h.page.keyboard.press('ArrowUp'); // wraps past the last (disabled group) back to a selectable one
		await expect(active()).not.toHaveText('Echo');
	});

	test('choosing in a group sets the value; a group disabled flag disables its options; the selected label shows', async ({ h }) => {
		await h.mount('Select', {}, { props: { options: groups, ariaLabel: 'Kind', value: undefined }, bind: ['value'], fns: { onchange: "(ev) => (v) => ev('change', v)" } });
		const cb = h.stage.getByRole('combobox');
		await cb.click();
		await expect(h.stage.getByRole('option', { name: 'Echo' })).toHaveAttribute('aria-disabled', 'true');
		await h.stage.getByRole('option', { name: 'Echo' }).dispatchEvent('click'); // disabled: ignored
		await expect(h.stage.getByRole('listbox')).toBeVisible();
		await h.stage.getByRole('option', { name: 'Delta' }).click();
		await expect(cb).toContainText('Delta');
		expect(await h.val('value')).toBe('d');
		await cb.click(); // reopening starts on the selected option, in its group
		await expect(h.stage.locator('[role=option][data-active=true]')).toHaveText('Delta');
	});

	test('filtering drops empty groups and shows "No matches" when nothing is left', async ({ h }) => {
		await h.mount('Select', {}, { props: { options: groups, ariaLabel: 'Kind', value: undefined } });
		await h.stage.getByRole('combobox').click();
		await h.page.keyboard.type('char');
		await expect(h.stage.getByRole('group')).toHaveCount(1);
		await expect(h.stage.getByRole('group', { name: 'Minimal' }).getByRole('option')).toHaveText(['Charlie']);
		await h.page.keyboard.type('zzz');
		await expect(h.stage.getByText('No matches')).toBeVisible();
	});

	test('ariaLabel wins over a visible label for the accessible name; label alone still names it', async ({ h }) => {
		await h.mount('Select', {}, { props: { label: 'Distribution', ariaLabel: 'WSL distro' } });
		await expect(h.stage.getByText('Distribution')).toBeVisible();
		await expect(h.stage.getByRole('combobox', { name: 'WSL distro', exact: true })).toBeVisible();
		await h.stage.getByRole('combobox').click();
		await expect(h.stage.getByRole('listbox', { name: 'WSL distro' })).toBeVisible();
		await h.page.keyboard.press('Escape');
		await h.mount('Select', {}, { props: { label: 'Distribution', ariaLabel: undefined } });
		await expect(h.stage.getByRole('combobox', { name: 'Distribution' })).toBeVisible();
	});
});

test.describe('#139 Callout rest attributes and role', () => {
	test('forwards data-* / id / class and merges class', async ({ h }) => {
		await h.mount('Callout', { intent: 'warning' }, { props: { 'data-testid': 'update-banner', 'data-phase': 'ready', id: 'cb', class: 'mine' } });
		const c = h.stage.getByTestId('update-banner');
		await expect(c).toHaveAttribute('data-phase', 'ready');
		await expect(c).toHaveAttribute('id', 'cb');
		await expect(c).toHaveClass(/co/);
		await expect(c).toHaveClass(/mine/);
		await expect(c).toHaveAttribute('data-intent', 'warning');
	});

	test('role defaults by intent and can be overridden', async ({ h }) => {
		for (const [intent, role] of [['danger', 'alert'], ['warning', 'alert'], ['success', 'note'], ['primary', 'note'], ['neutral', 'note']]) {
			await h.mount('Callout', { intent });
			await expect(h.stage.locator('.co')).toHaveAttribute('role', role);
		}
		await h.mount('Callout', { intent: 'warning' }, { props: { role: 'status' } });
		await expect(h.stage.getByRole('status')).toHaveCount(1);
		await expect(h.stage.getByRole('alert')).toHaveCount(0);
		await h.mount('Callout', { intent: 'primary' }, { props: { role: 'alert' } });
		await expect(h.stage.getByRole('alert')).toHaveCount(1);
	});
});

test.describe('#148 ProgressBar role=meter and valueText', () => {
	test('a meter with a value carries aria-valuetext', async ({ h }) => {
		await h.mount('ProgressBar', {}, { props: { role: 'meter', value: 6, valueText: '12,000 of 200,000 tokens', label: 'Context window usage' } });
		const m = h.stage.getByRole('meter', { name: 'Context window usage' });
		await expect(m).toHaveAttribute('aria-valuetext', '12,000 of 200,000 tokens');
		await expect(m).toHaveAttribute('aria-valuenow', '6');
		await expect(h.stage.getByRole('progressbar')).toHaveCount(0);
		expect(await h.audit()).toEqual([]);
	});

	test('an unlabelled meter is named "Meter"; a progressbar keeps "Progress" and has no valuetext by default', async ({ h }) => {
		await h.mount('ProgressBar', {}, { props: { role: 'meter', value: 40 } });
		await expect(h.stage.getByRole('meter', { name: 'Meter' })).toBeVisible();
		await h.mount('ProgressBar', {}, { props: { value: 40 } });
		const p = h.stage.getByRole('progressbar', { name: 'Progress' });
		await expect(p).toBeVisible();
		await expect(p).not.toHaveAttribute('aria-valuetext', /.*/);
	});

	test('a meter without a value stays an indeterminate progressbar; valueText still applies to progressbars', async ({ h }) => {
		await h.mount('ProgressBar', {}, { props: { role: 'meter', value: undefined } });
		await expect(h.stage.getByRole('meter')).toHaveCount(0);
		await expect(h.stage.getByRole('progressbar')).toHaveAttribute('aria-busy', 'true');
		await h.mount('ProgressBar', {}, { props: { value: 25, valueText: 'Step 1 of 4' } });
		await expect(h.stage.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Step 1 of 4');
	});
});
