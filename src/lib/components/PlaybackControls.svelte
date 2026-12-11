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
	/** More steps than this get no tick marks: they would merge into a solid bar. */
	const MAX_TICKS = 100;
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Button from './Button.svelte';
	import TransportRange from './internal/TransportRange.svelte';
	import TransportSelect from './internal/TransportSelect.svelte';
	import { useLabels } from '../labels.js';
	import { clamp, formatTime, stepIndex } from '../media.js';
	import { prefersReducedMotion } from '../env.js';

	/**
	 * A transport for anything that plays over time that is not a media element: an assembly animation stepped part by part, a mechanism in motion,
	 * a simulation or a timeline. Play and pause, previous and next, a scrub slider and a speed menu in a `toolbar`.
	 *
	 * With `steps` (a count, or an array of step labels) `value` is the step index and the slider has a tick per step; without, `value` runs from 0 to 1
	 * over `duration` seconds. `playing`, `value` and `speed` are bindable. While `playing`, the component's own `requestAnimationFrame` clock advances
	 * `value` (one step every `interval` seconds, or continuously), times `speed`; it stops at the end, or wraps with `loop`. Set `clock={false}` to tick
	 * `value` yourself (from your animation's own loop) and use the component as the controls only. `autoplay` starts playing on mount, never under
	 * `prefers-reduced-motion`.
	 *
	 * Keys, while focus is anywhere in the toolbar: Space (except on a button, which it presses) or K plays and pauses, the arrow keys step back and
	 * forward (Left and Right swap in a right-to-left layout), Home and End go to the start and the end. The slider reads "Step 3 of 12: Fit the wheel".
	 * The slider and the previous/next icons run right to left in an RTL layout. On a touch screen the controls are 44px tall.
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
		/** Whether it is playing. Bindable. */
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
		/** Accessible name of the toolbar, for example "Assembly animation". Defaults to the `controls` label. */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<PlaybackControlsLabels>;
		/** Called when the step changes through the controls or the clock (discrete mode), with the index and the step's label. Not called when you set `value`. */
		onstep?: (index: number, label: string | undefined) => void;
		/** Called when `value` changes through the controls or the clock. Not called when you set `value`. */
		onchange?: (value: number) => void;
		class?: string;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onchange'> = $props();

	/** Built here, not in the template: `pc {klass}` would add an unreachable `?? ''` branch. */
	const cls = $derived('pc ' + klass);
	const L = useLabels('PlaybackControls', DEFAULTS, () => labels);
	let root = $state<HTMLElement>();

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
	const valueText = $derived(discrete ? L.step(shown, count, names?.[pos]) : L.time(formatTime(pos * span), formatTime(span)));

	/** Every change the component makes to `value` goes through here: it reports it, and the step when it changed. */
	function commit(v: number) {
		const next = discrete ? clamp(Math.round(v), 0, last) : clamp(v, 0, 1);
		if (next === value) return;
		value = next;
		onchange?.(next);
		if (discrete) onstep?.(next, names?.[next]);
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
	$effect(() => {
		if (!playing || !clock) return;
		let alive = true;
		let raf = 0;
		let prev = performance.now();
		let acc = 0;
		const frame = (now: number) => {
			if (!alive) return;
			const dt = Math.min(MAX_FRAME, Math.max(0, (now - prev) / 1000)) * (speed > 0 ? speed : 1);
			prev = now;
			if (discrete) {
				let i = pos;
				acc += dt;
				const per = interval > 0 ? interval : 1;
				while (playing && acc >= per) {
					acc -= per;
					i = stepIndex(i, 1, count, loop);
					if (!loop && i >= last) playing = false;
				}
				commit(i);
			} else {
				let v = pos + dt / span;
				if (v >= 1) {
					if (loop) v %= 1;
					else { v = 1; playing = false; }
				}
				commit(v);
			}
			if (playing) raf = requestAnimationFrame(frame);
		};
		raf = requestAnimationFrame(frame);
		return () => {
			alive = false;
			cancelAnimationFrame(raf);
		};
	});

	onMount(() => {
		if (autoplay && usable && !prefersReducedMotion()) playing = true;
	});

	function keydown(e: KeyboardEvent) {
		if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
		const t = e.target as HTMLElement;
		const tag = t.tagName;
		// a select keeps every key (arrows pick an option); Space presses a focused button
		if (tag === 'SELECT') return;
		const rtl = getComputedStyle(root!).direction === 'rtl';
		const act: Record<string, (() => void) | undefined> = {
			k: toggle,
			K: toggle,
			' ': tag === 'BUTTON' ? undefined : toggle,
			ArrowLeft: () => move(rtl ? 1 : -1),
			ArrowRight: () => move(rtl ? -1 : 1),
			ArrowDown: () => move(-1),
			ArrowUp: () => move(1),
			Home: () => commit(0),
			End: () => commit(discrete ? last : 1)
		};
		const run = act[e.key];
		if (!run) return;
		e.preventDefault();
		run();
	}
	function scrub(e: Event) {
		commit(+(e.currentTarget as HTMLInputElement).value);
	}
</script>

<!-- the keys are shortcuts of the whole toolbar: every control in it is focusable on its own (Tab), the arrows step the playback -->
<div
	bind:this={root} class={cls} role="toolbar" aria-label={label ?? L.controls} data-mode={discrete ? 'steps' : 'time'} data-playing={playing}
	{...rest} onkeydown={keydown}
>
	<Button
		class="step" variant="minimal" intent="neutral" icon="skip-back" aria-label={discrete ? L.previous : L.back}
		disabled={!usable || (atStart && !(discrete && loop))} focusableWhenDisabled onclick={() => move(-1)}
	/>
	<Button variant="minimal" intent="neutral" icon={playing ? 'pause' : 'play'} aria-label={playing ? L.pause : L.play} shortcut="k" disabled={!usable} focusableWhenDisabled onclick={toggle} />
	<Button
		class="step" variant="minimal" intent="neutral" icon="skip-forward" aria-label={discrete ? L.next : L.forward}
		disabled={!usable || (atEnd && !(discrete && loop))} focusableWhenDisabled onclick={() => move(1)}
	/>
	<span class="readout" aria-hidden="true">
		{#if discrete}<span class="count">{L.counter(shown, count)}</span>{#if names?.[pos]}<span class="name">{names[pos]}</span>{/if}{:else}{formatTime(pos * span)}{/if}
	</span>
	<div class="scrub" data-ticks={tickList.length ? ticks : undefined}>
		<TransportRange
			class="seek" aria-label={L.position} min="0" max={discrete ? last : 1} step={discrete ? 1 : 'any'} value={pos} disabled={!usable}
			aria-valuetext={valueText} fill={discrete ? (last ? pos / last : 0) : pos} oninput={scrub}
		/>
		{#if tickList.length}
			<div class="ticks" aria-hidden="true">
				{#each tickList as t, i (i)}<span class="tick" data-done={i <= pos}>{#if ticks === 'labels'}<span class="tl">{t}</span>{/if}</span>{/each}
			</div>
		{/if}
	</div>
	{#if !discrete}<span class="readout" aria-hidden="true">{formatTime(span)}</span>{/if}
	{#if speedList.length}
		<TransportSelect class="speed" label={L.speed} items={speedList.map((s) => L.speedValue(s))} selected={speedList.indexOf(speed)} onselect={(i) => (speed = speedList[i])} />
	{/if}
</div>

<style>
	.pc { display: flex; align-items: center; gap: var(--tr-space-1); min-width: 0; padding: var(--tr-space-1) var(--tr-space-2); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container); color: var(--tr-on-surface); }
	/* touch: 44px targets for the buttons, the slider and the speed menu, whatever the density */
	@media (pointer: coarse) { .pc { --tr-control-h: 44px; } }
	/* previous/next point the way the slider runs; play keeps its shape (it is a symbol, not a direction) */
	.pc:dir(rtl) :global(.step svg) { transform: scaleX(-1); }
	.readout { display: inline-flex; gap: var(--tr-space-1); align-items: baseline; min-width: 3.2ch; max-width: 18ch; font: 500 var(--tr-text-sm) var(--tr-font-sans); font-variant-numeric: tabular-nums; color: var(--tr-on-surface-variant); white-space: nowrap; }
	/* "2 / 6" has no strong character: plaintext keeps it in reading order inside a right-to-left toolbar (a translated counter with letters follows its own script) */
	.count { flex: none; unicode-bidi: plaintext; }
	.name { overflow: hidden; text-overflow: ellipsis; color: var(--tr-on-surface); }
	.scrub { flex: 1; min-width: 80px; display: flex; flex-direction: column; justify-content: center; }
	.scrub :global(.seek) { width: 100%; height: var(--tr-control-h); }
	.scrub[data-ticks] :global(.seek) { height: calc(var(--tr-control-h) - 8px); }
	.pc :global(.speed) { height: var(--tr-control-h); flex: none; }
	/* zero-width ticks spread from the first to the last thumb position: the thumb is 14px, so the row is inset by half of it */
	.ticks { display: flex; justify-content: space-between; padding-inline: 7px; height: 8px; margin-top: -6px; }
	.tick { position: relative; width: 0; }
	.tick::before { content: ''; position: absolute; inset-inline-start: -1px; top: 0; width: 2px; height: 5px; border-radius: 1px; background: var(--tr-outline); }
	.tick[data-done='true']::before { background: var(--tr-primary); }
	/* room for the first and last labels, which centre on the slider's ends */
	.scrub[data-ticks='labels'] { margin-inline: 1.5em; }
	.scrub[data-ticks='labels'] .ticks { height: calc(8px + 1.4em); font: 400 var(--tr-text-xs) var(--tr-font-sans); }
	.tl { position: absolute; top: 7px; inset-inline-start: 0; translate: -50% 0; white-space: nowrap; color: var(--tr-on-surface-variant); }
	.tl:dir(rtl) { translate: 50% 0; }
	.tick[data-done='true'] .tl { color: var(--tr-on-surface); }
</style>
