// How tall the default node card is: estimated from its text (no DOM, so the server and the pure layouts can use it) and, once Graph has
// measured its cards, what to do about the ones that came out taller than that.
import { NODE_H, NODE_W, type GraphNode } from './types.js';

const LABEL_CH = 7.6, LABEL_LH = 18, SUB_CH = 6.4, SUB_LH = 16, CARD_INSET = 28;
/** Room above and below the text in a card that grew to fit it, and the least a card may leave before it has to grow. */
const CARD_PAD = 20, CARD_MIN_PAD = 8;

/** Lines `text` wraps onto in `avail` px at `ch` px per character. */
function wrapped(text: string, avail: number, ch: number): number {
	const per = Math.max(1, Math.floor(avail / ch));
	let lines = 1, used = 0;
	for (const word of text.split(/\s+/).filter(Boolean)) {
		const len = word.length;
		if (len > per) { lines += used ? 1 : 0; lines += Math.ceil(len / per) - 1; used = len % per || per; }
		else if (!used) used = len;
		else if (used + 1 + len <= per) used += 1 + len;
		else { lines++; used = len; }
	}
	return lines;
}

const heights = new Map<string, number>();
/** Estimated height of a node's default card: its label and subtitle wrap onto up to `labelLines` lines each. At least `NODE_H`. */
export function cardHeight(n: GraphNode, labelLines = 2): number {
	const w = n.width ?? NODE_W, label = n.label ?? '', key = `${w}|${labelLines}|${label}|${n.subtitle ?? ''}`;
	let h = heights.get(key);
	if (h === undefined) {
		const avail = w - CARD_INSET, max = Math.max(1, labelLines);
		const text = Math.min(max, wrapped(label, avail, LABEL_CH)) * LABEL_LH + (n.subtitle ? Math.min(max, wrapped(n.subtitle, avail, SUB_CH)) * SUB_LH : 0);
		h = Math.max(NODE_H, Math.ceil(text + CARD_PAD));
		if (heights.size > 2000) heights.clear();
		heights.set(key, h);
	}
	return h;
}

/** The height a card needs for content that measured `content` px, when the estimate `est` is too small for it. */
export const grownHeight = (content: number, est: number): number | undefined => (content + CARD_MIN_PAD > est ? Math.ceil(content + CARD_PAD) : undefined);

/** Space left below a card that pushed the next one of its column down (the layered layout's default `gapY`), or less if there was less. */
const GAP = 28;
export type Room = {
	/** The height of `a` that the position of `n` below it was made for. */
	was: (a: GraphNode, n: GraphNode) => number;
	/** The height drawn. */
	now: (n: GraphNode) => number;
	/** Nodes that stay where they are. */
	keep: (n: GraphNode) => boolean;
	/** The layout runs top to bottom: nodes side by side are a rank, which moves as one, with every rank below it. */
	ranks?: boolean;
};
/**
 * Moves cards down that a card above them covers because it is drawn taller than their positions were made for. Nothing else moves: cards
 * that clear each other, however closely, and cards that overlapped at those heights already. Returns the new `y` of the nodes that moved.
 */
export function pushApart(nodes: GraphNode[], { was, now, keep, ranks = false }: Room): Map<string, number> {
	const moved = new Map<string, number>();
	const above: { n: GraphNode; right: number; bottom: number }[] = [];
	const right = (n: GraphNode) => n.x + (n.width ?? NODE_W);
	const rows: GraphNode[][] = [];
	let floor = -Infinity; // where the shortest card of the last row ended
	for (const n of [...nodes].sort((a, b) => a.y - b.y)) {
		const end = n.y + was(n, n);
		if (ranks && n.y < floor) { rows.at(-1)!.push(n); floor = Math.min(floor, end); }
		else { rows.push([n]); floor = end; }
	}
	let shift = 0;
	for (const row of rows) {
		if (!ranks) shift = 0;
		const from = shift;
		for (const n of row) {
			if (keep(n)) continue;
			for (const a of above) {
				const gap = n.y - (a.n.y + was(a.n, n));
				if (gap >= 0 && a.right > n.x && right(n) > a.n.x && a.bottom > n.y + from) shift = Math.max(shift, Math.ceil(a.bottom + (ranks ? gap : Math.min(GAP, gap)) - n.y));
			}
		}
		for (const n of row) {
			const y = keep(n) ? n.y : n.y + shift;
			if (y !== n.y) moved.set(n.id, y);
			above.push({ n, right: right(n), bottom: y + now(n) });
		}
	}
	return moved;
}
