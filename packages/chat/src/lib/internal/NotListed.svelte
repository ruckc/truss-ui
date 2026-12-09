<script lang="ts">
	import type { Snippet } from 'svelte';
	import { setCommentList } from './comment-context.js';

	/** Renders its children outside a CommentThread's list context (the composer slot), so a card there is not a list item. */
	let { children }: { children: Snippet } = $props();
	setCommentList(false);
</script>

{@render children()}
