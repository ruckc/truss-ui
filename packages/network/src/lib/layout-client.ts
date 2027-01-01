// The main-thread side of `layout()` (#447): builds a layout request from the scene, runs it in a worker (cancellable), and turns the result
// into absolute `move` ops.
//
// The worker is a Vite `?worker` import of layout-worker.js: a same-origin script file in every build (no blob: URL, no eval), so a CSP needs
// only `worker-src 'self'` (or `script-src 'self'` where worker-src is unset). `external=.marko` keeps a consuming app's dev-time dependency
// optimizer, which knows no `?worker`, off the import: the dev server then serves it through Vite's worker plugin (see truss-pdf's pdfjs.ts,
// #391; tests-ssr/optimize-deps-391.test.mjs covers this loader too). Where no worker can start (another bundler, a CSP without worker-src
// 'self'), the layout runs on the main thread instead, once, after a warning.
import { ATTR_FONT, endId, finite, LABEL_PAD, MIN_STUB } from './geometry.js';
import { handle, type LayoutEdge, type LayoutNode, type LayoutRequest, type LayoutResult } from './layout.js';
import type { Scene } from './scene.js';
import { validTime } from './time.js';
import type { Id, LayoutKind, LayoutOptions, NetworkOp } from './types.js';

export type WorkerFactory = () => Promise<Worker>;

const viteWorker: WorkerFactory = async () => new (await import('./layout-worker.js?worker&external=.marko')).default();

export const abortError = () => new DOMException('truss-network: layout cancelled', 'AbortError');

/**
 * Runs layouts for one chart: one worker, started on first use and kept; a cancelled run terminates it (the next run starts a new one).
 * Runs that start while the worker is loading share that one load; a worker that arrives after `stop()` or `destroy()` is terminated at once.
 */
export class LayoutRunner {
	private worker: Worker | null = null;
	/** The worker being loaded, shared by every run that waits for it. */
	private starting: Promise<void> | null = null;
	/** Bumped by `stop()`: a load started before it is not wanted any more. */
	private gen = 0;
	private dead = false;
	private seq = 0;
	/** The worker could not start: layouts run on the main thread. */
	local = false;
	constructor(private factory: WorkerFactory = viteWorker) {}

	private start(): Promise<void> {
		if (this.starting) return this.starting;
		const gen = this.gen;
		const p = (async () => {
			let w: Worker;
			try {
				w = await this.factory();
			} catch (e) {
				if (gen === this.gen) this.fallback(e);
				return;
			}
			if (gen !== this.gen || this.dead) w.terminate();
			else this.worker = w;
		})().finally(() => {
			if (this.starting === p) this.starting = null;
		});
		this.starting = p;
		return p;
	}

	async run(req: LayoutRequest, signal?: AbortSignal): Promise<LayoutResult> {
		if (signal?.aborted || this.dead) throw abortError();
		// a load that was stopped (another run cancelled) ends without a worker: this run loads again
		while (!this.local && !this.worker) {
			await this.start();
			if (signal?.aborted || this.dead) throw abortError();
		}
		if (!this.worker) return this.inline(req, signal);
		const w = this.worker;
		const id = ++this.seq;
		return new Promise<LayoutResult>((resolve, reject) => {
			const done = () => {
				w.removeEventListener('message', onMessage);
				w.removeEventListener('error', onError);
				signal?.removeEventListener('abort', onAbort);
			};
			const onMessage = (e: MessageEvent) => {
				if (e.data?.id !== id) return;
				done();
				if (e.data.error) reject(new Error(e.data.error));
				else resolve(e.data.res);
			};
			// the script failed to load (a CSP, a bundler without worker support): this run and every later one go inline
			const onError = (e: Event) => {
				e.preventDefault();
				done();
				this.stop();
				this.fallback(e);
				this.inline(req, signal).then(resolve, reject);
			};
			const onAbort = () => {
				done();
				this.stop();
				reject(abortError());
			};
			w.addEventListener('message', onMessage);
			w.addEventListener('error', onError);
			signal?.addEventListener('abort', onAbort, { once: true });
			w.postMessage({ id, req });
		});
	}

	private fallback(e: unknown) {
		this.local = true;
		console.warn('[truss-network] the layout worker could not start; layouts run on the main thread.', e);
	}

	/** On the main thread, after a task (so a cancel that comes at once still wins). */
	private async inline(req: LayoutRequest, signal?: AbortSignal): Promise<LayoutResult> {
		await new Promise((r) => setTimeout(r, 0));
		if (signal?.aborted) throw abortError();
		const out = handle({ id: 0, req });
		if (out.error) throw new Error(out.error);
		return out.res!;
	}

	/** Terminates the worker (a cancelled run); one still loading is terminated when it arrives. */
	stop() {
		this.gen++;
		this.starting = null;
		this.worker?.terminate();
		this.worker = null;
	}

	/** Teardown: stops, and every later run rejects with an `AbortError`. */
	destroy() {
		this.dead = true;
		this.stop();
	}
}

export type RequestContext = { selection: readonly Id[]; hidden: (id: Id) => boolean; timeAxis: boolean };

/**
 * The request for the scene as shown: visible entities only (hidden ones neither move nor obstruct), drawable links between them. `ids`
 * (default the selected entities, else all) move, unless locked; everything else is fixed. A theme line, and on a time axis an event, moves
 * vertically only.
 */
