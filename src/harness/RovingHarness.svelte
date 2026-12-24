<script lang="ts">
	import { roving } from '#lib/roving.js';

	let {
		orientation = 'horizontal', wrap, selector = false, rtl = false, bare = false
	}: { orientation?: 'horizontal' | 'vertical'; wrap?: boolean; selector?: boolean; rtl?: boolean; bare?: boolean } = $props();
</script>

{#if bare}
	<!-- the action without options: every focusable element is an item, horizontal, wrapping -->
	<div data-testid="rv-bare" {@attach roving()}>
		<button type="button">One</button>
		<button type="button">Two</button>
		<button type="button">Three</button>
	</div>
{:else}
<div data-testid="rv" dir={rtl ? 'rtl' : undefined} {@attach roving(() => ({ orientation, wrap, selector: selector ? '[data-r]' : undefined }))}>
	<button type="button" data-r>One</button>
	<button type="button" disabled>Two</button>
	<button type="button" aria-disabled="true" data-r>Three</button>
	<button type="button" data-roving-skip>Skip</button>
	<button type="button" hidden>Hidden</button>
	<div role="radiogroup" aria-label="Choice">
		<button type="button" role="radio" aria-checked="false" tabindex="-1">R1</button>
		<button type="button" role="radio" aria-checked="true">R2</button>
		<button type="button" role="radio" aria-checked="false" tabindex="-1">R3</button>
	</div>
	<input type="text" aria-label="Text" value="hello" data-r />
	<input type="number" aria-label="Number" value="5" data-r />
	<div contenteditable="true" role="textbox" aria-label="Rich" data-r>edit</div>
	<button type="button" data-r>Last</button>
</div>
{/if}
