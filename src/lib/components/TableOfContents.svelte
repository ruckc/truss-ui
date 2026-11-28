<script module lang="ts">
	export type TableOfContentsLabels = {
		/** Heading of the list and its accessible name. */
		title: string;
	};
	const DEFAULTS: TableOfContentsLabels = { title: 'On this page' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { scrollBehavior } from '../env.js';
	import { cssvars } from '../cssvars.js';
	import { onMount } from 'svelte';
	import { activeIndex, collectHeadings, scrollParent, type TocItem } from '../toc.js';

	/**
	 * An "On this page" list of links to headings, with scroll-spy: the link of the heading you are reading has `aria-current="location"`.
	 * Give `items`, or leave them out and the headings matching `selector` inside `container` are collected when the page mounts (a
	 * heading without an id gets one from its text), so the server render is empty and the list appears on hydration. Spying uses an
	 * `IntersectionObserver` on the headings (plus the scroller's scroll, which catches the end of the page, where a short last section
	 * never reaches the top) and works in the page's own scroller, such as `Shell`'s main area: it finds the nearest scrolling ancestor of
	 * the headings, or take `scroller`. A link scrolls to its heading smoothly (instantly with reduced motion) and keeps a plain `#id`
	 * href for open-in-new-tab and no-JS. Make it sticky with `class`.
	 */
	let {
		items,
		selector = 'h2, h3',
		container,
		scroller,
		title,
		offset = 0,
		activeZone = 0.25,
		active = $bindable(),
		minItems = 1,
		onselect,
		labels,
		class: klass = ''
	}: {
		/** The entries to list. Without it the headings matching `selector` are used. */
		items?: readonly TocItem[];
		/** CSS selector of the headings to collect when `items` is not given. */
		selector?: string;
		/** Where to look for them: a CSS selector or an element (default: the whole document). */
		container?: string | HTMLElement;
		/** The scrolling element the headings are in: a CSS selector or an element (default: their nearest scrolling ancestor, else the page). */
		scroller?: string | HTMLElement;
		/** Heading of the list, and its accessible name (default “On this page”). Wins over `labels.title`. */
		title?: string;
		/** Height in px of anything fixed over the top of the scroller (a sticky header): a heading counts as reached this far below the top. */
		offset?: number;
		/** How far down the visible area (a fraction of its height, below `offset`) a heading may sit and still count as the one being read: the section whose heading has entered the top quarter is current, not the one before it. 0 means only once it reaches the top. */
		activeZone?: number;
		/** The id of the heading being read. Bindable. */
		active?: string;
		/** Show the list only with at least this many entries. */
		minItems?: number;
		/** Called with the id after the user follows a link. */
		onselect?: (id: string) => void;
		class?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<TableOfContentsLabels>;
	} = $props();
	const L = useLabels('TableOfContents', DEFAULTS, () => labels);

	const uid = $props.id();
	let found = $state.raw<TocItem[]>([]);
	const list = $derived<readonly TocItem[]>(items ?? found);
	const pick = (v: string | HTMLElement | undefined) => (typeof v === 'string' ? document.querySelector<HTMLElement>(v) : v);

	onMount(() => {
		if (!items) found = collectHeadings(pick(container) ?? document, selector).items;
	});

	const sc = (first: HTMLElement) => pick(scroller) ?? scrollParent(first);

	$effect(() => {
		const ids = list.map((i) => i.id);
		if (!ids.length) return;
		const els = ids.map((id) => document.getElementById(id));
		const first = els.find(Boolean);
		if (!first) return;
		// the scroller is looked up on every update: the content may not overflow yet when the list mounts
		const compute = () => {
			const root = sc(first);
			const el = root ?? document.documentElement;
			const view = root ? root.clientHeight : innerHeight;
			const atEnd = el.scrollHeight > view + 2 && (root ? root.scrollTop : scrollY) + view >= el.scrollHeight - 2;
			const tops = els.map((e) => (e ? e.getBoundingClientRect().top : Infinity));
			const zone = Math.max(1, view * Math.min(Math.max(activeZone, 0), 1));
			active = ids[activeIndex(tops, (root ? root.getBoundingClientRect().top : 0) + offset + zone, atEnd)];
		};
		let raf = 0;
		const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(compute); };
		const io = new IntersectionObserver(schedule, { root: sc(first), rootMargin: `-${offset}px 0px 0px 0px`, threshold: [0, 1] });
		els.forEach((e) => e && io.observe(e));
		// scroll does not bubble, so one capturing listener hears the page and any scroller in it
		document.addEventListener('scroll', schedule, { capture: true, passive: true });
		addEventListener('resize', schedule);
		compute();
		return () => {
			cancelAnimationFrame(raf);
			io.disconnect();
			document.removeEventListener('scroll', schedule, { capture: true });
			removeEventListener('resize', schedule);
		};
	});

	function follow(e: MouseEvent, id: string) {
		const el = document.getElementById(id);
		if (!el || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		const root = sc(el);
		const behavior = scrollBehavior();
		const delta = el.getBoundingClientRect().top - (root ? root.getBoundingClientRect().top : 0) - offset;
		if (root) root.scrollTo({ top: root.scrollTop + delta, behavior });
		else scrollTo({ top: scrollY + delta, behavior });
		active = id;
		onselect?.(id);
	}
</script>

{#if list.length >= minItems}
	<nav class={['toc', klass]} aria-labelledby="{uid}-t">
		<div class="title" id="{uid}-t">{title ?? L.title}</div>
		<ol>
			{#each list as it (it.id)}
				<li data-lv={(it.level ?? 1) - 1} {@attach cssvars(() => ({ '--lv': (it.level ?? 1) - 1 }))}>
					<a href="#{it.id}" aria-current={active === it.id ? 'location' : undefined} onclick={(e) => follow(e, it.id)}>{it.label}</a>
				</li>
			{/each}
		</ol>
	</nav>
{/if}

<style>
	li[data-lv='0'] { --lv: 0; }
	li[data-lv='1'] { --lv: 1; }
	li[data-lv='2'] { --lv: 2; }
	li[data-lv='3'] { --lv: 3; }
	li[data-lv='4'] { --lv: 4; }
	li[data-lv='5'] { --lv: 5; }
	li[data-lv='6'] { --lv: 6; }
	li[data-lv='7'] { --lv: 7; }
	li[data-lv='8'] { --lv: 8; }
	.toc { font-size: var(--tr-text-sm); line-height: 1.4; }
	.title { margin-bottom: 8px; font-size: var(--tr-text-xs); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--tr-on-surface-variant); }
	ol { margin: 0; padding: 0; list-style: none; border-inline-start: 1px solid var(--tr-outline-variant); }
	a {
		/* a stacked list of block links (not links inside a sentence), so WCAG 2.5.8 wants 24px rows: compact type alone gives 23.4px (#292) */
		display: block; min-height: 24px; padding: 4px 8px; padding-inline-start: calc(12px + var(--lv, 0) * 12px); margin-inline-start: -1px;
		border-inline-start: 2px solid transparent; color: var(--tr-on-surface-variant); text-decoration: none;
		overflow-wrap: anywhere;
	}
	a:hover { color: var(--tr-on-surface); background: var(--tr-surface-container); }
	a:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); border-radius: var(--tr-radius-sm); }
	a[aria-current='location'] { color: var(--tr-primary); font-weight: 600; border-inline-start-color: var(--tr-primary); }
	@media (forced-colors: active) { a[aria-current='location'] { border-inline-start-color: Highlight; } }
</style>
