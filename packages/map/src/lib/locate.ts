import type { MapLocateError, MapLocateOptions, MapLocation } from './types.js';

/** @internal The Geolocation API behind the Map's locate control (#303). */

/** A `GeolocationPositionError` code as the Map reports it. */
export function locateErrorCode(code: number): MapLocateError['code'] {
	return code === 1 ? 'denied' : code === 3 ? 'timeout' : 'unavailable';
}

export function toLocation(p: GeolocationPosition): MapLocation {
	const c = p.coords;
	return { lonLat: [c.longitude, c.latitude], accuracy: c.accuracy, heading: c.heading ?? null, speed: c.speed ?? null, timestamp: p.timestamp };
}

/** Resolved `controls.locate` options; `undefined` when the control is off. */
export function locateOptions(v: boolean | MapLocateOptions | undefined): Required<MapLocateOptions> | undefined {
	if (!v) return undefined;
	const o = v === true ? {} : v;
	return { follow: o.follow ?? false, zoom: o.zoom ?? 15, enableHighAccuracy: o.enableHighAccuracy ?? true, timeout: o.timeout ?? 15000, maximumAge: o.maximumAge ?? 30000 };
}

/** Watch the position: `onfix` on each update, `onerror` once (the watch stops). Returns the stop function. */
export function watchLocation(o: Required<MapLocateOptions>, onfix: (l: MapLocation) => void, onerror: (code: MapLocateError['code']) => void): () => void {
	// `Object(undefined)` is `{}`: no navigator (SSR) and no Geolocation API are the same case
	const geo: Geolocation | undefined = Object(globalThis.navigator).geolocation;
	let id: number | undefined;
	const stop = () => { if (id !== undefined) geo!.clearWatch(id); id = undefined; };
	if (!geo) onerror('unsupported');
	else id = geo.watchPosition((p) => onfix(toLocation(p)), (e) => { stop(); onerror(locateErrorCode(e.code)); }, { enableHighAccuracy: o.enableHighAccuracy, timeout: o.timeout, maximumAge: o.maximumAge });
	return stop;
}
