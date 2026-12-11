<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { cssvars } from '../../cssvars.js';
	import SsrStyle from '../SsrStyle.svelte';

	/**
	 * @internal The slim range input of MediaPlayer (seek, volume) and PlaybackControls (scrub): a native `<input type="range">`, so every slider
	 * key and screen-reader reading works, with a 4px track filled up to the thumb. The fill is the `--_p` custom property, set through the CSSOM
	 * (CSP-safe) and, for the server render, a nonced first-paint rule. It runs right to left in an RTL context, like the input itself.
	 */
	let { fill, class: klass = '', ...rest }: {
		/** How far the track is filled, 0..1 (clamped). */
		fill: number;
		class?: string;
	} & Omit<HTMLInputAttributes, 'type' | 'class'> = $props();
	const uid = $props.id();
	/** Built here, not in the template: `tr-trange {klass}` would add an unreachable `?? ''` branch. */
	const cls = $derived('tr-trange ' + klass);
	const pct = $derived(`${Math.min(100, Math.max(0, fill * 100))}%`);
</script>

<SsrStyle {uid} rules={{ '': { '--_p': pct } }} />
<input type="range" class={cls} data-sv={uid} {...rest} {@attach cssvars(() => ({ '--_p': pct }))} />

<style>
	.tr-trange { appearance: none; background: none; height: 24px; margin: 0; cursor: pointer; min-width: 0; --_fill: var(--tr-primary); --_track: var(--tr-outline-variant); }
	.tr-trange:disabled { cursor: default; opacity: 0.5; }
	.tr-trange::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; background: linear-gradient(to right, var(--_fill) var(--_p, 0%), var(--_track) var(--_p, 0%)); }
	.tr-trange:dir(rtl)::-webkit-slider-runnable-track { background: linear-gradient(to left, var(--_fill) var(--_p, 0%), var(--_track) var(--_p, 0%)); }
	.tr-trange::-moz-range-track { height: 4px; border-radius: 2px; background: var(--_track); }
	.tr-trange::-moz-range-progress { height: 4px; border-radius: 2px; background: var(--_fill); }
	.tr-trange::-webkit-slider-thumb { appearance: none; width: 14px; height: 14px; margin-top: -5px; border-radius: 50%; border: 2px solid var(--tr-surface); background: var(--tr-primary); box-shadow: var(--tr-elevation-1); }
	.tr-trange::-moz-range-thumb { width: 10px; height: 10px; border-radius: 50%; border: 2px solid var(--tr-surface); background: var(--tr-primary); }
	.tr-trange:focus-visible { outline: none; }
	.tr-trange:focus-visible::-webkit-slider-thumb { box-shadow: var(--tr-focus-ring); }
	.tr-trange:focus-visible::-moz-range-thumb { box-shadow: var(--tr-focus-ring); }
</style>
