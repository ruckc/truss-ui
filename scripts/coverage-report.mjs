// Merge the raw V8 coverage that every Playwright worker/shard wrote under coverage/raw/ into one report.
//   node scripts/coverage-report.mjs [--raw coverage/raw] [--out coverage/report] [--summary-file path.md]
// Outputs: v8 html, lcov.info, coverage-summary.json and a console summary; with --summary-file, a markdown table is appended.
import { appendFileSync, existsSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { CoverageReport } from 'monocart-coverage-reports';

const arg = (name, fallback) => {
	const i = process.argv.indexOf(`--${name}`);
	return i > -1 ? process.argv[i + 1] : fallback;
};
const rawDir = arg('raw', 'coverage/raw');
const outDir = arg('out', 'coverage/report');
const summaryFile = arg('summary-file', process.env.COVERAGE_SUMMARY_FILE);

const inputDir = existsSync(rawDir)
	? readdirSync(rawDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => join(rawDir, d.name, 'raw'))
	: [];
if (!inputDir.length) {
	console.error(`No raw coverage found in ${rawDir} (run the tests with COVERAGE=1).`);
	if (summaryFile) appendFileSync(summaryFile, '## Coverage\n\nNo raw coverage was collected.\n\n');
	process.exit(summaryFile ? 0 : 1);
}

const report = new CoverageReport({
	name: 'Truss UI coverage',
	inputDir,
	outputDir: outDir,
	reports: ['v8', 'lcovonly', 'json-summary', 'console-summary'],
	// Vite's source maps list bare file names; rebuild the repo-relative path from the dev-server URL (localhost-PORT/src/lib/...)
	sourcePath: (filePath, info) => {
		const dist = (info.distFile ?? '').replace(/^[^/]+\//, '');
		return dist && !filePath.includes('/') ? posix.join(posix.dirname(dist), filePath) : filePath;
	},
	// library sources only: not node_modules, the harness, routes, tests or Vite's client
	outputFilter: (f) => /^(src|packages\/[^/]+\/src)\/lib\/.+\.(svelte|ts|js)$/.test(f.sourcePath)
});
const results = await report.generate();
if (!results) {
	console.error('Coverage report could not be generated.');
	process.exit(1);
}

if (summaryFile) {
	const pct = (m) => (m.pct === '' || m.pct == null ? 'n/a' : `${Number(m.pct).toFixed(2)}%`);
	const cell = (m) => `${pct(m)} (${m.covered}/${m.total})`;
	const s = results.summary;
	let md = '## Coverage (V8, browser tests)\n\n| Statements | Branches | Functions | Lines |\n| --- | --- | --- | --- |\n';
	md += `| ${cell(s.statements)} | ${cell(s.branches)} | ${cell(s.functions)} | ${cell(s.lines)} |\n\n`;
	const names = { charts: 'chart', graph: 'graph', map: 'ol' };
	const pkgs = new Map();
	for (const f of results.files ?? []) {
		const m = /(?:^|\/)(?:packages\/([^/]+)\/)?src\/lib\//.exec(f.sourcePath ?? '');
		const key = m ? (m[1] ? `@ruckc/truss-${names[m[1]] ?? m[1]}` : '@ruckc/truss-ui') : 'other';
		const p = pkgs.get(key) ?? { covered: 0, total: 0 };
		p.covered += f.summary.lines.covered;
		p.total += f.summary.lines.total;
		pkgs.set(key, p);
	}
	md += '| Package | Lines |\n| --- | --- |\n';
	for (const [k, v] of [...pkgs].sort()) md += `| ${k} | ${v.total ? ((100 * v.covered) / v.total).toFixed(2) : 'n/a'}% (${v.covered}/${v.total}) |\n`;
	appendFileSync(summaryFile, md + '\nThe full HTML report and lcov.info are in the `coverage-report` artifact.\n\n');
}
