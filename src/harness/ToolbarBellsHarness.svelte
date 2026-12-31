<script lang="ts">
	import { Toolbar, Button } from '#lib';

	/**
	 * #448: two adjacent icon-only buttons in a Toolbar (6px gap), the first with a count, so a test can check that the badge (its ring
	 * included) never reaches the neighbour's icon. `density` is set on the wrapper (`compact` makes a sm button 20px).
	 */
	let {
		size = 'md',
		count = 3,
		countMax,
		countDisplay,
		dir = 'ltr',
		density
	}: { size?: 'sm' | 'md' | 'lg'; count?: number; countMax?: number; countDisplay?: 'number' | 'dot'; dir?: 'ltr' | 'rtl'; density?: 'compact' | 'comfortable' } = $props();
</script>

<div class="wrap" {dir} data-density={density}>
	<Toolbar label="Tools">
		<Button variant="minimal" intent="neutral" {size} icon="bell" {count} {countMax} {countDisplay} aria-label="Notifications" data-testid="bell" />
		<Button variant="minimal" intent="neutral" {size} icon="cog" aria-label="Settings" data-testid="next" />
	</Toolbar>
</div>

<style>
	.wrap { padding: 16px; }
</style>
