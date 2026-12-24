<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type TourLabels = {
		/** Accessible name of the overview card. */
		tour: string;
		/** Text of the action that returns to the overview. */
		backToOverview: string;
		/** Text of the skip button. */
		skip: string;
		/** Text of the back button. */
		back: string;
		/** Text of the next button. */
		next: string;
		/** Text of the button that ends the tour (last step, and the overview card). */
		done: string;
		/** Accessible name of the group of step dots or segments. */
		steps: string;
		/** Accessible name of the list of step titles. */
		stepTitles: string;
		/** Accessible name of the dot of a step; `n` is 1-based. */
		step: (n: number, title: string) => string;
		/** Position of the current step, e.g. “2 of 5”. */
		count: (n: number, total: number) => string;
	};
	const DEFAULTS: TourLabels = {
		tour: 'Tour',
		backToOverview: 'Back to overview',
		skip: 'Skip',
		back: 'Back',
		next: 'Next',
		done: 'Done',
		steps: 'Steps',
		stepTitles: 'Step titles',
		step: (n, title) => `Step ${n}: ${title}`,
		count: (n, total) => `${n} of ${total}`
	};

	export type TourStep = {
		/**
		 * A CSS selector or an element, or an array of them (a group). A group is spotlit as one ring around the union of its
		 * members and gets one connector and one marker; members that cannot be found are left out, and the step is skipped
		 * when none is found. A target that cannot be found when its step comes up is skipped. Leave it out for a
		 * step that points at nothing: `overview` lists it in the card with no marker, callout or line (and without a number,
		 * so the numbers count only the steps that have a target), and `steps` shows it as a centred card with no spotlight
		 * (it still counts in "n of m" and in Back / Next).
		 */
		target?: string | HTMLElement | (string | HTMLElement)[];
		title: string;
		text?: string;
		/** Extra content shown under `text`. */
		content?: Snippet;
		/** Preferred side of the target for the popover (flips to the opposite side when there is no room). Default `bottom`. */
		placement?: 'top' | 'bottom' | 'left' | 'right';
	};
</script>


