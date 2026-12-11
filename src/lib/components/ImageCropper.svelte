<script lang="ts" module>
	import type { CropRect } from '../media.js';

	export interface CropResult {
		/** A canvas holding exactly the cropped pixels, at the source image's resolution. */
		canvas: HTMLCanvasElement;
		/** The canvas encoded as `type` (null when the browser could not encode it). */
		blob: Blob | null;
		/** The cropped area in whole source pixels. */
		rect: CropRect;
		/** The redactions burned into `canvas`, in its own pixels: grown to whole pixels and clipped to the crop (those outside it are left out). */
		redactions: CropRect[];
	}
	/** What a pointer or the keyboard does to the picture: move and resize the crop box, or draw filled rectangles over what must not be shown. */
	export type ImageCropperTool = 'crop' | 'redact';
	export interface AspectPreset {
		label: string;
		/** Width over height; leave out for a free-form box. */
		value?: number;
	}
	export type ImageCropperLabels = {
		/** Accessible name of the crop box. */
		cropArea: string;
		/** Role description of the crop box. */
		cropBox: string;
		/** Keyboard help, read with the crop box. */
		hint: string;
		/** Accessible name of the aspect-ratio switcher. */
		aspectRatio: string;
		/** The unconstrained preset of the default aspect ratios (only when `aspects` is not given). */
		free: string;
		/** Button that restores the initial crop box. */
		reset: string;
		/** Button that crops. */
		crop: string;
		/** Button that exports the redacted picture, in place of Crop when there is no crop tool. */
		done: string;
		/** Shown when the image fails to load. */
		loadFailed: string;
		/** Shown when the browser blocks reading the pixels (a cross-origin image without CORS). */
		blocked: string;
		/** Shown when a redaction is not a rectangle of finite numbers, so nothing was exported. */
		invalid: string;
		/** Screen-reader text after a keyboard move or resize: the size and the position of the crop box in pixels. */
		size: (width: number, height: number, x: number, y: number) => string;
		/** Accessible name of the tool switcher (only with more than one `tools`). */
		tool: string;
		/** The crop option of the tool switcher. */
		cropTool: string;
		/** The redact option of the tool switcher. */
		redactTool: string;
		/** Accessible name of a redaction rectangle: its place and the count. */
		redactArea: (n: number, total: number) => string;
		/** Role description of a redaction rectangle. */
		redaction: string;
		/** Keyboard and pointer help, read with each redaction rectangle. */
		redactHint: string;
		/** Button that adds a redaction rectangle in the middle of the picture. */
		addRedaction: string;
		/** Button that removes the selected redaction rectangle. */
		removeRedaction: string;
		/** Screen-reader text after a redaction rectangle is drawn or added: its size and position in pixels. */
		added: (width: number, height: number, x: number, y: number) => string;
		/** Screen-reader text after a redaction rectangle is removed, with how many are left. */
		removed: (left: number) => string;
		/** Read with the crop box when there are redactions: how many will be burned into the export. */
		redactCount: (n: number) => string;
	};
	const DEFAULTS: ImageCropperLabels = {
		cropArea: 'Crop area',
		cropBox: 'crop box',
		hint: 'Arrow keys move the crop box. Shift and an arrow key resize it. Plus and minus grow and shrink it.',
		aspectRatio: 'Aspect ratio',
		free: 'Free',
		reset: 'Reset',
		crop: 'Crop',
		done: 'Done',
		loadFailed: 'The image could not be loaded.',
		blocked: 'This image cannot be cropped here: the browser blocks reading its pixels.',
		invalid: 'A redaction is not a valid rectangle, so nothing was exported.',
		size: (w, h, x, y) => `${w} by ${h} pixels, from ${x}, ${y}`,
		tool: 'Tool',
		cropTool: 'Crop',
		redactTool: 'Redact',
		redactArea: (n, total) => `Redaction ${n} of ${total}`,
		redaction: 'redaction',
		redactHint: 'Drag on the picture to cover a region. Arrow keys move the redaction, Shift and an arrow key resize it, plus and minus grow and shrink it, Delete removes it.',
		addRedaction: 'Add redaction',
		removeRedaction: 'Remove redaction',
		added: (w, h, x, y) => `Redaction added, ${w} by ${h} pixels, from ${x}, ${y}`,
		removed: (left) => `Redaction removed, ${left} left`,
		redactCount: (n) => `${n} ${n === 1 ? 'redaction' : 'redactions'} will be burned into the export`
	};
	export const DEFAULT_ASPECTS: AspectPreset[] = [{ label: DEFAULTS.free }, { label: '1:1', value: 1 }, { label: '4:3', value: 4 / 3 }, { label: '16:9', value: 16 / 9 }];
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import { tick, untrack } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Button from './Button.svelte';
	import SegmentedControl from './SegmentedControl.svelte';
	import { startDrag } from '../drag.js';
	import { clamp, cropPixels, growPixels, initialCrop, moveCrop, RedactionError, redactPixels, resizeCrop, reshapeCrop, scaleCrop, type CropHandle } from '../media.js';

	/**
	 * Crops an image in the browser: drag the box to move it, drag a handle to resize it, pick an aspect ratio, or use the keyboard
	 * (the box is a focus stop: arrow keys move it, Shift with an arrow resizes it, `+` and `-` grow and shrink it). The result comes
	 * out as a canvas and a Blob through `oncrop`; nothing leaves the page.
	 *
	 * With `tools={['crop', 'redact']}` it also redacts: in the redact tool, drag on the picture to draw a filled rectangle (`fill`, black by default),
	 * drag one to move it or its handles to resize it, and remove the selected one with Delete or the Remove button. Each rectangle is a focus stop with the
	 * crop box's keys, and Add redaction creates one from the keyboard. The rectangles (`redactions`, in source pixels) are burned into the exported
	 * pixels: what lies under them is gone from the canvas and the Blob. `tools={['redact']}` redacts the whole picture without a crop box.
	 *
	 * Cropping reads the image's pixels, so a picture from another origin needs CORS (`crossorigin="anonymous"` here and the right
	 * headers there), otherwise `crop()` fails and the cropper says so. Same-origin, `data:` and `blob:` URLs always work.
	 */
	let {
		src,
		alt = '',
		label,
		aspect = $bindable(undefined),
		aspects,
		value = $bindable(undefined),
		minSize = 16,
		type = 'image/png',
		quality,
		crossorigin,
		actions = true,
		tools = ['crop'],
		mode = $bindable('crop'),
		redactions = $bindable([]),
		fill = '#000000',
		oncrop,
		labels,
		class: klass = '',
		...rest
	}: {
		/** The image to crop: a URL, a `data:` URL or a `blob:` URL. A new one starts over and clears `redactions` unless they are set after it or in the same update (see `redactions`). */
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
		/** Show the Crop and Reset buttons (Done without the crop tool). Off for a design that calls `crop()` itself. */
		actions?: boolean;
		/** The tools offered, in the order of the switcher shown when there are several. Without `crop` there is no crop box and the whole picture is exported. An empty list is `['crop']`. */
		tools?: ImageCropperTool[];
		/** The tool in use. Bindable: when it is not one of `tools` the first of them is used and written back. */
		mode?: ImageCropperTool;
		/**
		 * The redaction rectangles in source-image pixels. Bindable. Burned into the export whatever the tool. A new `src` on its own clears them (they belonged
		 * to the old picture), and drops a draw or drag still in progress. To restore a saved draft, set `src` first and `redactions` after it, or both in the
		 * same update: `redactions` set in one tick and `src` in a later one (say after an `await`) are cleared by the new `src`.
		 * `crop()` rejects with a `RedactionError`, and exports nothing, when this is not an array or one of them is not a rectangle of finite numbers.
		 */
		redactions?: CropRect[];
		/**
		 * The colour redactions are filled with: a CSS colour string, painted once on a canvas and read back as an opaque sRGB colour that is used,
		 * the same, on screen and in the export. Its alpha is dropped (a redaction is always opaque, so nothing shows through); a value the canvas
		 * cannot parse, or a non-string, falls back to black.
		 */
		fill?: string;
		/** Called with the cropped canvas and Blob when the Crop button is pressed or `crop()` is called. */
		oncrop?: (result: CropResult) => void;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ImageCropperLabels>;
		class?: string;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children'> = $props();

	const L = useLabels('ImageCropper', DEFAULTS, () => labels);
	const presets = $derived(aspects ?? DEFAULT_ASPECTS.map((a) => (a.label === DEFAULTS.free ? { ...a, label: L.free } : a)));
	const uid = $props.id();
	let img = $state<HTMLImageElement>();
	let stage = $state<HTMLElement>();
	let natural = $state<{ w: number; h: number }>();
	let failed = $state(false);
	let problem = $state('');
	let note = $state('');

	const ready = $derived(!!natural && !!value);
	const pct = (n: number, of: number) => `${(n / of) * 100}%`;
	const selected = $derived(presets.find((a) => a.value === aspect)?.label ?? '');
	const handles: CropHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
	const kit = $derived<ImageCropperTool[]>(tools.length ? tools : ['crop']);
	const cropping = $derived(kit.includes('crop'));
	const tool = $derived(kit.includes(mode) ? mode : kit[0]);
	const redacting = $derived(tool === 'redact');
	const toolOptions = $derived([{ value: 'crop', label: L.cropTool }, { value: 'redact', label: L.redactTool }].filter((o) => kit.includes(o.value as ImageCropperTool)));
	// `bind:mode` reports the tool actually in use
	$effect(() => {
		if (mode !== tool) mode = tool;
	});
	// what is rendered and edited: a non-array `redactions` shows nothing (and `crop()` rejects it)
	const list = $derived<CropRect[]>(Array.isArray(redactions) ? redactions : []);
	// the selected redaction (its handles show, Remove acts on it), by the object itself, so of two identical rectangles the right one stays selected;
	// when the owner rebuilds the objects (reordered, or parsed again from JSON) it is found by value
	let picked = $state.raw<CropRect>();
	const same = (a: CropRect | null, b: CropRect) => a?.x === b.x && a?.y === b.y && a?.width === b.width && a?.height === b.height;
	const sel = $derived.by(() => {
		if (!picked) return -1;
		const i = list.indexOf(picked);
		return i >= 0 ? i : list.findIndex((r) => same(r, picked!));
	});
	// the draw or drag in progress, dropped when the picture changes
	let stop: (() => void) | undefined;
	// the rectangle being drawn
	let draft = $state<CropRect>();
	let root = $state<HTMLElement>();
	const MIN = 4;
	// the fill, painted once on a 1x1 canvas and read back as an opaque sRGB colour: the same colour on screen and in the export, whatever form
	// it came in (a name, hex, oklch, display-p3...), with its alpha dropped. A non-string (a CanvasPattern, say) or an unparsable string is black.
	let scratch: CanvasRenderingContext2D | undefined;
	function opaque(f: unknown): string {
		if (!scratch) {
			const c = document.createElement('canvas');
			c.width = c.height = 1;
			scratch = c.getContext('2d', { willReadFrequently: true })!;
		}
		scratch.clearRect(0, 0, 1, 1);
		scratch.fillStyle = '#000000';
		if (typeof f === 'string') scratch.fillStyle = f;
		scratch.fillRect(0, 0, 1, 1);
		const [r, g, b] = scratch.getImageData(0, 0, 1, 1).data;
		return `rgb(${r}, ${g}, ${b})`;
	}
	const paint = $derived(opaque(fill));
	// a malformed rectangle from the owner (see `redactPixels`) renders as nothing rather than throwing
	const geo = (r: CropRect | null) => ({ left: pct(r?.x as number, natural!.w), top: pct(r?.y as number, natural!.h), width: pct(r?.width as number, natural!.w), height: pct(r?.height as number, natural!.h) });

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
	// A different picture starts over. Its redactions go too, unless the owner set new ones in the same update (restoring a saved draft): `own` is
	// the list as it stood after the last change that came without a new src, so a src change with the same list clears it and one with a new list keeps that.
	// svelte-ignore state_referenced_locally
	let shown = src;
	// svelte-ignore state_referenced_locally
	let own = redactions;
	$effect(() => {
		const s = src, given = redactions;
		untrack(() => {
			if (s === shown) {
				own = given;
				return;
			}
			shown = s;
			stop?.();
			draft = undefined;
			natural = undefined;
			value = undefined;
			if (given === own) redactions = [];
			own = redactions;
			picked = undefined;
			failed = false;
			problem = '';
		});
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
		aspect = presets.find((a) => a.label === label)?.value;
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

	// one set of keys for the crop box and the redactions: arrows move, Shift and an arrow resize, plus and minus scale; undefined for any other key
	const modified = (e: KeyboardEvent) => e.ctrlKey || e.metaKey || e.altKey;
	const step = () => Math.max(1, Math.round(Math.max(natural!.w, natural!.h) / 100));
	function keyed(e: KeyboardEvent, r: CropRect, a: number | undefined, min: number): CropRect | undefined {
		const { w, h } = natural!, s = step();
		const d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
		if (d) return e.shiftKey ? resizeCrop(r, d[0] ? 'e' : 's', d[0], d[1], w, h, a, min) : moveCrop(r, d[0], d[1], w, h);
		if (e.key === '+' || e.key === '=') return scaleCrop(r, 1.1, w, h, a, min);
		if (e.key === '-' || e.key === '_') return scaleCrop(r, 1 / 1.1, w, h, a, min);
	}
	const sized = (r: CropRect, say: (w: number, h: number, x: number, y: number) => string) => {
		const p = cropPixels(r, natural!.w, natural!.h);
		return say(p.width, p.height, p.x, p.y);
	};
	// a redaction is announced as the whole pixels it burns (grown outward), not rounded like the crop box
	const burns = (r: CropRect, say: (w: number, h: number, x: number, y: number) => string) => {
		const p = growPixels(r, { x: 0, y: 0, width: natural!.w, height: natural!.h }) ?? { x: Math.floor(r.x), y: Math.floor(r.y), width: 0, height: 0 };
		return say(p.width, p.height, p.x, p.y);
	};
	function key(e: KeyboardEvent) {
		if (modified(e)) return;
		const next = keyed(e, value!, aspect, minSize);
		if (!next) return;
		e.preventDefault();
		value = next;
		note = sized(next, L.size);
	}

	// ───── redaction
	const item = (i: number) => root?.querySelector<HTMLElement>(`.rd[data-i="${i}"]`);
	const replace = (i: number, r: CropRect) => {
		const was = i === sel;
		redactions = list.map((x, j) => (j === i ? r : x));
		if (was) picked = list[i];
	};
	async function add(r: CropRect) {
		redactions = [...list, r];
		picked = list[list.length - 1];
		note = burns(r, L.added);
		await tick();
		item(list.length - 1)?.focus();
	}
	/** Add a redaction rectangle in the middle of the picture (each next one a step further down and along, so they do not stack exactly) and focus it. */
	function addOne() {
		const { w, h } = natural!, n = (list.length % 5) * step() * 4;
		add(moveCrop(initialCrop(w, h, undefined, 0.25), n, n, w, h));
	}
	async function remove(i: number) {
		redactions = list.filter((_, j) => j !== i);
		const left = list.length;
		picked = left ? list[Math.min(i, left - 1)] : undefined;
		note = L.removed(left);
		await tick();
		(left ? item(sel) : root?.querySelector<HTMLElement>('[data-act="add"]'))?.focus();
	}
	// a press on the bare picture draws a new rectangle
	function draw(e: PointerEvent) {
		if (!redacting || !natural || (e.target as Element).closest('.rd')) return;
		const k = scale(), b = stage!.getBoundingClientRect(), { w, h } = natural;
		const x0 = clamp((e.clientX - b.left) * k, 0, w), y0 = clamp((e.clientY - b.top) * k, 0, h);
		picked = undefined;
		note = '';
		stop = startDrag(e, {
			target: stage!,
			cursor: 'crosshair',
			move: (_ev, dx, dy) => {
				const x1 = clamp(x0 + dx * k, 0, w), y1 = clamp(y0 + dy * k, 0, h);
				draft = { x: Math.min(x0, x1), y: Math.min(y0, y1), width: Math.abs(x1 - x0), height: Math.abs(y1 - y0) };
			},
			end: () => {
				const d = draft;
				draft = undefined;
				// a click, or a line without area, draws nothing
				if (d && d.width >= 1 && d.height >= 1) add(d);
			}
		});
	}
	// a press on a redaction selects it and drags it, or resizes it from a handle. The handles keep a large hit area, which on a thin
	// redaction (one line of text) overlaps its middle: there the middle wins, so the rectangle can still be dragged
	function grab(e: PointerEvent, i: number) {
		const el = e.currentTarget as HTMLElement;
		let handle = (e.target as Element).closest<HTMLElement>('[data-h]')?.dataset.h as CropHandle | undefined;
		const b = el.getBoundingClientRect(), fx = (e.clientX - b.left) / b.width, fy = (e.clientY - b.top) / b.height;
		if (fx > 1 / 3 && fx < 2 / 3 && fy > 1 / 3 && fy < 2 / 3) handle = undefined;
		const r = list[i], k = scale(), { w, h } = natural!;
		picked = r;
		el.focus({ preventScroll: true });
		note = '';
		stop = startDrag(e, {
			target: el,
			cursor: handle ? `${handle}-resize` : 'move',
			move: (_ev, dx, dy) => replace(i, handle ? resizeCrop(r, handle, dx * k, dy * k, w, h, undefined, MIN) : moveCrop(r, dx * k, dy * k, w, h))
		});
	}
	function nudge(e: KeyboardEvent, i: number) {
		if (modified(e)) return;
		if (e.key === 'Delete' || e.key === 'Backspace') {
			e.preventDefault();
			remove(i);
			return;
		}
		const next = keyed(e, list[i], undefined, MIN);
		if (!next) return;
		e.preventDefault();
		replace(i, next);
		note = burns(next, L.size);
	}

	/** Cut the box out of the picture (the whole picture without the crop tool) and burn the redactions in: draws it on a canvas, encodes a Blob, calls `oncrop` and returns the result. Rejects when the browser blocks reading the pixels (a cross-origin image without CORS). */
	export async function crop(): Promise<CropResult> {
		if (!natural || !value || !img) throw new Error('The image has not loaded yet.');
		const rect = cropping ? cropPixels(value, natural.w, natural.h) : { x: 0, y: 0, width: natural.w, height: natural.h };
		// before anything is drawn: a malformed redaction throws (RedactionError) rather than being skipped and shipping what it was meant to hide
		const burned = redactPixels(redactions, rect);
		const canvas = document.createElement('canvas');
		canvas.width = rect.width;
		canvas.height = rect.height;
		const ctx = canvas.getContext('2d')!;
		ctx.drawImage(img, rect.x, rect.y, rect.width, rect.height, 0, 0, rect.width, rect.height);
		// burn the redactions in: whole pixels, cleared and then filled with the opaque colour the preview shows
		ctx.fillStyle = paint;
		for (const b of burned) {
			ctx.clearRect(b.x, b.y, b.width, b.height);
			ctx.fillRect(b.x, b.y, b.width, b.height);
		}
		const blob = await new Promise<Blob | null>((resolve, reject) => {
			try { canvas.toBlob(resolve, type, quality); } catch (err) { reject(err); }
		});
		const result = { canvas, blob, rect, redactions: burned };
		oncrop?.(result);
		return result;
	}
	/** Put the box back to its centred starting position. */
	export function reset() {
		if (natural) value = initialCrop(natural.w, natural.h, aspect);
	}
	async function press() {
		problem = '';
		try { await crop(); } catch (err) { problem = err instanceof RedactionError ? L.invalid : L.blocked; }
	}
</script>

<div class="cr {klass}" {...rest} bind:this={root}>
	{#if toolOptions.length > 1 || (presets.length && cropping && !redacting) || redacting}
		<div class="bar">
			{#if toolOptions.length > 1}<SegmentedControl size="sm" label={L.tool} options={toolOptions} bind:value={() => tool, (v) => (mode = v as ImageCropperTool)} />{/if}
			{#if presets.length && cropping && !redacting}<SegmentedControl size="sm" label={L.aspectRatio} options={presets.map((a) => ({ value: a.label }))} bind:value={() => selected, setAspect} />{/if}
			{#if redacting}
				<Button variant="outlined" size="sm" icon="plus" data-act="add" disabled={!natural} onclick={addOne}>{L.addRedaction}</Button>
				<Button variant="outlined" size="sm" icon="trash" disabled={sel < 0} onclick={() => remove(sel)}>{L.removeRedaction}</Button>
			{/if}
		</div>
	{/if}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="stage" bind:this={stage} data-ready={ready} data-tool={tool} onpointerdown={draw}>
		<img bind:this={img} {src} {alt} {crossorigin} draggable="false" onload={loaded} onerror={() => (failed = true)} />
		{#if natural}
			<!-- image pixels, not text: left and top stay physical in a right-to-left page, like the picture itself -->
			<div class="layer" data-on={redacting} inert={!redacting} {@attach cssvars(() => ({ '--fill': paint }))}>
				{#each list as r, i (i)}
					<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
					<div
						class="rd" data-i={i} data-sel={i === sel} role="group" tabindex="0" aria-label={L.redactArea(i + 1, list.length)} aria-roledescription={L.redaction} aria-describedby="{uid}-rhint"
						{@attach cssvars(() => geo(r))} onpointerdown={(e) => grab(e, i)} onkeydown={(e) => nudge(e, i)} onfocus={() => (picked = r)}
					>
						{#if i === sel && redacting}{#each handles as h (h)}<span class="h" data-h={h} aria-hidden="true"></span>{/each}{/if}
					</div>
				{/each}
				{#if draft}<div class="rd draft" aria-hidden="true" {@attach cssvars(() => geo(draft!))}></div>{/if}
			</div>
		{/if}
		{#if natural && value && cropping}
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
			<div
				class="box" role="group" tabindex="0" inert={redacting} aria-label={label ?? L.cropArea} aria-roledescription={L.cropBox} aria-describedby={list.length ? `${uid}-hint ${uid}-count` : `${uid}-hint`}
			 {@attach cssvars(() => ({ 'left': pct(value!.x, natural!.w) }))} {@attach cssvars(() => ({ 'top': pct(value!.y, natural!.h) }))} {@attach cssvars(() => ({ 'width': pct(value!.width, natural!.w) }))} {@attach cssvars(() => ({ 'height': pct(value!.height, natural!.h) }))}
				onpointerdown={down} onkeydown={key}
			>
				{#if !redacting}{#each handles as h (h)}<span class="h" data-h={h} aria-hidden="true"></span>{/each}{/if}
			</div>
		{/if}
	</div>
	<p id="{uid}-hint" class="tr-visually-hidden">{L.hint}</p>
	{#if kit.includes('redact') || list.length}<p id="{uid}-rhint" class="tr-visually-hidden">{L.redactHint}</p>{/if}
	{#if list.length}<p id="{uid}-count" class="tr-visually-hidden">{L.redactCount(list.length)}</p>{/if}
	<span class="tr-visually-hidden" role="status">{note}</span>
	{#if failed}<p class="err" role="alert">{L.loadFailed}</p>{/if}
	{#if problem}<p class="err" role="alert">{problem}</p>{/if}
	{#if actions}
		<div class="act">
			{#if cropping}
				<Button variant="outlined" size="sm" disabled={!ready} onclick={reset}>{L.reset}</Button>
				<Button size="sm" icon="crop" disabled={!ready} onclick={press}>{L.crop}</Button>
			{:else}
				<Button size="sm" icon="tick" disabled={!ready} onclick={press}>{L.done}</Button>
			{/if}
		</div>
	{/if}
</div>

<style>
	.cr { display: flex; flex-direction: column; gap: var(--tr-space-2); min-width: 0; }
	.bar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--tr-space-2); }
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
	/* in the redact tool the crop box only shows what will be kept */
	.box[inert] { pointer-events: none; }
	.stage[data-tool='redact'] { cursor: crosshair; }
	.layer { position: absolute; inset: 0; pointer-events: none; }
	/* drawn above the crop box while redacting, below it while cropping */
	.layer[data-on='true'] { z-index: 1; }
	.rd { position: absolute; box-sizing: border-box; background: var(--fill); box-shadow: 0 0 0 1px var(--tr-outline-variant); }
	.layer[data-on='true'] .rd { pointer-events: auto; cursor: move; touch-action: none; }
	.rd[data-sel='true'] { outline: 2px solid var(--tr-surface); outline-offset: -1px; box-shadow: 0 0 0 1px var(--tr-on-surface); }
	.rd:focus-visible { outline: 3px solid var(--tr-primary); outline-offset: 1px; }
	/* on a small redaction the edge handles' hit areas reach its corners: the corner handles stay on top */
	.rd .h:is([data-h='nw'], [data-h='ne'], [data-h='se'], [data-h='sw']) { z-index: 1; }
	.rd.draft { outline: 2px dashed var(--tr-primary); outline-offset: 1px; }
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
	.err { margin: 0; color: var(--tr-danger-text, var(--tr-danger)); font: 400 var(--tr-text-sm) var(--tr-font-sans); }
</style>
