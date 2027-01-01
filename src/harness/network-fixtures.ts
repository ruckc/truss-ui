// Charts for the @ruckc/truss-network harness, docs and tests: every entity kind with attributes, frames, pictures and intents; fans of parallel
// links in every style and direction, bends, theme-line ends and a dangling link; and a large generated chart for the performance check.
import type { NetworkEntity, NetworkLink, Peer } from '@ruckc/truss-network';

/** A 2×2 PNG (a small checkerboard) as a data URL: the harness's CSP allows data: images, so pictures load without a network. */
export const picture = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGNgYPj/n4GBgYGJgYEBAEcPBgFG0xNpAAAAAElFTkSuQmCC';

export function kinds(): { entities: NetworkEntity[]; links: NetworkLink[] } {
	const entities: NetworkEntity[] = [
		{ id: 'p1', kind: 'icon', icon: 'user', x: 40, y: 60, label: 'Ada Brook', intent: 'primary', attributes: [{ symbol: 'phone', value: '+1 555 0100' }, { value: 'Analyst', color: '#1e7a3c' }], frame: { shape: 'circle', width: 2 } },
		{ id: 'p2', kind: 'icon', icon: 'users', x: 340, y: 60, label: 'Northwind crew with a very long name that wraps onto two lines and then some more', frame: { shape: 'rounded', color: '#8a5a00', fill: 'var(--tr-surface-container)' }, picture },
		{ id: 'p3', kind: 'icon', icon: 'globe', x: 640, y: 60, label: 'Square', frame: { shape: 'square' }, size: 40, color: 'oklch(55% 0.15 250)' },
		{ id: 'b1', kind: 'box', x: 20, y: 260, width: 180, height: 96, label: 'Harbour Holdings Ltd', icon: 'home', attributes: [{ symbol: 'map-pin', value: 'Pier 4' }, { value: 'Registered 2019' }, { value: 'Row that does not fit' }], fill: 'var(--tr-surface-container-high)', intent: 'warning' },
		{ id: 'b2', kind: 'box', x: 320, y: 260, width: 160, height: 64, label: 'Picture box', picture, radius: 12, intent: 'danger' },
		{ id: 'c1', kind: 'circle', x: 620, y: 250, size: 72, label: 'Hub', icon: 'share', fill: '#d8e2ff', attributes: [{ symbol: 'tag', value: 'core' }], intent: 'success' },
		{ id: 'c2', kind: 'circle', x: 820, y: 250, size: 56, label: 'Photo', picture, z: 2 },
		{ id: 't1', kind: 'text', x: 20, y: 420, width: 200, label: 'Free text that wraps across several lines at its width, with a border.', border: '#74777f', fill: 'var(--tr-surface-container-low)', fontSize: 13 },
		{ id: 't2', kind: 'text', x: 260, y: 420, width: 160, label: 'Centred', align: 'center', fontSize: 16, color: '#1f5fbf' },
		{ id: 't3', kind: 'text', x: 460, y: 420, width: 120, label: 'End aligned', align: 'end' },
		{ id: 'e1', kind: 'event', x: 620, y: 400, width: 200, height: 84, start: Date.UTC(2026, 2, 14, 9, 30), label: 'Meeting at the docks', icon: 'calendar', attributes: [{ value: 'Witnessed' }], intent: 'primary', dateFormat: { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' } },
		{ id: 'e2', kind: 'event', x: 860, y: 400, width: 180, height: 64, start: Date.UTC(2026, 2, 15), end: Date.UTC(2026, 2, 17), label: 'Transfer window', dateFormat: { dateStyle: 'short', timeZone: 'UTC' }, locked: true },
		{ id: 'l1', kind: 'themeline', x: 0, y: 560, label: 'Ada Brook timeline', icon: 'user', intent: 'primary' },
		{ id: 'l2', kind: 'themeline', x: 0, y: 620, label: 'Vessel', style: 'dashed', width: 2, color: '#8a5a00' }
	];
	const links: NetworkLink[] = [
		{ id: 'k1', from: 'p1', to: 'p2', direction: 'forward', label: 'calls' },
		{ id: 'k2', from: 'p1', to: 'p2', direction: 'back', style: 'dashed', color: '#b3261e' },
		{ id: 'k3', from: 'p2', to: 'p1', direction: 'both', style: 'dotted', width: 3 },
		{ id: 'k4', from: 'p2', to: 'p3', intent: 'success', label: 'owns', lane: 1 },
		{ id: 'k5', from: 'b1', to: 'c1', bends: [{ x: 300, y: 380 }, { x: 560, y: 380 }], direction: 'forward', label: 'pays' },
		{ id: 'k6', from: 'p1', to: 'b1', intent: 'neutral' },
		{ id: 'k7', from: 'c1', to: 'c2', direction: 'forward' },
		{ id: 'k8', from: { id: 'l1', x: 700 }, to: 'e1', direction: 'forward', label: 'attended' },
		{ id: 'k9', from: { id: 'l2' }, to: 'e2', style: 'dashed' },
		{ id: 'k10', from: 'c1', to: 'c1', label: 'self' },
		{ id: 'k11', from: 'p3', to: 'ghost', label: 'dangling' },
		{ id: 'k12', from: 'b2', to: 'c1', locked: true, width: 2 }
	];
	return { entities, links };
}

/** A small chart for behaviour tests: three boxes in a row, one link, a theme line, a locked circle. */
export function small(): { entities: NetworkEntity[]; links: NetworkLink[] } {
	return {
		entities: [
			{ id: 'a', kind: 'box', x: 0, y: 0, width: 120, height: 60, label: 'Alpha' },
			{ id: 'b', kind: 'box', x: 300, y: 0, width: 120, height: 60, label: 'Bravo' },
			{ id: 'c', kind: 'box', x: 300, y: 200, width: 120, height: 60, label: 'Charlie' },
			{ id: 'd', kind: 'circle', x: 0, y: 200, size: 60, label: 'Delta', locked: true },
			{ id: 'line', kind: 'themeline', x: 0, y: 400, label: 'Line' }
		],
		links: [{ id: 'ab', from: 'a', to: 'b', label: 'ab' }, { id: 'bc', from: 'b', to: 'c' }]
	};
}

export const peers: Peer[] = [
	{ peer: 'u1', name: 'Grace', color: '#b3261e', cursor: { x: 200, y: 150 }, selection: ['p1', 'k5'], dragging: ['p1'] },
	{ peer: 'u2', name: 'Linus', color: '#1e7a3c', cursor: null, selection: ['c1'] },
	{ peer: 'u3', name: 'Bad colour', color: 'url(javascript:alert(1))', cursor: { x: 400, y: 500 } }
];

/** A deterministic pseudo-random sequence (mulberry32), so the large chart is the same on every run. */
function rng(seed: number) {
	let a = seed;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const ICONS = ['user', 'users', 'phone', 'home', 'globe', 'database', 'key', 'tag'] as const;

/** `n` entities on a jittered grid (icons, boxes and circles, all labelled, some with rows) and `m` links between near neighbours. */
export function large(n = 5000, m = 10000): { entities: NetworkEntity[]; links: NetworkLink[] } {
	const r = rng(447);
	const cols = Math.ceil(Math.sqrt(n));
	const entities: NetworkEntity[] = [];
	for (let i = 0; i < n; i++) {
		const x = (i % cols) * 220 + r() * 60;
		const y = Math.floor(i / cols) * 180 + r() * 60;
		const label = `Entity ${i}`;
		const attributes = i % 3 === 0 ? [{ symbol: 'phone', value: `+1 555 ${1000 + i}` }] : undefined;
		const k = i % 10;
		if (k < 6) entities.push({ id: `n${i}`, kind: 'icon', icon: ICONS[i % ICONS.length], x, y, label, attributes, intent: k === 0 ? 'primary' : undefined });
		else if (k < 9) entities.push({ id: `n${i}`, kind: 'box', x, y, width: 140, height: 56, label, attributes });
		else entities.push({ id: `n${i}`, kind: 'circle', x, y, size: 56, label, icon: 'database' });
	}
	const links: NetworkLink[] = [];
	for (let j = 0; j < m; j++) {
		const a = Math.floor(r() * n);
		const step = [1, cols, cols + 1, cols - 1][j % 4];
		const b = (a + step) % n;
		links.push({ id: `m${j}`, from: `n${a}`, to: `n${b}`, direction: j % 3 === 0 ? 'forward' : undefined, style: j % 7 === 0 ? 'dashed' : undefined, label: j % 25 === 0 ? 'rel' : undefined });
	}
	return { entities, links };
}

/**
 * A find-path chart (#447 P2): a fixed background of 15 entities on a 5×3 grid, linked to their neighbours, and a path of five new entities
 * (`path`) from the top-left entity to the top-right one, all dropped in a row across the middle of the grid, where their links run behind
 * the background and the background's links behind them. `layout(kind, { ids: path })` has to lay the path out readably around it.
 */
export function findPath(): { entities: NetworkEntity[]; links: NetworkLink[]; path: string[] } {
	const entities: NetworkEntity[] = [];
	const links: NetworkLink[] = [];
	for (let i = 0; i < 15; i++) {
		const [c, r] = [i % 5, Math.floor(i / 5)];
		const x = c * 220;
		const y = r * 180;
		entities.push(i % 2 ? { id: `g${i}`, kind: 'box', x, y, width: 120, height: 48, label: `Company ${i}` } : { id: `g${i}`, kind: 'icon', icon: 'user', x: x + 36, y, label: `Person ${i}` });
		if (c < 4) links.push({ id: `gh${i}`, from: `g${i}`, to: `g${i + 1}` });
		if (r < 2) links.push({ id: `gv${i}`, from: `g${i}`, to: `g${i + 5}` });
	}
	const path = ['p0', 'p1', 'p2', 'p3', 'p4'];
	path.forEach((id, k) => entities.push({ id, kind: 'circle', size: 40, x: 40 + k * 200, y: 190, label: `Step ${k}` }));
	links.push({ id: 'pa', from: 'g0', to: 'p0', direction: 'forward' });
	for (let k = 0; k < 4; k++) links.push({ id: `pp${k}`, from: path[k], to: path[k + 1], direction: 'forward' });
	links.push({ id: 'pz', from: 'p4', to: 'g4', direction: 'forward' });
	return { entities, links, path };
}

/** Theme lines in a poor order: each event links to the lines two apart, so the links cross the line between them. */
export function themelines(): { entities: NetworkEntity[]; links: NetworkLink[] } {
	const entities: NetworkEntity[] = [
		{ id: 'tA', kind: 'themeline', x: 0, y: 0, label: 'A' },
		{ id: 'tB', kind: 'themeline', x: 0, y: 100, label: 'B' },
		{ id: 'tC', kind: 'themeline', x: 0, y: 200, label: 'C' },
		{ id: 'tD', kind: 'themeline', x: 0, y: 300, label: 'D' },
		{ id: 'ev1', kind: 'event', x: 100, y: 340, width: 120, height: 48, start: Date.UTC(2026, 0, 1), label: 'One', dateFormat: { dateStyle: 'short', timeZone: 'UTC' } },
		{ id: 'ev2', kind: 'event', x: 400, y: 340, width: 120, height: 48, start: Date.UTC(2026, 0, 2), label: 'Two', dateFormat: { dateStyle: 'short', timeZone: 'UTC' } }
	];
	const links: NetworkLink[] = [
		{ id: 'x1', from: { id: 'tA', x: 160 }, to: { id: 'tC', x: 160 } },
		{ id: 'x2', from: { id: 'tB', x: 460 }, to: { id: 'tD', x: 460 } },
		{ id: 'x3', from: { id: 'tA', x: 300 }, to: { id: 'tC', x: 300 } },
		{ id: 'x4', from: { id: 'tC', x: 160 }, to: 'ev1' },
		{ id: 'x5', from: { id: 'tD', x: 460 }, to: 'ev2' }
	];
	return { entities, links };
}

/**
 * A large timed chart for the time axis (#447 P2): `n` events in 70 rows, six hours apart along the time, with some spans and labels, and `m`
 * links between neighbours (theme lines every tenth row, links to them at a time). With `scale` 220 units per six hours, it is as wide and as dense as
 * the `large` chart.
 */
export function timedLarge(n = 5000, m = 2000): { entities: NetworkEntity[]; links: NetworkLink[]; scale: number } {
	const r = rng(4470);
	const t0 = Date.UTC(2026, 0, 1);
	const H6 = 6 * 3_600_000;
	const entities: NetworkEntity[] = [];
	for (let i = 0; i < n; i++) {
		const row = i % 70;
		const start = t0 + Math.floor(i / 70) * H6 + Math.floor(r() * 3_600_000);
		entities.push({ id: `v${i}`, kind: 'event', start, end: i % 4 === 0 ? start + H6 : undefined, x: 0, y: row * 180, width: 150, height: 56, label: `Event ${i}`, attributes: i % 5 === 0 ? [{ value: `Ref ${i}` }] : undefined });
	}
	for (let k = 0; k < 7; k++) entities.push({ id: `line${k}`, kind: 'themeline', x: 0, y: k * 1800 + 150, label: `Line ${k}`, start: t0 + k * H6, end: t0 + (60 + k) * H6 });
	const links: NetworkLink[] = [];
	for (let j = 0; j < m; j++) {
		const a = Math.floor(r() * n);
		if (j % 10 === 0) links.push({ id: `w${j}`, from: { id: `line${j % 7}`, t: t0 + Math.floor(a / 70) * H6 }, to: `v${a}`, direction: 'forward' });
		else links.push({ id: `w${j}`, from: `v${a}`, to: `v${(a + (j % 2 ? 1 : 70)) % n}`, label: j % 25 === 0 ? 'rel' : undefined });
	}
	return { entities, links, scale: 220 / H6 };
}
