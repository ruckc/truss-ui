<script lang="ts">
	import { untrack } from 'svelte';
	import FormDialog from '../FormDialog.svelte';
	import { dialogs, type DialogRequest } from '../../dialogs.svelte.js';

	/** One on-screen dialog for a queued `dialogs.form` call. Used by DialogHost. */
	let { req }: { req: DialogRequest } = $props();
	// The host remounts this component per request (keyed), so reading `req` once is intended. It must be once: `req` is
	// DialogHost's derived, which goes inert when the host is destroyed, and a `load` or `onsubmit` that settles after
	// that (the dialog was unmounted while pending) would read it through the dialog's props and log `derived_inert`.
	const { id, form } = untrack(() => req);

	let open = $state(true);
</script>

<FormDialog bind:open {...form!} onclose={(values) => dialogs.settle(id, values)} />
