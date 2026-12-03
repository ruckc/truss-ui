import { test, expect } from './fixtures';

// #342 (optional part): createPwa, the page side of a PWA: install prompt, online state, installed, update ready. The store is driven through
// `__h.lib.pwaMod` with synthetic events and a fake service worker registration (no real worker is registered on the harness page).

/** Installs fakes on `window.__pwaT`: a registration and worker factory, and a call log. */
const setup = (h: { page: import('@playwright/test').Page }) =>
	h.page.evaluate(() => {
		const log: string[] = [];
		class Worker extends EventTarget {
			state = 'installing';
			postMessage(m: unknown) { log.push(`post:${JSON.stringify(m)}`); }
		}
		class Reg extends EventTarget {
			waiting: Worker | null = null;
			active: Worker | null = new Worker();
			installing: Worker | null = null;
			fail = false;
			update() { log.push('update'); return this.fail ? Promise.reject(new Error('offline')) : Promise.resolve(); }
		}
		(window as any).__pwaT = { log, Worker, Reg, mod: (window as any).__h.lib.pwaMod };
	});

test.describe('createPwa', () => {
	test('install prompt: kept, shown once, then gone; appinstalled marks it installed', async ({ h }) => {
		await setup(h);
		const r = await h.page.evaluate(async () => {
			const { mod } = (window as any).__pwaT;
			const pwa = mod.createPwa({ registration: false });
			const out: unknown[] = [pwa.canInstall, await pwa.install()];
			const stop = pwa.start();
			out.push(pwa.start() === stop, pwa.online, pwa.installed);
			const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'accepted' }) });
			dispatchEvent(e);
			out.push(e.defaultPrevented, pwa.canInstall, await pwa.install(), pwa.canInstall, await pwa.install());
			dispatchEvent(new Event('appinstalled'));
			out.push(pwa.installed);
			stop();
			stop();
			return out;
		});
		expect(r).toEqual([false, null, true, true, false, true, true, 'accepted', false, null, true]);
	});

	test('online / offline, and stop() removes the listeners', async ({ h }) => {
		await setup(h);
		const r = await h.page.evaluate(() => {
			const pwa = (window as any).__pwaT.mod.createPwa({ registration: false });
			const stop = pwa.start();
			dispatchEvent(new Event('offline'));
			const a = pwa.online;
			dispatchEvent(new Event('online'));
			const b = pwa.online;
			stop();
			dispatchEvent(new Event('offline'));
			const restarted = pwa.start() !== stop;
			return [a, b, pwa.online, restarted];
		});
		expect(r).toEqual([false, true, true, true]);
	});

	test('installed follows the standalone display mode', async ({ h }) => {
		await setup(h);
		const r = await h.page.evaluate(() => {
			const real = window.matchMedia;
			const mq = Object.assign(new EventTarget(), { matches: true });
			window.matchMedia = (() => mq) as any;
			try {
				const pwa = (window as any).__pwaT.mod.createPwa({ registration: false });
				const stop = pwa.start();
				const out = [pwa.installed];
				mq.dispatchEvent(Object.assign(new Event('change'), { matches: false }));
				out.push(pwa.installed);
				stop();
				return out;
			} finally {
				window.matchMedia = real;
			}
		});
		expect(r).toEqual([true, false]);
	});

	test('a worker already waiting is an update: onupdate gets apply, which posts skip-waiting and reloads on controllerchange', async ({ h }) => {
		await setup(h);
		const r = await h.page.evaluate(async () => {
			const { mod, Reg, Worker, log } = (window as any).__pwaT;
			const reg = new Reg();
			reg.waiting = new Worker();
			let apply: (() => void) | undefined;
			const pwa = mod.createPwa({ registration: () => reg, onupdate: (a: () => void) => { log.push('onupdate'); apply = a; }, reload: () => log.push('reload'), checkEvery: 0 });
			pwa.applyUpdate(); // nothing ready yet: no-op
			const stop = pwa.start();
			await new Promise((res) => setTimeout(res, 20));
			navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); // not applying: ignored
			const ready = pwa.updateReady;
			apply!();
			navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));
			navigator.serviceWorker.dispatchEvent(new Event('controllerchange')); // once
			pwa.notifyUpdate(() => log.push('second')); // the first report wins
			stop();
			return { ready, log: [...log] };
		});
		expect(r.ready).toBe(true);
		expect(r.log).toEqual(['onupdate', 'post:{"type":"skip-waiting"}', 'reload']);
	});

	test('updatefound: a worker that reaches "installed" while another is active is an update; the first install is not', async ({ h }) => {
		await setup(h);
		const r = await h.page.evaluate(async () => {
			const { mod, Reg, Worker, log } = (window as any).__pwaT;
			const reg = new Reg();
			const pwa = mod.createPwa({ onupdate: () => log.push('onupdate'), skipWaitingMessage: 'SKIP', checkEvery: 0 });
			const stop = pwa.watch(reg);
			reg.dispatchEvent(new Event('updatefound')); // nothing installing
			const w = new Worker();
			reg.installing = w;
			reg.dispatchEvent(new Event('updatefound'));
			w.state = 'activating';
			w.dispatchEvent(new Event('statechange'));
			const early = pwa.updateReady;
			// first install: no active worker, so no update
			reg.active = null;
			reg.waiting = w;
			w.state = 'installed';
			w.dispatchEvent(new Event('statechange'));
			const firstInstall = pwa.updateReady;
			reg.active = new Worker();
			w.dispatchEvent(new Event('statechange'));
			pwa.applyUpdate();
			stop();
			return { early, firstInstall, ready: pwa.updateReady, log: [...log] };
		});
		expect(r).toEqual({ early: false, firstInstall: false, ready: true, log: ['onupdate', 'post:"SKIP"'] });
	});

	test('checks for a new version every checkEvery ms and when the tab becomes visible; a failed check is ignored', async ({ h }) => {
		await setup(h);
		const r = await h.page.evaluate(async () => {
			const { mod, Reg, log } = (window as any).__pwaT;
			const reg = new Reg();
			reg.fail = true;
			const pwa = mod.createPwa({ checkEvery: 30 });
			const stop = pwa.watch(reg);
			await new Promise((res) => setTimeout(res, 100));
			const polled = log.filter((x: string) => x === 'update').length;
			stop();
			log.length = 0;
			const pwa2 = mod.createPwa({ checkEvery: 0 });
			const stop2 = pwa2.watch(reg);
			document.dispatchEvent(new Event('visibilitychange'));
			await new Promise((res) => setTimeout(res, 50));
			const onVisible = log.length;
			stop2();
			document.dispatchEvent(new Event('visibilitychange'));
			await new Promise((res) => setTimeout(res, 20));
			return { polled, onVisible, after: log.length, visible: document.visibilityState };
		});
		expect(r.polled).toBeGreaterThanOrEqual(2);
		expect(r.visible).toBe('visible');
		expect(r.onVisible).toBe(1);
		expect(r.after).toBe(1);
	});

	test('the registration source: a throwing or empty one is ignored, and one that resolves after stop() is not watched', async ({ h }) => {
		await setup(h);
		const r = await h.page.evaluate(async () => {
			const { mod, Reg, Worker, log } = (window as any).__pwaT;
			const tick = () => new Promise((res) => setTimeout(res, 20));
			const a = mod.createPwa({ registration: () => { throw new Error('no sw'); }, onupdate: () => log.push('a') });
			a.start()();
			const b = mod.createPwa({ registration: () => null, onupdate: () => log.push('b') });
			const stopB = b.start();
			const reg = new Reg();
			reg.waiting = new Worker();
			let resolve!: (r: unknown) => void;
			const c = mod.createPwa({ registration: () => new Promise((res) => (resolve = res)), onupdate: () => log.push('c'), checkEvery: 0 });
			const stopC = c.start();
			await tick();
			stopC();
			resolve(reg);
			await tick();
			// the default source (navigator.serviceWorker.ready) never settles without a registered worker: nothing happens
			const d = mod.createPwa({ onupdate: () => log.push('d') });
			const stopD = d.start();
			await tick();
			stopB();
			stopD();
			return [...log];
		});
		expect(r).toEqual([]);
	});

	test('the default update prompt is a toast with a Reload action', async ({ h }) => {
		await setup(h);
		await h.mount('AppShell'); // renders the Toaster
		await h.page.evaluate(() => {
			const { mod, log } = (window as any).__pwaT;
			const pwa = mod.createPwa({ registration: false });
			pwa.notifyUpdate(() => log.push('applied'));
		});
		await expect(h.page.getByText('New version available', { exact: true })).toBeVisible();
		await h.page.getByRole('button', { name: 'Reload' }).click();
		expect(await h.page.evaluate(() => (window as any).__pwaT.log)).toEqual(['applied']);
	});
});
