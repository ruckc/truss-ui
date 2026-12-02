<script lang="ts">
	import { untrack } from 'svelte';
	import GeneratedStyle from './GeneratedStyle.svelte';

	type Value = string | number | null | undefined;

	/**
	 * @internal The first-paint values of an element's (and its descendants') CSS properties as one nonced `<style>` rule per key, `[data-sv=uid]<key>{…}`
	 * (key `''` is the element itself, `' col:nth-child(2)'` a descendant), so a server-rendered page lays out right before JavaScript runs and without
	 * a `style=` attribute (blocked by a CSP without 'unsafe-inline'). The element carries `data-sv={uid}` and sets the live values through `cssvars`
	 * (CSSOM), which override these rules. Only the values at first render are used. Without a nonce under a strict CSP the rule is simply ignored.
	 *
	 * Rendered on the server only (#341): in the browser the CSSOM values are already there, so the rule would only cost a stylesheet per instance
	 * (Blink matches every element against every sheet: thousands of Tags made each style recalculation quadratic). A client mount renders an empty
	 * GeneratedStyle (no element), and hydration drops the server's `<style>` (an `{#if}` that differs from the server render is replaced, not a
	 * mismatch warning) in the same synchronous pass that applies the CSSOM values, so nothing paints in between. The rule string is still built on
	 * both sides (cheap, and the callers' `rules` closures stay evaluated, as before #341); only the stylesheet is skipped.
	 */
	let { uid, rules }: { uid: string; rules: Record<string, Record<string, Value> | string> } = $props();
	const server = typeof window === 'undefined';
	const rule = untrack(() =>
		Object.entries(rules)
			.map(([sel, vars]) => {
				const decl = typeof vars === 'string' ? vars : Object.entries(vars).filter(([, v]) => v != null).map(([k, v]) => `${k}:${v}`).join(';');
				return decl ? `[data-sv="${uid}"]${sel}{${decl}}` : '';
			})
			.join('')
	);
	const css = server ? rule : '';
</script>

<GeneratedStyle {css} />
