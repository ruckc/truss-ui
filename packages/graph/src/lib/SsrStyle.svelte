<script lang="ts">
	import { untrack } from 'svelte';
	import GeneratedStyle from './GeneratedStyle.svelte';

	/**
	 * @internal The first-paint declarations of an element and its descendants as one nonced `<style>` rule per key, `[data-sv=uid]<key>{…}`
	 * (key `''` is the element itself), so a server-rendered graph lays out before JavaScript runs and without a `style=` attribute (blocked by a CSP
	 * without 'unsafe-inline'). The element carries `data-sv={uid}`; the CSSOM values set after mount override these rules.
	 * A copy of the core's `SsrStyle` for the declaration-string case (the packages do not depend on the core).
	 */
	let { uid, rules }: { uid: string; rules: Record<string, string> } = $props();
	const css = untrack(() => Object.entries(rules).map(([sel, decl]) => `[data-sv="${uid}"]${sel}{${decl}}`).join(''));
</script>

<GeneratedStyle {css} />
