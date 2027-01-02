<script lang="ts">
	// #447: a Network wired like an app would wire it: the document lives here, every change is applied with applyOps (all batches, only the
	// committed ones, or none), and `remote` (a bound prop tests write) applies a batch "from another user" to the current document.
	import { untrack } from 'svelte';
	import { Network, applyOps, type NetworkEntity, type NetworkLink, type NetworkChange, type NetworkOp, type NetworkItem, type ChangeOrigin, type Id, type Mode, type Viewport, type LayoutKind, type LayoutOptions, type NetworkTimeScale } from '@ruckc/truss-network';
	import { hs } from './state.svelte';
	import { Scene } from '../../packages/network/src/lib/scene';
	import { layoutRequest } from '../../packages/network/src/lib/layout-client';
	import { readability } from '../../packages/network/src/lib/layout';

	let {
		entities = $bindable([]),
		links = $bindable([]),
		selection = $bindable([]),
		mode = $bindable('select'),
		viewport = $bindable(),
		remote = [],
		apply = 'all',
		reid = false,
		veto = false,
		...rest
	}: { entities?: NetworkEntity[]; links?: NetworkLink[]; selection?: Id[]; mode?: Mode; viewport?: Viewport; remote?: NetworkOp[]; apply?: 'all' | 'end' | 'none'; reid?: boolean; veto?: boolean; [k: string]: unknown } = $props();

	let net = $state<ReturnType<typeof Network>>();
	function onchange(c: NetworkChange) {
		hs.event('change', [c]);
		if (apply === 'none' || (apply === 'end' && (c.phase === 'begin' || c.phase === 'update'))) return;
		({ entities, links } = applyOps({ entities, links }, c.ops));
	}
	// the app's own ids and defaults (or a veto)
	function oncreate<T extends NetworkItem>(item: T, origin: ChangeOrigin): T | null {
		hs.event('create', [item, origin]);
		if (veto) return null;
		return reid ? { ...item, id: `app-${item.id.length}`, meta: { by: 'app' } } : item;
	}
	$effect(() => {
		const ops = remote;
		if (!ops.length) return;
		untrack(() => ({ entities, links } = applyOps({ entities, links }, ops)));
	});

	export const fit = (...a: Parameters<ReturnType<typeof Network>['fit']>) => net!.fit(...a);
	export const zoomTo = (...a: Parameters<ReturnType<typeof Network>['zoomTo']>) => net!.zoomTo(...a);
	export const focusItem = (id: Id) => net!.focusItem(id);
	export const editLabel = (id: Id) => net!.editLabel(id);
	export const toClient = (p: { x: number; y: number }) => net!.toClient(p);
	export const toChart = (p: { x: number; y: number }) => net!.toChart(p);
	export const changeKind = (id: Id, item: NetworkEntity) => net!.changeKind(id, item);
	/** #461: the live time scale (the method), and every scale `ontimescale` reported, in order (the objects themselves, for in-page tests). */
	export const timeScale = () => net!.timeScale();
	const reported: (NetworkTimeScale | null)[] = [];
	export const scales = () => reported;
	function ontimescale(s: NetworkTimeScale | null) {
		reported.push(s);
		hs.event('timescale', [s && { mode: s.mode, origin: s.origin, scale: s.scale, timeZone: s.timeZone }]);
	}
	/** Export and print, settled to something a test can read: the SVG text, the PNG's type, header bytes and corner pixels, or the error's name. */
	const settled = <T,>(p: Promise<T>) => p.then((value) => ({ ok: true as const, value }), (e: Error) => ({ ok: false as const, error: `${e.name}: ${e.message}` }));
	export const exportSvg = (options?: Parameters<ReturnType<typeof Network>['exportSvg']>[0]) => settled(net!.exportSvg(options));
	export const exportPng = (options?: Parameters<ReturnType<typeof Network>['exportPng']>[0]) => settled(net!.exportPng(options).then(pngInfo));
	export const print = (options?: Parameters<ReturnType<typeof Network>['print']>[0]) => settled(net!.print(options));
	async function pngInfo(b: Blob) {
		const bytes = [...new Uint8Array(await b.arrayBuffer()).slice(0, 24)];
		const bmp = await createImageBitmap(b);
		const c = document.createElement('canvas');
		[c.width, c.height] = [bmp.width, bmp.height];
		const ctx = c.getContext('2d')!;
		ctx.drawImage(bmp, 0, 0);
		const px = (x: number, y: number) => [...ctx.getImageData(x, y, 1, 1).data];
		return { type: b.type, bytes, width: bmp.width, height: bmp.height, corner: px(0, 0), center: px(bmp.width >> 1, bmp.height >> 1) };
	}
	/** Keeps the chart instance on `window.__net`, so a test can call it after unmounting. */
	export const keep = () => ((window as any).__net = net);
	/** Runs a layout; `abortAfter` (ms, or 0 for at once) cancels it through a signal. Resolves to 'ok' or the error's name, with the time taken. */
	export async function layout(kind: LayoutKind, options: LayoutOptions & { abortAfter?: number; groups?: Record<string, string> } = {}) {
		const { abortAfter, groups, ...opts } = options;
		const ctl = new AbortController();
		if (abortAfter === 0) ctl.abort();
		else if (abortAfter !== undefined) setTimeout(() => ctl.abort(), abortAfter);
		const t0 = performance.now();
		const run = net!.layout(kind, { ...opts, signal: ctl.signal, groupOf: groups ? (id) => groups[id] : undefined });
		return run.then(() => ({ result: 'ok', ms: performance.now() - t0 }), (e: Error) => ({ result: e.name, ms: performance.now() - t0 }));
	}
	/** Starts a layout without waiting, so a test can start another (which cancels it) or read the animation. */
	export function startLayout(kind: LayoutKind, options: LayoutOptions = {}) {
		pending = net!.layout(kind, options).then(() => 'ok', (e: Error) => e.name);
	}
	let pending: Promise<string> | null = null;
	export const pendingResult = () => pending;
	/** The readability metric (layout.ts) of the current document: links behind entities, link crossings, overlapping entities. */
	export function metrics(clearance = 0) {
		const measure = (() => {
			const ctx = document.createElement('canvas').getContext('2d')!;
			const font = getComputedStyle(document.querySelector('.trn')!).fontFamily;
			return (text: string, size: number, bold = false) => {
				ctx.font = `${bold ? '600 ' : ''}${size}px ${font}`;
				return ctx.measureText(text).width;
			};
		})();
		const scene = new Scene(measure, () => '');
		scene.sync(entities, links);
		const req = layoutRequest(scene, 'force', { ids: [] }, { selection: [], hidden: () => false, timeAxis: false });
		return readability(req.nodes, req.edges, clearance);
	}
</script>

<Network bind:this={net} label="Case chart" {entities} {links} bind:selection bind:mode bind:viewport {onchange} {oncreate} {ontimescale} {...rest} />
