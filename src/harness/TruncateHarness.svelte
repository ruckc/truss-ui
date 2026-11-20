<script lang="ts">
	import { Button, MenuButton } from '#lib';

	/** #244: a long label in a narrow flex row next to icon buttons (an agent panel's dock header). */
	let { width = 390, label, tooltip }: { width?: number; label?: string; tooltip?: string | false } = $props();
	const text = $derived(label ?? 'A very long conversation title that cannot possibly fit next to the other buttons in a phone sized dock header');
</script>

<div data-testid="row" style="display:flex;align-items:center;gap:4px;width:{width}px;box-sizing:border-box">
	<MenuButton label={text} {tooltip} data-testid="mb" items={[{ label: 'One' }]} />
	<Button icon="plus" aria-label="New" variant="minimal" />
	<Button icon="more" aria-label="More" variant="minimal" />
</div>
<div data-testid="row2" style="display:flex;width:{width}px">
	<Button icon="plus" rightIcon="chevron-down" {tooltip} data-testid="btn" count={3}>{text}</Button>
</div>
