import { defineConfig } from '@playwright/test';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** Prefer an explicit browser; otherwise the newest Chromium already in the Playwright cache. */
function chromium(): string | undefined {
	if (process.env.PW_CHROMIUM) return process.env.PW_CHROMIUM;
	const root = join(homedir(), '.cache/ms-playwright');
	if (!existsSync(root)) return undefined;
	const dirs = readdirSync(root)
		.filter((d) => /^chromium-\d+$/.test(d))
		.sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
	for (const d of dirs) {
		const p = join(root, d, 'chrome-linux64', 'chrome');
		if (existsSync(p)) return p;
	}
	return undefined;
}

const PORT = Number(process.env.PW_PORT ?? 5199);
/** The browser engine: Chromium by default; CI runs a smoke subset (tests/cross-browser.txt) in `firefox` and `webkit` on main. */
const BROWSER = (process.env.PW_BROWSER ?? 'chromium') as 'chromium' | 'firefox' | 'webkit';

export default defineConfig({
	testDir: 'tests',
	// compile the harness once before the workers start, so no test pays Vite's cold-start cost
	globalSetup: './tests/global-setup.ts',
	// a hang detector, not a speed check (the 5 s expect timeout below is what assertions wait): on CI a test that opens its own
	// page loads the whole harness and then writes its coverage, which on a busy shared runner can outgrow 45 s
	timeout: process.env.CI ? 90_000 : 45_000,
	// toHaveScreenshot baselines (theme-snapshots.spec.ts) carry no platform suffix: they are only ever generated on CI's Ubuntu
	expect: { timeout: 5_000, toHaveScreenshot: { pathTemplate: '{testDir}/__screenshots__/{testFileName}/{arg}{ext}' } },
	fullyParallel: true,
	workers: Number(process.env.PW_WORKERS ?? 4),
	// in CI a test that fails then passes on retry is reported as flaky instead of blocking the release
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [['dot'], ['blob']] : [['list']],
	use: {
		baseURL: `http://localhost:${PORT}`,
		viewport: { width: 1100, height: 900 },
		browserName: BROWSER,
		launchOptions: BROWSER === 'chromium' ? { executablePath: chromium(), args: ['--no-sandbox'] } : {},
		trace: 'off',
		screenshot: 'off'
	},
	webServer: {
		command: `npx vite dev --port ${PORT} --strictPort`,
		url: `http://localhost:${PORT}/__harness`,
		reuseExistingServer: true,
		timeout: 120_000
	}
});
