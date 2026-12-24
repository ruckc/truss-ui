<!--
	@component
	An inline PDF viewer built on pdf.js, with hardened defaults for untrusted documents: one page at a time, fitted to the page or to the
	width, turned by whole pages (buttons, PgUp/PgDn, arrows, Home/End, wheel, trackpad and swipe), a selectable text layer, jumps to a page,
	region, quote or destination, and host-supplied annotation overlays. Adapted from EvalBot's DocumentViewer.
-->
<script module lang="ts">
	export type PdfViewerLabels = {
		/** Accessible name of the page area when no `title` is given. */
		document: string;
		/** Accessible name of the toolbar. */
		toolbar: string;
		previous: string;
		next: string;
		/** Accessible name of the page number box. */
		pageNumber: string;
		/** After the page number box. */
		of: (total: number) => string;
		/** Announced on a page turn, and part of the page area's name. */
		pageStatus: (page: number, total: number) => string;
		/** Accessible name of the zoom switch. */
		zoom: string;
		fitPage: string;
		fitWidth: string;
		loading: string;
		rendering: string;
		loadFailed: string;
		renderFailed: string;
		retry: string;
		/** The draw-a-box tool (shown with `oncreate`). */
		drawBox: string;
		/** Creates an annotation from the selected text (shown with `oncreate`). */
		annotateSelection: string;
		/** Accessible name of an annotation without a label (its 1-based position on the page). */
		annotation: (n: number) => string;
		quoteFound: string;
		quotePartial: string;
		quoteMissing: string;
		regionFound: string;
		regionPartial: string;
		regionMissing: string;
		/** Accessible name of a link of the document to a web address. */
		link: (url: string) => string;
		/** Accessible name of a link of the document to one of its pages. */
		goToPage: (page: number) => string;
	};
	const DEFAULTS: PdfViewerLabels = {
		document: 'Document',
		toolbar: 'Document controls',
		previous: 'Previous page',
		next: 'Next page',
		pageNumber: 'Page number',
		of: (total) => `of ${total}`,
		pageStatus: (page, total) => `Page ${page} of ${total}`,
		zoom: 'Zoom',
		fitPage: 'Fit page',
		fitWidth: 'Fit width',
		loading: 'Loading PDF',
		rendering: 'Rendering page',
		loadFailed: 'Could not load this PDF',
		renderFailed: 'Could not render this page',
		retry: 'Retry',
		drawBox: 'Draw a box to annotate',
		annotateSelection: 'Annotate the selected text',
		annotation: (n) => `Annotation ${n}`,
		quoteFound: 'Quote highlighted',
		quotePartial: 'Part of the quote highlighted',
		quoteMissing: 'Quote not found on this page',
		regionFound: 'Area outlined',
		regionPartial: 'The area lies partly outside the page',
		regionMissing: 'The area lies outside the page',
		link: (url) => `Link: ${url}`,
		goToPage: (page) => `Go to page ${page}`
	};
</script>

