<script lang="ts">
	import type { QuestionBlock } from './question-text.js';

	let { blocks, id }: { blocks: QuestionBlock[]; id?: string } = $props();
</script>

{#if blocks.length}
	<div class="qbody" {id}>
		{#each blocks as b, i (i)}
			{#if 'ul' in b}
				<ul>{#each b.ul as li, j (j)}<li>{li}</li>{/each}</ul>
			{:else}
				<p>{b.p}</p>
			{/if}
		{/each}
	</div>
{/if}

<style>
	.qbody { display: flex; flex-direction: column; gap: var(--tr-space-1); min-width: 0; overflow-wrap: anywhere; font-weight: 400; font-size: var(--tr-text-base, 1em); }
	.qbody p, .qbody ul { margin: 0; }
	.qbody ul { padding-inline-start: 1.25em; }
</style>
