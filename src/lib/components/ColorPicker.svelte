<script module lang="ts">
	export type ColorPickerLabels = {
		/** Accessible name of the swatch button that opens the picker when the picker has no label. */
		open: string;
		/** Accessible name of the swatch button that opens the picker, from the picker's label. */
		openLabeled: (label: string) => string;
		/** Accessible name of the saturation/brightness area. */
		saturationBrightness: string;
		/** Spoken value of the saturation/brightness area, in percent. */
		saturationBrightnessValue: (saturation: number, brightness: number) => string;
		/** Accessible name of the hue slider. */
		hue: string;
		/** Accessible name of the opacity slider. */
		opacity: string;
		/** Accessible name of the eyedropper button. */
		pickFromScreen: string;
		/** Accessible name of the swatch group. */
		swatches: string;
		/** Error for a typed color that is not valid hex. */
		invalid: string;
	};
	const DEFAULTS: ColorPickerLabels = {
		open: 'Open color picker',
		openLabeled: (l) => `Open ${l} color picker`,
		saturationBrightness: 'Saturation and brightness',
		saturationBrightnessValue: (s, v) => `saturation ${s}%, brightness ${v}%`,
		hue: 'Hue',
		opacity: 'Opacity',
		pickFromScreen: 'Pick color from screen',
		swatches: 'Swatches',
		invalid: 'Enter a hex color like #1f5fbf'
	};
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import { untrack } from 'svelte';
	import { startDrag } from '../drag.js';
	import Button from './Button.svelte';
	import Popover from './Popover.svelte';
	import { clamp, hsvToRgb, parseHex, rgbToHsv, safeColor, toHex, type HSV } from '../color.js';

	let {
		value = $bindable('#1f5fbf'),
		label,
		ariaLabel,
		alpha = false,
		swatches = ['#1f5fbf', '#2a78d6', '#1baf7a', '#008300', '#eda100', '#eb6834', '#e34948', '#e87ba4', '#6250d6', '#1a1c22', '#7a7f8e', '#ffffff'],
		disabled = false,
		error,
		labels
	}: {
		/** #rrggbb, or #rrggbbaa when `alpha` is on and opacity < 1. */
		value?: string;
		label?: string;
		/** Accessible name when no visible `label` is shown. */
		ariaLabel?: string;
		alpha?: boolean;
		swatches?: string[];
		disabled?: boolean;
		error?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ColorPickerLabels>;
	} = $props();
	const L = useLabels('ColorPicker', DEFAULTS, () => labels);

	const id = $props.id();
	let open = $state(false);
	let hsv = $state<HSV>({ h: 210, s: 0.7, v: 0.75 });
	let a = $state(1);
	let text = $state('');
	let bad = $state(false);
	let input: HTMLInputElement;
	let sv = $state<HTMLDivElement>();
	let hueEl = $state<HTMLDivElement>();
	let alphaEl = $state<HTMLDivElement>();

	const serialize = (h: HSV = hsv, al = a) => toHex(hsvToRgb(h), alpha ? al : undefined);
	const rgb = $derived(hsvToRgb(hsv));
	const solid = $derived(`rgb(${rgb.r} ${rgb.g} ${rgb.b})`);
	// built here so the template binds plain strings (interpolating into attribute/text strings adds hidden `?? ''` branches)
	const hueColor = $derived(`hsl(${hsv.h} 100% 50%)`);
	const svText = $derived(L.saturationBrightnessValue(Math.round(hsv.s * 100), Math.round(hsv.v * 100)));
	const rgbText = $derived(`${rgb.r}, ${rgb.g}, ${rgb.b}${alpha ? `, ${a.toFixed(2)}` : ''}`);

	// Follow external value changes without clobbering hue when s/v collapse (grey, black)
	$effect(() => {
		const v = value;
		untrack(() => {
			if (v && v.toLowerCase() === serialize().toLowerCase()) { text = v; return; }
			const p = v ? parseHex(v) : null;
			if (p) { const n = rgbToHsv(p); hsv = { h: n.s === 0 || n.v === 0 ? hsv.h : n.h, s: n.s, v: n.v }; a = p.a; text = v; bad = false; }
		});
	});
	function commit(h = hsv, al = a) { hsv = h; a = al; value = serialize(h, al); text = value; bad = false; }

	function drag(el: HTMLElement | undefined, e: PointerEvent, apply: (fx: number, fy: number) => void) {
		if (!el || disabled) return;
		const go = (ev: PointerEvent) => {
			const r = el.getBoundingClientRect();
			apply(clamp((ev.clientX - r.left) / r.width), clamp((ev.clientY - r.top) / r.height));
		};
		stop?.();
		stop = startDrag(e, { move: go, end: () => (stop = undefined), target: el, cursor: 'grabbing' });
		if (stop) go(e);
	}
	let stop: (() => void) | undefined;
	$effect(() => () => stop?.());
	const step = (e: KeyboardEvent, small: number) => (e.shiftKey ? small * 10 : small);

	function svKey(e: KeyboardEvent) {
		const d = step(e, 0.01);
		const m: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] };
		if (!(e.key in m)) return;
		e.preventDefault();
		commit({ ...hsv, s: clamp(hsv.s + m[e.key][0]), v: clamp(hsv.v + m[e.key][1]) });
	}
	function railKey(e: KeyboardEvent, cur: number, max: number, small: number, set: (n: number) => void) {
		const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? step(e, small) : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -step(e, small) : e.key === 'Home' ? -max : e.key === 'End' ? max : 0;
		if (!d) return;
		e.preventDefault();
		set(clamp(cur + d, 0, max));
	}
	function commitText() {
		const p = parseHex(text);
		if (!p) { bad = !!text.trim(); return; }
		const n = rgbToHsv(p);
		commit({ h: n.s === 0 || n.v === 0 ? hsv.h : n.h, s: n.s, v: n.v }, alpha ? p.a : 1);
	}
	const hasDropper = typeof window !== 'undefined' && 'EyeDropper' in window;
	async function pipette() {
		try {
			const r = await new (window as any).EyeDropper().open();
			const p = parseHex(r.sRGBHex);
			if (p) { const n = rgbToHsv(p); commit({ h: n.s === 0 || n.v === 0 ? hsv.h : n.h, s: n.s, v: n.v }); }
		} catch { /* cancelled */ }
	}