<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import type { TextLayer } from 'pdfjs-dist';
	import { Button, EmptyState, SegmentedControl, Spinner, Tag, Tooltip } from '@ruckc/truss-ui';
	import { useLabels } from './labels.js';
	import { cssvars, csstext } from './cssvars.js';
	import { isolate } from './bidi.js';
	import { loadPdfJs, openPdf } from './pdfjs.js';
	import { findQuote, rangesBySegment } from './quote-match.js';
	import { PdfPages, boxToFrac, fracToBox, onPage, type Frac, type PageLink, type PageSize, type ResolvedDest } from './pages.js';
	import { SwipePager, WheelPager, type Step } from './paging.js';
	import type { PdfAnnotation, PdfBox, PdfCreateDetail, PdfGoToResult, PdfSource, PdfTarget } from './types.js';
	import type { PageViewport, PDFDocumentLoadingTask } from 'pdfjs-dist';

	type Mode = 'page' | 'fit-width';

	let {
		src,
		page = $bindable(1),
		pageCount = $bindable(0),
		mode = $bindable('page'),
		annotations = [],
		selected = $bindable(null),
		onselect,
		oncreate,
		target,
		targetKey,
		ontarget,
		onlink,
		title,
		height,
		toolbar = true,
		actions,
		labels,
		class: klass,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'title' | 'onselect'> & {
		/** The document: a URL, or its bytes (`ArrayBuffer` or `Uint8Array`, copied before pdf.js takes them). Nothing loads until this is set. */
		src?: PdfSource | null;
		/** The 1-based page on screen. Bindable. */
		page?: number;
		/** The document's page count once loaded (0 before). Bindable, read-only. */
		pageCount?: number;
		/** `page` fits the whole page; `fit-width` fits the width and scrolls a tall page. Bindable. */
		mode?: Mode;
		/** Overlays drawn over the pages (never written into the PDF). Update the array to change them; selection is kept by id. */
		annotations?: PdfAnnotation[];
		/** The id of the emphasized annotation. Bindable: a click or Enter on an annotation sets it. */
		selected?: string | null;
		/** Called with an annotation's id when the user selects it (click, Enter or Space). */
		onselect?: (id: string) => void;
		/** Turns on creating annotations: a draw-a-box tool and an "annotate the selected text" button. Called with what was drawn or selected. */
		oncreate?: (detail: PdfCreateDetail) => void;
		/** Where to go: applied when the document has loaded, and again when `target` or `targetKey` changes. */
		target?: PdfTarget | null;
		/** Change it to apply the same `target` again (e.g. a counter). */
		targetKey?: unknown;
		/** Called with the outcome of each `target` (and `goTo`), so the host can say "quote not found on page 4". */
		ontarget?: (result: PdfGoToResult, target: PdfTarget) => void;
		/**
		 * Called when the user activates a link of the document to a web address, instead of opening it, so the host can ask first. Without it,
		 * http(s) and mailto links open in a new tab with `rel="noopener noreferrer"`; other schemes are never clickable.
		 */
		onlink?: (url: string) => void;
		/** The document's name, for the page area's accessible name (bidi-isolated). */
		title?: string;
		/** CSS height (px when a number). Default: 32rem; `100%` fills a sized parent. */
		height?: number | string;
		/** Show the toolbar (paging, page number, zoom, create tools). */
		toolbar?: boolean;
		/** Extra controls at the end of the toolbar (a download button, a close button). */
		actions?: Snippet;
		labels?: Partial<PdfViewerLabels>;
		class?: string;
	} = $props();

	const L = useLabels('PdfViewer', DEFAULTS, () => labels);
	const uid = $props.id();
	const PAD = 12; // px around the page inside the stage

	// ───── the document
	let doc = $state.raw<PdfPages | null>(null);
	let docId = $state(0);
	let status = $state<'idle' | 'loading' | 'ready' | 'error'>('idle');
	let loadError = $state('');
	let retry = $state(0);
	/** Resolves with the document being loaded (or null when it fails or is replaced), for `goTo` calls made before it is ready. */
	let pending: Promise<PdfPages | null> = Promise.resolve(null);
	/** An error's text without its class name (`InvalidPDFException: Invalid PDF structure.` → `Invalid PDF structure.`). */
	const message = (e: unknown) => String(e).replace(/^[\w.]*(Error|Exception): /, '');
	/** For failures that only cost an extra (a prefetched page, a text layer, links): the page image still shows. */
	const ignore = () => undefined;

	$effect(() => {
		const s = src;
		void retry;
		let done!: (d: PdfPages | null) => void;
		pending = new Promise((r) => (done = r));
		let cancelled = false;
		let task: PDFDocumentLoadingTask | undefined;
		untrack(() => {
			doc = null;
			status = s ? 'loading' : 'idle';
			loadError = '';
			pageCount = 0;
		});
		if (s)
			openPdf(s)
				.then(async (t) => {
					if (cancelled) return void t.destroy().catch(ignore); // a task destroyed while it starts rejects with "Loading aborted"
					task = t;
					const pdf = await t.promise;
					if (cancelled) return;
					const d = new PdfPages(t, pdf);
					docId++;
					doc = d;
					pageCount = pdf.numPages;
					page = Math.min(Math.max(1, Math.round(page)), pdf.numPages);
					status = 'ready';
					done(d);
				})
				.catch((e: unknown) => {
					if (cancelled) return;
					status = 'error';
					loadError = message(e);
					done(null);
				});
		else done(null);
		return () => {
			cancelled = true;
			done(null);
			task?.destroy().catch(ignore);
		};
	});

	const total = $derived(doc ? doc.numPages : 0);
	/** Identifies the page on screen of the document on screen. */
	const curKey = $derived(`${docId}:${page}`);

	// ───── paging
	let stageEl = $state<HTMLDivElement>();
	let pageEl = $state<HTMLDivElement>();
	/** Where the scroll position goes after a page turn (a page taller than the stage). */
	let enterAt: 'top' | 'bottom' = 'top';
	let goSeq = 0;

	function go(n: number, from: 'top' | 'bottom' = 'top') {
		const next = Math.min(Math.max(1, Math.round(n)), total);
		if (next === page) return;
		enterAt = from;
		page = next;
	}
	/** A page turn by the user: drops a pending jump so it cannot pull the view back. */
	function turn(n: number, from: 'top' | 'bottom' = 'top') {
		goSeq++;
		reveal = null;
		go(n, from);
	}
	const step = (dir: Step, fromEdge = false) => turn(page + dir, fromEdge && dir < 0 ? 'bottom' : 'top');
	const scrolls = () => !!stageEl && stageEl.scrollHeight > stageEl.clientHeight + 1;

	const pager = new WheelPager((dir) => step(dir, true));
	const swiper = new SwipePager((dir) => step(dir));

	$effect(() => {
		const el = stageEl!;
		const onWheel = (e: WheelEvent) => pager.handle(e, el);
		el.addEventListener('wheel', onWheel, { passive: false });
		return () => el.removeEventListener('wheel', onWheel);
	});

	// a new page starts at its top (or its bottom when reached by scrolling up), unless a jump is about to place it
	$effect(() => {
		void curKey;
		const el = stageEl!;
		void tick().then(() => {
			if (reveal?.page !== page) el.scrollTop = enterAt === 'bottom' ? el.scrollHeight : 0;
			enterAt = 'top';
		});
	});

	let pageInput = $derived(String(page));
	function commitPageInput() {
		const n = Number.parseInt(pageInput, 10);
		if (Number.isFinite(n)) turn(n);
		pageInput = String(page);
	}

	function typing(t: EventTarget | null) {
		return t instanceof HTMLElement && !!t.closest('input, textarea, select, [contenteditable="true"], [role="radiogroup"], [role="listbox"], [role="menu"]');
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape' && drawing) {
			drawing = false;
			draft = null;
			return;
		}
		if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !total || typing(e.target)) return;
		switch (e.key) {
			case 'ArrowRight':
			case 'PageDown':
				step(1);
				break;
			case 'ArrowLeft':
			case 'PageUp':
				step(-1);
				break;
			case 'ArrowDown':
			case 'ArrowUp':
				if (scrolls()) return; // the arrows scroll a tall page; PgUp/PgDn still turn it
				step(e.key === 'ArrowDown' ? 1 : -1);
				break;
			case 'Home':
				turn(1);
				break;
			case 'End':
				turn(total);
				break;
			default:
				return;
		}
		e.preventDefault();
	}

	// ───── stage size → fit scale
	let stageW = $state(0);
	let stageH = $state(0);
	/** Debounced copy of the stage size (and pixel ratio) the canvas is rendered for. */
	let renderBox = $state({ w: 0, h: 0, dpr: 1 });

	$effect(() => {
		const el = stageEl!;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const measure = () => {
			stageW = el.clientWidth;
			stageH = el.clientHeight;
		};
		const commit = () => (renderBox = { w: el.clientWidth, h: el.clientHeight, dpr: window.devicePixelRatio });
		measure();
		commit();
		const ro = new ResizeObserver(() => {
			measure();
			clearTimeout(timer);
			timer = setTimeout(commit, 150);
		});
		ro.observe(el);
		return () => {
			ro.disconnect();
			clearTimeout(timer);
		};
	});

	function fitScale(d: PageSize, w: number, h: number, m: Mode) {
		const aw = Math.max(40, w - 2 * PAD);
		const ah = Math.max(40, h - 2 * PAD);
		return m === 'page' ? Math.min(aw / d.w, ah / d.h) : aw / d.w;
	}

	// ───── the page: size and viewport, canvas, text layer
	let vp1 = $state.raw<PageViewport | null>(null);
	let vpKey = $state('');
	let canvasHost = $state<HTMLDivElement>();
	let textLayerEl = $state<HTMLDivElement>();
	let rendering = $state(false);
	let renderError = $state('');

	$effect(() => {
		const d = doc;
		if (!d) return;
		// a page set from outside is clamped to the document
		const n = Math.min(Math.max(1, Math.round(page)), d.numPages);
		if (n !== page) return void (page = n);
		const key = curKey;
		let stale = false;
		d.viewport(n)
			.then((vp) => {
				if (stale) return;
				vp1 = vp;
				vpKey = key;
			})
			.catch(ignore);
		return () => {
			stale = true;
		};
	});

	const pageReady = $derived(!!doc && !!vp1 && vpKey === curKey);
	const dims = $derived<PageSize | null>(vp1 ? { w: vp1.width, h: vp1.height } : null);
	// the stage is measured when it mounts, before any page size is known
	const cssScale = $derived(dims ? fitScale(dims, stageW, stageH, mode) : 0);
	const pageBox = $derived({ w: (dims?.w ?? 0) * cssScale, h: (dims?.h ?? 0) * cssScale });
	const renderScale = $derived(dims ? Math.round(fitScale(dims, renderBox.w, renderBox.h, mode) * renderBox.dpr * 1000) / 1000 : 0);

	// the canvas, rendered at the debounced size × devicePixelRatio; the neighbouring pages are rendered ahead
	$effect(() => {
		const n = page;
		const s = renderScale;
		const host = canvasHost;
		const box = renderBox;
		const m = mode;
		if (!pageReady || !host) return;
		const d = doc!;
		let stale = false;
		let shown = false;
		renderError = '';
		d.canvas(n, s).then(
			(c) => {
				if (stale) return;
				shown = true;
				rendering = false;
				host.replaceChildren(c);
				host.dataset.page = String(n);
				for (const k of [n + 1, n - 1]) {
					if (k < 1 || k > d.numPages) continue;
					d.size(k)
						.then((z) => (stale ? undefined : d.canvas(k, Math.round(fitScale(z, box.w, box.h, m) * box.dpr * 1000) / 1000)))
						.catch(ignore);
				}
			},
			(e: unknown) => {
				if (stale) return;
				rendering = false;
				renderError = message(e);
			}
		);
		// only show "rendering" (and blank a different page still on screen) when the render is not immediate
		const t = setTimeout(() => {
			if (shown) return;
			rendering = true;
			if (host.dataset.page !== String(n)) host.replaceChildren();
		}, 60);
		return () => {
			stale = true;
			clearTimeout(t);
		};
	});

	// the text layer, rebuilt per page (it follows the page size through --total-scale-factor)
	let layerKey = $state('');
	let layerDivs: HTMLElement[] = [];
	let layerStrs: string[] = [];

	$effect(() => {
		const n = page;
		const el = textLayerEl;
		const key = curKey;
		if (!pageReady || !el) return;
		const d = doc!;
		let stale = false;
		let layer: TextLayer | null = null;
		el.replaceChildren();
		layerKey = '';
		Promise.all([loadPdfJs(), d.page(n), d.text(n)])
			.then(async ([pdfjs, pg, tc]) => {
				if (stale) return;
				layer = new pdfjs.TextLayer({ textContentSource: tc, container: el, viewport: pg.getViewport({ scale: untrack(() => cssScale) }) });
				await layer.render(); // cancel() makes it reject
				layerDivs = layer.textDivs;
				layerStrs = layer.textContentItemsStr;
				layerKey = key;
			})
			.catch(ignore); // a cancelled or failed text layer only loses selection and highlights
		return () => {
			stale = true;
			layer?.cancel();
		};
	});

	// ───── geometry helpers
	const pct = (v: number) => `${(v * 100).toFixed(4)}%`;
	const clampFrac = (f: Frac): Frac => {
		const l = Math.max(0, f.l);
		const t = Math.max(0, f.t);
		return { l, t, w: Math.max(0, Math.min(1, f.l + f.w) - l), h: Math.max(0, Math.min(1, f.t + f.h) - t) };
	};
	const rectCss = (f: Frac) => {
		const c = clampFrac(f);
		return `left: ${pct(c.l)}; top: ${pct(c.t)}; width: ${pct(c.w)}; height: ${pct(c.h)}`;
	};
	const union = (rs: Frac[]): Frac | undefined => {
		if (!rs.length) return undefined;
		const l = Math.min(...rs.map((r) => r.l));
		const t = Math.min(...rs.map((r) => r.t));
		return { l, t, w: Math.max(...rs.map((r) => r.l + r.w)) - l, h: Math.max(...rs.map((r) => r.t + r.h)) - t };
	};

	/** Client rects as page fractions, joined per line (a selection or a match yields one rect per text span). */
	function toFracs(rects: Iterable<DOMRect>): Frac[] {
		const base = pageEl!.getBoundingClientRect();
		const fs = [...rects]
			.filter((r) => r.width > 0 && r.height > 0)
			.map((r) => ({ l: (r.left - base.left) / base.width, t: (r.top - base.top) / base.height, w: r.width / base.width, h: r.height / base.height }))
			.sort((a, b) => a.t - b.t || a.l - b.l);
		const out: Frac[] = [];
		for (const f of fs) {
			const last = out.at(-1);
			if (last && Math.abs(f.t - last.t) < Math.min(f.h, last.h) / 2) {
				const r = Math.max(last.l + last.w, f.l + f.w);
				const b = Math.max(last.t + last.h, f.t + f.h);
				last.l = Math.min(last.l, f.l);
				last.t = Math.min(last.t, f.t);
				last.w = r - last.l;
				last.h = b - last.t;
			} else out.push({ ...f });
		}
		return out;
	}

	/** Where a quote is on the page on screen (needs its text layer). */
	function quoteRects(q: string): Frac[] {
		const m = findQuote(layerStrs, q);
		if (!m) return [];
		const rects: DOMRect[] = [];
		for (const [seg, ranges] of rangesBySegment(m)) {
			const node = layerDivs[seg].firstChild!;
			for (const [a, b] of ranges) {
				const r = document.createRange();
				r.setStart(node, a);
				r.setEnd(node, b);
				rects.push(...r.getClientRects());
			}
		}
		return toFracs(rects);
	}

	// ───── jumps
	type Hl = { page: number; kind: 'region' | 'quote'; status: PdfGoToResult; rect?: Frac; quote?: string };
	/** The outlined region or highlighted quote of the last jump. */
	let hl = $state.raw<Hl | null>(null);
	/** A place to scroll into view once its page is on screen: a rect, an annotation (by id) or the highlighted quote. */
	let reveal = $state.raw<{ page: number; rect?: Frac; id?: string; quote?: boolean; focus?: boolean } | null>(null);

	/** Shows a page and what to bring into view, unless a newer jump (or a page turn) came first. */
	function show(seq: number, p: number, h: Hl | null, r: typeof reveal) {
		if (seq !== goSeq) return;
		hl = h;
		reveal = r;
		go(p);
	}

	async function apply(d: PdfPages, t: PdfTarget, seq: number): Promise<PdfGoToResult> {
		const n = d.numPages;
		const valid = (p: unknown): p is number => typeof p === 'number' && Number.isInteger(p) && p >= 1 && p <= n;
		if ('annotation' in t) {
			const a = annotations.find((x) => x.id === t.annotation);
			if (!a || !valid(a.page)) return 'missing';
			let result: PdfGoToResult = 'found';
			if ('quote' in a.target) {
				const m = findQuote(await d.strings(a.page), a.target.quote);
				if (!m) return 'missing';
				result = m.exact ? 'found' : 'partial';
			} else {
				const vp = await d.viewport(a.page);
				if (!a.target.boxes.some((b) => onPage(boxToFrac(vp, b)) !== 'out')) return 'missing';
			}
			show(seq, a.page, null, { page: a.page, id: a.id, focus: t.focus });
			return result;
		}
		if ('dest' in t) {
			const r = await d.resolveDest(t.dest);
			if (!r) return 'missing';
			show(seq, r.page, null, { page: r.page, rect: r.rect });
			return 'found';
		}
		if ('quote' in t && typeof t.quote === 'string') {
			const from = valid(t.page) ? t.page : page;
			const order = t.strict && valid(t.page) ? [from] : [from, ...Array.from({ length: n }, (_, i) => i + 1).filter((k) => k !== from).sort((a, b) => Math.abs(a - from) - Math.abs(b - from) || a - b)];
			let partial: number | null = null;
			for (const k of order) {
				const m = findQuote(await d.strings(k), t.quote);
				if (m?.exact) {
					show(seq, k, { page: k, kind: 'quote', status: 'found', quote: t.quote }, { page: k, quote: true });
					return 'found';
				}
				partial ??= m ? k : null;
			}
			if (partial !== null) {
				show(seq, partial, { page: partial, kind: 'quote', status: 'partial', quote: t.quote }, { page: partial, quote: true });
				return 'partial';
			}
			show(seq, from, { page: from, kind: 'quote', status: 'missing' }, null);
			return 'missing';
		}
		if (!valid(t.page)) return 'missing';
		if (typeof t.x === 'number') {
			const rect = boxToFrac(await d.viewport(t.page), t as PdfBox);
			const where = onPage(rect);
			const status: PdfGoToResult = where === 'in' ? 'found' : where === 'part' ? 'partial' : 'missing';
			show(seq, t.page, { page: t.page, kind: 'region', status, rect }, where === 'out' ? null : { page: t.page, rect });
			return status;
		}
		show(seq, t.page, null, null);
		return 'found';
	}

	/**
	 * Goes to a page, a region, a quote, a destination or an annotation, and resolves with `found`, `partial` or `missing` once it is known
	 * (it waits for the document to load). A newer `goTo`, `target` or page turn by the user wins over one still in flight.
	 */
	export async function goTo(t: PdfTarget): Promise<PdfGoToResult> {
		const seq = ++goSeq;
		const d = doc ?? (await pending);
		const result = d ? await apply(d, t, seq) : 'missing';
		if (seq === goSeq) ontarget?.(result, t);
		return result;
	}

	// the declarative target: applied once the document is ready, and again when the target or its key changes
	$effect(() => {
		const t = target;
		void targetKey;
		if (!t || !doc) return;
		untrack(() => void goTo(t));
	});

	// quote rects for the page on screen: quote annotations and the highlighted quote, once its text layer is in
	let quoteHits = $state.raw<Record<string, Frac[]>>({});
	const HL = '\u0000hl';
	$effect(() => {
		if (!layerKey || layerKey !== curKey) return;
		const n = page;
		const qs: [string, string][] = [];
		for (const a of annotations) if (a.page === n && 'quote' in a.target) qs.push([a.id, a.target.quote]);
		if (hl?.kind === 'quote' && hl.page === n && hl.quote) qs.push([HL, hl.quote]);
		untrack(() => (quoteHits = Object.fromEntries(qs.map(([id, q]) => [id, quoteRects(q)]))));
	});

	/** The annotations of the page on screen, in reading order (the keyboard reaches them in this order). */
	const shown = $derived.by(() => {
		const vp = vp1;
		if (!vp || vpKey !== curKey) return [];
		return annotations
			.filter((a) => a.page === page)
			.map((a) => ({ a, rects: 'boxes' in a.target ? a.target.boxes.map((b) => boxToFrac(vp, b)).filter((f) => onPage(f) !== 'out') : (quoteHits[a.id] ?? []) }))
			.filter((x) => x.rects.length > 0)
			.sort((x, y) => Math.round((x.rects[0].t - y.rects[0].t) * 200) || x.rects[0].l - y.rects[0].l);
	});
	const hlRects = $derived(hl && hl.page === page && hl.status !== 'missing' ? (hl.kind === 'region' ? [hl.rect!] : (quoteHits[HL] ?? [])) : []);

	// bring a jump's target into view (fit width: centred when it fits, else its top), and focus an annotation when asked
	$effect(() => {
		const h = pageBox.h;
		const r = reveal;
		const el = stageEl!;
		const pg = pageEl;
		if (!r || r.page !== page || !pageReady || !pg) return;
		const rect = r.id ? union(shown.find((s) => s.a.id === r.id)?.rects ?? []) : r.quote ? union(hlRects) : r.rect;
		if (!rect && (r.id || r.quote)) return; // waiting for the text layer
		untrack(() => {
			reveal = null;
			void tick().then(() => {
				if (rect) {
					const top = pg.offsetTop + rect.t * h;
					const tall = rect.h * h;
					el.scrollTop = tall <= el.clientHeight ? top + tall / 2 - el.clientHeight / 2 : top - PAD;
				}
				if (r.focus) pg.querySelector<HTMLElement>(`[data-annotation-id="${CSS.escape(r.id!)}"] button`)?.focus({ preventScroll: true });
			});
		});
	});

	function choose(id: string) {
		selected = id;
		onselect?.(id);
	}

	// ───── links of the document (its own annotation layer, with forms and actions, is never rendered)
	let links = $state.raw<{ key: string; items: (PageLink & { to?: ResolvedDest })[] }>({ key: '', items: [] });
	$effect(() => {
		const n = page;
		const key = curKey;
		if (!pageReady) return;
		const d = doc!;
		let stale = false;
		d.links(n)
			.then(async (ls) => {
				const items: (PageLink & { to?: ResolvedDest })[] = [];
				for (const l of ls) {
					if (l.url) items.push(l);
					else {
						const to = await d.resolveDest(l.dest!);
						if (to) items.push({ ...l, to });
					}
				}
				if (!stale) links = { key, items };
			})
			.catch(ignore);
		return () => {
			stale = true;
		};
	});
	const pageLinks = $derived(links.key === curKey ? links.items : []);
	function follow(to: ResolvedDest) {
		goSeq++;
		hl = null;
		reveal = { page: to.page, rect: to.rect };
		go(to.page);
	}

	// ───── creating annotations: a drawn box, or the selected text
	let drawing = $state(false);
	let draft = $state.raw<{ x: number; y: number; f: Frac } | null>(null);
	let selRange = $state.raw<Range | null>(null);

	function pointFrac(e: PointerEvent) {
		const b = pageEl!.getBoundingClientRect();
		return { x: Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)), y: Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)) };
	}
	function drawStart(e: PointerEvent) {
		if (e.button !== 0) return;
		const p = pointFrac(e);
		(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
		draft = { ...p, f: { l: p.x, t: p.y, w: 0, h: 0 } };
		e.preventDefault();
	}
	function drawMove(e: PointerEvent) {
		if (!draft) return;
		const p = pointFrac(e);
		draft = { ...draft, f: { l: Math.min(p.x, draft.x), t: Math.min(p.y, draft.y), w: Math.abs(p.x - draft.x), h: Math.abs(p.y - draft.y) } };
	}
	function drawEnd() {
		const d = draft;
		draft = null;
		if (!d || !vp1 || d.f.w < 0.005 || d.f.h < 0.005) return;
		const base = pageEl!.getBoundingClientRect();
		const inside = layerDivs.filter((s) => {
			const r = s.getBoundingClientRect();
			const cx = (r.left + r.width / 2 - base.left) / base.width;
			const cy = (r.top + r.height / 2 - base.top) / base.height;
			return r.width > 0 && cx >= d.f.l && cx <= d.f.l + d.f.w && cy >= d.f.t && cy <= d.f.t + d.f.h;
		});
		oncreate?.({ page, boxes: [fracToBox(vp1, d.f)], text: inside.map((s) => s.textContent).join(' ').replace(/\s+/g, ' ').trim() });
	}

	// track a text selection inside this page's text layer (only while creating is on)
	$effect(() => {
		const el = textLayerEl;
		if (!oncreate || !el) return;
		const update = () => {
			const s = document.getSelection()!;
			const r = s.rangeCount ? s.getRangeAt(0) : null;
			selRange = r && !r.collapsed && el.contains(r.commonAncestorContainer) ? r.cloneRange() : null;
		};
		document.addEventListener('selectionchange', update);
		return () => document.removeEventListener('selectionchange', update);
	});
	$effect(() => {
		void curKey;
		untrack(() => (selRange = null));
	});

	function createFromSelection() {
		// the button is enabled only while there is a selection in the text layer, so the page is on screen
		const r = selRange!;
		const vp = vp1!;
		const boxes = toFracs(r.getClientRects()).map((f) => fracToBox(vp, f));
		const text = r.toString().replace(/\s+/g, ' ').trim();
		document.getSelection()?.removeAllRanges();
		selRange = null;
		oncreate?.({ page, boxes, text });
	}

	// ───── labels
	const announce = $derived(total ? L.pageStatus(page, total) : '');
	const docName = $derived(isolate(title || L.document));
	const hlStatus = $derived.by(() => {
		if (!hl || hl.page !== page) return null;
		const t = { quote: [L.quoteFound, L.quotePartial, L.quoteMissing], region: [L.regionFound, L.regionPartial, L.regionMissing] }[hl.kind];
		const i = ['found', 'partial', 'missing'].indexOf(hl.status);
		return { text: t[i], intent: (['success', 'warning', 'danger'] as const)[i] };
	});
	const cssLen = (v: number | string | undefined) => (typeof v === 'number' ? `${v}px` : v);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div {...rest} class={['tr-pdf', klass]} data-mode={mode} onkeydown={onKey} {@attach cssvars(() => ({ '--pdf-h': cssLen(height) }))}>
	{#if toolbar}
		<div class="bar" role="group" aria-label={L.toolbar}>
			<div class="grp">
				<Button size="sm" variant="minimal" icon="chevron-left" aria-label={L.previous} disabled={!total || page <= 1} onclick={() => step(-1)} />
				<label class="pageno">
					<span class="sr">{L.pageNumber}</span>
					<input type="text" inputmode="numeric" size="3" bind:value={pageInput} disabled={!total} onchange={commitPageInput} onkeydown={(e) => e.key === 'Enter' && commitPageInput()} onfocus={(e) => e.currentTarget.select()} aria-describedby="{uid}-total" />
					<span id="{uid}-total" class="total">{total ? L.of(total) : ''}</span>
				</label>
				<Button size="sm" variant="minimal" icon="chevron-right" aria-label={L.next} disabled={!total || page >= total} onclick={() => step(1)} />
			</div>
			<SegmentedControl
				size="sm"
				label={L.zoom}
				value={mode}
				onchange={(v) => {
					mode = v as Mode;
					pager.reset();
				}}
				options={[
					{ value: 'page', ariaLabel: L.fitPage, icon: 'minimize' },
					{ value: 'fit-width', ariaLabel: L.fitWidth, icon: 'expand' }
				]}
			/>
			{#if oncreate}
				<div class="grp">
					<Button size="sm" variant="minimal" icon="crop" aria-label={L.drawBox} disabled={!total} toggle bind:pressed={drawing} onpressedchange={() => (draft = null)} />
					<Button size="sm" variant="minimal" icon="tag" aria-label={L.annotateSelection} disabled={!selRange} onpointerdown={(e: PointerEvent) => e.preventDefault()} onclick={createFromSelection} />
				</div>
			{/if}
			<div class="grp status" aria-live="polite">
				{#if hlStatus}<Tag size="sm" intent={hlStatus.intent}>{hlStatus.text}</Tag>{/if}
			</div>
			{#if actions}<div class="grp end">{@render actions()}</div>{/if}
		</div>
	{/if}

	<div class="sr" aria-live="polite" aria-atomic="true">{announce}</div>

	<!-- the page area takes the keys (and scrolls a tall page), so it is focusable -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="stage"
		data-scroll={mode === 'fit-width' || undefined}
		bind:this={stageEl}
		tabindex="0"
		role="region"
		aria-label={announce ? `${docName}, ${announce}` : docName}
		aria-busy={status === 'loading' || undefined}
		ontouchstart={(e) => swiper.start(e)}
		ontouchend={(e) => swiper.end(e, !scrolls())}
	>
		{#if status === 'error'}
			<div class="center">
				<EmptyState intent="danger" icon="error" title={L.loadFailed} description={loadError}>
					{#snippet actions()}<Button icon="refresh" onclick={() => retry++}>{L.retry}</Button>{/snippet}
				</EmptyState>
			</div>
		{:else if doc && dims}
			<div class="page" bind:this={pageEl} data-page={page} {@attach cssvars(() => ({ width: `${pageBox.w}px`, height: `${pageBox.h}px`, '--total-scale-factor': cssScale }))}>
				<div class="canvas" bind:this={canvasHost}></div>
				<div class="textLayer" bind:this={textLayerEl}></div>
				<div class="layer">
					{#each hlRects as r, i (i)}
						<div class="hl" data-kind={hl?.kind} data-status={hl?.status} aria-hidden="true" {@attach csstext(() => rectCss(r))}></div>
					{/each}
					{#each shown as { a, rects }, i (a.id)}
						{const name = $derived(a.label ? isolate(a.label) : L.annotation(i + 1))}
						<div class="ann" data-annotation-id={a.id} data-tone={a.tone ?? 'warning'} data-muted={a.muted || undefined} data-selected={a.id === selected || undefined}>
							{#each rects as r, j (j)}
								<div class="rect" {@attach csstext(() => rectCss(r))}>
									{#if j === 0}
										{#if a.label}
											<Tooltip text={name}>{@render hit(a.id, name)}</Tooltip>
										{:else}
											{@render hit(a.id, name)}
										{/if}
									{:else}
										<!-- the keyboard reaches the annotation through its first rect; the others are pointer targets only -->
										<!-- svelte-ignore a11y_click_events_have_key_events -->
										<div class="more" aria-hidden="true" onclick={() => choose(a.id)}></div>
									{/if}
								</div>
							{/each}
						</div>
					{/each}
					{#each pageLinks as l, i (i)}
						{#if l.to}
							{const to = $derived(l.to)}
							<button type="button" class="link" aria-label={L.goToPage(to.page)} onclick={() => follow(to)} {@attach csstext(() => rectCss(l.rect))}></button>
						{:else if onlink}
							<button type="button" class="link" aria-label={isolate(L.link(l.url!))} onclick={() => onlink(l.url!)} {@attach csstext(() => rectCss(l.rect))}></button>
						{:else}
							<a class="link" href={l.url} target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer" aria-label={isolate(L.link(l.url!))} {@attach csstext(() => rectCss(l.rect))}></a>
						{/if}
					{/each}
				</div>
				{#if drawing}
					<div class="draw" onpointerdown={drawStart} onpointermove={drawMove} onpointerup={drawEnd} onpointercancel={() => (draft = null)} aria-hidden="true">
						{#if draft}<div class="draft" {@attach csstext(() => rectCss(draft!.f))}></div>{/if}
					</div>
				{/if}
				{#if rendering}<div class="overlay"><Spinner size={28} label={L.rendering} /></div>{/if}
			</div>
			{#if renderError}<div class="overlay error" role="alert">{L.renderFailed}: {renderError}</div>{/if}
		{/if}
		{#if status === 'loading'}<div class="overlay"><Spinner label={L.loading} /></div>{/if}
	</div>
</div>

{#snippet hit(id: string, name: string)}
	<button type="button" class="hit" aria-label={name} aria-current={id === selected || undefined} onclick={() => choose(id)}></button>
{/snippet}

<style>
	.tr-pdf {
		display: flex;
		flex-direction: column;
		height: var(--pdf-h, 32rem);
		min-height: 12rem;
		border: 1px solid var(--tr-outline-variant);
		border-radius: var(--tr-radius-md, 8px);
		overflow: hidden;
		background: var(--tr-surface);
		color: var(--tr-on-surface);
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--tr-space-1, 4px) var(--tr-space-3, 12px);
		padding: var(--tr-space-1, 4px) var(--tr-space-3, 12px);
		border-bottom: 1px solid var(--tr-outline-variant);
		background: var(--tr-surface-container-low);
	}
	.grp {
		display: flex;
		align-items: center;
		gap: var(--tr-space-1, 4px);
		min-width: 0;
	}
	.status:empty {
		display: none;
	}
	.end {
		margin-left: auto;
	}
	.pageno {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
		font-size: var(--tr-text-sm);
		font-variant-numeric: tabular-nums;
	}
	.pageno input {
		width: 3.5em;
		text-align: center;
		font: inherit;
		color: var(--tr-on-surface);
		background: var(--tr-surface);
		border: 1px solid var(--tr-outline);
		border-radius: var(--tr-radius-sm, 4px);
		padding: 2px 4px;
	}
	.pageno input:focus-visible {
		outline: 2px solid var(--tr-focus-color, var(--tr-primary));
		outline-offset: 1px;
	}
	.total {
		color: var(--tr-on-surface-variant);
		white-space: nowrap;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.stage {
		position: relative;
		flex: 1;
		min-height: 0;
		overflow: hidden;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 12px;
		background: var(--tr-surface-container-high, var(--tr-surface-container));
		touch-action: none;
		overscroll-behavior: contain;
	}
	.stage[data-scroll] {
		overflow-y: auto;
		align-items: flex-start;
		scrollbar-gutter: stable;
		touch-action: pan-y;
	}
	.stage:focus-visible {
		outline: 2px solid var(--tr-focus-color, var(--tr-primary));
		outline-offset: -2px;
	}
	.page {
		position: relative;
		flex: none;
		margin: auto;
		/* the paper: PDF content is drawn for a white page in both themes */
		background: #fff;
		box-shadow: var(--tr-elevation-2);
		--scale-round-x: 1px;
		--scale-round-y: 1px;
	}
	.canvas,
	.canvas :global(canvas) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		display: block;
	}
	.overlay {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		pointer-events: none;
	}
	.overlay.error {
		align-items: flex-end;
		padding: var(--tr-space-3, 12px);
		color: var(--tr-danger);
		font-size: var(--tr-text-sm);
	}
	.center {
		margin: auto;
	}

	/* pdf.js text layer (after pdfjs-dist/web/pdf_viewer.css): transparent, selectable text over the canvas */
	.page :global(.textLayer) {
		position: absolute;
		inset: 0;
		overflow: clip;
		opacity: 1;
		line-height: 1;
		text-align: initial;
		letter-spacing: normal;
		word-spacing: normal;
		text-size-adjust: none;
		forced-color-adjust: none;
		transform-origin: 0 0;
		caret-color: CanvasText;
		z-index: 0;
		--min-font-size: 1;
		--text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size));
		--min-font-size-inv: calc(1 / var(--min-font-size));
	}
	.page :global(.textLayer :is(span, br)) {
		color: transparent;
		position: absolute;
		white-space: pre;
		cursor: text;
		transform-origin: 0% 0%;
		user-select: text;
	}
	.page :global(.textLayer > :not(.markedContent)),
	.page :global(.textLayer .markedContent span:not(.markedContent)) {
		z-index: 1;
		--font-height: 0;
		font-size: calc(var(--text-scale-factor) * var(--font-height));
		--scale-x: 1;
		--rotate: 0deg;
		transform: rotate(var(--rotate)) scaleX(var(--scale-x)) scale(var(--min-font-size-inv));
	}
	/* the layer is laid out in unrotated page space and turned with the page's /Rotate */
	.page :global(.textLayer[data-main-rotation='90']) {
		transform: rotate(90deg) translateY(-100%);
	}
	.page :global(.textLayer[data-main-rotation='180']) {
		transform: rotate(180deg) translate(-100%, -100%);
	}
	.page :global(.textLayer[data-main-rotation='270']) {
		transform: rotate(270deg) translateX(-100%);
	}
	.page :global(.textLayer .markedContent) {
		display: contents;
	}
	.page :global(.textLayer span[role='img']) {
		user-select: none;
		cursor: default;
	}
	.page :global(.textLayer ::selection) {
		background: color-mix(in srgb, AccentColor, transparent 50%);
		color: transparent;
	}
	.page :global(.textLayer br::selection) {
		background: transparent;
	}
	.page :global(.textLayer .endOfContent) {
		display: block;
		position: absolute;
		inset: 100% 0 0;
		z-index: 0;
		cursor: default;
		user-select: none;
	}

	/* overlays above the text layer: the jump highlight, the annotations (first in the tab order, on top) and the links of the document */
	.layer {
		position: absolute;
		inset: 0;
		z-index: 2;
		pointer-events: none;
	}
	.link,
	.rect,
	.hl {
		position: absolute;
		box-sizing: border-box;
	}
	.link {
		z-index: 1;
		pointer-events: auto;
		padding: 0;
		margin: 0;
		border: 0;
		background: transparent;
		cursor: pointer;
		border-radius: 2px;
	}
	.link:hover {
		background: color-mix(in srgb, var(--tr-primary) 12%, transparent);
	}
	.link:focus-visible,
	.hit:focus-visible {
		outline: 2px solid var(--tr-focus-color, var(--tr-primary));
		outline-offset: 2px;
	}
	.hl {
		min-height: 2px;
		border-radius: 2px;
		background: color-mix(in srgb, var(--tr-warning) 35%, transparent);
	}
	.hl[data-kind='region'] {
		min-width: 6px;
		min-height: 6px;
		background: color-mix(in srgb, var(--tr-danger) 12%, transparent);
		border: 2px solid var(--tr-danger);
		animation: tr-pdf-pulse 1.2s ease-out 2;
	}
	@keyframes tr-pdf-pulse {
		0% {
			box-shadow: 0 0 0 0 color-mix(in srgb, var(--tr-danger) 60%, transparent);
		}
		100% {
			box-shadow: 0 0 0 12px transparent;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.hl[data-kind='region'] {
			animation: none;
		}
	}
	.ann {
		--c: var(--tr-warning);
		display: contents;
	}
	.ann[data-tone='danger'] {
		--c: var(--tr-danger);
	}
	.ann[data-tone='success'] {
		--c: var(--tr-success);
	}
	.ann[data-tone='info'],
	.ann[data-tone='primary'] {
		--c: var(--tr-primary);
	}
	.ann[data-tone='neutral'] {
		--c: var(--tr-outline);
	}
	.rect {
		z-index: 2;
		min-width: 4px;
		min-height: 4px;
		pointer-events: auto;
		border-radius: 2px;
		background: color-mix(in srgb, var(--c) 22%, transparent);
		box-shadow: inset 0 -2px 0 var(--c);
	}
	.ann[data-muted] .rect {
		background: color-mix(in srgb, var(--c) 8%, transparent);
		box-shadow: inset 0 -1px 0 color-mix(in srgb, var(--c) 50%, transparent);
	}
	.ann[data-selected] .rect {
		background: color-mix(in srgb, var(--c) 32%, transparent);
		box-shadow: 0 0 0 2px var(--c);
	}
	.rect > :global(span),
	.hit,
	.more {
		display: block;
		width: 100%;
		height: 100%;
	}
	.hit {
		padding: 0;
		margin: 0;
		border: 0;
		background: transparent;
		cursor: pointer;
		border-radius: inherit;
	}
	.more {
		cursor: pointer;
	}
	.draw {
		position: absolute;
		inset: 0;
		z-index: 3;
		cursor: crosshair;
		touch-action: none;
	}
	.draft {
		position: absolute;
		border: 2px dashed var(--tr-primary);
		background: color-mix(in srgb, var(--tr-primary) 10%, transparent);
	}
</style>