<script lang="ts">
	import { useLabels } from '../labels.js';
	import { csstext } from '../cssvars.js';
	import { tick, untrack } from 'svelte';
	import Button from './Button.svelte';
	import { link as curve, orderEntries, overlaps, parseRadius, planLinks, ringRadius, straight, unionRect, type Rect, type Side } from '../tour-geometry.js';

	/**
	 * A guided tour: a dimmed backdrop with spotlight cut-outs over the page and an anchored popover (`steps`) or one
	 * card that lists every callout with connectors to its target (`overview`).
	 *
	 * It is a fixed overlay, not a top-layer dialog, so it can sit between the page and its own callouts. It is
	 * modal in behaviour: focus moves into the popover and is kept there (Tab wraps), `Escape` skips the tour,
	 * ArrowLeft / ArrowRight go back / forward, and focus returns to where it was when the tour closes. While a step is
	 * spotlit its target gets `aria-describedby` pointing at the step text.
	 *
	 * Targets are looked up when the tour opens and whenever the layout changes. A step whose target is missing is
	 * skipped (in both modes); if nothing can be shown (no findable target and no step without a `target`) the tour closes
	 * at once and calls `onfinish`.
	 *
	 * **Connectors.** `connector` draws a link from the card (overview) or the popover (steps) to each spotlit target:
	 * `straight` (the overview default), `curve` (a cubic Bézier that leaves the card edge nearest the target, level with the entry's marker
	 * or title on a left / right edge, and enters the target perpendicular to its nearest side) or `none`. With `curve` the
	 * overview list is ordered so that links on the same side do not cross: entries whose target is left or right of the card are
	 * listed top to bottom by target position, the others keep their place.
	 *
	 * **Re-measuring.** Positions are read on resize, on scroll, when a target or the card changes size, every frame for about
	 * 600 ms after the tour opens or the step changes, and after any CSS transition or animation ends anywhere in the
	 * document. Call `remeasure()` to read them right now (for example after moving a target by a transform).
	 *
	 * **Numbering.** The numbers in the overview (and on the page) count only steps that have a findable target: plain steps
	 * (no `target`, or one that cannot be found) are listed without a number, and do not take one.
	 *
	 * **Switching views.** `mode` is bindable. The overview card can offer `tourLabel` ("Take the tour"), which switches to `steps`
	 * at step 0; in `steps` mode a "Back to overview" action is shown when the tour was entered from the overview, or when
	 * `overview` is set.
	 *
	 * In `overview` mode the card can be composed: `header` on top, `children` above the list and a `footer` that replaces
	 * the default Done row (it receives `{ finish, skip, tour }`).
	 *
	 * **Theming.** `--tr-tour-link-color` and `--tr-tour-link-width` style the connectors. The ring corner radius is, in order of
	 * precedence: the `radius` prop, the `--tr-tour-ring-radius` custom property (only when it is set), then the target's own
	 * computed `border-radius` (the first element's for a group) plus `padding`. Under `prefers-reduced-motion` nothing animates.
	 */
	let {
		steps,
		open = $bindable(false),
		step = $bindable(0),
		mode = $bindable('steps'),
		label,
		padding = 6,
		placement = 'bottom',
		connector: want,
		markers = true,
		radius,
		stepper = false,
		stepTitles = false,
		overview = false,
		tourLabel,
		overviewLabel,
		labels,
		header,
		children,
		footer,
		onstep,
		onfinish,
		onskip
	}: {
		steps: TourStep[];
		/** Whether the tour is showing. */
		open?: boolean;
		/** Index into `steps` of the current step (`steps` mode). Reset to 0 when the tour ends. */
		step?: number;
		/** `steps` shows one step at a time; `overview` shows every callout at once. Bindable: the tour switches it itself (see `tourLabel`). */
		mode?: 'steps' | 'overview';
		/** Accessible name of the overview card (default “Tour”). Wins over `labels.tour`. */
		label?: string;
		/** Space in px between a target and the edge of its spotlight. */
		padding?: number;
		/** Where the overview card sits: at the `bottom` of the viewport (default) or in the `centre`. */
		placement?: 'centre' | 'bottom';
		/** The link from the card / popover to the target: a `straight` line, a Bézier `curve`, or `none`. Default: `straight` in `overview` mode, none in `steps` mode (set it to draw one from the popover; the popover then sits 28px from the target instead of 12px). */
		connector?: 'straight' | 'curve' | 'none';
		/** Show the number badges on the targets and in the overview list. `false` hides them and the list has no badge column. */
		markers?: boolean;
		/** Corner radius in px of the spotlight rings; overrides `--tr-tour-ring-radius` and the radius measured from the target. */
		radius?: number;
		/** `steps` mode: a header with one button per step (`dots` or `segments`); `true` means `dots`. */
		stepper?: boolean | 'dots' | 'segments';
		/** `steps` mode: a list of the step titles, each a button that jumps to its step. */
		stepTitles?: boolean;
		/** `steps` mode: always offer "Back to overview" (otherwise only when the tour was entered from the overview). */
		overview?: boolean;
		/** Overview card: label of an action that switches to `steps` at step 0 (the default footer shows it; the `footer` snippet gets `tour`). Omit for none. */
		tourLabel?: string;
		/** Label of the "Back to overview" action. Wins over `labels.backToOverview`. */
		overviewLabel?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<TourLabels>;
		/** Overview card: content above everything else in the card, such as a logo, title and tagline. */
		header?: Snippet;
		/** Overview card: content above the list of callouts. */
		children?: Snippet;
		/** Overview card: replaces the default Done row. Call `finish` (fires `onfinish`) or `skip` (fires `onskip`) to end the tour, or `tour` to switch to `steps`. */
		footer?: Snippet<[{ finish: () => void; skip: () => void; tour: () => void }]>;
		/**
		 * `steps` mode: a step is about to show (on opening and on every change of step), before its target is measured, so the
		 * app can open the UI it points at. The tour measures again after the callback returns; if it returns a promise the
		 * tour waits for it (a rejection is ignored) and then measures.
		 */
		onstep?: (index: number) => void | Promise<unknown>;
		/** The last step was completed (Done). */
		onfinish?: () => void;
		/** The tour was skipped (Skip button or Escape). */
		onskip?: () => void;
	} = $props();
	const L = useLabels('Tour', DEFAULTS, () => labels);

	/** The connector in effect: what was asked for, else `straight` in the overview and none in `steps` (as before connectors existed). */
	const connector = $derived(want ?? (mode === 'steps' ? 'none' : 'straight'));

	type Line = { i: number; side: Side; x1: number; y1: number; x2: number; y2: number; d: string };
	const OPPOSITE = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const;
	const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
	const EDITABLE = 'input, textarea, select, [contenteditable]';
	const MARGIN = 8;
	const GAP = 12;
	/** Space between popover and target when a connector is drawn between them. */
	const LINK_GAP = 28;
	/** How long (ms) positions are checked every frame after the tour opens or the step changes. */
	const SETTLE = 600;

	const uid = $props.id();
	const maskId = `${uid}-mask`;
	const maskRef = `url(#${maskId})`;
	const textId = (i: number) => `${uid}-d${i}`;

	/** The elements each step points at (empty for a step without a target or without a findable one). */
	let els = $state.raw<HTMLElement[][]>([]);
	let geo = $state.raw<{ rects: (Rect | null)[]; radii: number[]; lines: Line[]; order: number[]; vw: number; vh: number }>({ rects: [], radii: [], lines: [], order: [], vw: 0, vh: 0 });
	let ready = $state(false);
	let surface = $state<HTMLElement>();
	let pw = $state(0);
	let ph = $state(0);
	let fromOverview = $state(false);
	let dir = 1;
	let raf = 0;
	let win = 0;
	let runs = 0;
	let announced = -1;

	function resolve(t: TourStep['target']): HTMLElement[] {
		return (Array.isArray(t) ? t : t === undefined ? [] : [t]).flatMap((x) => {
			let e: HTMLElement | null = null;
			if (typeof x !== 'string') e = x.isConnected ? x : null;
			else { try { e = document.querySelector<HTMLElement>(x); } catch { /* an invalid selector matches nothing */ } }
			return e ? [e] : [];
		});
	}
	const boxOf = (e: Element): Rect => {
		const r = e.getBoundingClientRect();
		return { x: r.left, y: r.top, w: r.width, h: r.height };
	};

	function measure() {
		const next = steps.map((s) => resolve(s.target));
		if (next.length !== els.length || next.some((g, i) => g.length !== els[i].length || g.some((e, j) => e !== els[i][j]))) els = next;
		const rects = next.map((g) => unionRect(g.map(boxOf)));
		const radii = next.map((g, i) => (g.length ? parseRadius(getComputedStyle(g[0]).borderTopLeftRadius, rects[i]!.w, rects[i]!.h) : 0));
		let lines: Line[] = [];
		let order: number[] = [];
		if (mode === 'overview' && surface && connector !== 'none') {
			const card = boxOf(surface);
			if (connector === 'curve') order = orderEntries(card, steps.flatMap((_, i) => (ok(i) ? [{ id: i, rect: rects[i] }] : [])));
			const at = new Map<number, { x: number; y: number }>();
			rects.forEach((r, i) => {
				const a = r && surface?.querySelector<HTMLElement>(`[data-anchor="${i}"]`);
				if (a) { const b = boxOf(a); at.set(i, { x: b.x + b.w / 2, y: b.y + b.h / 2 }); }
			});
			const entries = [...at].map(([id, row]) => ({ id, rect: rects[id]!, row }));
			const make = (id: number, from: { x: number; y: number }, side: Side) => {
				const l = (connector === 'curve' ? curve : straight)(from, side, rects[id]!);
				return { i: id, side, x1: l.x1, y1: l.y1, x2: l.x2, y2: l.y2, d: l.d };
			};
			// a straight link with markers starts at the marker; every other link starts on the card edge nearest its target
			lines = planLinks(card, entries).map((p) => make(p.id, connector === 'straight' && markers ? at.get(p.id)! : p.from, p.side));
		}
		const g = { rects, radii, lines, order, vw: window.innerWidth, vh: window.innerHeight };
		const reordered = order.join() !== geo.order.join();
		if (reordered || JSON.stringify(g) !== JSON.stringify(geo)) geo = g;
		ready = true;
		// the list was reordered: the rows moved, so read their positions again once it has rendered
		if (reordered) schedule();
	}
	const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; measure(); }); };

	/** Re-reads every target's position right now. Call it after moving a target in a way the tour cannot see. */
	export function remeasure() {
		if (open) measure();
	}

	function end(kind: 'finish' | 'skip') {
		open = false;
		step = 0;
		dir = 1;
		fromOverview = false;
		if (kind === 'finish') onfinish?.(); else onskip?.();
	}
	/** A step can be shown when it has no target at all (a plain card) or its target was found. */
	const ok = (i: number) => !!steps[i] && (steps[i].target === undefined || !!els[i]?.length);
	// Next and Back re-resolve the targets first: the cached `els` is only refreshed on the next frame or resize, so a
	// target removed just before a key press would otherwise send the tour to a step that is no longer there
	const next = () => {
		measure();
		const j = steps.findIndex((_, i) => i > step && ok(i));
		dir = 1;
		if (j < 0) end('finish'); else step = j;
	};
	const back = () => {
		measure();
		const j = steps.findLastIndex((_, i) => i < step && ok(i));
		dir = -1;
		if (j >= 0) step = j;
	};
	const jump = (i: number) => {
		measure();
		dir = i > step ? 1 : -1;
		step = i;
	};
	const tour = () => {
		fromOverview = true;
		dir = 1;
		step = 0;
		mode = 'steps';
	};
	const overviewAgain = () => {
		step = 0;
		mode = 'overview';
	};

	/** Moves off a step whose target is missing (towards the direction of travel, else the other way); closes when none is left. */
	function settle() {
		if (!steps.some((_, i) => ok(i))) return end('finish');
		if (mode !== 'steps') return;
		if (ok(step)) {
			const r = geo.rects[step];
			if (r && (r.y < 0 || r.x < 0 || r.y + r.h > innerHeight || r.x + r.w > innerWidth)) els[step][0].scrollIntoView({ block: 'center', inline: 'center' });
			return;
		}
		const after = steps.findIndex((_, i) => i > step && ok(i));
		const before = steps.findLastIndex((_, i) => i < step && ok(i));
		step = [dir > 0 ? after : before, dir > 0 ? before : after].find((j) => j >= 0)!;
	}

	/** Checks the positions every frame for a while: a target may still be animating into place. */
	function watch() {
		cancelAnimationFrame(win);
		const until = performance.now() + SETTLE;
		const frame = () => {
			measure();
			if (performance.now() < until) win = requestAnimationFrame(frame);
		};
		win = requestAnimationFrame(frame);
	}

	// the tour starts, or its step / steps change: tell the app, re-resolve targets, skip missing ones, scroll the target into view
	$effect(() => {
		if (!open) { ready = false; announced = -1; return; }
		void steps; void step; void mode;
		const run = ++runs;
		untrack(() => {
			const go = () => {
				if (run !== runs) return;
				measure();
				settle();
				watch();
			};
			if (mode !== 'steps') announced = -1;
			if (!onstep || mode !== 'steps' || step === announced) go();
			else {
				announced = step;
				Promise.resolve(onstep(step)).then(tick, tick).then(go);
			}
		});
		return () => { runs++; cancelAnimationFrame(win); };
	});

	// keep the overlay in step with the page
	$effect(() => {
		if (!open || !ready) return;
		void surface;
		const ro = new ResizeObserver(schedule);
		for (const g of els) for (const e of g) ro.observe(e);
		if (surface) ro.observe(surface);
		ro.observe(document.documentElement);
		addEventListener('resize', schedule);
		addEventListener('scroll', schedule, { capture: true, passive: true });
		document.addEventListener('transitionend', schedule, true);
		document.addEventListener('animationend', schedule, true);
		untrack(schedule);
		return () => {
			ro.disconnect();
			removeEventListener('resize', schedule);
			removeEventListener('scroll', schedule, { capture: true });
			document.removeEventListener('transitionend', schedule, true);
			document.removeEventListener('animationend', schedule, true);
			cancelAnimationFrame(raf);
			raf = 0;
		};
	});

	// focus goes into the tour, is kept there, and returns to where it was
	$effect(() => {
		if (!open) return;
		const prev = document.activeElement as HTMLElement | null;
		const onkeydown = (e: KeyboardEvent) => {
			if (e.defaultPrevented) return;
			if (e.key === 'Escape') { e.preventDefault(); end('skip'); }
			else if (mode === 'steps' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !(e.target as Element).closest?.(EDITABLE)) {
				e.preventDefault();
				if (e.key === 'ArrowRight') next(); else back();
			} else if (e.key === 'Tab' && surface) {
				const items = [...surface.querySelectorAll<HTMLElement>(FOCUSABLE)];
				const first = items[0] ?? surface, last = items[items.length - 1] ?? surface;
				const at = document.activeElement;
				if (!surface.contains(at) || (e.shiftKey && (at === first || at === surface)) || (!e.shiftKey && at === last)) {
					e.preventDefault();
					(e.shiftKey ? last : first).focus();
				}
			}
		};
		const onfocusin = (e: FocusEvent) => { if (surface && !surface.contains(e.target as Node)) surface.focus({ preventScroll: true }); };
		document.addEventListener('keydown', onkeydown);
		document.addEventListener('focusin', onfocusin);
		return () => {
			document.removeEventListener('keydown', onkeydown);
			document.removeEventListener('focusin', onfocusin);
			if (prev?.isConnected) prev.focus({ preventScroll: true });
		};
	});
	$effect(() => {
		void step;
		if (surface) untrack(() => surface?.focus({ preventScroll: true }));
	});

	// spotlit targets point at their step text
	$effect(() => {
		if (!open || !ready) return;
		const undo: (() => void)[] = [];
		els.forEach((group, i) => {
			const s = steps[i];
			if ((mode === 'steps' && i !== step) || !(s?.text || s?.content)) return;
			for (const el of group) {
				const before = el.getAttribute('aria-describedby');
				el.setAttribute('aria-describedby', before ? `${before} ${textId(i)}` : textId(i));
				undo.push(() => (before === null ? el.removeAttribute('aria-describedby') : el.setAttribute('aria-describedby', before)));
			}
		});
		return () => undo.forEach((f) => f());
	});

	/** Steps with a findable target: they get a spotlight (and a marker, line and number in the overview). */
	const avail = $derived(els.flatMap((g, i) => (g.length ? [i] : [])));
	/** Every step that can be shown, in order: found targets plus steps without a target. */
	const listed = $derived(steps.flatMap((_, i) => (ok(i) ? [i] : [])));
	/** The overview rows: `listed`, in the order that keeps `curve` links from crossing. */
	const rows = $derived(geo.order.length ? geo.order : listed);
	const numbered = $derived(rows.filter((i) => avail.includes(i)));
	const rectOf = (i: number) => geo.rects[i];
	const cutOf = (r: Rect) => ({ x: r.x - padding, y: r.y - padding, w: r.w + padding * 2, h: r.h + padding * 2 });
	const cuts = $derived(
		(mode === 'steps' ? avail.filter((i) => i === step) : avail).map((i) => ({ i, ...cutOf(rectOf(i)!) }))
	);
	/** `rx` as a style so that the custom property can take part: the prop wins, then the property when set, then the measured radius. */
	const rx = (i: number) => (radius !== undefined ? `rx:${radius}px` : `rx:var(--tr-tour-ring-radius, ${ringRadius(geo.radii[i], padding)}px)`);

	const here = $derived(mode === 'steps' ? (rectOf(step) ?? null) : null);
	const plain = $derived(mode === 'steps' && !!steps[step] && steps[step].target === undefined);
	const markStyle = (c: { x: number; y: number }) => `left:${Math.round(c.x - 10)}px;top:${Math.round(c.y - 10)}px`;

	const place = $derived.by(() => {
		if (!here) return { x: 0, y: 0, side: 'centre' as const };
		const c = cutOf(here);
		const { vw, vh } = geo;
		const gap = connector === 'none' ? GAP : LINK_GAP;
		const pref = steps[step].placement ?? 'bottom';
		const fits = (side: keyof typeof OPPOSITE) =>
			side === 'top' ? c.y - gap - ph >= MARGIN
			: side === 'bottom' ? c.y + c.h + gap + ph <= vh - MARGIN
			: side === 'left' ? c.x - gap - pw >= MARGIN
			: c.x + c.w + gap + pw <= vw - MARGIN;
		const at = (side: keyof typeof OPPOSITE) => {
			const across = side === 'top' || side === 'bottom';
			const x = across ? c.x + c.w / 2 - pw / 2 : side === 'left' ? c.x - gap - pw : c.x + c.w + gap;
			const y = across ? (side === 'top' ? c.y - gap - ph : c.y + c.h + gap) : c.y + c.h / 2 - ph / 2;
			return { x: Math.min(Math.max(x, MARGIN), Math.max(MARGIN, vw - pw - MARGIN)), y: Math.min(Math.max(y, MARGIN), Math.max(MARGIN, vh - ph - MARGIN)) };
		};
		// prefer a side that fits and leaves the other steps' targets uncovered; failing that, the preferred side or its opposite
		const others = geo.rects.flatMap((r, i) => (r && i !== step && ok(i) ? [cutOf(r)] : []));
		const clear = (side: keyof typeof OPPOSITE) => { const p = at(side); return !others.some((o) => overlaps({ ...p, w: pw, h: ph }, o)); };
		const tries: (keyof typeof OPPOSITE)[] = pref === 'top' || pref === 'bottom' ? [pref, OPPOSITE[pref], 'right', 'left'] : [pref, OPPOSITE[pref], 'bottom', 'top'];
		// only a preferred side that fits but covers another target is given up for another side; otherwise flip and clamp as always
		const side = fits(pref) && !clear(pref) ? (tries.find((s) => fits(s) && clear(s)) ?? pref) : [pref, OPPOSITE[pref]].find(fits) ?? pref;
		return { ...at(side), side };
	});
	const panelStyle = $derived(here ? `left:${Math.round(place.x)}px;top:${Math.round(place.y)}px` : undefined);
	/** `steps` mode: the link from the popover edge that faces the target to the target. */
	const stepLine = $derived.by((): Line[] => {
		if (!here || connector === 'none') return [];
		const card = { x: Math.round(place.x), y: Math.round(place.y), w: pw, h: ph };
		const side = OPPOSITE[place.side as keyof typeof OPPOSITE];
		const cx = here.x + here.w / 2, cy = here.y + here.h / 2;
		const inset = (v: number, lo: number, len: number) => Math.min(Math.max(v, lo + 12), lo + Math.max(len - 12, 12));
		const from = side === 'left' || side === 'right'
			? { x: side === 'left' ? card.x : card.x + card.w, y: inset(cy, card.y, card.h) }
			: { x: inset(cx, card.x, card.w), y: side === 'top' ? card.y : card.y + card.h };
		const l = (connector === 'curve' ? curve : straight)(from, side, here);
		return [{ i: step, side, x1: l.x1, y1: l.y1, x2: l.x2, y2: l.y2, d: l.d }];
	});
	const links = $derived(connector === 'none' ? [] : mode === 'steps' ? stepLine : geo.lines);
	const position = $derived(listed.indexOf(step) + 1);
	const last = $derived(!steps.some((_, i) => i > step && ok(i)));
	const first = $derived(!steps.some((_, i) => i < step && ok(i)));
	const finish = () => end('finish');
	const skip = () => end('skip');