export function layoutRequest(scene: Scene, kind: LayoutKind, options: LayoutOptions, ctx: RequestContext): LayoutRequest {
	const visible = scene.order.filter((e) => !ctx.hidden(e.id) && scene.eg.has(e.id));
	const selected = ctx.selection.filter((id) => scene.entities.has(id) && !ctx.hidden(id));
	const moving = new Set(options.ids ?? (selected.length ? selected : visible.map((e) => e.id)));
	const index = new Map<Id, number>();
	const nodes: LayoutNode[] = visible.map((e, i) => {
		index.set(e.id, i);
		const g = scene.eg.get(e.id)!;
		const move = !moving.has(e.id) || e.locked ? 0 : e.kind === 'themeline' || (ctx.timeAxis && e.kind === 'event' && validTime(e.start)) ? 2 : 1;
		if (g.line) return { id: e.id, x: 0, y: g.line.y, l: 0, t: 0, r: 0, b: 0, move, line: true };
		const c = g.center;
		const b = g.bounds;
		const node: LayoutNode = { id: e.id, x: c.x, y: c.y, l: b.x - c.x, t: b.y - c.y, r: b.x + b.width - c.x, b: b.y + b.height - c.y, move };
		if (move && options.groupOf) {
			const key = options.groupOf(e.id);
			if (key !== undefined) node.group = String(key);
		}
		return node;
	});
	const edges: LayoutEdge[] = [];
	for (const l of scene.linkOrder) {
		if (!scene.drawable(l.id) || ctx.hidden(l.id)) continue;
		const a = index.get(endId(l.from));
		const b = index.get(endId(l.to));
		if (a === undefined || b === undefined) continue;
		const e: LayoutEdge = { id: l.id, a, b };
		// room for the label's box and a stub of line on each side of it (what labelPlace needs to draw the label over a gap)
		if (l.label) e.gap = Math.ceil(scene.measure(l.label, ATTR_FONT) + LABEL_PAD + 2 * MIN_STUB);
		// a theme-line end where it is drawn: at its time on a time axis
		const [ax, bx] = [scene.lineX(l.from), scene.lineX(l.to)];
		if (ax !== undefined) e.ax = ax;
		if (bx !== undefined) e.bx = bx;
		edges.push(e);
	}
	const req: LayoutRequest = { kind, nodes, edges };
	if (options.roots) req.roots = options.roots;
	if (options.direction) req.direction = options.direction;
	if (options.spacing) req.spacing = options.spacing;
	return req;
}

/** A moved entity: where it was shown when the layout started, and its new position (the top-left, rounded to whole units). */
export type Moved = { id: Id; from: { x: number; y: number }; to: { x: number; y: number } };

/** Where each movable entity was shown when the request was built (its top-left): the base its result is measured from. */
export type LayoutBase = Map<Id, { x: number; y: number }>;

export function layoutBase(scene: Scene, req: LayoutRequest): LayoutBase {
	const out: LayoutBase = new Map();
	for (const n of req.nodes) {
		const e = n.move ? scene.shown(n.id) : undefined;
		if (e) out.set(n.id, { x: e.x, y: e.y });
	}
	return out;
}

/** What may have changed while the layout ran: hidden items, and items a gesture holds. */
export type MoveContext = { hidden: (id: Id) => boolean; busy: (id: Id) => boolean };

/** Ignores float noise: a result this close to where a node was is no move. */
const EPS = 1e-6;

/**
 * The absolute `move` ops for the layout's result, checked against the chart as it is when the result arrives: an entity that was removed,
 * hidden or locked meanwhile, that a gesture holds, or that moved since the request (here or at a peer) is left alone. The rest go to the
 * layout's target: the base position shifted as its anchor moved, rounded to whole units; nothing for a node the layout did not move.
 * `y` alone for those that move vertically only (theme lines, and timed items on a time axis: the P1 time-axis rule), `x` and `y` for
 * the rest.
 */
export function layoutMoves(scene: Scene, req: LayoutRequest, res: LayoutResult, base: LayoutBase, ctx: MoveContext): { ops: NetworkOp[]; moved: Moved[] } {
	const ops: NetworkOp[] = [];
	const moved: Moved[] = [];
	req.nodes.forEach((n, i) => {
		const was = n.move ? base.get(n.id) : undefined;
		const doc = scene.entities.get(n.id);
		if (!was || !doc || doc.locked || ctx.hidden(n.id) || ctx.busy(n.id)) return;
		const now = scene.shown(n.id)!;
		if (!Object.is(now.x, was.x) || !Object.is(now.y, was.y)) return;
		const yOnly = n.move === 2;
		const shift = (v: number) => (Number.isFinite(v) && Math.abs(v) > EPS ? v : 0);
		const dx = yOnly ? 0 : shift(res.x[i] - n.x);
		const dy = shift(res.y[i] - n.y);
		if (!dx && !dy) return;
		const [ex, ey] = [finite(was.x), finite(was.y)];
		const x = dx ? Math.round(ex + dx) : ex;
		const y = dy ? Math.round(ey + dy) : ey;
		if (x === was.x && y === was.y) return;
		ops.push(yOnly ? { op: 'move', id: n.id, y } : { op: 'move', id: n.id, x, y });
		moved.push({ id: n.id, from: { x: ex, y: ey }, to: { x, y } });
	});
	return { ops, moved };
}
