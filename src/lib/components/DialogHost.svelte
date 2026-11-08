<script lang="ts">
	import { dialogs } from '../dialogs.svelte.js';
	import DialogRequest from './internal/DialogRequest.svelte';
	import FormRequest from './internal/FormRequest.svelte';

	/** Renders the dialogs requested with `dialogs.alert()`, `confirm()`, `prompt()` and `form()`, one at a time. Mount it once. */
	const req = $derived(dialogs.current);
</script>

{#if req}{#key req.id}{#if req.kind === 'form'}<FormRequest {req} />{:else}<DialogRequest {req} />{/if}{/key}{/if}
