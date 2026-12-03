<script lang="ts">
	import { untrack } from 'svelte';
	import GeneratedStyle from './GeneratedStyle.svelte';

	/**
	 * @internal The first-paint declarations of an element and its descendants as one nonced `<style>` rule per key, `[data-sv=uid]<key>{…}`
	 * (key `''` is the element itself), so a server-rendered graph lays out before JavaScript runs and without a `style=` attribute (blocked by a CSP
	 * without 'unsafe-inline'). The element carries `data-sv={uid}`; the CSSOM values set after mount override these rules.
	 * A copy of the core's `SsrStyle` for the declaration-string case (the packages do not depend on the core).
	 * Rendered on the server only, like the core's (#341): a client mount renders an empty GeneratedStyle (no element) and hydration drops the
	 * server's `<style>`, since the CSSOM values replace it. The rule string is still built on both sides (cheap, and the callers' `rules` stay evaluated).
	 */
	let { uid, rules }: { uid: string; rules: Record<string, string> } = $props();
	const server = typeof window === 'undefined';
	const rule = untrack(() => Object.entries(rules).map(([sel, decl]) => `[data-sv="${uid}"]${sel}{${decl}}`).join(''));
	const css = server ? rule : '';
</script>

<GeneratedStyle {css} />
