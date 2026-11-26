<script lang="ts">
	import { Shell, Page } from '#lib';

	let { fill = false, compact = false, tall = true, link = false }: { fill?: boolean; compact?: boolean; tall?: boolean; link?: boolean } = $props();
</script>

<!-- a Page filling Shell's main: the header stays put, a tall body scrolls inside the Page and main itself never scrolls -->
<div style="position: fixed; inset: 0; z-index: 10; background: var(--tr-surface);">
	<Shell>
		{#snippet header()}<div data-testid="shell-hd" style="padding:8px">App</div>{/snippet}
		<Page title="Datasets" subtitle="acme / main" icon="database" {fill} {compact} data-testid="page-title">
			{#snippet actions()}<button type="button">New</button>{/snippet}
			{#if fill}
				<div data-testid="fill" style="flex:1;min-height:0;background:var(--tr-primary-container)">editor</div>
			{:else}
				{#if link}<a href="#x" data-testid="lnk">A link</a>{/if}
				<div data-testid="b1" style="height:{tall ? 900 : 40}px;background:var(--tr-surface-container)">one</div>
				<div data-testid="b2" style="height:40px;background:var(--tr-surface-container)">two</div>
			{/if}
		</Page>
	</Shell>
</div>
