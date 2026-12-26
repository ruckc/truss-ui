<script lang="ts" module>
	export type PlaybackControlsLabels = {
		/** Accessible name of the toolbar (when no `label` is given). */
		controls: string;
		/** Play button. */
		play: string;
		/** Pause button. */
		pause: string;
		/** The previous-step button (discrete `steps`). */
		previous: string;
		/** The next-step button (discrete `steps`). */
		next: string;
		/** The skip-back button (continuous mode). */
		back: string;
		/** The skip-forward button (continuous mode). */
		forward: string;
		/** Accessible name of the scrub slider. */
		position: string;
		/** Value text of the slider with `steps`: the 1-based step, the number of steps and the step's label (absent for numbered steps). */
		step: (n: number, total: number, label?: string) => string;
		/** Value text of the slider in continuous mode: the elapsed and the total time, already formatted. */
		time: (current: string, total: string) => string;
		/** The visible step counter beside the slider. */
		counter: (n: number, total: number) => string;
		/** Accessible name of the speed menu. */
		speed: string;
		/** A speed in the speed menu, e.g. `1.5` → "1.5×". */
		speedValue: (speed: number) => string;
	};
	const DEFAULTS: PlaybackControlsLabels = {
		controls: 'Playback controls',
		play: 'Play',
		pause: 'Pause',
		previous: 'Previous step',
		next: 'Next step',
		back: 'Skip back',
		forward: 'Skip forward',
		position: 'Position',
		step: (n, total, label) => `Step ${n} of ${total}${label ? `: ${label}` : ''}`,
		time: (current, total) => `${current} of ${total}`,
		counter: (n, total) => `${n} / ${total}`,
		speed: 'Speed',
		speedValue: (s) => `${s}×`
	};
	/** Longest stretch of time one animation frame may advance the clock (seconds): a tab coming back from the background does not jump. */
	const MAX_FRAME = 0.25;
	/** Every shortcut the group answers to, for `aria-keyshortcuts` (ARIA key names, not text to translate). */
	const KEYS = ['Space', 'K', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].join(' ');
	/** Quiet time after the last key before the position is announced: a held arrow key says only where it stopped. */
	const SAY_DELAY = 250;
	/** More steps than this get no tick marks: they would merge into a solid bar. */
	const MAX_TICKS = 100;
	/** Below this width of its row (px, inside the padding) the slider takes a row of its own (#422). The CSS has the same 440px in .scrub's flex-basis (no style attribute: CSP). */
	const WRAP = 440;
</script>

