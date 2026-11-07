<script lang="ts">
	import { dialogs } from '../dialogs.svelte.js';
	import DialogRequest from './internal/DialogRequest.svelte';

	const req = $derived(dialogs.current);
</script>

{#if req}{#key req.id}<DialogRequest {req} />{/key}{/if}
