<script lang="ts">
	import { onMount } from 'svelte';
	import { Toaster, toasts } from '#lib';

	let { intent = 'primary', timeout = 0, count = 1 }: { intent?: 'primary' | 'success' | 'warning' | 'danger'; timeout?: number; count?: number } = $props();

	onMount(() => {
		const ids = Array.from({ length: count }, (_, i) => toasts.push(`Toast message ${i + 1}`, { intent, timeout }));
		return () => ids.forEach((id) => toasts.dismiss(id));
	});
</script>

<Toaster />
