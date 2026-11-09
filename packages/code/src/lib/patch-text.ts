/** What a line of loosely annotated unified text is, judged from its first characters alone. */
export type MarkKind = 'add' | 'del' | 'hunk' | 'heading' | 'meta' | 'ctx';

export interface MarkedLine { text: string; kind: MarkKind }

const META = /^(diff |index [0-9a-f]|similarity index |rename (from|to) |copy (from|to) |new file mode|deleted file mode|old mode|new mode|Binary files )/;

/**
 * Classifies each line of `text` for colouring, tolerating anything that is not a strict git patch:
 * `@@ ... @@` (any text between the markers, such as `@@ [modes.plan] @@`) is a hunk header, `# ...` a heading, `+` an addition, `-` a
 * removal, git's `diff`/`index`/mode/rename lines are meta, and a `---` line directly followed by a `+++` line (and that `+++` line) are
 * file headers rather than a removal and an addition. Everything else, free text included, is plain.
 */
export function markLines(text: string): MarkedLine[] {
	const lines = text.split(/\r\n|\r|\n/);
	if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop(); // a trailing newline does not start another line
	return lines.map((l, i): MarkedLine => {
		let kind: MarkKind = 'ctx';
		if (l.startsWith('@@')) kind = 'hunk';
		else if (l.startsWith('#')) kind = 'heading';
		else if ((l.startsWith('--- ') && lines[i + 1]?.startsWith('+++ ')) || (l.startsWith('+++ ') && lines[i - 1]?.startsWith('--- '))) kind = 'meta';
		else if (l.startsWith('+')) kind = 'add';
		else if (l.startsWith('-')) kind = 'del';
		else if (META.test(l)) kind = 'meta';
		return { text: l, kind };
	});
}
