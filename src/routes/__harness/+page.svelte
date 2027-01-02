<script lang="ts">
	import { mount, unmount, flushSync, onMount, tick } from 'svelte';
	import { builders } from '../../harness/components';
	import { hs } from '../../harness/state.svelte';
	import { bind as bindProp } from '../../harness/kit';
	import { audit } from '../../harness/audit';
	import { toasts, hotkeys, commands, dialogs, fuzzyScore } from '#lib';
	import * as date from '#lib/date.js';
	import * as time from '#lib/time.js';
	import * as duration from '#lib/duration.js';
	import * as rrule from '#lib/rrule.js';
	import * as dock from '#lib/dock.js';
	// the /dock model's unit cases (#456), run here too so the browser coverage counts them
	import * as dockCases from '../../harness/dock-cases';
	import * as edtf from '#lib/edtf.js';
	// the edtf cases that hold functions (an app's own wording, #423): page.evaluate cannot pass those in
	import * as edtfCases from '../../harness/edtf-cases';
	import * as color from '#lib/color.js';
	import * as relativeTimeMod from '#lib/relativetime.js';
	import * as diffWordsMod from '#lib/diffwords.js';
	import * as tableExport from '#lib/table-export.js';
	import * as keys from '#lib/keys.js';
	import { isTyping } from '#lib/hotkeys.svelte.js';
	import * as datatypes from '#lib/datatypes.js';
	import * as status from '#lib/status.js';
	import * as routing from '../../../packages/graph/src/lib/routing';
	import * as gridLayout from '#lib/grid-layout.js';
	import * as dashboard from '#lib/dashboard.js';
	import * as popover from '#lib/popover.js';
	import * as env from '#lib/env.js';
	import * as menuFit from '#lib/menu-fit.js';
	import * as prefs from '#lib/prefs.js';
	import * as clipboard from '#lib/clipboard.js';
	import * as urlStateMod from '#lib/url-state.svelte.js';
	import * as iconRegistry from '#lib/icons/registry.svelte.js';
	import * as deviceMod from '#lib/device.svelte.js';
	import * as breakpointsMod from '#lib/breakpoints.js';
	import * as drag from '#lib/drag.js';
	import * as testing from '#lib/testing.js';
	import * as form from '#lib/form.js';
	import * as virtualMod from '#lib/virtual.js';
	import * as masonryMod from '#lib/masonry.js';
	import * as schema from '#lib/schema.js';
	import * as pagination from '#lib/pagination.js';
	import * as password from '#lib/password.js';
	import * as kanban from '#lib/kanban.js';
	import * as calendarEvents from '#lib/calendar-events.js';
	import * as rating from '#lib/rating.js';
	import * as pin from '#lib/pin.js';
	import * as toc from '#lib/toc.js';
	import * as wizard from '#lib/wizard.js';
	import * as labelsMod from '#lib/labels.js';
	import * as pwaMod from '#lib/pwa.svelte.js';
	import * as logMod from '#lib/log.js';
	import * as media from '#lib/media.js';
	import * as maskMod from '#lib/mask.js';
	import * as formatted from '#lib/formatted.js';
	import * as gantt from '#lib/gantt.js';
	import * as tourGeometry from '#lib/tour-geometry.js';
	import * as graphLayout from '../../../packages/graph/src/lib/layout';
	import * as graphCard from '../../../packages/graph/src/lib/card';
	import * as chartHistogram from '../../../packages/charts/src/lib/histogram';
	import * as chartUtil from '../../../packages/charts/src/lib/util';
	import * as axisTicks from '../../../packages/charts/src/lib/axis-ticks';
	import * as mapUtil from '../../../packages/map/src/lib/util';
	import * as mapEdit from '../../../packages/map/src/lib/select-edit';
	import * as codeLang from '../../../packages/code/src/lib/lang';
	import * as codeTheme from '../../../packages/code/src/lib/theme';
	import * as codeEditorUtil from '../../../packages/code/src/lib/editor-util';
	import * as codeHighlight from '../../../packages/code/src/lib/highlight';
	import * as codeMonaco from '../../../packages/code/src/lib/monaco';
	import * as scrollFocusCore from '../../lib/scrollfocus';
	import * as scrollFocusCode from '../../../packages/code/src/lib/scrollfocus';
	import * as scrollFocusMarkdown from '../../../packages/markdown/src/lib/scrollfocus';
	import * as scrollFocusCharts from '../../../packages/charts/src/lib/scrollfocus';
	import * as scrollFocusChat from '../../../packages/chat/src/lib/scrollfocus';
	import * as codeMonacoCsp from '../../../packages/code/src/lib/monaco-csp';
	import * as codeEditorDefaults from '../../../packages/code/src/lib/editor-defaults.svelte';
	import * as codeMonacoDefault from '../../../packages/code/src/lib/monaco-default';
	import * as codeFallback from '../../../packages/code/src/lib/fallback';
	import * as codeSyntax from '../../../packages/code/src/lib/syntax';
	import * as codePatchText from '../../../packages/code/src/lib/patch-text';
	import * as codeDiff from '../../../packages/code/src/lib/diff';
	import * as codeMerge from '../../../packages/code/src/lib/merge';
	import * as codePatch from '../../../packages/code/src/lib/patch';
	import * as codeFiles from '../../../packages/code/src/lib/files';
	import * as codeMoves from '../../../packages/code/src/lib/moves';
	import * as codeRows from '../../../packages/code/src/lib/rows';
	import * as codeVirtual from '../../../packages/code/src/lib/virtual';
	import * as markdown from '../../../packages/markdown/src/lib/parse';
	import * as highlight from '../../../packages/markdown/src/lib/highlight';
	import * as mathml from '../../../packages/markdown/src/lib/mathml';
	import * as tex from '../../../packages/markdown/src/lib/tex';
	import * as chat from '../../../packages/chat/src/lib/chat';
	import * as pdfQuote from '../../../packages/pdf/src/lib/quote-match';
	import * as pdfPaging from '../../../packages/pdf/src/lib/paging';
	import * as pdfPages from '../../../packages/pdf/src/lib/pages';
	import * as pdfJs from '../../../packages/pdf/src/lib/pdfjs';
	import * as pdfAssets from '../../../packages/pdf/src/lib/assets';
	import * as pdfBidi from '../../../packages/pdf/src/lib/bidi';
	import * as pdfFixtures from '../../harness/pdf-fixtures';
	import * as networkOps from '../../../packages/network/src/lib/ops';
	import * as networkGeometry from '../../../packages/network/src/lib/geometry';
	import * as networkSpatial from '../../../packages/network/src/lib/spatial';
	import * as networkIcons from '../../../packages/network/src/lib/icons';
	import * as networkNav from '../../../packages/network/src/lib/nav';
	import * as networkTheme from '../../../packages/network/src/lib/theme';
	import * as networkRender from '../../../packages/network/src/lib/render';
	import * as networkExport from '../../../packages/network/src/lib/export';
	import * as networkExportSvg from '../../../packages/network/src/lib/export-svg';
	import * as networkScene from '../../../packages/network/src/lib/scene';
	import * as networkEditor from '../../../packages/network/src/lib/editor';
	import * as networkLayout from '../../../packages/network/src/lib/layout';
	import * as networkLayoutClient from '../../../packages/network/src/lib/layout-client';
	import * as networkTime from '../../../packages/network/src/lib/time';
	import * as networkFixtures from '../../harness/network-fixtures';
	import * as themes from '#lib/themes.js';
	import * as resolveColor from '#lib/resolve-color.js';
	// #288: every shipped theme stylesheet (each is scoped to its own data-truss-theme value, so loading them all changes nothing until one is selected)
	import.meta.glob('../../lib/themes/*.css', { eager: true });

	let stage: HTMLDivElement;
	let inst: Record<string, any> | null = null;
	let ready = $state(false);
	/** The theme a run was started with (TRUSS_THEME, set by the fixture): `reset()` puts it back after every test. */
	let baseTheme: string | null = null;
	/**
	 * #377: what `#stage` and <html> carry before any test runs. A test that sets `dir="rtl"` (or `lang`, a class, a data-*
	 * attribute) on either and does not clean up would otherwise hand it to whichever test the worker runs next.
	 */
	let stageAttrs = new Set<string>();
	let stageClass = '';
	let htmlBase: Record<'dir' | 'lang', string | null> = { dir: null, lang: null };

	function clear() {
		if (inst) { try { unmount(inst); } catch { /* already gone */ } inst = null; }
		stage?.replaceChildren();
		// the toast store is page-global: drop toasts left by an earlier test (e.g. a DataTable copy confirmation)
		for (const t of [...toasts.items]) toasts.dismiss(t.id);
		hs.reset();
	}

	onMount(() => {
		stageAttrs = new Set(stage.getAttributeNames());
		stageClass = stage.className;
		htmlBase = { dir: document.documentElement.getAttribute('dir'), lang: document.documentElement.getAttribute('lang') };
		(window as any).__h = {
			names: () => Object.keys(builders),
			async mount(
				name: string,
				combo: Record<string, unknown> = {},
				opts: { width?: number; props?: Record<string, unknown>; bind?: string[]; fns?: Record<string, string>; omit?: string[] } = {}
			) {
				const b = builders[name];
				if (!b) throw new Error(`No harness builder for ${name}`);
				clear();
				stage.style.width = `${opts.width ?? 900}px`;
				const props = b.props(combo);
				// optional overrides: plain props, extra props bound to harness state (tests change them with `set`), and callbacks
				// written as `(ev) => (...args) => ev('name', ...args)` so their calls show up in `state().events`
				for (const [k, v] of Object.entries(opts.props ?? {})) { if (v === undefined) delete props[k]; else props[k] = v; } // `undefined` omits the prop, so a component's own default (even for a `$bindable` one) applies
				for (const k of opts.bind ?? []) bindProp(props, k, props[k]);
				for (const [k, src] of Object.entries(opts.fns ?? {})) props[k] = new Function(`return (${src})`)()((n: string, ...a: unknown[]) => hs.event(n, a));
				// props the builder sets that the test wants left out entirely, so the component's own default (e.g. a `$bindable` fallback) applies
				for (const k of opts.omit ?? []) delete props[k];
				inst = mount(b.component, { target: stage, props });
				flushSync();
				await tick();
				await new Promise((r) => setTimeout(r, b.settle ?? 0));
				return true;
			},
			clear,
			/** write a bound prop (see `bind` in the mount options) so the mounted component re-renders with it */
			set: (key: string, value: unknown) => { hs.vals[key] = value; },
			/** call an exported function of the mounted component (e.g. Graph's `zoomTo`) */
			call: (method: string, ...args: unknown[]) => inst?.[method]?.(...args),
			/** clear + restore the stage's default styling */
			reset() {
				clear();
				// a test that made the stage a scroll area leaves its scroll offset behind, and the browser keeps it through the
				// style reset: the next test that scrolls the stage would start scrolled (a tile it measures sat off to the side)
				// (instant: a `scroll-behavior: smooth` a test set would otherwise leave a smooth scroll running into the next test)
				stage.scrollTo({ left: 0, top: 0, behavior: 'instant' });
				stage.style.cssText = 'padding: 24px; min-height: 200px;';
				// #377: back to the stage's own attributes (no dir, lang, data-* or class a test added), and the page's own dir and lang
				for (const a of stage.getAttributeNames()) if (!stageAttrs.has(a)) stage.removeAttribute(a);
				if (stageClass) stage.className = stageClass;
				const html = document.documentElement;
				for (const [a, v] of Object.entries(htmlBase)) { if (v == null) html.removeAttribute(a); else if (html.getAttribute(a) !== v) html.setAttribute(a, v); }
				document.documentElement.removeAttribute('data-theme');
				themes.setTrussTheme(baseTheme);
				// tests stub navigator.clipboard / share as own properties, which shadow the real ones until the page reloads
				for (const p of ['clipboard', 'share']) if (Object.prototype.hasOwnProperty.call(navigator, p)) delete (navigator as any)[p];
				// drag-and-drop's page-wide live region outlives its test; dnd.ts recreates it on the next announcement
				document.querySelectorAll('[data-tr-dnd-live]').forEach((n) => n.remove());
				// a test that followed an in-page link leaves its #hash behind; drop it
				// (a real hash navigation the router sees: replaceState would leave the router thinking it is still on that
				// hash, so the next link to the same #hash would be a no-op)
				if (location.hash) location.hash = '';
			},
			state: () => hs.snapshot(),
			audit: () => audit(stage),
			theme: (t: 'light' | 'dark' | 'system') => { if (t === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; },
			/** #288: select a Truss theme on <html> (`null` = classic) */
			trussTheme: (name: string | null) => themes.setTrussTheme(name),
			/** #288: the theme every test starts in and `reset()` restores (TRUSS_THEME) */
			defaultTrussTheme: (name: string | null) => { baseTheme = name; themes.setTrussTheme(name); },
			/** the shared stores, for tests that drive them directly */
			api: { isTyping, hotkeys, commands, dialogs, toasts, fuzzyScore },
			lib: { menuFit, relativeTimeMod, diffWordsMod, deviceMod, breakpointsMod, datatypes, status, date, time, duration, rrule, dock, dockCases, edtf, edtfCases, color, tableExport, keys, routing, graphLayout, graphCard, chartHistogram, gridLayout, popover, env, prefs, clipboard, urlStateMod, iconRegistry, drag, testing, form, schema, pagination, password, tourGeometry, chartUtil, axisTicks, mapUtil, mapEdit, codeLang, codeTheme, codeEditorUtil, codeHighlight, codeMonaco, scrollFocusCore, scrollFocusCode, scrollFocusMarkdown, scrollFocusCharts, scrollFocusChat, codeMonacoCsp, codeMonacoDefault, codeEditorDefaults, codeFallback, codeSyntax, codePatchText, codeDiff, codeMerge, codePatch, codeFiles, codeMoves, codeRows, codeVirtual, markdown, highlight, mathml, tex, chat, pdfQuote, pdfPaging, pdfPages, pdfJs, pdfAssets, pdfBidi, pdfFixtures, networkOps, networkGeometry, networkSpatial, networkIcons, networkNav, networkTheme, networkRender, networkExport, networkExportSvg, networkScene, networkEditor, networkLayout, networkLayoutClient, networkTime, networkFixtures, themes, resolveColor, dashboard, kanban, calendarEvents, rating, pin, toc, wizard, labelsMod, media, virtualMod, masonryMod, maskMod, formatted, gantt, pwaMod, logMod }
		};
		// #302: truss-ol's OpenLayers style entry imports `ol`, so it stays out of the server render: loaded here, tests wait for it
		import('../../../packages/map/src/lib/ol-style').then((m) => { if ((window as any).__h) (window as any).__h.lib.mapOlStyle = m; });
		ready = true;
		return () => { clear(); delete (window as any).__h; };
	});
</script>

<svelte:head><title>harness</title></svelte:head>
<div id="stage" bind:this={stage} data-ready={ready} style="padding: 24px; min-height: 200px;"></div>
