<script lang="ts">
	import { MenuButton } from '#lib';

	/** #309: a MenuButton at a corner of the viewport with a nested submenu. */
	let { corner = 'top-right' }: { corner?: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left' } = $props();
	const end = $derived(corner.endsWith('right'));
	const items = [{ label: 'Profile' }, { label: 'Theme', items: [{ label: 'System' }, { label: 'Light' }, { label: 'Dark' }] }, { label: 'Sign out' }];
</script>

<div style="position:fixed;{corner.startsWith('top') ? 'top' : 'bottom'}:8px;{end ? 'right' : 'left'}:8px">
	<MenuButton label="Account" align={end ? 'end' : 'start'} data-testid="mb" {items} />
</div>
