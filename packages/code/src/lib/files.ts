import type { TreeNode } from '@ruckc/truss-ui';
import { diffLines, diffStats, type DiffOptions } from './diff.js';
import { filePath, parsePatch, type PatchFile } from './patch.js';

export type DiffStatus = 'added' | 'modified' | 'deleted' | 'renamed';

/** One file handed to `DiffFiles`: its two texts, or a unified patch for it. */
export interface DiffFileInput {
	path: string;
	/** The previous path of a renamed file. */
	oldPath?: string;
	/** Defaults to `renamed` when `oldPath` differs from `path`, else `modified`. */
	status?: DiffStatus;
	old?: string;
	new?: string;
	/** A unified patch for this file (instead of `old`/`new`). */
	patch?: string;
	binary?: boolean;
}

/** A file ready to show: where it is, what happened to it and its +/- counts. */
export interface FileEntry {
	path: string;
	oldPath?: string;
	status: DiffStatus;
	binary: boolean;
	additions: number;
	deletions: number;
	/** Set for patch input; the diff view draws from it instead of two texts. */
	file?: PatchFile;
	old?: string;
	new?: string;
}

const STATUS: Record<PatchFile['status'], DiffStatus> = { added: 'added', modified: 'modified', deleted: 'deleted', renamed: 'renamed', copied: 'added' };

/** The files of a `git diff` as entries. */
export const entriesFromPatch = (patch: string): FileEntry[] =>
	parsePatch(patch).map((f) => ({
		path: filePath(f),
		oldPath: f.status === 'renamed' || f.status === 'copied' ? f.oldPath : undefined,
		status: STATUS[f.status],
		binary: f.binary,
		additions: f.additions,
		deletions: f.deletions,
		file: f
	}));

/** An input file as an entry, counting its changes with the same options the diff view will use. */
export function entryFromInput(f: DiffFileInput, opts: DiffOptions = {}): FileEntry {
	const status = f.status ?? (f.oldPath && f.oldPath !== f.path ? 'renamed' : 'modified');
	if (f.patch !== undefined) {
		const parsed = parsePatch(f.patch)[0];
		return { path: f.path, oldPath: f.oldPath, status, binary: !!(f.binary || parsed?.binary), additions: parsed?.additions ?? 0, deletions: parsed?.deletions ?? 0, file: parsed };
	}
	const binary = !!f.binary;
	const s = binary ? { additions: 0, deletions: 0 } : diffStats(diffLines(f.old ?? '', f.new ?? '', opts));
	return { path: f.path, oldPath: f.oldPath, status, binary, ...s, old: f.old ?? '', new: f.new ?? '' };
}

export const statusLetter = (s: DiffStatus): string => ({ added: 'A', modified: 'M', deleted: 'D', renamed: 'R' })[s];

export function totals(entries: FileEntry[]) {
	return { files: entries.length, additions: entries.reduce((n, e) => n + e.additions, 0), deletions: entries.reduce((n, e) => n + e.deletions, 0) };
}

/** A folder tree of the changed files: folders first, then files, each sorted by name. Folder ids are `dir:` plus their path; file ids are the file's path. */
export function buildTree(entries: FileEntry[]): TreeNode[] {
	type Dir = { node: TreeNode; dirs: Map<string, Dir> };
	const top: Dir = { node: { id: '', label: '', children: [] }, dirs: new Map() };
	for (const e of entries) {
		const parts = e.path.split('/');
		let at = top;
		for (let i = 0; i < parts.length - 1; i++) {
			const id = 'dir:' + parts.slice(0, i + 1).join('/');
			let d = at.dirs.get(id);
			if (!d) {
				d = { node: { id, label: parts[i], icon: 'folder', children: [] }, dirs: new Map() };
				at.dirs.set(id, d);
				at.node.children!.push(d.node);
			}
			at = d;
		}
		at.node.children!.push({ id: e.path, label: parts[parts.length - 1], icon: 'file', badge: statusLetter(e.status), description: `${e.status}, ${e.additions} added, ${e.deletions} removed` });
	}
	const sort = (list: TreeNode[]) => {
		list.sort((a, b) => Number(!!b.children) - Number(!!a.children) || a.label.localeCompare(b.label));
		for (const n of list) if (n.children) sort(n.children);
	};
	sort(top.node.children!);
	return top.node.children!;
}

/** Ids of every folder in a tree, so the whole tree can start expanded. */
export const folderIds = (nodes: TreeNode[]): string[] => nodes.flatMap((n) => (n.children ? [n.id, ...folderIds(n.children)] : []));
