// The page side of a progressive web app: the install prompt (`beforeinstallprompt`), the online state, whether the app runs installed,
// and "a new version is ready". Independent of how the service worker is built or registered (SvelteKit's src/service-worker, Workbox,
// vite-plugin-pwa, a hand-written one): by default it attaches to `navigator.serviceWorker.ready`; any other source reports an update with
// `notifyUpdate(apply)`. Safe to create on the server: `start()` does nothing there and the flags keep their defaults.
import { labelFor } from './labels.js';
import { toasts } from './toast.svelte.js';

export type PwaLabels = {
	/** Text of the default "update ready" toast. Read from `configureLabels` only (the store has no component context). */
	updateAvailable: string;
	/** Its action, which applies the update. */
	reload: string;
};
const DEFAULTS: PwaLabels = { updateAvailable: 'New version available', reload: 'Reload' };

/** The `beforeinstallprompt` event (Chromium); not in the DOM typings. */
type InstallPromptEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
type Registration = Pick<ServiceWorkerRegistration, 'waiting' | 'active' | 'installing' | 'update'> & EventTarget;

export type PwaOptions = {
	/**
	 * The service worker registration to watch for updates. Default: `navigator.serviceWorker.ready` (whatever registered it). `false` watches none:
	 * report updates yourself with `notifyUpdate` (e.g. from vite-plugin-pwa's `onNeedRefresh`).
	 */
	registration?: (() => Registration | null | undefined | Promise<Registration | null | undefined>) | false;
	/** What is posted to the waiting worker to activate it (its `message` handler calls `skipWaiting()`). Default `{ type: 'skip-waiting' }`. */
	skipWaitingMessage?: unknown;
	/** Called once when an update is ready, with the function that applies it. Default: a persistent toast with a Reload action (`PwaLabels`). */
	onupdate?: (apply: () => void) => void;
	/** How often (ms) a watched registration looks for a new version, besides whenever the tab becomes visible again. Default one hour; 0 only checks on visibility. */
	checkEvery?: number;
	/** Reloads the page once the new worker has taken over. Default `location.reload()`. */
	reload?: () => void;
};

export class Pwa {
	/** The browser reports a network connection (`navigator.onLine`, then the `online` / `offline` events). `true` on the server. */
	online = $state(true);
	/** `beforeinstallprompt` fired and was kept: `install()` can show the browser's install dialog. Pass the store as AppShell's `installPrompt`. */
	canInstall = $state(false);
	/** Running as an installed app (a standalone window, or an iOS home-screen app). */
	installed = $state(false);
	/** A new version is waiting; `applyUpdate()` switches to it. */
	updateReady = $state(false);
	#opts: PwaOptions;
	#prompt: InstallPromptEvent | null = null;
	#apply: (() => void) | undefined;
	#stop: (() => void) | undefined;

	constructor(opts: PwaOptions = {}) {
		this.#opts = opts;
	}

