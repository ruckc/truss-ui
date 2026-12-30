<script lang="ts">
	import { Navbar, Button } from '#lib';

	/**
	 * #440: a notification bell with a count in a 48px app bar pinned to the top of the viewport. The bar opts in to touch targets, so
	 * on a coarse pointer the bell grows to 44px (48px at `lg`). `kind`: `icon` an icon-only bell, `fab`, `link` an icon-only link
	 * button, `label` a bell with a visible label, `collapse` a labelled bell whose label is collapsed (icon-only to the eye),
	 * `expanded` a labelled bell with `collapseLabelBelow` under the viewport width (the label shows: outside the media query).
	 */
	let {
		kind = 'icon',
		size = 'md',
		count = 3,
		dir = 'ltr',
		density
	}: { kind?: 'icon' | 'fab' | 'link' | 'label' | 'collapse' | 'expanded'; size?: 'sm' | 'md' | 'lg'; count?: number; dir?: 'ltr' | 'rtl'; density?: 'compact' | 'comfortable' } = $props();
</script>

<div class="bar" data-testid="bar" data-touch-targets="" {dir} data-density={density}>
	<Navbar>
		{#snippet brand()}<span>Acme</span>{/snippet}
		{#snippet end()}
			{#if kind === 'label'}
				<Button variant="minimal" intent="neutral" {size} icon="bell" {count} data-testid="bell">Alerts</Button>
			{:else if kind === 'collapse'}
				<Button variant="minimal" intent="neutral" {size} icon="bell" {count} collapseLabelBelow={5000} data-testid="bell">Alerts</Button>
			{:else if kind === 'expanded'}
				<Button variant="minimal" intent="neutral" {size} icon="bell" {count} collapseLabelBelow={200} data-testid="bell">Alerts</Button>
			{:else if kind === 'link'}
				<Button variant="minimal" intent="neutral" {size} icon="bell" {count} href="#alerts" aria-label="Notifications" data-testid="bell" />
			{:else}
				<Button variant={kind === 'fab' ? 'fab' : 'minimal'} intent="neutral" {size} icon="bell" {count} aria-label="Notifications" data-testid="bell" />
			{/if}
		{/snippet}
	</Navbar>
</div>

<style>
	.bar { position: fixed; top: 0; left: 0; right: 0; z-index: 30; }
</style>
