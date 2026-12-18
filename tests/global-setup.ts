import { chromium, firefox, webkit, type FullConfig, type Page } from '@playwright/test';

/** Options of `playwright test` that take a separate value (`--workers 3`), so that the value is not mistaken for a file filter. */
const VALUED = new Set(['-c', '--config', '-g', '--grep', '--grep-invert', '-j', '--workers', '--repeat-each', '--project', '--reporter', '--retries',
	'--timeout', '--max-failures', '--output', '--shard', '--trace', '--global-timeout', '--browser', '--tsconfig', '--update-snapshots', '--only-changed']);

/** Whether the run includes one of `specs`: no file filters on the command line, or one that matches it. */
function runsAny(...specs: string[]): boolean {
	const args = process.argv.slice(process.argv.indexOf('test') + 1);
	const filters = args.filter((a, i) => !a.startsWith('-') && !VALUED.has(args[i - 1])).map((f) => f.replace(/^\.\//, '').replace(/:\d+(:\d+)?$/, ''));
	return filters.length === 0 || specs.some((s) => filters.some((f) => s.includes(f)));
}

/** Loads `path`, again if Vite reloads it part-way (on a fresh server it discovers dependencies as pages import them), and waits for `ready`. */
async function load(page: Page, url: string, ready: string) {
	for (let tries = 1; ; tries++) {
		try {
			await page.goto(url, { timeout: 180_000 });
			break;
		} catch (e) {
			if (tries === 3 || !/ERR_ABORTED|interrupted by another navigation/.test(String(e))) throw e;
		}
	}
	await page.locator(ready).first().waitFor({ state: 'attached', timeout: 180_000 });
}

/**
 * Warm the Vite dev server before any worker starts.
 *
 * Vite compiles the harness's module graph lazily, on the first browser request. Without this, the first test in
 * each worker pays that whole cost and can time out ("cold start" failures on whichever tests happen to run first).
 * One page load here compiles everything once, so every worker then gets cached modules.
 */
export default async function globalSetup(config: FullConfig) {
	const use = config.projects[0]?.use ?? {};
	const base = use.baseURL as string;
	const browser = await { chromium, firefox, webkit }[use.browserName ?? 'chromium'].launch(use.launchOptions);
	try {
		const page = await browser.newPage();
		await page.goto(`${base}/__harness`, { timeout: 180_000 });
		await page.locator('#stage[data-ready="true"]').waitFor({ timeout: 180_000 });
		// #358's SvelteKit fixture app (tests/shell-scroll-358.spec.ts) loads its own routes: when that spec runs, compile them here too,
		// after the harness (which compiled the library), so its workers do not all compile them at once on their first page
		if (runsAny('tests/shell-scroll-358.spec.ts')) {
			for (let tries = 1; ; tries++) {
				try {
					await page.goto(`${base}/__scroll-358/a/`, { timeout: 180_000 });
					break;
				} catch (e) {
					if (tries === 3 || !/ERR_ABORTED|interrupted by another navigation/.test(String(e))) throw e;
				}
			}
			await page.waitForFunction(() => !!(window as { __t358?: unknown }).__t358, undefined, { timeout: 180_000 });
		}
		// The docs specs (docs-359, icons-97) load docs pages: one component page compiles what every component page
		// shares (each loads its own builder and recipe, #362), and the index and /docs/packages/ are routes of their own. Only when those specs run,
		// and a docs page that fails to render here is left to the docs specs to report instead of stopping the whole run.
		if (runsAny('tests/docs-359.spec.ts', 'tests/icons-97.spec.ts')) {
			try {
				for (const [path, ready] of [['/docs/rrule-input/', '.doc-live > *'], ['/docs/', '.doc-cols'], ['/docs/packages/', '.doc > h1']]) await load(page, `${base}${path}`, ready);
			} catch (e) {
				console.warn(`global-setup: warming the docs pages failed, the docs specs will compile them themselves: ${e}`);
			}
		}
		// #370: the Monaco CSP specs open /__csp-code in a fresh context each. Every such load fetches ~630 dev modules (about 10 s
		// locally), but the first one after the server starts also compiles Monaco and the route: 27 s locally, past 30 s on a busy CI
		// runner, all inside whichever CSP test ran first. Compile it here, outside every test's budget; the tests keep waiting on
		// their own timeout for the per-context load. Same fallback as the docs pages if it fails.
		if (runsAny('tests/csp-code-257.spec.ts', 'tests/csp-code-overlays-296.spec.ts', 'tests/csp-code-scope-279.spec.ts')) {
			try {
				await load(page, `${base}/__csp-code/`, '.ce[data-ready=true]');
				await page.locator('.de[data-ready=true]').waitFor({ timeout: 180_000 });
			} catch (e) {
				console.warn(`global-setup: warming /__csp-code failed, the Monaco CSP specs will compile it themselves: ${e}`);
			}
		}
	} finally {
		await browser.close();
	}
}
