<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import type { Question, QuestionAnswer } from './QuestionForm.svelte';

	let {
		questions,
		answers = [],
		declined = false,
		label = 'You answered',
		declinedLabel = 'You declined to answer',
		emptyLabel = 'No answer',
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLElement>, 'children' | 'class'> & {
		/** The questions that were asked: the same array given to `QuestionForm`. */
		questions: Question[];
		/** What was answered, one entry per question in order: the array `QuestionForm`'s `onsubmit` returned. Missing entries (or an empty `selected` without `other`) read as unanswered. */
		answers?: QuestionAnswer[];
		/** The whole form was skipped (`onskip`): shows `declinedLabel` instead of `label`, and every question as unanswered. */
		declined?: boolean;
		/** The heading of an answered form. Replace it for another language. */
		label?: string;
		/** The heading of a declined form. */
		declinedLabel?: string;
		/** Shown for a question without an answer (an `optional` one that was passed, or any question when `declined`). */
		emptyLabel?: string;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<section>`. `class` is added to it. */
		class?: string;
	} = $props();

	const parts = (a: QuestionAnswer | undefined) => (declined || !a ? [] : [...a.selected, ...(a.other ? [`Other: ${a.other}`] : [])]);
	const uid = $props.id();
</script>

<!-- a read-only record of an exchange, aligned and tinted like the user's own message so the thread reads question, then answer -->
<section {...rest} class={['qa', klass]} data-declined={declined} aria-labelledby="{uid}-h">
	<p class="who" id="{uid}-h">{declined ? declinedLabel : label}</p>
	<dl class="list">
		{#each questions as item, i (i)}
			{@const shown = parts(answers[i])}
			<div class="item">
				<dt class="q">{#if item.header}<span class="header">{item.header}</span>{/if}{item.question}</dt>
				{#if shown.length}
					{#each shown as s, j (j)}<dd class="a">{s}</dd>{/each}
				{:else}
					<dd class="a empty">{emptyLabel}</dd>
				{/if}
			</div>
		{/each}
	</dl>
</section>

<style>
	.qa { align-self: flex-end; display: flex; flex-direction: column; gap: var(--tr-space-2); box-sizing: border-box; min-width: 0; max-width: min(85%, 60ch); padding: var(--tr-space-2) var(--tr-space-3); border-radius: var(--tr-radius-lg) var(--tr-radius-lg) var(--tr-radius-sm) var(--tr-radius-lg); background: var(--tr-primary-container); color: var(--tr-on-primary-container); overflow-wrap: anywhere; }
	.who { margin: 0; font-size: var(--tr-text-sm); font-weight: 600; }
	.list { display: flex; flex-direction: column; gap: var(--tr-space-2); margin: 0; }
	.item { display: flex; flex-direction: column; min-width: 0; }
	.header { display: block; font-size: var(--tr-text-sm); font-weight: 600; opacity: 0.8; }
	.q { font-size: var(--tr-text-sm); opacity: 0.85; }
	.a { margin: 0; font-weight: 600; }
	.empty { font-weight: 400; font-style: italic; opacity: 0.85; }
</style>
