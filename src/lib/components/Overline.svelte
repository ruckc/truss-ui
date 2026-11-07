<script lang="ts">
	import Eyebrow from './Eyebrow.svelte';
	import type { ComponentProps } from 'svelte';

	let props: ComponentProps<typeof Eyebrow> = $props();
</script>

<Eyebrow tone="muted" {...props} />
