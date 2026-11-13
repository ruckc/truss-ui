// V8 coverage of the server render, written where scripts/coverage-report.mjs merges it (coverage/raw/<name>/raw).
// Vite's SSR module loader evaluates each transformed module under its absolute file path with an inline source map, so
// monocart maps it back to the same src/lib/** and packages/*/src/lib/** files the browser coverage reports.
import { readFileSync } from 'node:fs';
import inspector from 'node:inspector/promises';
import { CoverageReport } from 'monocart-coverage-reports';

const ON = process.env.COVERAGE === '1';
const LIB = /\/(src|packages\/[^/]+\/src)\/lib\//;
// A file takes part in the merged report only if it has a branch that only the server can take. The server build of a component is
// compiled differently from the browser build, so its other branches would not line up with the browser's and would only add
// uncovered items to the denominators; the guards are what a browser run can never reach.
const SERVER_ONLY = /typeof\s+(window|document|navigator|location)\b|import\.meta\.env\.SSR|esm-env|\bBROWSER\b/;
const hasServerOnlyGuard = (url) => { try { return SERVER_ONLY.test(readFileSync(url, 'utf8')); } catch { return false; } };
let session;

/**
 * Keep only what the server render really executed. A server-compiled component has different blocks than the client one
 * (no event handlers, no effects), so its never-run ranges would be counted as uncovered code in the merged report even when the
 * browser covered that source. V8 ranges nest (an inner count overrides its parent), so flatten them to the byte runs that ran
 * and report each run as its own always-executed range.
 */
function executedOnly(entry) {
	const len = entry.source.length;
	const ran = new Uint8Array(len);
	const ranges = entry.functions.flatMap((f) => f.ranges);
	ranges.sort((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset);
	for (const r of ranges) ran.fill(r.count > 0 ? 1 : 0, r.startOffset, Math.min(r.endOffset, len));
	const functions = [];
	for (let i = 0; i < len; ) {
		if (!ran[i]) { i++; continue; }
		let j = i;
		while (j < len && ran[j]) j++;
		functions.push({ functionName: '', isBlockCoverage: true, ranges: [{ startOffset: i, endOffset: j, count: 1 }] });
		i = j;
	}
	return { ...entry, functions };
}

export async function startCoverage() {
	if (!ON) return;
	session = new inspector.Session();
	session.connect();
	await session.post('Profiler.enable');
	await session.post('Debugger.enable');
	await session.post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
}

export async function stopCoverage() {
	if (!session) return;
	const { result } = await session.post('Profiler.takePreciseCoverage');
	const entries = [];
	for (const r of result) {
		if (!LIB.test(r.url) || r.url.includes('node_modules') || !hasServerOnlyGuard(r.url)) continue;
		const { scriptSource } = await session.post('Debugger.getScriptSource', { scriptId: r.scriptId });
		entries.push(executedOnly({ ...r, source: scriptSource }));
	}
	await session.post('Profiler.stopPreciseCoverage');
	session.disconnect();
	const mcr = new CoverageReport({
		name: 'ssr',
		// one folder per test process: node --test runs the files in parallel and a shared folder keeps only the last one's coverage
		outputDir: `coverage/raw/ssr-${process.pid}`,
		reports: ['raw'],
		sourceFilter: (p) => /(^|\/)(src|packages\/[^/]+\/src)\/lib\//.test(p) && !p.includes('node_modules')
	});
	await mcr.add(entries);
	await mcr.generate();
}
