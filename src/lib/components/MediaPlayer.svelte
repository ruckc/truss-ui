<script lang="ts" module>
	export interface MediaSource {
		src: string;
		/** MIME type, for example `video/mp4` or `audio/ogg`. Lets the browser skip a format it cannot play. */
		type?: string;
	}
	export interface MediaTrack {
		/** URL of a WebVTT file. */
		src: string;
		/** The name shown in the captions menu. */
		label: string;
		/** Language code, for example `en`. */
		srclang?: string;
		kind?: 'captions' | 'subtitles';
		/** Start with this track showing. */
		default?: boolean;
	}
	export type MediaPlayerLabels = {
		/** Accessible name of the control bar. */
		controls: string;
		/** Play button. */
		play: string;
		/** Pause button. */
		pause: string;
		/** Accessible name of the seek slider. */
		seek: string;
		/** Value text of the seek slider: the elapsed and the total time, already formatted. */
		position: (current: string, duration: string) => string;
		/** Mute button. */
		mute: string;
		/** Unmute button. */
		unmute: string;
		/** Accessible name of the volume slider. */
		volume: string;
		/** Accessible name of the captions button and menu. */
		captions: string;
		/** The captions menu entry that switches them off. */
		captionsOff: string;
		/** Fullscreen button. */
		fullscreen: string;
		/** Button that leaves fullscreen. */
		exitFullscreen: string;
		/** Shown when the media cannot be played. */
		failed: string;
	};
	const DEFAULTS: MediaPlayerLabels = {
		controls: 'Media controls',
		play: 'Play',
		pause: 'Pause',
		seek: 'Seek',
		position: (current, duration) => `${current} of ${duration}`,
		mute: 'Mute',
		unmute: 'Unmute',
		volume: 'Volume',
		captions: 'Captions',
		captionsOff: 'Captions off',
		fullscreen: 'Fullscreen',
		exitFullscreen: 'Exit fullscreen',
		failed: 'This media could not be played.'
	};
</script>