<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Button from './Button.svelte';
	import TransportRange from './internal/TransportRange.svelte';
	import TransportSelect from './internal/TransportSelect.svelte';
	import { useLabels } from '../labels.js';
	import { clamp, formatTime, stepIndex } from '../media.js';
	import { prefersReducedMotion } from '../env.js';

	/**
	 * A transport for anything that plays over time that is not a media element: an assembly animation stepped part by part, a mechanism in motion,
	 * a simulation or a timeline. Play and pause, previous and next, a scrub slider and a speed menu in a named `group`.
	 *
	 * With `steps` (a count, or an array of step labels) `value` is the step index and the slider has a tick per step; without, `value` runs from 0 to 1
	 * over `duration` seconds. `playing`, `value` and `speed` are bindable. While `playing`, the component's own `requestAnimationFrame` clock advances
	 * `value` (one step every `interval` seconds, or continuously), times `speed`; it stops at the end, or wraps with `loop`. Set `clock={false}` to tick
	 * `value` yourself (from your animation's own loop) and use the component as the controls only. `autoplay` starts playing on mount, never under
	 * `prefers-reduced-motion`. The clock holds while the slider is pressed (a drag is not overtaken), and one frame advances it by at most 0.25 s,
	 * so a tab returning from the background does not jump (below 4 frames a second the clock runs slow). In continuous mode `onchange` fires every frame.
	 *
	 * Keys, while focus is anywhere in the controls (declared in `aria-keyshortcuts`): Space (except on a button, which it presses) or K plays and
	 * pauses, the arrow keys step back and forward (Left and Right swap in a right-to-left layout), Home and End go to the start and the end. The
	 * slider reads "Step 3 of 12: Fit the wheel", and a move made with a button or a key is announced politely, as is where playback stopped.
	 * The controls are a `group`, not a `toolbar` (as the issue proposed): a toolbar promises one tab stop with arrow keys moving focus between its
	 * controls, and here the arrows move the playback instead, so each control is its own tab stop, as in MediaPlayer.
	 * The slider and the previous/next icons run right to left in an RTL layout, detected from the `dir` attribute (on the component or an ancestor), as
	 * elsewhere in the library. On a touch screen the controls are 44px tall. When the row is under 440px wide the slider takes a full row of its own under the
	 * buttons, so the controls fit a phone instead of overflowing it. That is decided by the row's own width without a container query, so in
	 * a shrink-to-fit parent (a flex row, `inline-block`, `fit-content`, an overlay) the controls take the width of their content, on one row.
	 */
	let {
		playing = $bindable(false),
		value = $bindable(0),
		speed = $bindable(1),
		steps,
		duration = 10,
		interval = 1,
		jump,
		clock = true,
		autoplay = false,
		loop = false,
		speeds = [0.25, 0.5, 1, 1.5, 2],
		ticks = 'marks',
		label,
		labels,
		onstep,
		onchange,
		class: klass = '',
		...rest
	}: {
		/**
		 * Whether it is playing. Bindable. Playing at the end without `loop` stops at once: to start a run from elsewhere, set `value` before (or in the
		 * same tick as) `playing`.
		 */
		playing?: boolean;
		/** With `steps`, the step index (0-based); without, the position from 0 to 1. Bindable. */
		value?: number;
		/** The playback rate: 1 is normal speed. Bindable; the speed menu sets it. */
		speed?: number;
		/** Discrete mode: the number of steps, or one label per step (read by the slider, shown as tick labels with `ticks="labels"`). */
		steps?: number | string[];
		/** Continuous mode: seconds from 0 to 1 at speed 1. */
		duration?: number;
		/** Discrete mode: seconds each step stays at speed 1. */
		interval?: number;
		/** Continuous mode: seconds the skip back / forward buttons (and the arrow keys) move. Defaults to a tenth of `duration`. */
		jump?: number;
		/** Advance `value` with the component's own animation-frame clock while playing. `false`: you advance it, the controls only set `playing`. */
		clock?: boolean;
		/** Start playing when mounted, except under `prefers-reduced-motion: reduce`. */
		autoplay?: boolean;
		/** Wrap to the start at the end instead of stopping; previous/next steps wrap too. */
		loop?: boolean;
		/** The choices of the speed menu. An empty list hides it. */
		speeds?: number[];
		/** Discrete mode: a tick mark per step (`marks`, up to 100 steps), the step labels (or numbers) under the slider (`labels`, for a few short ones), or `none`. */
		ticks?: 'marks' | 'labels' | 'none';
		/** Accessible name of the group, for example "Assembly animation". Defaults to the `controls` label. */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<PlaybackControlsLabels>;
		/** Called when the shown step changes through the controls or the clock (discrete mode), with the index and the step's label. Not called when you set `value`. */
		onstep?: (index: number, label: string | undefined) => void;
		/** Called when the shown position changes through the controls or the clock (every frame while playing in continuous mode). Not called when you set `value`. */
		onchange?: (value: number) => void;
		class?: string;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onchange'> = $props();

	/** Built here, not in the template: `pc {klass}` would add an unreachable `?? ''` branch. */
	const cls = $derived('pc ' + klass);
	const L = useLabels('PlaybackControls', DEFAULTS, () => labels);
	let root = $state<HTMLElement>();
	let scrubEl = $state<HTMLElement>();
	/** The slider is on a row of its own (the row is under `WRAP` wide): it then goes after the speed menu, so the rest share the first row. */
	let wrapped = $state(false);

	const names = $derived(Array.isArray(steps) ? steps : undefined);
	const discrete = $derived(steps != null);
	const count = $derived(names ? names.length : Math.max(0, Math.floor(Number(steps) || 0)));
	const last = $derived(Math.max(0, count - 1));
	/** Where the controls show it: `value` held inside the range (a step index is rounded). */
	const pos = $derived(discrete ? clamp(Math.round(value) || 0, 0, last) : clamp(value || 0, 0, 1));
	const usable = $derived(!discrete || count > 1);
	const atStart = $derived(pos <= 0);
	const atEnd = $derived(discrete ? pos >= last : pos >= 1);
	const span = $derived(duration > 0 ? duration : 1);
	const skip = $derived(jump != null && jump > 0 ? Math.min(1, jump / span) : 0.1);
	const speedList = $derived(speeds.length && !speeds.includes(speed) ? [...speeds, speed].sort((a, b) => a - b) : speeds);
	const tickList = $derived(discrete && ticks !== 'none' && count > 1 && (ticks === 'labels' || count <= MAX_TICKS) ? Array.from({ length: count }, (_, i) => names?.[i] ?? String(i + 1)) : []);
	const shown = $derived(Math.min(pos + 1, count));
	/** Time text: whole seconds, or tenths for a timeline under 10 s (a 4 s crank turn read in whole seconds says little). */
	const fmt = (sec: number) => (span < 10 ? `${formatTime(sec)}.${Math.floor(sec * 10 + 1e-6) % 10}` : formatTime(sec));
	const valueText = $derived(discrete ? (count ? L.step(shown, count, names?.[pos]) : undefined) : L.time(fmt(pos * span), fmt(span)));
	/** The polite announcement of a move made with a button or a key, and of where playback stopped. */
	let announce = $state('');
	let sayTimer: ReturnType<typeof setTimeout> | undefined;
	let sayFrame = 0;
	/** The slider has the pointer: the clock holds so it does not fight the drag. */
	let holding = false;

	/**
	 * Every change the component makes to `value` goes through here. Only a change of what is shown counts: a value the app wrote out of range
	 * or between steps is left as it is (and nothing is reported) when the move lands where it is already shown.
	 */
	function commit(v: number) {
		const next = discrete ? clamp(Math.round(v), 0, last) : clamp(v, 0, 1);
		if (next === pos) return;
		value = next;
		onchange?.(next);
		if (discrete) onstep?.(next, names?.[next]);
	}
	/**
	 * Announces the position `SAY_DELAY` ms after the last call. The same text again is cleared first and set on the
	 * next frame, so a screen reader reads it again.
	 */
	function say() {
		clearTimeout(sayTimer);
		sayTimer = setTimeout(() => {
			// the position when it is said: a burst of keys, or a stop followed by a move, says where things are now
			const text = valueText ?? '';
			if (text !== announce) announce = text;
			else {
				announce = '';
				sayFrame = requestAnimationFrame(() => (announce = text));
			}
		}, SAY_DELAY);
	}
	/** A button press: move, then announce. */
	function press(dir: 1 | -1) {
		move(dir);
		say();
	}
	/** One step (discrete) or one `jump` (continuous) forwards (`dir` 1) or back (-1). */
	function move(dir: 1 | -1) {
		if (discrete) commit(stepIndex(pos, dir, count, loop));
		else commit(pos + dir * skip);
	}
	function toggle() {
		if (!usable) return;
		// Play at the end starts over (unless the clock wraps by itself)
		if (!playing && !loop && atEnd) commit(0);
		playing = !playing;
	}

	// The owned clock: one animation frame after another while playing. Reads `speed` and `value` each frame (untracked: only `playing` and
	// `clock` restart it), and stops at the end unless `loop`. The cleanup cancels the frame, and `alive` drops one already queued.
	// Playing at the end without `loop` (set by the app, or a run that ended) stops at once: the Play button starts over from 0 instead.
	$effect(() => {
		if (!playing || !clock) return;
		if (untrack(() => !loop && atEnd)) {
			playing = false;
			return;
		}
		let alive = true;
		let raf = 0;
		let prev = performance.now();
		let acc = 0;
		/** The step the clock last left; a different one means the app or the user moved it, and the dwell starts over. */
		let mine = untrack(() => pos);
		const advance = (dt: number) => {
			if (discrete) {
				if (pos !== mine) acc = 0;
				acc += dt;
				const per = interval > 0 ? interval : 1;
				const n = Math.floor(acc / per);
				acc -= n * per;
				const i = stepIndex(pos, n, count, loop);
				if (!loop && i >= last) playing = false;
				commit(i);
				mine = i;
			} else {
				let v = pos + dt / span;
				if (v >= 1) {
					if (loop) v %= 1;
					else { v = 1; playing = false; }
				}
				commit(v);
			}
		};
		const frame = (now: number) => {
			if (!alive) return;
			// a speed of 0 (or less) freezes the clock
			const dt = Math.min(MAX_FRAME, Math.max(0, (now - prev) / 1000)) * (speed > 0 ? speed : 0);
			prev = now;
			if (!holding) advance(dt);
			if (playing) raf = requestAnimationFrame(frame);
		};
		raf = requestAnimationFrame(frame);
		return () => {
			alive = false;
			cancelAnimationFrame(raf);
		};
	});

	// where playback stopped is announced once (a pause, or the end of a run)
	let was = false;
	$effect(() => {
		const now = playing;
		if (was && !now) say();
		was = now;
	});

	// The CSS wraps the slider by itself (flex-basis 100% under `WRAP`, see the styles), with or without script; this only moves it after the
	// readouts and the speed menu once it is alone, which CSS cannot do without a container query. It watches the slider, whose size changes
	// whenever the decision does, rather than the controls, whose height changes with the move (a ResizeObserver loop otherwise).
	$effect(() => {
		const el = scrubEl, box = root;
		if (!el || !box) return;
		const ro = new ResizeObserver(() => {
			const cs = getComputedStyle(box);
			wrapped = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) < WRAP;
		});
		ro.observe(el);
		return () => ro.disconnect();
	});

	onMount(() => {
		if (autoplay && usable && !prefersReducedMotion()) playing = true;
		return () => {
			clearTimeout(sayTimer);
			cancelAnimationFrame(sayFrame);
		};
	});

	function keydown(e: KeyboardEvent & { currentTarget: EventTarget & HTMLDivElement }) {
		// the app's own handler first: preventDefault() there vetoes the shortcut
		rest.onkeydown?.(e);
		if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
		const t = e.target as HTMLElement;
		const tag = t.tagName;
		// a select keeps every key (arrows pick an option); Space presses a focused button
		if (tag === 'SELECT') return;
		const flip = getComputedStyle(root!).direction === 'rtl';
		const moved = (f: () => void) => () => {
			f();
			// a focused slider has its value text read by the screen reader already
			if (tag !== 'INPUT') say();
		};
		const act: Record<string, (() => void) | undefined> = {
			k: toggle,
			K: toggle,
			' ': tag === 'BUTTON' ? undefined : toggle,
			ArrowLeft: moved(() => move(flip ? 1 : -1)),
			ArrowRight: moved(() => move(flip ? -1 : 1)),
			ArrowDown: moved(() => move(-1)),
			ArrowUp: moved(() => move(1)),
			Home: moved(() => commit(0)),
			End: moved(() => commit(discrete ? last : 1))
		};
		const run = act[e.key];
		if (!run) return;
		e.preventDefault();
		run();
	}
	function scrub(e: Event) {
		commit(+(e.currentTarget as HTMLInputElement).value);
	}
	const release = () => (holding = false);
	/** Only the primary button holds the clock: a right click (context menu) does not. */
	const grab = (e: PointerEvent) => {
		if (e.button === 0) holding = true;
	};
