<script lang="ts">
	import FormDialog from '../FormDialog.svelte';
	import { dialogs, type DialogRequest } from '../../dialogs.svelte.js';

	/** One on-screen dialog for a queued `dialogs.form` call. Used by DialogHost. */
	let { req }: { req: DialogRequest } = $props();
	// the host remounts this component per request (keyed), so reading `req` once is intended

	let open = $state(true);
</script>

<FormDialog bind:open {...req.form!} onclose={(values) => dialogs.settle(req.id, values)} />
