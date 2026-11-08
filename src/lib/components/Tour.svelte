<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type TourStep = {
		/**
		 * A CSS selector or an element. A target that cannot be found when its step comes up is skipped. Leave it out for a
		 * step that points at nothing: `overview` lists it in the card with no marker, callout or line, and `steps` shows it
		 * as a centred card with no spotlight (it still counts in "n of m" and in Back / Next).
		 */
		target?: string | HTMLElement;
		title: string;
		text?: string;
		/** Extra content shown under `text`. */
		content?: Snippet;
		/** Preferred side of the target for the popover (flips to the opposite side when there is no room). Default `bottom`. */
		placement?: 'top' | 'bottom' | 'left' | 'right';
	};
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import Button from './Button.svelte';

	/**
	 * A guided tour: a dimmed backdrop with spotlight cut-outs over the page and an anchored popover (`steps`) or one
	 * card that lists every callout with connector lines to its target (`overview`).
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
	 * In `overview` mode the card can be composed: `header` on top, `children` above the list and a `footer` that replaces
	 * the default Done row (it receives `{ finish, skip }` to end the tour).
	 */
	let {
		steps,
		open = $bindable(false),
		step = $bindable(0),
		mode = 'steps',
		label = 'Tour',
		padding = 6,
		placement = 'bottom',
		header,
		children,
		footer,
		onfinish,
		onskip
	}: {
		steps: TourStep[];
		/** Whether the tour is showing. */
		open?: boolean;
		/** Index into `steps` of the current step (`steps` mode). Reset to 0 when the tour ends. */
		step?: number;
		/** `steps` shows one step at a time; `overview` shows every callout at once. */
		mode?: 'steps' | 'overview';
		/** Accessible name of the overview card. */
		label?: string;
		/** Space in px between a target and the edge of its spotlight. */
		padding?: number;
		/** Where the overview card sits: at the `bottom` of the viewport (default) or in the `centre`. */
		placement?: 'centre' | 'bottom';
		/** Overview card: content above everything else in the card, such as a logo, title and tagline. */
		header?: Snippet;
		/** Overview card: content above the list of callouts. */
		children?: Snippet;
		/** Overview card: replaces the default Done row. Call `finish` (fires `onfinish`) or `skip` (fires `onskip`) to end the tour. */
		footer?: Snippet<[{ finish: () => void; skip: () => void }]>;
		/** The last step was completed (Done). */
		onfinish?: () => void;
		/** The tour was skipped (Skip button or Escape). */
		onskip?: () => void;
	} = $props();

	type Rect = { x: number; y: number; w: number; h: number };
	type Line = { i: number; x1: number; y1: number; x2: number; y2: number };
	const OPPOSITE = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const;
	const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
	const EDITABLE = 'input, textarea, select, [contenteditable]';
	const MARGIN = 8;
	const GAP = 12;

	const uid = $props.id();
	const maskId = `${uid}-mask`;
	const maskRef = `url(#${maskId})`;
	const textId = (i: number) => `${uid}-d${i}`;

	let els = $state.raw<(HTMLElement | null)[]>([]);
	let geo = $state.raw<{ rects: (Rect | null)[]; lines: Line[]; vw: number; vh: number }>({ rects: [], lines: [], vw: 0, vh: 0 });
	let ready = $state(false);
	let surface = $state<HTMLElement>();
	let pw = $state(0);
	let ph = $state(0);
	let dir = 1;
	let raf = 0;

	function resolve(t: TourStep['target']): HTMLElement | null {
		if (t === undefined) return null;
		if (typeof t !== 'string') return t.isConnected ? t : null;
		try { return document.querySelector<HTMLElement>(t); } catch { return null; }
	}

	function measure() {
		const next = steps.map((s) => resolve(s.target));
		if (next.length !== els.length || next.some((e, i) => e !== els[i])) els = next;
		const rects = next.map((e) => {
			if (!e) return null;
			const r = e.getBoundingClientRect();
			return { x: r.left, y: r.top, w: r.width, h: r.height };
		});
		const lines: Line[] = [];
		if (mode === 'overview' && surface) {
			rects.forEach((r, i) => {
				const badge = surface?.querySelector<HTMLElement>(`[data-badge="${i}"]`);
				if (!r || !badge) return;
				const b = badge.getBoundingClientRect();
				const x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
				lines.push({ i, x1, y1, x2: Math.min(Math.max(x1, r.x), r.x + r.w), y2: Math.min(Math.max(y1, r.y), r.y + r.h) });
			});
		}
		const g = { rects, lines, vw: window.innerWidth, vh: window.innerHeight };
		if (JSON.stringify(g) !== JSON.stringify(geo)) geo = g;
		ready = true;
	}
	const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; measure(); }); };

	function end(kind: 'finish' | 'skip') {
		open = false;
		step = 0;
		dir = 1;
		if (kind === 'finish') onfinish?.(); else onskip?.();
	}
	/** A step can be shown when it has no target at all (a plain card) or its target was found. */
	const ok = (i: number) => !!steps[i] && (steps[i].target === undefined || !!els[i]);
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

	/** Moves off a step whose target is missing (towards the direction of travel, else the other way); closes when none is left. */
	function settle() {
		if (!steps.some((_, i) => ok(i))) return end('finish');
		if (mode !== 'steps') return;
		const el = els[step];
		if (ok(step)) {
			if (!el) return;
			const r = el.getBoundingClientRect();
			if (r.top < 0 || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth) el.scrollIntoView({ block: 'center', inline: 'center' });
			return;
		}
		const after = steps.findIndex((_, i) => i > step && ok(i));
		const before = steps.findLastIndex((_, i) => i < step && ok(i));
		step = [dir > 0 ? after : before, dir > 0 ? before : after].find((j) => j >= 0)!;
	}

	// the tour starts, or its step / steps change: re-resolve targets, skip missing ones, scroll the target into view
	$effect(() => {
		if (!open) { ready = false; return; }
		void steps; void step; void mode;
		untrack(() => { measure(); settle(); });
	});

	// keep the overlay in step with the page
	$effect(() => {
		if (!open || !ready) return;
		void surface;
		const ro = new ResizeObserver(schedule);
		for (const e of els) if (e) ro.observe(e);
		if (surface) ro.observe(surface);
		ro.observe(document.documentElement);
		addEventListener('resize', schedule);
		addEventListener('scroll', schedule, { capture: true, passive: true });
		untrack(schedule);
		return () => {
			ro.disconnect();
			removeEventListener('resize', schedule);
			removeEventListener('scroll', schedule, { capture: true });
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
		const spot = mode === 'steps' ? [step] : els.map((_, i) => i);
		const undo: (() => void)[] = [];
		for (const i of spot) {
			const el = els[i], s = steps[i];
			if (!el || !(s?.text || s?.content)) continue;
			const before = el.getAttribute('aria-describedby');
			el.setAttribute('aria-describedby', before ? `${before} ${textId(i)}` : textId(i));
			undo.push(() => (before === null ? el.removeAttribute('aria-describedby') : el.setAttribute('aria-describedby', before)));
		}
		return () => undo.forEach((f) => f());
	});

	/** Steps with a findable target: they get a spotlight (and a marker, line and number in the overview). */
	const avail = $derived(els.flatMap((e, i) => (e ? [i] : [])));
	/** Every step that can be shown, in order: found targets plus steps without a target. */
	const listed = $derived(steps.flatMap((_, i) => (ok(i) ? [i] : [])));
	const rectOf = (i: number) => geo.rects[i];
	const cutOf = (r: Rect) => ({ x: r.x - padding, y: r.y - padding, w: r.w + padding * 2, h: r.h + padding * 2 });
	const cuts = $derived(
		(mode === 'steps' ? avail.filter((i) => i === step) : avail).map((i) => ({ i, ...cutOf(rectOf(i)!) }))
	);

	const here = $derived(mode === 'steps' ? (rectOf(step) ?? null) : null);
	const plain = $derived(mode === 'steps' && !!steps[step] && steps[step].target === undefined);
	const markStyle = (c: { x: number; y: number }) => `left:${Math.round(c.x - 10)}px;top:${Math.round(c.y - 10)}px`;

	const place = $derived.by(() => {
		if (!here) return { x: 0, y: 0, side: 'centre' as const };
		const c = cutOf(here);
		const { vw, vh } = geo;
		const pref = steps[step].placement ?? 'bottom';
		const fits = (side: keyof typeof OPPOSITE) =>
			side === 'top' ? c.y - GAP - ph >= MARGIN
			: side === 'bottom' ? c.y + c.h + GAP + ph <= vh - MARGIN
			: side === 'left' ? c.x - GAP - pw >= MARGIN
			: c.x + c.w + GAP + pw <= vw - MARGIN;
		const side = fits(pref) ? pref : fits(OPPOSITE[pref]) ? OPPOSITE[pref] : pref;
		const across = side === 'top' || side === 'bottom';
		const x = across ? c.x + c.w / 2 - pw / 2 : side === 'left' ? c.x - GAP - pw : c.x + c.w + GAP;
		const y = across ? (side === 'top' ? c.y - GAP - ph : c.y + c.h + GAP) : c.y + c.h / 2 - ph / 2;
		return { x: Math.min(Math.max(x, MARGIN), Math.max(MARGIN, vw - pw - MARGIN)), y: Math.min(Math.max(y, MARGIN), Math.max(MARGIN, vh - ph - MARGIN)), side };
	});
	const panelStyle = $derived(here ? `left:${Math.round(place.x)}px;top:${Math.round(place.y)}px` : undefined);
	const position = $derived(listed.indexOf(step) + 1);
	const last = $derived(!steps.some((_, i) => i > step && ok(i)));
	const first = $derived(!steps.some((_, i) => i < step && ok(i)));
	const finish = () => end('finish');
	const skip = () => end('skip');
</script>

{#snippet body(i: number)}
	{@const s = steps[i]}
	{#if s.text}<p class="text" id={textId(i)}>{s.text}</p>{/if}
	{#if s.content}<div class="extra" id={s.text ? undefined : textId(i)}>{@render s.content()}</div>{/if}
{/snippet}

{#if open && ready}
	<div class="tr-tour" data-mode={mode}>
		<svg class="shade" aria-hidden="true">
			<defs>
				<mask id={maskId}>
					<rect width="100%" height="100%" fill="white" />
					{#each cuts as c (c.i)}<rect class="cut" data-i={c.i} x={c.x} y={c.y} width={c.w} height={c.h} rx="8" fill="black" />{/each}
				</mask>
			</defs>
			<rect class="scrim" width="100%" height="100%" mask={maskRef} />
			{#each cuts as c (c.i)}<rect class="ring" x={c.x} y={c.y} width={c.w} height={c.h} rx="8" />{/each}
			{#each geo.lines as l (l.i)}<line class="link" x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} pathLength="1" />{/each}
		</svg>

		{#if here || plain}
			<div class="panel" class:plain role="dialog" aria-labelledby="{uid}-title" aria-describedby={plain && (steps[step].text || steps[step].content) ? textId(step) : undefined} tabindex="-1" data-side={place.side} style={panelStyle} bind:this={surface} bind:offsetWidth={pw} bind:offsetHeight={ph}>
				<h2 class="title" id="{uid}-title">{steps[step].title}</h2>
				{@render body(step)}
				<div class="foot">
					<span class="count" aria-live="polite">{position} of {listed.length}</span>
					<span class="actions">
						{#if !last}<Button variant="minimal" size="sm" onclick={skip}>Skip</Button>{/if}
						<Button variant="outlined" size="sm" disabled={first} onclick={back}>Back</Button>
						<Button size="sm" onclick={next}>{last ? 'Done' : 'Next'}</Button>
					</span>
				</div>
			</div>
		{:else if mode === 'overview'}
			{#each cuts as c, n (c.i)}
				<span class="mark" aria-hidden="true" style={markStyle(c)}>{n + 1}</span>
			{/each}
			<div class="panel card" data-placement={placement} role="dialog" aria-label={label} tabindex="-1" bind:this={surface}>
				{#if header}<div class="head">{@render header()}</div>{/if}
				{#if children}<div class="intro">{@render children()}</div>{/if}
				<ol class="list">
					{#each listed as i (i)}
						<li class="callout" data-i={i} data-plain={steps[i].target === undefined ? '' : undefined}>
							{#if steps[i].target !== undefined}<span class="badge" data-badge={i} aria-hidden="true">{avail.indexOf(i) + 1}</span>{/if}
							<div>
								<h2 class="title">{steps[i].title}</h2>
								{@render body(i)}
							</div>
						</li>
					{/each}
				</ol>
				{#if footer}
					<div class="foot custom">{@render footer({ finish, skip })}</div>
				{:else}
					<div class="foot"><span class="actions"><Button size="sm" onclick={finish}>Done</Button></span></div>
				{/if}
			</div>
		{/if}
	</div>
{/if}

<style>
	.tr-tour { position: fixed; inset: 0; z-index: 400; }
	.shade { position: absolute; inset: 0; width: 100%; height: 100%; }
	.scrim { fill: var(--tr-scrim); }
	.cut, .ring { transition: x 0.2s ease, y 0.2s ease, width 0.2s ease, height 0.2s ease; }
	.ring { fill: none; stroke: var(--tr-primary); stroke-width: 2; }
	.link { stroke: var(--tr-primary); stroke-width: 2; stroke-linecap: round; stroke-dasharray: 1; animation: draw 0.4s ease-out; }
	@keyframes draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
	.panel {
		position: fixed; box-sizing: border-box; width: min(22rem, calc(100vw - 16px)); padding: var(--tr-space-4);
		background: var(--tr-surface-container-high); color: var(--tr-on-surface); border: 1px solid var(--tr-outline-variant);
		border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-3); font: 400 var(--tr-text-sm) / 1.45 var(--tr-font-sans);
		outline: none; transition: left 0.2s ease, top 0.2s ease;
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
	.actions { display: inline-flex; gap: var(--tr-space-2); margin-left: auto; }
	.list { margin: 0; padding: 0; list-style: none; display: grid; gap: var(--tr-space-3); }
	.callout { display: flex; gap: var(--tr-space-3); align-items: flex-start; }
	.badge, .mark {
		display: inline-flex; align-items: center; justify-content: center; flex: none; box-sizing: border-box; width: 1.375rem; height: 1.375rem;
		border-radius: 50%; background: var(--tr-primary); color: var(--tr-on-primary); font: 600 var(--tr-text-xs) / 1 var(--tr-font-sans);
	}
	.mark { position: fixed; }
	@media (prefers-reduced-motion: reduce) {
		.cut, .ring, .panel { transition: none; }
		.link { animation: none; }
	}
</style>
