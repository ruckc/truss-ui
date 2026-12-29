<script lang="ts">
	import { initialsOf } from '../initials.js';
	import { settle } from '../settle.js';

	let {
		name,
		src,
		size = 'md',
		status,
		referrerpolicy,
		crossorigin
	}: {
		/** Display name (used for initials, the tooltip and the accessible name). */
		name: string;
		/** Image URL. Falls back to initials if it fails to load; another `src`, `referrerpolicy` or `crossorigin` is tried afresh. */
		src?: string;
		/** Control size: `sm` (24px), `md` (32px, default) or `lg` (40px). */
		size?: 'sm' | 'md' | 'lg';
		/** Presence dot: `success`, `warning`, `danger` or `neutral`. */
		status?: 'success' | 'warning' | 'danger' | 'neutral';
		/**
		 * The picture's `referrerpolicy`, as given to the `<img>` (also on the server). `'no-referrer'` for hosts that refuse a picture depending on the
		 * `Referer`, such as Google sign-in pictures (`lh3.googleusercontent.com`), which can answer 403. Unset, the browser's default applies.
		 */
		referrerpolicy?: ReferrerPolicy;
		/** The picture's `crossorigin`, as given to the `<img>` (also on the server): a CORS request, with or without credentials. Unset, there is none. */
		crossorigin?: 'anonymous' | 'use-credentials';
	} = $props();

	const initials = $derived(initialsOf(name));
	/**
	 * What a load depends on: another `src`, `referrerpolicy` or `crossorigin` is a new attempt, even after the last one failed. A picture that loaded keeps its
	 * `<img>` (the browser loads the new source in it, with no flash of the bare background); after a failure the `{#if}` builds a new one. The failure
	 * callback reads the attempt current when the image fails, so a failure of the new source marks that one.
	 */
	const attempt = $derived(JSON.stringify([src, referrerpolicy, crossorigin]));
	/** The attempt that did not load, so that another one gets its chance. */
	let failed = $state<string>();
	const hue = $derived([...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 5);
</script>

<span class="av tr-avatar" data-size={size} data-hue={hue} role="img" aria-label={name} title={name}>
	{#if src && attempt !== failed}<img {src} {referrerpolicy} {crossorigin} alt="" {@attach settle(() => {}, () => (failed = attempt))} />{:else}<span class="ini" aria-hidden="true">{initials}</span>{/if}
	{#if status}<span class="st" data-status={status}></span>{/if}
</span>

<style>
	.av { --cc: var(--tr-primary-container); --on: var(--tr-on-primary-container); position: relative; display: inline-grid; place-items: center; flex: none; width: 32px; height: 32px; border-radius: var(--tr-radius-avatar, 50%); background: var(--cc); background-image: var(--tr-avatar-image, none); box-shadow: var(--tr-avatar-ring, none); color: var(--on); font: 700 var(--tr-text-sm) var(--tr-font-sans); }
	.av[data-size='sm'] { width: 24px; height: 24px; font-size: var(--tr-text-xs); }
	.av[data-size='lg'] { width: 40px; height: 40px; font-size: var(--tr-text-md); }
	.av[data-hue='1'] { --cc: var(--tr-success-container); --on: var(--tr-on-success-container); }
	.av[data-hue='2'] { --cc: var(--tr-warning-container); --on: var(--tr-on-warning-container); }
	.av[data-hue='3'] { --cc: var(--tr-danger-container); --on: var(--tr-on-danger-container); }
	.av[data-hue='4'] { --cc: var(--tr-surface-container-highest); --on: var(--tr-on-surface); }
	img { width: 100%; height: 100%; border-radius: var(--tr-radius-avatar, 50%); object-fit: cover; }
	.st { position: absolute; right: -1px; bottom: -1px; width: 10px; height: 10px; border-radius: 50%; border: 2px solid var(--tr-surface); background: var(--tr-outline); }
	.st[data-status='success'] { background: var(--tr-success); }
	.st[data-status='warning'] { background: var(--tr-warning); }
	.st[data-status='danger'] { background: var(--tr-danger); }
</style>
