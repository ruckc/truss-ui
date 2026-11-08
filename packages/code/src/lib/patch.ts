import { diffStats, type DiffLine, type Hunk } from './diff.js';

export type FileStatus = 'added' | 'modified' | 'deleted' | 'renamed' | 'copied';

/** One file of a patch. */
export interface PatchFile {
	oldPath?: string;
	newPath?: string;
	status: FileStatus;
	binary: boolean;
	/** Percent, for renames and copies. */
	similarity?: number;
	oldMode?: string;
	newMode?: string;
	hunks: Hunk[];
	additions: number;
	deletions: number;
}

/** The path to show for a file: the new one, or the old one for a deletion. */
export const filePath = (f: Pick<PatchFile, 'oldPath' | 'newPath'>): string => f.newPath ?? f.oldPath ?? '';

const OCTAL = /\\([0-7]{3}|[abfnrtv"\\])/g;
const SIMPLE: Record<string, string> = { a: '\x07', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '"': '"', '\\': '\\' };

/** Decodes a path as `git diff` writes it: plain, or in double quotes with C escapes and UTF-8 bytes as octal (`\303\251`). */
export function unquotePath(raw: string): string {
	const s = raw.trim();
	if (!(s.length >= 2 && s.startsWith('"') && s.endsWith('"'))) return s;
	const bytes: number[] = [];
	let last = 0;
	const body = s.slice(1, -1);
	const flush = (upto: number) => { for (const b of new TextEncoder().encode(body.slice(last, upto))) bytes.push(b); };
	for (const m of body.matchAll(OCTAL)) {
		flush(m.index!);
		last = m.index! + m[0].length;
		bytes.push(m[1].length === 3 ? parseInt(m[1], 8) : SIMPLE[m[1]].charCodeAt(0));
	}
	flush(body.length);
	return new TextDecoder().decode(new Uint8Array(bytes));
}

/** A `---`/`+++` path: unquoted, minus the `a/` or `b/` prefix and a trailing tab-separated timestamp; `/dev/null` is `undefined`. */
function sidePath(raw: string, prefix: 'a/' | 'b/'): string | undefined {
	let p = raw.replace(/\t.*$/, '').trimEnd();
	p = unquotePath(p);
	if (p === '/dev/null') return undefined;
	return p.startsWith(prefix) ? p.slice(2) : p;
}

/** The two paths of a `diff --git a/x b/y` line (spaces and quoting included). The `---`/`+++` and rename lines that follow correct any doubt. */
function gitHeaderPaths(rest: string): [string | undefined, string | undefined] {
	const strip = (p: string, prefix: string) => (p.startsWith(prefix) ? p.slice(2) : p);
	if (rest.includes('"')) {
		const t = rest.match(/"(?:[^"\\]|\\.)*"|\S+/g)!; // a quote is a non-space, so there is always a match
		return [strip(unquotePath(t[0] ?? ''), 'a/'), strip(unquotePath(t[1] ?? ''), 'b/')];
	}
	const len = (rest.length - 5) / 2; // `a/X b/X`: equal paths, the usual case, even with spaces in them
	if (Number.isInteger(len) && len > 0 && rest.slice(2, 2 + len) === rest.slice(len + 5)) return [rest.slice(2, 2 + len), rest.slice(len + 5)];
	const at = rest.indexOf(' b/');
	return at < 0 ? [strip(rest, 'a/'), undefined] : [strip(rest.slice(0, at), 'a/'), rest.slice(at + 3)];
}

/** "\ No newline at end of file" applies to the line just above it. */
const markNoEol = (h: Hunk) => { const last = h.lines[h.lines.length - 1]; if (last) last.noEol = true; };

const HUNK =/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$/;

/** Parses unified diff text, including `git diff` / `git format-patch` output with renames, mode changes, binary files, CRLF and "\ No newline at end of file". */
export function parsePatch(text: string): PatchFile[] {
	const rows = text.split('\n');
	if (rows[rows.length - 1] === '') rows.pop();
	const files: PatchFile[] = [];
	let f: PatchFile | undefined;
	let git = false;
	const start = (): PatchFile => {
		const n: PatchFile = { status: 'modified', binary: false, hunks: [], additions: 0, deletions: 0 };
		files.push(n);
		return n;
	};
	const head = (s: string) => s.replace(/\r$/, '');

	for (let i = 0; i < rows.length; i++) {
		const row = head(rows[i]);
		if (row.startsWith('diff --git ')) {
			f = start();
			git = true;
			[f.oldPath, f.newPath] = gitHeaderPaths(row.slice(11));
			continue;
		}
		if (!f && (row.startsWith('--- ') || row.startsWith('Binary files '))) { f = start(); git = false; }
		if (!f) continue; // text before the first file (a mail header, a commit message)
		let m: RegExpExecArray | null;
		if (row.startsWith('--- ') && !f.hunks.length) { f.oldPath = sidePath(row.slice(4), 'a/'); if (f.oldPath === undefined) f.status = 'added'; continue; }
		if (row.startsWith('+++ ') && !f.hunks.length) { f.newPath = sidePath(row.slice(4), 'b/'); if (f.newPath === undefined) f.status = 'deleted'; continue; }
		if (row.startsWith('--- ') && f.hunks.length && !git) { f = start(); i--; continue; } // a second file in a plain unified diff
		if ((m = /^new file mode (\d+)/.exec(row))) { f.status = 'added'; f.newMode = m[1]; f.oldPath = undefined; continue; }
		if ((m = /^deleted file mode (\d+)/.exec(row))) { f.status = 'deleted'; f.oldMode = m[1]; f.newPath = undefined; continue; }
		if ((m = /^old mode (\d+)/.exec(row))) { f.oldMode = m[1]; continue; }
		if ((m = /^new mode (\d+)/.exec(row))) { f.newMode = m[1]; continue; }
		if ((m = /^similarity index (\d+)%/.exec(row))) { f.similarity = +m[1]; continue; }
		if ((m = /^(rename|copy) from (.*)$/.exec(row))) { f.status = m[1] === 'rename' ? 'renamed' : 'copied'; f.oldPath = unquotePath(m[2]); continue; }
		if ((m = /^(rename|copy) to (.*)$/.exec(row))) { f.newPath = unquotePath(m[2]); continue; }
		if (row.startsWith('Binary files ') || row === 'GIT binary patch') { f.binary = true; continue; }
		if (!(m = HUNK.exec(row))) continue;

		// a hunk: read exactly as many lines as its header promises, so content that looks like a header cannot end it early
		const h: Hunk = { oldStart: +m[1], oldLines: m[2] === undefined ? 1 : +m[2], newStart: +m[3], newLines: m[4] === undefined ? 1 : +m[4], section: m[5] || undefined, lines: [] };
		let oldNo = h.oldLines ? h.oldStart : h.oldStart + 1, newNo = h.newLines ? h.newStart : h.newStart + 1;
		let ro = h.oldLines, rn = h.newLines;
		while ((ro > 0 || rn > 0) && i + 1 < rows.length) {
			const raw = rows[++i];
			const tag = raw[0] ?? ' ';
			const body = raw.slice(1);
			const cr = body.endsWith('\r');
			const t = cr ? body.slice(0, -1) : body;
			if (tag === '\\') { markNoEol(h); continue; } // "\ No newline" in the middle of a hunk belongs to the line above it
			if (tag === '-') { h.lines.push({ type: 'del', oldNo: oldNo++, text: t, cr }); ro--; }
			else if (tag === '+') { h.lines.push({ type: 'add', newNo: newNo++, text: t, cr }); rn--; }
			else { h.lines.push({ type: 'ctx', oldNo: oldNo++, newNo: newNo++, text: t, cr }); ro--; rn--; }
		}
		while (i + 1 < rows.length && rows[i + 1].startsWith('\\')) { i++; markNoEol(h); }
		f.hunks.push(h);
		const s = diffStats(h.lines);
		f.additions += s.additions;
		f.deletions += s.deletions;
	}
	return files;
}

/** The last old and the last new line a hunk reaches (the line before it starts, for an empty side). */
const ends = (h: Hunk) => ({ old: h.oldLines ? h.oldStart + h.oldLines - 1 : h.oldStart, new: h.newLines ? h.newStart + h.newLines - 1 : h.newStart });

/**
 * The lines of a parsed file in display order, with a `gap` line for the unchanged lines a patch leaves out between (and before) hunks,
 * and for each hunk the index of its first line. With `full` (the file's new text) the gaps are filled with the real lines instead,
 * and the lines after the last hunk are added too.
 */
export function layoutPatch(file: Pick<PatchFile, 'hunks'>, full?: string): { lines: DiffLine[]; anchors: number[] } {
	const out: DiffLine[] = [];
	const anchors: number[] = [];
	const text = full?.split('\n');
	if (text) text.length -= +(text[text.length - 1] === ''); // a final newline ends the last line, it does not start another
	/** `count` unchanged lines whose old and new numbers start at `oldNo` and `newNo`, taken from the text. */
	const unchanged = (oldNo: number, newNo: number, count: number) => {
		const n = Math.max(0, Math.min(count, text!.length - newNo + 1));
		for (let k = 0; k < n; k++) {
			const raw = text![newNo + k - 1];
			out.push({ type: 'ctx', oldNo: oldNo + k, newNo: newNo + k, text: raw.replace(/\r$/, ''), cr: raw.endsWith('\r') });
		}
	};
	let prev = { old: 0, new: 0 }; // the last old and new line the previous hunk reached
	for (const h of file.hunks) {
		const missing = (h.oldLines ? h.oldStart : h.oldStart + 1) - 1 - prev.old;
		if (missing > 0) {
			if (text) unchanged(prev.old + 1, prev.new + 1, missing);
			else out.push({ type: 'gap', text: '', count: missing });
		}
		anchors.push(out.length);
		out.push(...h.lines);
		prev = ends(h);
	}
	if (text) unchanged(prev.old + 1, prev.new + 1, text.length - prev.new);
	return { lines: out, anchors };
}

/** The lines of a parsed file in display order, with a `gap` line for the unchanged lines a patch leaves out between (and before) hunks. */
export const patchLines = (file: Pick<PatchFile, 'hunks'>): DiffLine[] => layoutPatch(file).lines;