<script lang="ts">
	import { cssvars } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	const uid = $props.id();
	import type { HTMLAttributes } from 'svelte/elements';
	import Button from './Button.svelte';
	import { useLabels } from '../labels.js';
	import { formatTime } from '../media.js';

	/**
	 * A styled audio or video player with its own controls: play and pause, a seek slider, the elapsed time, mute and a volume slider, a captions
	 * toggle (or a menu with several tracks) and, for video, fullscreen. The sliders are native range inputs, so arrow keys, Page Up and Page
	 * Down and Home and End work and screen readers read "1:05 of 3:20". The server render, and the browser until the component has mounted,
	 * show the media element's own native controls; `native` keeps them for good, so a page without JavaScript still plays.
	 */
	let {
		src,
		kind = 'video',
		label,
		tracks = [],
		poster,
		loop = false,
		muted = false,
		autoplay = false,
		preload = 'metadata',
		native = false,
		ratio = 16 / 9,
		crossorigin,
		labels,
		class: klass,
		...rest
	}: {
		/** One URL, or several formats of the same media (the browser plays the first it supports). */
		src: string | MediaSource[];
		/** `video` shows the picture above the controls; `audio` is the controls bar alone. */
		kind?: 'video' | 'audio';
		/** Accessible name of the player and its media, for example "Product tour". */
		label: string;
		/** Caption or subtitle tracks (WebVTT). They are offered by the captions button. */
		tracks?: MediaTrack[];
		/** The image shown before a video plays. */
		poster?: string;
		loop?: boolean;
		muted?: boolean;
		/** Start playing when ready. Browsers allow this only for a muted player. */
		autoplay?: boolean;
		preload?: 'none' | 'metadata' | 'auto';
		/** Keep the browser's own controls and show none of ours. */
		native?: boolean;
		/** The video frame's aspect ratio (width over height). Unused for `audio`. */
		ratio?: number;
		/** `anonymous` or `use-credentials`, for media (or caption files) on another origin. */
		crossorigin?: 'anonymous' | 'use-credentials';
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<MediaPlayerLabels>;
		class?: string;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children'> = $props();

	const L = useLabels('MediaPlayer', DEFAULTS, () => labels);
	let root = $state<HTMLElement>();
	let media = $state<HTMLMediaElement>();
	let mounted = $state(false);
	let paused = $state(true);
	let current = $state(0);
	let duration = $state(0);
	let volume = $state(1);
	let silent = $state(false);
	let showing = $state(-1);
	let fs = $state(false);
	let canFullscreen = $state(false);
	let failed = $state(false);

	const custom = $derived(mounted && !native);
	const video = $derived(kind === 'video');
	const level = $derived(silent ? 0 : volume);
	const sources = $derived(typeof src === 'string' ? [] : src);
	const pct = (n: number, of: number) => (of > 0 ? `${Math.min(100, (n / of) * 100)}%` : '0%');

	function sync() {
		const m = media!;
		paused = m.paused;
		current = m.currentTime;
		duration = Number.isFinite(m.duration) ? m.duration : 0;
		volume = m.volume;
		silent = m.muted;
		showing = [...m.textTracks].findIndex((t) => t.mode === 'showing');
	}
	$effect(() => {
		const m = media!;
		mounted = true;
		canFullscreen = video && !!document.fullscreenEnabled;
		if (muted) m.muted = true;
		// our captions button decides what shows: tracks start off unless marked `default`
		tracks.forEach((t, i) => (m.textTracks[i].mode = t.default ? 'showing' : 'disabled'));
		sync();
		const on = ['loadedmetadata', 'durationchange', 'timeupdate', 'seeked', 'play', 'pause', 'ended', 'volumechange'] as const;
		for (const t of on) m.addEventListener(t, sync);
		const fsChange = () => (fs = document.fullscreenElement === root);
		document.addEventListener('fullscreenchange', fsChange);
		return () => {
			for (const t of on) m.removeEventListener(t, sync);
			document.removeEventListener('fullscreenchange', fsChange);
		};
	});

	function toggle() {
		if (media!.paused) media!.play().catch(() => (failed = true));
		else media!.pause();
	}
	function seek(e: Event) {
		media!.currentTime = +(e.currentTarget as HTMLInputElement).value;
	}
	function setVolume(e: Event) {
		const v = +(e.currentTarget as HTMLInputElement).value;
		media!.volume = v;
		media!.muted = v === 0;
	}
	function mute() {
		media!.muted = !media!.muted;
	}
	function showTrack(i: number) {
		[...media!.textTracks].forEach((t, n) => (t.mode = n === i ? 'showing' : 'disabled'));
		showing = i;
	}
	function fullscreen() {
		if (document.fullscreenElement) document.exitFullscreen();
		else root!.requestFullscreen().catch(() => {});
	}
</script>

<div bind:this={root} class="mp {klass}" data-kind={kind} data-custom={custom} data-fullscreen={fs} role="group" aria-label={label} {...rest}>
	<SsrStyle {uid} rules={{ '': { 'aspect-ratio': video ? ratio : undefined } }} />
	<!-- the surface toggles play for pointer users; the play button is the keyboard route -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div class="surface" data-sv={uid} {@attach cssvars(() => ({ 'aspect-ratio': video ? ratio : undefined }))} onclick={custom && video ? toggle : undefined}>
		<svelte:element
			this={kind} bind:this={media} class="el" aria-label={label}
			src={typeof src === 'string' ? src : undefined} poster={video ? poster : undefined}
			controls={!custom} {loop} {autoplay} {preload} {crossorigin} playsinline
			onerror={() => (failed = true)}
		>
			{#each sources as s (s.src)}<source src={s.src} type={s.type} />{/each}
			{#each tracks as t (t.src)}<track src={t.src} kind={t.kind ?? 'captions'} srclang={t.srclang} label={t.label} default={t.default} />{/each}
		</svelte:element>
	</div>
	{#if failed}<p class="err" role="alert">{L.failed}</p>{/if}
	{#if custom}
		<div class="bar" role="group" aria-label={L.controls}>
			<Button variant="minimal" intent="neutral" size="sm" icon={paused ? 'play' : 'pause'} aria-label={paused ? L.play : L.pause} onclick={toggle} />
			<span class="time" aria-hidden="true">{formatTime(current)}</span>
			<input
				class="range seek" type="range" aria-label={L.seek} min="0" max={duration} step="1" value={current} disabled={!duration}
				aria-valuetext={L.position(formatTime(current), formatTime(duration))} {@attach cssvars(() => ({ '--_p': pct(current, duration) }))} oninput={seek}
			/>
			<span class="time" aria-hidden="true">{formatTime(duration)}</span>
			<Button variant="minimal" intent="neutral" size="sm" icon={level === 0 ? 'volume-off' : 'volume'} aria-label={silent ? L.unmute : L.mute} onclick={mute} />
			<input
				class="range vol" type="range" aria-label={L.volume} min="0" max="1" step="0.05" value={level}
				aria-valuetext="{Math.round(level * 100)}%" {@attach cssvars(() => ({ '--_p': pct(level, 1) }))} oninput={setVolume}
			/>
			{#if tracks.length === 1}
				<Button variant="minimal" intent="neutral" size="sm" icon="captions" aria-label={L.captions} pressed={showing === 0} onclick={() => showTrack(showing === 0 ? -1 : 0)} />
			{:else if tracks.length > 1}
				<select class="cc" aria-label={L.captions} onchange={(e) => showTrack(e.currentTarget.selectedIndex - 1)}>
					<option selected={showing === -1}>{L.captionsOff}</option>
					{#each tracks as t, i (t.src)}<option selected={showing === i}>{t.label}</option>{/each}
				</select>
			{/if}
			{#if canFullscreen}
				<Button variant="minimal" intent="neutral" size="sm" icon={fs ? 'minimize' : 'expand'} aria-label={fs ? L.exitFullscreen : L.fullscreen} onclick={fullscreen} />
			{/if}
		</div>
	{/if}
</div>

<style>
	.mp { display: flex; flex-direction: column; min-width: 0; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container-low); color: var(--tr-on-surface); overflow: hidden; }
	.surface { position: relative; background: var(--tr-surface-container-high); }
	.mp[data-kind='audio'] .surface { background: none; }
	.mp[data-kind='audio'][data-custom='true'] .el { display: none; }
	.mp[data-kind='audio'] .el { width: 100%; display: block; }
	.mp[data-kind='video'] .el { width: 100%; height: 100%; display: block; object-fit: contain; }
	.mp[data-kind='video'][data-custom='true'] .surface { cursor: pointer; }
	.mp[data-fullscreen='true'] { border-radius: 0; border: 0; height: 100%; }
	/* !important is required: the ratio is set inline (and by the SSR rule), which a plain rule cannot beat */
	.mp[data-fullscreen='true'] .surface { flex: 1; min-height: 0; aspect-ratio: auto !important; }
	.bar { display: flex; align-items: center; gap: var(--tr-space-1); padding: var(--tr-space-1) var(--tr-space-2); background: var(--tr-surface-container); border-top: 1px solid var(--tr-outline-variant); }
	.mp[data-kind='audio'] .bar { border-top: 0; }
	.time { font: 500 var(--tr-text-sm) var(--tr-font-sans); font-variant-numeric: tabular-nums; color: var(--tr-on-surface-variant); min-width: 3.2ch; text-align: center; }
	.range { appearance: none; background: none; height: 24px; margin: 0; cursor: pointer; min-width: 0; --_fill: var(--tr-primary); --_track: var(--tr-outline-variant); }
	.seek { flex: 1; }
	.vol { width: 72px; flex: none; }
	.range:disabled { cursor: default; opacity: 0.5; }
	.range::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; background: linear-gradient(to right, var(--_fill) var(--_p), var(--_track) var(--_p)); }
	.range::-moz-range-track { height: 4px; border-radius: 2px; background: var(--_track); }
	.range::-moz-range-progress { height: 4px; border-radius: 2px; background: var(--_fill); }
	.range::-webkit-slider-thumb { appearance: none; width: 14px; height: 14px; margin-top: -5px; border-radius: 50%; border: 2px solid var(--tr-surface); background: var(--tr-primary); box-shadow: var(--tr-elevation-1); }
	.range::-moz-range-thumb { width: 10px; height: 10px; border-radius: 50%; border: 2px solid var(--tr-surface); background: var(--tr-primary); }
	.range:focus-visible { outline: none; }
	.range:focus-visible::-webkit-slider-thumb { box-shadow: var(--tr-focus-ring); }
	.range:focus-visible::-moz-range-thumb { box-shadow: var(--tr-focus-ring); }
	.cc { font: 500 var(--tr-text-sm) var(--tr-font-sans); color: var(--tr-on-surface); background: var(--tr-surface); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm); height: 28px; padding: 0 var(--tr-space-1); }
	.cc:focus-visible { outline: 2px solid var(--tr-primary); }
	.err { margin: 0; padding: var(--tr-space-2) var(--tr-space-3); color: var(--tr-danger); font: 400 var(--tr-text-sm) var(--tr-font-sans); }
</style>
