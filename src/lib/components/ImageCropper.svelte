<script lang="ts" module>
	import type { CropRect } from '../media.js';

	export interface CropResult {
		/** A canvas holding exactly the cropped pixels, at the source image's resolution. */
		canvas: HTMLCanvasElement;
		/** The canvas encoded as `type` (null when the browser could not encode it). */
		blob: Blob | null;
		/** The cropped area in whole source pixels. */
		rect: CropRect;
	}
	export interface AspectPreset {
		label: string;
		/** Width over height; leave out for a free-form box. */
		value?: number;
	}
	export const DEFAULT_ASPECTS: AspectPreset[] = [{ label: 'Free' }, { label: '1:1', value: 1 }, { label: '4:3', value: 4 / 3 }, { label: '16:9', value: 16 / 9 }];
</script>

<script lang="ts">
	import { cssvars } from '../cssvars.js';
	import { untrack } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Button from './Button.svelte';
	import SegmentedControl from './SegmentedControl.svelte';
	import { startDrag } from '../drag.js';
	import { cropPixels, initialCrop, moveCrop, resizeCrop, reshapeCrop, scaleCrop, type CropHandle } from '../media.js';

	/**
	 * Crops an image in the browser: drag the box to move it, drag a handle to resize it, pick an aspect ratio, or use the keyboard
	 * (the box is a focus stop: arrow keys move it, Shift with an arrow resizes it, `+` and `-` grow and shrink it). The result comes
	 * out as a canvas and a Blob through `oncrop`; nothing leaves the page.
	 *
	 * Cropping reads the image's pixels, so a picture from another origin needs CORS (`crossorigin="anonymous"` here and the right
	 * headers there), otherwise `crop()` fails and the cropper says so. Same-origin, `data:` and `blob:` URLs always work.
	 */
	let {
		src,
		alt = '',
		label = 'Crop area',
		aspect = $bindable(undefined),
		aspects = DEFAULT_ASPECTS,
		value = $bindable(undefined),
		minSize = 16,
		type = 'image/png',
		quality,
		crossorigin,
		actions = true,
		oncrop,
		class: klass = '',
		...rest
	}: {
		/** The image to crop: a URL, a `data:` URL or a `blob:` URL. */
		src: string;
		/** Text alternative of the picture. The crop box has its own name (`label`). */
		alt?: string;
		/** Accessible name of the crop box. */
		label?: string;
		/** The box's aspect ratio (width over height); `undefined` is free-form. Bindable; the presets set it. */
		aspect?: number | undefined;
		/** The ratios offered above the picture. An empty list hides them (set `aspect` yourself). */
		aspects?: AspectPreset[];
		/** The crop box in source-image pixels (not rounded). Bindable. Starts centred once the image loads; set it to start elsewhere. */
		value?: CropRect | undefined;
		/** The smallest box side, in source pixels. */
		minSize?: number;
		/** The Blob's MIME type: `image/png` (default), `image/jpeg` or `image/webp`. */
		type?: string;
		/** Encoder quality, 0 to 1, for `image/jpeg` and `image/webp`. */
		quality?: number;
		/** `anonymous` or `use-credentials`, for a cross-origin image served with CORS headers. */
		crossorigin?: 'anonymous' | 'use-credentials';
		/** Show the Crop and Reset buttons. Off for a design that calls `crop()` itself. */
		actions?: boolean;
		/** Called with the cropped canvas and Blob when the Crop button is pressed or `crop()` is called. */
		oncrop?: (result: CropResult) => void;
		class?: string;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children'> = $props();

	const uid = $props.id();
	let img = $state<HTMLImageElement>();
	let stage = $state<HTMLElement>();
	let natural = $state<{ w: number; h: number }>();
	let failed = $state(false);
	let problem = $state('');
	let note = $state('');

	const ready = $derived(!!natural && !!value);
	const pct = (n: number, of: number) => `${(n / of) * 100}%`;
	const selected = $derived(aspects.find((a) => a.value === aspect)?.label ?? '');
	const handles: CropHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

	function loaded() {
		const i = img!;
		failed = false;
		natural = { w: i.naturalWidth, h: i.naturalHeight };
		if (!value) value = initialCrop(natural.w, natural.h, aspect);
	}
	// an image that finished loading before hydration never fires `load`
	$effect(() => {
		if (img?.naturalWidth) untrack(loaded);
	});
	// a different picture starts over
	// svelte-ignore state_referenced_locally
	let shown = src;
	$effect(() => {
		if (src === shown) return;
		shown = src;
		natural = undefined;
		value = undefined;
		failed = false;
		problem = '';
	});
	// a changed ratio reshapes the box about its centre
	// svelte-ignore state_referenced_locally
	let ratio = aspect;
	$effect(() => {
		const a = aspect;
		if (a === ratio) return;
		ratio = a;
		if (natural && value) value = reshapeCrop(value, a, natural.w, natural.h);
	});

	function setAspect(label: string) {
		aspect = aspects.find((a) => a.label === label)?.value;
	}

	const scale = () => natural!.w / stage!.getBoundingClientRect().width;
	function down(e: PointerEvent) {
		const handle = (e.target as Element).closest<HTMLElement>('[data-h]')?.dataset.h as CropHandle | undefined;
		const box = value!, k = scale(), { w, h } = natural!;
		note = '';
		startDrag(e, {
			target: e.currentTarget as Element,
			cursor: handle ? `${handle}-resize` : 'move',
			move: (_ev, dx, dy) => {
				value = handle ? resizeCrop(box, handle, dx * k, dy * k, w, h, aspect, minSize) : moveCrop(box, dx * k, dy * k, w, h);
			}
		});
	}

	function key(e: KeyboardEvent) {
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		const { w, h } = natural!;
		const step = Math.max(1, Math.round(Math.max(w, h) / 100));
		const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
		if (d) {
			value = e.shiftKey ? resizeCrop(value!, d[0] ? 'e' : 's', d[0], d[1], w, h, aspect, minSize) : moveCrop(value!, d[0], d[1], w, h);
		} else if (e.key === '+' || e.key === '=') value = scaleCrop(value!, 1.1, w, h, aspect, minSize);
		else if (e.key === '-' || e.key === '_') value = scaleCrop(value!, 1 / 1.1, w, h, aspect, minSize);
		else return;
		e.preventDefault();
		const r = cropPixels(value!, w, h);
		note = `${r.width} by ${r.height} pixels, from ${r.x}, ${r.y}`;
	}

	/** Cut the box out of the picture: draws it on a canvas, encodes a Blob, calls `oncrop` and returns the result. Rejects when the browser blocks reading the pixels (a cross-origin image without CORS). */
	export async function crop(): Promise<CropResult> {
		if (!natural || !value || !img) throw new Error('The image has not loaded yet.');
		const rect = cropPixels(value, natural.w, natural.h);
		const canvas = document.createElement('canvas');
		canvas.width = rect.width;
		canvas.height = rect.height;
		canvas.getContext('2d')!.drawImage(img, rect.x, rect.y, rect.width, rect.height, 0, 0, rect.width, rect.height);
		const blob = await new Promise<Blob | null>((resolve, reject) => {
			try { canvas.toBlob(resolve, type, quality); } catch (err) { reject(err); }
		});
		const result = { canvas, blob, rect };
		oncrop?.(result);
		return result;
	}
	/** Put the box back to its centred starting position. */
	export function reset() {
		if (natural) value = initialCrop(natural.w, natural.h, aspect);
	}
	async function press() {
		problem = '';
		try { await crop(); } catch { problem = 'This image cannot be cropped here: the browser blocks reading its pixels.'; }
	}
</script>

<div class="cr {klass}" {...rest}>
	{#if aspects.length}
		<div class="bar"><SegmentedControl size="sm" label="Aspect ratio" options={aspects.map((a) => ({ value: a.label }))} bind:value={() => selected, setAspect} /></div>
	{/if}
	<div class="stage" bind:this={stage} data-ready={ready}>
		<img bind:this={img} {src} {alt} {crossorigin} draggable="false" onload={loaded} onerror={() => (failed = true)} />
		{#if natural && value}
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
			<div
				class="box" role="group" tabindex="0" aria-label={label} aria-roledescription="crop box" aria-describedby="{uid}-hint"
			 {@attach cssvars(() => ({ 'left': (value && natural ? pct(value.x, natural.w) : undefined) }))} {@attach cssvars(() => ({ 'top': (value && natural ? pct(value.y, natural.h) : undefined) }))} {@attach cssvars(() => ({ 'width': (value && natural ? pct(value.width, natural.w) : undefined) }))} {@attach cssvars(() => ({ 'height': (value && natural ? pct(value.height, natural.h) : undefined) }))}
				onpointerdown={down} onkeydown={key}
			>
				{#each handles as h (h)}<span class="h" data-h={h} aria-hidden="true"></span>{/each}
			</div>
		{/if}
	</div>
	<p id="{uid}-hint" class="tr-visually-hidden">Arrow keys move the crop box. Shift and an arrow key resize it. Plus and minus grow and shrink it.</p>
	<span class="tr-visually-hidden" role="status">{note}</span>
	{#if failed}<p class="err" role="alert">The image could not be loaded.</p>{/if}
	{#if problem}<p class="err" role="alert">{problem}</p>{/if}
	{#if actions}
		<div class="act">
			<Button variant="outlined" size="sm" disabled={!ready} onclick={reset}>Reset</Button>
			<Button size="sm" icon="crop" disabled={!ready} onclick={press}>Crop</Button>
		</div>
	{/if}
</div>

<style>
	.cr { display: flex; flex-direction: column; gap: var(--tr-space-2); min-width: 0; }
	.bar { display: flex; }
	.stage { position: relative; width: fit-content; max-width: 100%; overflow: hidden; border-radius: var(--tr-radius-md); background: var(--tr-surface-container-low); user-select: none; touch-action: none; }
	img { display: block; max-width: 100%; height: auto; pointer-events: none; }
	.box {
		position: absolute; box-sizing: border-box; cursor: move; touch-action: none;
		outline: 2px solid var(--tr-surface); outline-offset: -1px;
		box-shadow: 0 0 0 1px var(--tr-on-surface), 0 0 0 9999px var(--tr-scrim);
		background-image:
			linear-gradient(to right, transparent calc(33.33% - 0.5px), color-mix(in srgb, var(--tr-surface) 70%, transparent) calc(33.33% - 0.5px) calc(33.33% + 0.5px), transparent calc(33.33% + 0.5px), transparent calc(66.66% - 0.5px), color-mix(in srgb, var(--tr-surface) 70%, transparent) calc(66.66% - 0.5px) calc(66.66% + 0.5px), transparent calc(66.66% + 0.5px)),
			linear-gradient(to bottom, transparent calc(33.33% - 0.5px), color-mix(in srgb, var(--tr-surface) 70%, transparent) calc(33.33% - 0.5px) calc(33.33% + 0.5px), transparent calc(33.33% + 0.5px), transparent calc(66.66% - 0.5px), color-mix(in srgb, var(--tr-surface) 70%, transparent) calc(66.66% - 0.5px) calc(66.66% + 0.5px), transparent calc(66.66% + 0.5px));
	}
	.box:focus-visible { outline: 3px solid var(--tr-primary); outline-offset: -1px; }
	.h { position: absolute; width: 12px; height: 12px; margin: -6px 0 0 -6px; background: var(--tr-surface); border: 1px solid var(--tr-on-surface); box-sizing: border-box; }
	/* a larger touch target around each handle */
	.h::after { content: ''; position: absolute; inset: -10px; }
	.h[data-h='nw'] { left: 0; top: 0; cursor: nwse-resize; }
	.h[data-h='n'] { left: 50%; top: 0; cursor: ns-resize; }
	.h[data-h='ne'] { left: 100%; top: 0; cursor: nesw-resize; }
	.h[data-h='e'] { left: 100%; top: 50%; cursor: ew-resize; }
	.h[data-h='se'] { left: 100%; top: 100%; cursor: nwse-resize; }
	.h[data-h='s'] { left: 50%; top: 100%; cursor: ns-resize; }
	.h[data-h='sw'] { left: 0; top: 100%; cursor: nesw-resize; }
	.h[data-h='w'] { left: 0; top: 50%; cursor: ew-resize; }
	.act { display: flex; gap: var(--tr-space-2); justify-content: flex-end; }
	.err { margin: 0; color: var(--tr-error); font: 400 var(--tr-text-sm) var(--tr-font-sans); }
</style>
