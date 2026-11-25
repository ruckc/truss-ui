<script lang="ts">
	import { DesktopOnly, Toaster, device } from '#lib';
	import { createRawSnippet, type ComponentProps } from 'svelte';

	/** gate: `auto` uses the device store's default (`device.compactEditing`); `on` / `off` force `when`. */
	let { gate = 'auto', what, title, description, summary = false, flags = false, attrs = false, labels }: { labels?: ComponentProps<typeof DesktopOnly>['labels']; attrs?: boolean; gate?: 'auto' | 'on' | 'off'; what?: string; title?: string; description?: string; summary?: boolean; flags?: boolean } = $props();

	// children count how often they mount, so a test can prove the gate never mounts them
	const body = createRawSnippet(() => ({
		render: () => '<div data-testid="editor">Editor</div>',
		setup: () => { (window as any).__mounts = ((window as any).__mounts ?? 0) + 1; }
	}));
	const sum = createRawSnippet(() => ({ render: () => '<pre data-testid="summary">select 1;</pre>' }));
</script>

{#if flags}
	<ul data-testid="flags">
		{#each ['phone', 'narrow', 'coarse', 'fine', 'hover', 'touch', 'reducedMotion', 'compactEditing'] as k (k)}
			<li data-flag={k}>{(device as any)[k]}</li>
		{/each}
	</ul>
{/if}
<DesktopOnly {labels} {what} {title} {description} when={gate === 'auto' ? undefined : gate === 'on'} summary={summary ? sum : undefined} {...(attrs ? { 'data-testid': 'gate', copyAttrs: { 'data-testid': 'copy' }, shareAttrs: { 'data-testid': 'share' } } : {})}>{@render body()}</DesktopOnly>
<Toaster />