</script>

<div class="tr-field">
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<SsrStyle uid={id} rules={{ ' .sw .col': { background: safeColor(value) } }} /><!-- a bound value from app data: only a colour reaches the stylesheet -->
	<div class="tr-anchor" data-sv={id}>
		<div class="tr-control" data-invalid={!!error || bad} data-disabled={disabled}>
			<button type="button" class="sw" {disabled} aria-label={label ? L.openLabeled(label) : L.open} aria-haspopup="dialog" aria-expanded={open} onclick={() => (open = !open)}>
				<span class="chk"></span><span class="col" {@attach cssvars(() => ({ 'background': value }))}></span>
			</button>
			<input class="tr-bare mono" {id} aria-label={label ? undefined : ariaLabel} bind:this={input} bind:value={text} {disabled} spellcheck="false" autocomplete="off" maxlength="9"
				aria-invalid={bad || undefined} onblur={commitText} onkeydown={(e) => e.key === 'Enter' && commitText()} />
		</div>
		<Popover bind:open onclose={(r) => r && input.focus()}>
			<div class="panel">
				<div
					class="sv" bind:this={sv} role="slider" tabindex="0" aria-label={L.saturationBrightness}
					aria-valuetext={svText} aria-valuenow={Math.round(hsv.s * 100)}
				 {@attach cssvars(() => ({ 'background-color': hueColor }))} onpointerdown={(e) => drag(sv, e, (x, y) => commit({ ...hsv, s: x, v: 1 - y }))} onkeydown={svKey}
				>
					<span class="thumb" {@attach cssvars(() => ({ 'left': `${hsv.s * 100}%` }))} {@attach cssvars(() => ({ 'top': `${(1 - hsv.v) * 100}%` }))} {@attach cssvars(() => ({ 'background': solid }))}></span>
				</div>
				<div
					class="rail hue" bind:this={hueEl} role="slider" tabindex="0" aria-label={L.hue} aria-valuemin="0" aria-valuemax="360" aria-valuenow={Math.round(hsv.h)}
					onpointerdown={(e) => drag(hueEl, e, (x) => commit({ ...hsv, h: x * 360 }))} onkeydown={(e) => railKey(e, hsv.h, 360, 1, (h) => commit({ ...hsv, h }))}
				><span class="thumb" {@attach cssvars(() => ({ 'left': `${(hsv.h / 360) * 100}%` }))} {@attach cssvars(() => ({ 'background': hueColor }))}></span></div>
				{#if alpha}
					<div
						class="rail alpha" bind:this={alphaEl} role="slider" tabindex="0" aria-label={L.opacity} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(a * 100)}
					 {@attach cssvars(() => ({ '--c': solid }))} onpointerdown={(e) => drag(alphaEl, e, (x) => commit(hsv, Math.round(x * 100) / 100))} onkeydown={(e) => railKey(e, a, 1, 0.01, (n) => commit(hsv, n))}
					><span class="thumb" {@attach cssvars(() => ({ 'left': `${a * 100}%` }))} {@attach cssvars(() => ({ 'background': solid }))}></span></div>
				{/if}
				<div class="row">
					<div class="prev"><span class="chk"></span><span class="col" {@attach cssvars(() => ({ 'background': value }))}></span></div>
					<div class="rgb">{rgbText}</div>
					{#if hasDropper}<Button size="sm" variant="minimal" intent="neutral" icon="dropper" aria-label={L.pickFromScreen} onclick={pipette} />{/if}
				</div>
				{#if swatches.length}
					<div class="swatches" role="group" aria-label={L.swatches}>
						{#each swatches as s}
							<button type="button" class="s" {@attach cssvars(() => ({ 'background': s }))} aria-label={s} aria-pressed={value?.toLowerCase().slice(0, 7) === s.toLowerCase()} onclick={() => { const p = parseHex(s)!; const n = rgbToHsv(p); commit({ h: n.s === 0 || n.v === 0 ? hsv.h : n.h, s: n.s, v: n.v }); }}></button>
						{/each}
					</div>
				{/if}
			</div>
		</Popover>
	</div>
	{#if error || bad}<div class="tr-hint" data-error="true">{error ?? L.invalid}</div>{/if}
</div>

<style>
	.chk { position: absolute; inset: 0; background: repeating-conic-gradient(var(--tr-outline-variant) 0 25%, transparent 0 50%) 0 0 / 8px 8px; }
	.col { position: absolute; inset: 0; }
	.sw { position: relative; flex: none; width: 20px; height: 20px; padding: 0; border: 1px solid var(--tr-outline); border-radius: var(--tr-radius-sm); overflow: hidden; cursor: pointer; }
	.sw:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.mono { font-family: var(--tr-font-mono); text-transform: lowercase; }
	.panel { width: 248px; padding: 10px; display: grid; gap: 10px; }
	.sv { position: relative; height: 150px; border-radius: var(--tr-radius-sm); cursor: crosshair; touch-action: none; outline: none; background-image: linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent); }
	.rail { position: relative; height: 12px; border-radius: 6px; cursor: pointer; touch-action: none; outline: none; }
	.hue { background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00); }
	.alpha { background: linear-gradient(to right, transparent, var(--c)), repeating-conic-gradient(var(--tr-outline-variant) 0 25%, transparent 0 50%) 0 0 / 8px 8px; }
	.thumb { position: absolute; width: 16px; height: 16px; margin: -8px 0 0 -8px; border-radius: 50%; border: 2px solid #fff; box-shadow: 0 0 0 1px rgb(0 0 0 / 0.45), var(--tr-elevation-1); pointer-events: none; }
	.rail .thumb { top: 50%; }
	.sv:focus-visible, .rail:focus-visible { box-shadow: var(--tr-focus-ring); }
	.row { display: flex; align-items: center; gap: 8px; }
	.prev { position: relative; width: 28px; height: 28px; border: 1px solid var(--tr-outline); border-radius: var(--tr-radius-sm); overflow: hidden; }
	.rgb { flex: 1; font: var(--tr-text-sm) var(--tr-font-mono); color: var(--tr-on-surface-variant); }
	.swatches { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; }
	.s { aspect-ratio: 1; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm); cursor: pointer; }
	.s[aria-pressed='true'] { box-shadow: 0 0 0 2px var(--tr-surface), 0 0 0 4px var(--tr-primary); }
	.s:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
</style>
