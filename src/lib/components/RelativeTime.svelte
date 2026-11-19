<script lang="ts">
	import type { HTMLTimeAttributes } from 'svelte/elements';
	import { absoluteTime, relativeRefresh, relativeTime, timeOf, type TimeValue } from '../relativetime.js';

	let {
		value,
		now,
		locale,
		numeric = 'auto',
		style = 'long',
		live = false,
		class: klass = '',
		...rest
	}: Omit<HTMLTimeAttributes, 'datetime' | 'children' | 'style'> & {
		/** The instant to describe: a `Date`, epoch ms or an ISO string. An invalid value renders an empty `<time>`. */
		value: TimeValue;
		/**
		 * The reference time for "ago". Pass it for text that is identical on the server and in the browser (it is also the initial text when hydrating).
		 * Without `now`, the server and the first client render show the absolute time in UTC, and the relative text replaces it once mounted.
		 */
		now?: Date | number;
		/** A BCP 47 locale for the relative text and the title. Defaults to the browser's (after mount); the stable server text uses `en-US` when unset. */
		locale?: string | string[];
		/** `auto` (default) says "yesterday"; `always` says "1 day ago". */
		numeric?: 'auto' | 'always';
		/** `long` (default) is "3 days ago"; `narrow` is the compact largest unit ("now", "5m", "3h", "2d", "3w", "2mo", "1y"). The title still shows the absolute time. Use `class` to style the element. */
		style?: 'long' | 'narrow';
		/** Re-render on a timer sized to the unit (every second, 30 seconds, minute, then hour) and stop on unmount. With `now`, the clock takes over from it after mount. */
		live?: boolean;
	} = $props();

	let mounted = $state(false);
	/** The browser clock, read only after mount so the server and hydration render agree. */
	let clock = $state<number>();
	$effect(() => {
		mounted = true;
		if (now === undefined || live) clock = Date.now();
	});
	$effect(() => {
		if (!live || clock === undefined) return;
		const id = setTimeout(() => (clock = Date.now()), relativeRefresh(value, clock, style));
		return () => clearTimeout(id);
	});

	const ref = $derived(clock ?? now);
	const t = $derived(timeOf(value));
	const valid = $derived(!Number.isNaN(t));
	const text = $derived(!valid ? '' : ref === undefined ? absoluteTime(value, locale, true) : relativeTime(value, { now: ref, locale, numeric, style }));
	const title = $derived(!valid ? undefined : absoluteTime(value, locale, !mounted));
	const iso = $derived(valid ? new Date(t).toISOString() : undefined);
</script>

<time {title} {...rest} class={klass || undefined} datetime={iso}>{text}</time>
