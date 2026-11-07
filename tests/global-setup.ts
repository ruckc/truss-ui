import { chromium, type FullConfig } from '@playwright/test';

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
	} finally {
		await browser.close();
	}
}
