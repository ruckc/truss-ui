<script module lang="ts">
	export type InfiniteScrollLabels = {
		/** Text of the button that loads the next page. */
		load: string;
		/** Shown and announced while a page loads. */
		loading: string;
		/** Announced when a page arrived and more can follow. */
		loaded: string;
		/** Announced when `onload` threw. */
		error: string;
		/** Text of the button after an error. */
		retry: string;
		/** Shown and announced when `hasMore` is false. An empty string shows and announces nothing. */
		end: string;
	};
	const DEFAULTS: InfiniteScrollLabels = {
		load: 'Load more',
		loading: 'Loading…',
		loaded: 'More items loaded',
		error: 'Could not load more items',
		retry: 'Try again',
		end: 'No more items'
	};
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { onMount } from 'svelte';
	import Button from './Button.svelte';
	import Spinner from './Spinner.svelte';

	/**
	 * Loads the next page when you scroll to the end of a list: put it after the last item.
	 *
	 * An `IntersectionObserver` watches an invisible sentinel and calls `onload` while it is within `rootMargin` of the viewport
	 * (or of `root`, a scrolling container). After each load the observation restarts, so a page that is still too short to fill
	 * the view keeps loading until it does. It stops while `loading`, after an error, and when `hasMore` is false.
	 *
	 * Accessible by default. A "Load more" button is the fallback for what scrolling cannot do: it is rendered by the server,
	 * stays when the browser has no `IntersectionObserver`, and returns as "Try again" when `onload` throws. `button="always"`
	 * keeps it next to the automatic loading for keyboard and switch users, `"never"` removes it. With an `href` the button is a link,
	 * so the next page works without JavaScript (the click is intercepted once the script runs). A polite live region announces
	 * "Loading…", "More items loaded", the error and "No more items", because the new rows arrive somewhere the reader is not looking.
	 *
	 * `onload` returns a promise: `loading` is set while it is pending. If it does not return one, clear `loading` yourself
	 * (bind it) when the data has arrived.
	 */
	let {
		onload,
		hasMore = true,
		loading = $bindable(false),
		root,
		rootMargin = '200px',
		button = 'fallback',
		href,
		loadLabel,
		loadingLabel,
		loadedLabel,
		errorLabel,
		retryLabel,
		endLabel,
		labels,
		class: klass = ''
	}: {
		/** Fetch and append the next page. Return the promise so `loading` follows it; a rejection shows the retry button. */
		onload: () => void | Promise<unknown>;
		/** `false` when everything is loaded: observing stops and `endLabel` is shown and announced. */
		hasMore?: boolean;
		/** True while a page is loading. Bindable: set by the component around a returned promise, or by you. */
		loading?: boolean;
		/** The scrolling container whose edge is watched (for example a `VirtualList`'s `scroller`). Defaults to the viewport. */
		root?: Element | null;
		/** How early to load: a CSS margin around the root, e.g. `'400px'`. */
		rootMargin?: string;
		/** `fallback` shows the button when automatic loading is unavailable (and after an error), `always` shows it too while loading automatically, `never` leaves only the retry after an error. */
		button?: 'fallback' | 'always' | 'never';
		/** A link to the next page (`?page=2`): the button becomes an anchor that works without JavaScript. */
		href?: string;
		/** Text of the load button (default “Load more”). Wins over `labels.load`. */
		loadLabel?: string;
		/** Shown and announced while loading (default “Loading…”). Wins over `labels.loading`. */
		loadingLabel?: string;
		/** Announced when a page arrived and more can follow. Wins over `labels.loaded`. */
		loadedLabel?: string;
		/** Announced when `onload` threw. Wins over `labels.error`. */
		errorLabel?: string;
		/** The button's label after an error. Wins over `labels.retry`. */
		retryLabel?: string;
		/** Shown and announced when `hasMore` is false. An empty string shows and announces nothing. Wins over `labels.end`. */
		endLabel?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<InfiniteScrollLabels>;
		class?: string;
	} = $props();
	const L = useLabels('InfiniteScroll', DEFAULTS, () => labels);
	const loadText = () => loadLabel ?? L.load;
	const loadingText = () => loadingLabel ?? L.loading;
	const loadedText = () => loadedLabel ?? L.loaded;
	const errorText = () => errorLabel ?? L.error;
	const retryText = () => retryLabel ?? L.retry;
	const endText = () => endLabel ?? L.end;

	let sentinel = $state<HTMLElement>();
	let native = $state(false);
	let failed = $state(false);
	let message = $state('');
	/** `onload` returned no promise: "loaded" is announced once the page clears `loading`. */
	let awaitingPage = $state(false);

	onMount(() => { native = typeof IntersectionObserver !== 'undefined'; });

	const showButton = $derived(hasMore && (failed || button === 'always' || (button === 'fallback' && !native)));

	async function run() {
		if (loading || !hasMore) return;
		failed = false;
		loading = true;
		message = loadingText();
		try {
			const r = onload();
			if (r && typeof (r as Promise<unknown>).then === 'function') {
				await r;
				loading = false;
				message = hasMore ? loadedText() : endText();
			} else {
				// the page clears `loading` when its data has arrived: announce "loaded" then, not while it is still loading (#369)
				awaitingPage = true;
			}
		} catch {
			failed = true;
			loading = false;
			message = errorText();
		}
	}

	// a new observer after every change of state: it reports the current intersection at once, so a page that is still short loads again
	$effect(() => {
		if (!sentinel || !native || !hasMore || loading || failed) return;
		const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) run(); }, { root: root ?? null, rootMargin });
		io.observe(sentinel);
		return () => io.disconnect();
	});
	$effect(() => { if (!hasMore && endText()) message = endText(); });
	$effect(() => {
		if (loading || !awaitingPage) return;
		awaitingPage = false;
		message = hasMore ? loadedText() : endText();
	});
</script>

<div class={['infinite', klass]} data-loading={loading || undefined} data-end={!hasMore || undefined}>
	<div class="sentinel" bind:this={sentinel} aria-hidden="true"></div>
	{#if showButton}
		<Button variant="tonal" {loading} {href} onclick={(e: MouseEvent) => { if (href) e.preventDefault(); failed = false; run(); }}>{failed ? retryText() : loadText()}</Button>
	{:else if loading}
		<span class="status" aria-hidden="true"><Spinner size={18} label={loadingText()} /> {loadingText()}</span>
	{:else if !hasMore && endText()}
		<span class="status end">{endText()}</span>
	{/if}
	<div class="tr-visually-hidden" role="status" aria-live="polite">{message}</div>
</div>

<style>
	.infinite { position: relative; display: flex; flex-direction: column; align-items: center; gap: var(--tr-space-2); padding-block: var(--tr-space-3); }
	.sentinel { position: absolute; inset-inline: 0; top: 0; height: 1px; pointer-events: none; }
	.status { display: inline-flex; align-items: center; gap: var(--tr-space-2); color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); }
</style>
