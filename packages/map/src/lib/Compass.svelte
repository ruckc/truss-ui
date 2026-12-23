<script module lang="ts">
	export type CompassLabels = {
		/** Accessible name of the compass button: the bearing in whole degrees, and what a press does. */
		compass: (bearing: number) => string;
		/** Tooltip of the compass button. */
		resetToNorth: string;
		/** Accessible name and tooltip of the heading-up toggle. */
		followHeading: string;
	};
	const DEFAULTS: CompassLabels = {
		compass: (bearing) => `Compass: bearing ${bearing} degrees. Reset to north`,
		resetToNorth: 'Reset to north',
		followHeading: 'Follow device heading'
	};
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { cssvars } from './cssvars.js';
	import type OLMap from 'ol/Map.js';
	import { moveMs, watchView, type ControlPosition, type HeadingStatus } from './util.js';

	let {
		map,
		headingUp = $bindable(false),
		headingControl = false,
		duration = 250,
		position = 'top-right',
		onstatus,
		labels
	}: {
		/** The OpenLayers map this control drives (owned by your app). */
		map?: OLMap | null;
		/**
		 * Rotate the map so the direction the device faces is up. Reads the device orientation sensor on this device only;
		 * nothing is sent anywhere. Where the platform asks (iOS), a permission prompt appears: turn this on from a click.
		 * If permission is refused or there is no sensor API, it turns itself off and `onstatus` reports why.
		 */
		headingUp?: boolean;
		/** Show a toggle button for heading-up (a click is the user gesture iOS needs for the permission prompt). */
		headingControl?: boolean;
		duration?: number;
		position?: ControlPosition;
		onstatus?: (status: HeadingStatus) => void;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<CompassLabels>;
	} = $props();

	const L = useLabels('Compass', DEFAULTS, () => labels);

	let rotation = $state(0);
	let status = $state<HeadingStatus>('off');
	const bearing = $derived((((Math.round((-rotation * 180) / Math.PI) % 360) + 360) % 360));

	const setStatus = (s: HeadingStatus) => { status = s; onstatus?.(s); };

	$effect(() => {
		if (!map) return;
		const m = map;
		return watchView(m, () => (rotation = m.getView().getRotation()));
	});

	$effect(() => {
		if (!headingUp || !map) return;
		const m = map;
		let dead = false;
		let on = false;
		let stop = () => {};
		const fail = (s: HeadingStatus) => { if (dead) return; setStatus(s); headingUp = false; };
		(async () => {
			await null;
			const DOE = (window as any).DeviceOrientationEvent;
			if (!DOE) return fail('unavailable');
			if (typeof DOE.requestPermission === 'function') {
				let res = 'denied';
				try { res = await DOE.requestPermission(); } catch { /* not from a user gesture, or refused */ }
				if (res !== 'granted') return fail('denied');
			}
			if (dead) return;
			// iOS reports a compass heading directly; elsewhere the absolute alpha runs counter-clockwise from north
			const onOrient = (e: any) => {
				const h = typeof e.webkitCompassHeading === 'number' ? e.webkitCompassHeading : e.absolute && e.alpha != null ? (360 - e.alpha) % 360 : null;
				if (h !== null) m.getView().setRotation((-h * Math.PI) / 180);
			};
			window.addEventListener('deviceorientationabsolute', onOrient);
			window.addEventListener('deviceorientation', onOrient);
			stop = () => {
				window.removeEventListener('deviceorientationabsolute', onOrient);
				window.removeEventListener('deviceorientation', onOrient);
			};
			on = true;
			setStatus('active');
		})();
		return () => { dead = true; stop(); if (on) setStatus('off'); };
	});

	const reset = () => {
		const v = map!.getView();
		// the nearest multiple of a full turn, so it never spins the long way round
		v.animate({ rotation: Math.round(v.getRotation() / (2 * Math.PI)) * 2 * Math.PI, duration: moveMs(duration) });
		headingUp = false;
	};
</script>

<div class="cp" data-pos={position} data-heading={status} data-bearing={bearing}>
	<button type="button" class="b" aria-label={L.compass(bearing)} title={L.resetToNorth} disabled={!map} onclick={reset}>
		<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {@attach cssvars(() => ({ 'transform': `rotate(${rotation}rad)` }))}>
			<polygon points="12,2 16,12 8,12" fill="var(--tr-danger)" />
			<polygon points="12,22 16,12 8,12" fill="var(--tr-on-surface-variant)" />
			<circle cx="12" cy="12" r="1.6" fill="var(--tr-surface)" />
		</svg>
	</button>
	{#if headingControl}
		<button type="button" class="b sm" aria-label={L.followHeading} aria-pressed={headingUp} title={L.followHeading} disabled={!map} onclick={() => (headingUp = !headingUp)}>
			<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 3 19 20 12 16 5 20Z" fill="currentColor" /></svg>
		</button>
	{/if}
</div>

<style>
	.cp { z-index: 3; display: flex; flex-direction: column; gap: 2px; padding: 2px; width: max-content; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-2); }
	.cp[data-pos='top-left'] { position: absolute; top: calc(8px + var(--trm-inset-top, 0px)); left: 8px; }
	.cp[data-pos='top-right'] { position: absolute; top: calc(8px + var(--trm-inset-top, 0px)); right: 8px; }
	.cp[data-pos='bottom-left'] { position: absolute; bottom: 8px; left: 8px; }
	.cp[data-pos='bottom-right'] { position: absolute; bottom: 8px; right: 8px; }
	.b { display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 0; border-radius: var(--tr-radius-sm); background: none; color: var(--tr-on-surface-variant); cursor: pointer; }
	.b.sm { height: 24px; }
	.b:hover:not(:disabled) { background: var(--tr-surface-container-high); }
	.b:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; }
	.b:disabled { opacity: 0.5; cursor: default; }
	.b[aria-pressed='true'] { background: var(--tr-primary-container); color: var(--tr-on-primary-container); }
	svg { transition: transform var(--tr-dur-move-fast) linear; }
</style>