</script>

{#snippet body(i: number)}
	{const s = $derived(steps[i])}
	{#if s.text}<p class="text" id={textId(i)}>{s.text}</p>{/if}
	{#if s.content}<div class="extra" id={s.text ? undefined : textId(i)}>{@render s.content()}</div>{/if}
{/snippet}

{#if open && ready}
	<div class="tr-tour" data-mode={mode} data-connector={connector}>
		<svg class="shade" aria-hidden="true">
			<defs>
				<mask id={maskId}>
					<rect width="100%" height="100%" fill="white" />
					{#each cuts as c (c.i)}<rect class="cut" data-i={c.i} x={c.x} y={c.y} width={c.w} height={c.h} {@attach csstext(() => rx(c.i))} fill="black" />{/each}
				</mask>
			</defs>
			<rect class="scrim" width="100%" height="100%" mask={maskRef} />
			{#each cuts as c (c.i)}<rect class="ring" data-i={c.i} x={c.x} y={c.y} width={c.w} height={c.h} {@attach csstext(() => rx(c.i))} />{/each}
			{#each links as l (l.i)}
				{#if connector === 'curve'}
					<path class="link" data-i={l.i} data-side={l.side} d={l.d} pathLength="1" />
				{:else}
					<line class="link" data-i={l.i} data-side={l.side} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} pathLength="1" />
				{/if}
			{/each}
		</svg>

		{#if here || plain}
			<div class={['panel', { plain }]} role="dialog" aria-labelledby="{uid}-title" aria-describedby={plain && (steps[step].text || steps[step].content) ? textId(step) : undefined} tabindex="-1" data-side={place.side} {@attach csstext(() => panelStyle)} bind:this={surface} bind:offsetWidth={pw} bind:offsetHeight={ph}>
				{#if stepper || fromOverview || overview}
					<div class="top">
						{#if stepper}
							<div class="stepper" data-kind={stepper === 'segments' ? 'segments' : 'dots'} role="group" aria-label={L.steps}>
								{#each listed as i, n (i)}
									<button type="button" class="pip" aria-label={L.step(n + 1, steps[i].title)} aria-current={i === step ? 'step' : undefined} onclick={() => jump(i)}></button>
								{/each}
							</div>
						{/if}
						{#if fromOverview || overview}<span class="actions"><Button variant="minimal" size="sm" onclick={overviewAgain}>{overviewLabel ?? L.backToOverview}</Button></span>{/if}
					</div>
				{/if}
				<h2 class="title" id="{uid}-title">{steps[step].title}</h2>
				{@render body(step)}
				{#if stepTitles}
					<ol class="titles" aria-label={L.stepTitles}>
						{#each listed as i (i)}
							<li><button type="button" class="ttl" aria-current={i === step ? 'step' : undefined} onclick={() => jump(i)}>{steps[i].title}</button></li>
						{/each}
					</ol>
				{/if}
				<div class="foot">
					<span class="count" aria-live="polite">{L.count(position, listed.length)}</span>
					<span class="actions">
						{#if !last}<Button variant="minimal" size="sm" onclick={skip}>{L.skip}</Button>{/if}
						<Button variant="outlined" size="sm" disabled={first} onclick={back}>{L.back}</Button>
						<Button size="sm" onclick={next}>{last ? L.done : L.next}</Button>
					</span>
				</div>
			</div>
		{:else if mode === 'overview'}
			{#if markers}
				{#each cuts as c (c.i)}
					<span class="mark" aria-hidden="true" {@attach csstext(() => markStyle(c))}>{numbered.indexOf(c.i) + 1}</span>
				{/each}
			{/if}
			<div class="panel card" data-placement={placement} role="dialog" aria-label={label ?? L.tour} tabindex="-1" bind:this={surface}>
				{#if header}<div class="head">{@render header()}</div>{/if}
				{#if children}<div class="intro">{@render children()}</div>{/if}
				<ol class="list">
					{#each rows as i (i)}
						<li class="callout" data-i={i} data-plain={markers && steps[i].target === undefined ? '' : undefined}>
							{#if markers && steps[i].target !== undefined}<span class="badge" data-badge={i} data-anchor={i} aria-hidden="true">{numbered.indexOf(i) + 1}</span>{/if}
							<div>
								<h2 class="title" data-anchor={markers ? undefined : i}>{steps[i].title}</h2>
								{@render body(i)}
							</div>
						</li>
					{/each}
				</ol>
				{#if footer}
					<div class="foot custom">{@render footer({ finish, skip, tour })}</div>
				{:else}
					<div class="foot"><span class="actions">
						{#if tourLabel}<Button variant="outlined" size="sm" onclick={tour}>{tourLabel}</Button>{/if}
						<Button size="sm" onclick={finish}>{L.done}</Button>
					</span></div>
				{/if}
			</div>
		{/if}
	</div>
{/if}

<style>
	.tr-tour { position: fixed; inset: 0; z-index: 400; }
	.shade { position: absolute; inset: 0; width: 100%; height: 100%; }
	.scrim { fill: var(--tr-scrim); }
	.cut, .ring { transition: x var(--tr-dur-move) ease, y var(--tr-dur-move) ease, width var(--tr-dur-move) ease, height var(--tr-dur-move) ease, rx var(--tr-dur-move) ease; }
	.ring { fill: none; stroke: var(--tr-primary); stroke-width: 2; }
	.link { fill: none; stroke: var(--tr-tour-link-color, var(--tr-primary)); stroke-width: var(--tr-tour-link-width, 2); stroke-linecap: round; stroke-dasharray: 1; animation: draw 0.4s ease-out; }
	@keyframes draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
	.panel {
		position: fixed; box-sizing: border-box; width: min(22rem, calc(100vw - 16px)); padding: var(--tr-space-4);
		background: var(--tr-surface-container-high); color: var(--tr-on-surface); border: 1px solid var(--tr-outline-variant);
		border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-3); font: 400 var(--tr-text-sm) / 1.45 var(--tr-font-sans);
		outline: none; transition: left var(--tr-dur-move) ease, top var(--tr-dur-move) ease;
	}
	.panel:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: 2px; }
	.panel.plain { left: 50%; top: 50%; transform: translate(-50%, -50%); transition: none; }
	.card { left: 50%; bottom: var(--tr-space-6); transform: translateX(-50%); width: min(30rem, calc(100vw - 16px)); max-height: 50vh; overflow: auto; transition: none; }
	.card[data-placement='centre'] { top: 50%; bottom: auto; transform: translate(-50%, -50%); max-height: min(80vh, 40rem); }
	.callout[data-plain] { padding-left: calc(1.375rem + var(--tr-space-3)); }
	.head { margin-bottom: var(--tr-space-3); }
	.intro { margin-bottom: var(--tr-space-3); }
	.foot.custom { display: block; }
	.title { margin: 0 0 var(--tr-space-1); font: 600 var(--tr-text-md) / 1.3 var(--tr-font-sans); }
	.text { margin: 0; color: var(--tr-on-surface-variant); }
	.extra { margin-top: var(--tr-space-2); }
	.foot { display: flex; align-items: center; justify-content: space-between; gap: var(--tr-space-3); margin-top: var(--tr-space-3); }
	.count { color: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); }
	.actions { display: inline-flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--tr-space-2); margin-left: auto; }
	.top { display: flex; align-items: center; justify-content: space-between; gap: var(--tr-space-2); margin-bottom: var(--tr-space-2); }
	.stepper { display: flex; flex: 1; min-width: 0; align-items: center; }
	.pip { all: unset; box-sizing: border-box; display: flex; align-items: center; justify-content: center; min-width: 1.5rem; height: 1.5rem; cursor: pointer; }
	.pip::before { content: ''; width: 0.5rem; height: 0.5rem; border-radius: 50%; background: var(--tr-outline); transition: background 0.2s ease, transform var(--tr-dur-move) ease; }
	.pip[aria-current='step']::before { background: var(--tr-primary); transform: scale(1.4); }
	.stepper[data-kind='segments'] { gap: 2px; }
	.stepper[data-kind='segments'] .pip { flex: 1; }
	.stepper[data-kind='segments'] .pip::before { width: 100%; height: 0.25rem; border-radius: 2px; transform: none; }
	.pip:focus-visible, .ttl:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: 1px; border-radius: var(--tr-radius-sm); }
	.titles { margin: var(--tr-space-3) 0 0; padding: 0; list-style: none; display: grid; gap: 2px; }
	.ttl { all: unset; box-sizing: border-box; display: block; width: 100%; padding: 2px var(--tr-space-2); border-radius: var(--tr-radius-sm); color: var(--tr-on-surface-variant); cursor: pointer; }
	.ttl:hover { background: var(--tr-surface-container-highest); }
	.ttl[aria-current='step'] { color: var(--tr-on-surface); font-weight: 600; }
	.list { margin: 0; padding: 0; list-style: none; display: grid; gap: var(--tr-space-3); }
	.callout { display: flex; gap: var(--tr-space-3); align-items: flex-start; }
	.badge, .mark {
		display: inline-flex; align-items: center; justify-content: center; flex: none; box-sizing: border-box; width: 1.375rem; height: 1.375rem;
		border-radius: 50%; background: var(--tr-primary); color: var(--tr-on-primary); font: 600 var(--tr-text-xs) / 1 var(--tr-font-sans);
	}
	.mark { position: fixed; }
	@media (prefers-reduced-motion: reduce) {
		.link { animation: none; }
	}
</style>
