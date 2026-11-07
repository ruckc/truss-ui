<script lang="ts">
	import { onMount } from 'svelte';
	import { Toaster, toasts } from '#lib';

	let { intent = 'primary', timeout = 0, count = 1 }: { intent?: 'primary' | 'success' | 'warning' | 'danger'; timeout?: number; count?: number } = $props();

	onMount(() => {
		// Exposed for tests: they push actions/undoables and read back what ran (`log`).
		const log: string[] = [];
		(window as any).__toast = { toasts, log };
		const ids = Array.from({ length: count }, (_, i) => toasts.push(`Toast message ${i + 1}`, { intent, timeout }));
		return () => {
			ids.forEach((id) => toasts.dismiss(id));
			delete (window as any).__toast;
		};
	});
</script>

<Toaster data-testid="toaster" />