</script>

<svelte:window onpointerup={release} onpointercancel={release} onblur={release} />
<!-- a group, not a toolbar: every control is its own tab stop, and the arrows step the playback (see the component's notes) -->
<div
	bind:this={root} class={cls} role="group" aria-label={label ?? L.controls} aria-keyshortcuts={KEYS} data-mode={discrete ? 'steps' : 'time'} data-playing={playing}
	data-wrapped={wrapped || undefined} {...rest} onkeydown={keydown}
>
	<Button
		class="step" variant="minimal" intent="neutral" icon="skip-back" aria-label={discrete ? L.previous : L.back}
		disabled={!usable || (atStart && !(discrete && loop))} focusableWhenDisabled onclick={() => press(-1)}
	/>
	<Button variant="minimal" intent="neutral" icon={playing ? 'pause' : 'play'} aria-label={playing ? L.pause : L.play} shortcut="k" disabled={!usable} focusableWhenDisabled onclick={toggle} />
	<Button
		class="step" variant="minimal" intent="neutral" icon="skip-forward" aria-label={discrete ? L.next : L.forward}
		disabled={!usable || (atEnd && !(discrete && loop))} focusableWhenDisabled onclick={() => press(1)}
	/>
	<span class="readout" aria-hidden="true">
		{#if !discrete}{fmt(pos * span)}{:else if count}<span class="count">{L.counter(shown, count)}</span>{#if names?.[pos]}<span class="name" title={names[pos]}>{names[pos]}</span>{/if}{/if}
	</span>
	<div class="scrub" bind:this={scrubEl} data-ticks={tickList.length ? ticks : undefined}>
		<TransportRange
			class="seek" aria-label={L.position} min="0" max={discrete ? last : 1} step={discrete ? 1 : 'any'} value={pos} disabled={!usable}
			aria-valuetext={valueText} fill={discrete ? (last ? pos / last : 0) : pos} oninput={scrub} onpointerdown={grab} onlostpointercapture={release}
		/>
		{#if tickList.length}
			<div class="ticks" aria-hidden="true">
				{#each tickList as t, i (i)}<span class="tick" data-done={i <= pos}>{#if ticks === 'labels'}<span class="tl">{t}</span>{/if}</span>{/each}
			</div>
		{/if}
	</div>
	{#if !discrete}<span class="readout" aria-hidden="true">{fmt(span)}</span>{/if}
	{#if speedList.length}
		<TransportSelect class="speed" label={L.speed} items={speedList.map((s) => L.speedValue(s))} selected={speedList.indexOf(speed)} onselect={(i) => (speed = speedList[i])} />
	{/if}
	<div class="sr" aria-live="polite" aria-atomic="true">{announce}</div>
</div>

<style>
	/*
	 * The row wraps rather than overflow (#422): on a narrow row (a phone, where touch makes every control 44px, or a narrow column) the slider takes a
	 * full row of its own under the buttons. No container query: inline-size containment would pin the controls' intrinsic width, so in a
	 * shrink-to-fit parent they would always take that width, on two rows. The slider's flex-basis decides instead (see .scrub).
	 */
	.pc { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: var(--tr-space-1); min-width: 0; padding: var(--tr-space-1) var(--tr-space-2); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container); color: var(--tr-on-surface); }
	/* touch: 44px targets for the buttons, the slider and the speed menu, whatever the density */
	@media (pointer: coarse) { .pc { --tr-control-h: 44px; } }
	/* previous/next point the way the slider runs; play keeps its shape (it is a symbol, not a direction) */
	.pc:dir(rtl) :global(.step svg) { transform: scaleX(-1); }
	/* the same from the `dir` attribute: Chrome's :dir(rtl) misses elements added later under a root whose `dir` came from a prop (see TransportRange) */
	@scope ([dir='rtl']) to ([dir='ltr'], [dir='auto']) {
		.pc :global(.step svg) { transform: scaleX(-1); }
		.tl { translate: 50% 0; }
	}
	.readout { display: inline-flex; gap: var(--tr-space-1); align-items: baseline; min-width: 3.2ch; max-width: 18ch; font: 500 var(--tr-text-sm) var(--tr-font-sans); font-variant-numeric: tabular-nums; color: var(--tr-on-surface-variant); white-space: nowrap; }
	/* "2 / 6" has no strong character: plaintext keeps it in reading order inside a right-to-left toolbar (a translated counter with letters follows its own script) */
	.count { flex: none; unicode-bidi: plaintext; }
	.name { overflow: hidden; text-overflow: ellipsis; color: var(--tr-on-surface); }
	/* --_thumb is the slider's thumb size (TransportRange reads it): the ticks are inset by half of it */
	/*
	 * The "albatross" flex-basis: 100% is the row's width inside the padding. From 440px up (WRAP in the script), (440px - 100%) * 999 is negative and the basis is
	 * 80px, so the slider shares the row and grows into what is left; below it the basis is 100% and the slider is alone on its row (the gaps and
	 * the tick-label margins make it overflow that row, so it shrinks back into it). The script then moves it last (data-wrapped), under the
	 * buttons, readouts and speed menu; without script they are on a third row.
	 */
	.scrub { --_thumb: 14px; flex: 1 1 clamp(80px, (440px - 100%) * 999, 100%); min-width: 80px; display: flex; flex-direction: column; justify-content: center; }
	.pc[data-wrapped] .scrub { order: 1; }
	/*
	 * The slider fills its column (min-width), and asks for 300px in a shrink-to-fit parent (width, for its max-content contribution): with that the
	 * content of one row is wider than 440px, so the controls are on one row there. An input is a compressible box, so the percentages bring its
	 * min-content contribution to 0 and the controls still shrink in a narrow parent.
	 */
	.scrub :global(.seek) { width: 300px; max-width: 100%; min-width: 100%; height: var(--tr-control-h); }
	.scrub[data-ticks] :global(.seek) { height: calc(var(--tr-control-h) - 8px); }
	/* the speed menu at the far end of its row once the slider is on a row of its own (the slider takes up the free space otherwise) */
	.pc :global(.speed) { height: var(--tr-control-h); flex: none; margin-inline-start: auto; }
	/* zero-width ticks spread from the first to the last thumb position: the row is inset by half the thumb */
	.ticks { display: flex; justify-content: space-between; padding-inline: calc(var(--_thumb) / 2); height: 8px; margin-top: -6px; }
	.tick { position: relative; width: 0; }
	.tick::before { content: ''; position: absolute; inset-inline-start: -1px; top: 0; width: 2px; height: 5px; border-radius: 1px; background: var(--tr-outline); }
	.tick[data-done='true']::before { background: var(--tr-primary); }
	/* room for the first and last labels, which centre on the slider's ends */
	.scrub[data-ticks='labels'] { margin-inline: 1.5em; }
	.scrub[data-ticks='labels'] .ticks { height: calc(8px + 1.4em); font: 400 var(--tr-text-xs) var(--tr-font-sans); }
	.tl { position: absolute; top: 7px; inset-inline-start: 0; translate: -50% 0; white-space: nowrap; color: var(--tr-on-surface-variant); }
	.tl:dir(rtl) { translate: 50% 0; }
	.tick[data-done='true'] .tl { color: var(--tr-on-surface); }
	.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
