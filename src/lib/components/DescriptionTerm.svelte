<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	let { class: klass = '', children, ...rest }: { class?: string; children?: Snippet } & HTMLAttributes<HTMLElement> = $props();
</script>

<dt class={klass} {...rest}>{@render children?.()}</dt>
