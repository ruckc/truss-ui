<script module lang="ts">
	export type QuestionAnswersLabels = {
		/** The heading of an answered form. */
		answered: string;
		/** The heading of a declined form. */
		declined: string;
		/** Shown for a question without an answer. */
		empty: string;
		/** The free-text answer, after the selected options. */
		other: (text: string) => string;
	};
	const DEFAULTS: QuestionAnswersLabels = { answered: 'You answered', declined: 'You declined to answer', empty: 'No answer', other: (text) => `Other: ${text}` };
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { parseQuestion } from './internal/question-text.js';
	import QuestionBody from './internal/QuestionBody.svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import type { Question, QuestionAnswer } from './QuestionForm.svelte';

	let {
		questions,
		answers = [],
		declined = false,
		label,
		declinedLabel,
		emptyLabel,
		labels,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLElement>, 'children' | 'class'> & {
		/** The questions that were asked: the same array given to `QuestionForm`. */
		questions: Question[];
		/** What was answered, one entry per question in order: the array `QuestionForm`'s `onsubmit` returned. Missing entries (or an empty `selected` without `other`) read as unanswered. */
		answers?: QuestionAnswer[];
		/** The whole form was skipped (`onskip`): shows `declinedLabel` instead of `label`, and every question as unanswered. */
		declined?: boolean;
		/** The heading of an answered form (default: "You answered"). */
		label?: string;
		/** The heading of a declined form (default: "You declined to answer"). */
		declinedLabel?: string;
		/** Shown for a question without an answer: an `optional` one that was passed, or any question when `declined` (default: "No answer"). */
		emptyLabel?: string;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<section>`. `class` is added to it. */
		class?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<QuestionAnswersLabels>;
	} = $props();

	const L = useLabels('QuestionAnswers', DEFAULTS, () => labels);

	const parts = (a: QuestionAnswer | undefined) => (declined || !a ? [] : [...a.selected, ...(a.other ? [L.other(a.other)] : [])]);
	const uid = $props.id();
</script>

<!-- a read-only record of an exchange, aligned and tinted like the user's own message so the thread reads question, then answer -->
<section {...rest} class={['qa', klass]} data-declined={declined} aria-labelledby="{uid}-h">
	<p class="who" id="{uid}-h">{declined ? (declinedLabel ?? L.declined) : (label ?? L.answered)}</p>
	<dl class="list">
		{#each questions as item, i (i)}
			{const shown = $derived(parts(answers[i]))}
			{const pq = $derived(parseQuestion(item.question))}
			<div class="item">
				<dt class="q">{#if item.header}<span class="header">{item.header}</span>{/if}{pq.title}<QuestionBody blocks={pq.body} /></dt>
				{#if shown.length}
					{#each shown as s, j (j)}<dd class="a">{s}</dd>{/each}
				{:else}
					<dd class="a empty">{emptyLabel ?? L.empty}</dd>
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
	/* #289: on the dark primary container the extra 0.8 fade (inside .q's 0.85) drops the header below 4.5:1, so dark shows it at full strength
	   (the same two selectors as the dark palette in tokens.css) */
	@media (prefers-color-scheme: dark) {
		:global(:root:not([data-theme='light'])) .header { opacity: 1; }
	}
	:global(:root[data-theme='dark']) .header { opacity: 1; }
	.q { font-size: var(--tr-text-sm); opacity: 0.85; }
	.a { margin: 0; font-weight: 600; }
	.empty { font-weight: 400; font-style: italic; opacity: 0.85; }
</style>
