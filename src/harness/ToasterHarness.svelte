<script lang="ts">
	import { onMount, type ComponentProps } from 'svelte';
	import { Toaster, BottomNav, Dialog, toasts } from '#lib';

	let { intent = 'primary', timeout = 0, count = 1, nav = false, dialog = false, labels }: { labels?: ComponentProps<typeof Toaster>['labels']; nav?: boolean; dialog?: boolean; intent?: 'primary' | 'success' | 'warning' | 'danger'; timeout?: number; count?: number } = $props();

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

<Toaster data-testid="toaster" {labels} />

{#if nav}<BottomNav showBelow={640} items={[{ label: 'Home', href: '#home', icon: 'home' }, { label: 'Docs', href: '#docs', icon: 'book' }]} />{/if}
{#if dialog}<Dialog open title="Edit"><p>Body</p></Dialog>{/if}