	/** Starts listening (call once in the browser, e.g. `onMount(() => pwa.start())`). Returns the function that stops; a second call returns the same one. No-op on the server. */
	start(): () => void {
		if (typeof window === 'undefined') return () => {};
		if (this.#stop) return this.#stop;
		const offs: (() => void)[] = [];
		const on = (t: EventTarget, type: string, fn: (e: Event) => void) => {
			t.addEventListener(type, fn);
			offs.push(() => t.removeEventListener(type, fn));
		};
		this.online = navigator.onLine;
		on(window, 'online', () => (this.online = true));
		on(window, 'offline', () => (this.online = false));
		on(window, 'beforeinstallprompt', (e) => {
			e.preventDefault(); // keep it for our own install button instead of the browser's mini-infobar
			this.#prompt = e as InstallPromptEvent;
			this.canInstall = true;
		});
		on(window, 'appinstalled', () => {
			this.#prompt = null;
			this.canInstall = false;
			this.installed = true;
		});
		const standalone = matchMedia('(display-mode: standalone)');
		this.installed = standalone.matches || (navigator as { standalone?: boolean }).standalone === true;
		on(standalone, 'change', (e) => (this.installed = (e as MediaQueryListEvent).matches));
		const stop = () => {
			for (const off of offs.splice(0)) off();
			if (this.#stop === stop) this.#stop = undefined;
		};
		this.#stop = stop;
		const get = this.#opts.registration ?? (() => navigator.serviceWorker?.ready);
		if (get)
			void Promise.resolve()
				.then(get)
				.catch(() => null)
				.then((reg) => {
					if (reg && this.#stop === stop) offs.push(this.watch(reg));
				});
		return stop;
	}

	/** Shows the browser's install dialog (after `beforeinstallprompt`). Resolves to the visitor's choice, or `null` when there was nothing to show. */
	async install(): Promise<'accepted' | 'dismissed' | null> {
		const p = this.#prompt;
		if (!p) return null;
		this.#prompt = null;
		this.canInstall = false; // a prompt can be shown once
		await p.prompt();
		return (await p.userChoice).outcome;
	}

	/**
	 * Watches a service worker registration: a worker that finishes installing while another one is active is an update, reported through `notifyUpdate`.
	 * Applying it posts `skipWaitingMessage` to the waiting worker and reloads once it controls the page. Also asks the registration to look for a new version
	 * every `checkEvery` ms and whenever the tab becomes visible. `start()` calls this for the default registration. Returns the function that stops watching.
	 */
	watch(reg: Registration): () => void {
		const offs: (() => void)[] = [];
		const on = (t: EventTarget, type: string, fn: () => void) => {
			t.addEventListener(type, fn);
			offs.push(() => t.removeEventListener(type, fn));
		};
		let applying = false;
		const reload = this.#opts.reload ?? (() => location.reload());
		const sw = globalThis.navigator?.serviceWorker; // none on the server or in an insecure context
		if (sw) on(sw, 'controllerchange', () => { if (applying) { applying = false; reload(); } });
		const check = () => {
			// an active worker means this is not the first install
			if (reg.waiting && reg.active) this.notifyUpdate(() => { applying = true; reg.waiting?.postMessage(this.#opts.skipWaitingMessage ?? { type: 'skip-waiting' }); });
		};
		check();
		on(reg, 'updatefound', () => {
			const w = reg.installing;
			if (w) on(w, 'statechange', () => { if (w.state === 'installed') check(); });
		});
		const poll = () => void Promise.resolve().then(() => reg.update()).catch(() => {});
		const every = this.#opts.checkEvery ?? 3_600_000;
		if (every > 0) {
			const t = setInterval(poll, every);
			offs.push(() => clearInterval(t));
		}
		on(document, 'visibilitychange', () => { if (document.visibilityState === 'visible') poll(); });
		return () => { for (const off of offs.splice(0)) off(); };
	}

	/** Reports that a new version is ready (from any service worker library); `apply` switches to it. The first report wins until the page reloads. */
	notifyUpdate(apply: () => void): void {
		if (this.updateReady) return;
		this.updateReady = true;
		this.#apply = apply;
		const run = () => this.applyUpdate();
		if (this.#opts.onupdate) this.#opts.onupdate(run);
		else toasts.push(labelFor('Pwa', 'updateAvailable', DEFAULTS.updateAvailable), { timeout: 0, action: { label: labelFor('Pwa', 'reload', DEFAULTS.reload), run } });
	}

	/** Applies the reported update (nothing when none is ready). */
	applyUpdate(): void {
		this.#apply?.();
	}
}

/**
 * A store for the page side of a PWA: `online`, `canInstall` + `install()`, `installed`, `updateReady` + `applyUpdate()`. Create it once in a module,
 * call `start()` in the browser (root layout `onMount`), and pass it to AppShell as `installPrompt`. See `PwaOptions` for the service worker wiring.
 */
export function createPwa(opts: PwaOptions = {}): Pwa {
	return new Pwa(opts);
}
