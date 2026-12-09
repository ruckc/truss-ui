import { chromium, type FullConfig } from '@playwright/test';

/** Options of `playwright test` that take a separate value (`--workers 3`), so that the value is not mistaken for a file filter. */
const VALUED = new Set(['-c', '--config', '-g', '--grep', '--grep-invert', '-j', '--workers', '--repeat-each', '--project', '--reporter', '--retries',
	'--timeout', '--max-failures', '--output', '--shard', '--trace', '--global-timeout', '--browser', '--tsconfig', '--update-snapshots', '--only-changed']);

/** Whether the run includes tests/shell-scroll-358.spec.ts: no file filters on the command line, or one that matches it. */
function runsScroll358(): boolean {
	const args = process.argv.slice(process.argv.indexOf('test') + 1);
	const filters = args.filter((a, i) => !a.startsWith('-') && !VALUED.has(args[i - 1]));
	return filters.length === 0 || filters.some((f) => 'tests/shell-scroll-358.spec.ts'.includes(f.replace(/^\.\//, '').replace(/:\d+(:\d+)?$/, '')));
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
	const browser = await chromium.launch(use.launchOptions);
	try {
		const page = await browser.newPage();
		await page.goto(`${base}/__harness`, { timeout: 180_000 });
		await page.locator('#stage[data-ready="true"]').waitFor({ timeout: 180_000 });
		// #358's SvelteKit fixture app (tests/shell-scroll-358.spec.ts) loads its own routes: when that spec runs, compile them here too,
		// after the harness (which compiled the library), so its workers do not all compile them at once on their first page
		if (runsScroll358()) {
			// on a fresh server Vite discovers dependencies part-way through and reloads the page, aborting the load: go again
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
	} finally {
		await browser.close();
	}
}
