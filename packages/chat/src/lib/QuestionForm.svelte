<script lang="ts" module>
	/** One question: a prompt with options to pick from. */
	export type Question = {
		/** A short topic shown above the question, e.g. "Auth method". */
		header?: string;
		/** The question. Line breaks are kept: the first line is the heading (it names the question), later lines are body text below it, and lines starting with `- ` or `* ` form a list. Plain text; no Markdown is parsed. */
		question: string;
		options: { label: string; description?: string; /** Marks the suggested choice: " (Recommended)" is appended to its label (the answer still holds the plain label). */ recommended?: boolean }[];
		/** Several options can be chosen. Otherwise exactly one. */
		multiSelect?: boolean;
		/** The question can be passed without an answer. */
		optional?: boolean;
	};
	/** What was answered to one question. `selected` holds option labels; `other` is the free-text answer. */
	export type QuestionAnswer = { selected: string[]; other?: string };

	export type QuestionFormLabels = {
		/** Accessible name of the form and of the tab list. */
		questions: string;
		/** Text of the final button (the review page's, or the tabs mode's). */
		submit: string;
		/** Text of the button that skips the whole form. */
		skip: string;
		/** Text of the button back to the previous page. */
		back: string;
		/** Text of the button on to the next page. */
		next: string;
		/** Name of a tab or page for a question without a `header`; `n` counts from 1. */
		question: (n: number) => string;
		/** Progress line above a question: its number and how many there are. */
		step: (n: number, total: number) => string;
		/** Added to the progress line for an optional question. */
		optional: string;
		/** Screen-reader text after the name of a tab whose question is answered. */
		answered: string;
		/** Label of the free-text field. */
		other: string;
		/** Placeholder of the free-text field. */
		otherPlaceholder: string;
		/** A free-text answer, in the review. */
		otherAnswer: (text: string) => string;
		/** Review text for a question without an answer. */
		noAnswer: string;
		/** An option the author recommends. */
		recommended: (label: string) => string;
		/** Small heading of the review page. */
		review: string;
		/** Title of the review page. */
		reviewTitle: string;
		/** Button that goes back to a question from the review. */
		edit: string;
		/** Accessible name of that button; `question` is the question's text. */
		editAnswer: (question: string) => string;
	};
	const DEFAULTS: QuestionFormLabels = {
		questions: 'Questions',
		submit: 'Submit',
		skip: 'Skip',
		back: 'Back',
		next: 'Next',
		question: (n) => `Question ${n}`,
		step: (n, total) => `Question ${n} of ${total}`,
		optional: 'optional',
		answered: '(answered)',
		other: 'Other',
		otherPlaceholder: 'Type your own answer',
		otherAnswer: (text) => `Other: ${text}`,
		noAnswer: 'No answer',
		recommended: (label) => `${label} (Recommended)`,
		review: 'Review',
		reviewTitle: 'Review your answers',
		edit: 'Edit',
		editAnswer: (question) => `Edit answer: ${question}`
	};
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { parseQuestion } from './internal/question-text.js';
	import QuestionBody from './internal/QuestionBody.svelte';
	import { tick, untrack, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Button, Checkbox, Icon, Kbd, RadioGroup, Textarea } from '@ruckc/truss-ui';

	let {
		questions,
		allowOther = true,
		onsubmit,
		onskip,
		submitLabel,
		mode = 'wizard',
		review = 'auto',
		header,
		numberKeys = false,
		submitOnModEnter = false,
		labels,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'onkeydown' | 'onsubmit'> & {
		/** The questions, shown one per page. Read once when the form mounts: to ask a different set, mount a new form (for example in a `{#key}`). */
		questions: Question[];
		/** Offer a free-text "Other" answer. For a single-choice question it replaces the chosen option; for `multiSelect` it is added to the chosen ones. */
		allowOther?: boolean;
		/** Called from the review page with one answer per question, in order: `{ selected: string[]; other?: string }`. `other` is left out when empty. */
		onsubmit?: (answers: QuestionAnswer[]) => void;
		/** Called when the user skips the whole form (the Skip button or Escape). Without it there is no Skip button and Escape does nothing. */
		onskip?: () => void;
		/** Text of the final button on the review page (default: "Submit"). */
		submitLabel?: string;
		/**
		 * `wizard` (default): one question per page, then a review page.
		 * `tabs`: the questions are tabs (ARIA tabs pattern: Left/Right/Home/End move between them, an answered one shows a tick) and a Submit button is always there, enabled once every required question is answered; there is no review page.
		 * Alt+Left/Right switches tabs from anywhere in the form. Read once, like `questions`.
		 */
		mode?: 'wizard' | 'tabs';
		/**
		 * `wizard` mode: whether a review page comes before the final submit. `auto` (default): only when there is more than one question (or none).
		 * With one question and no review page, choosing an option of a single-choice question submits at once (picking with the arrow keys does not: confirm with Enter), and a multiple-choice question or an Other answer ends in the Submit button.
		 * `always` keeps the review page; `never` makes the last question's button Submit. Read once. Ignored in `tabs` mode.
		 */
		review?: 'auto' | 'always' | 'never';
		/** A header row above the form inside the attention frame, e.g. an icon and "Claude needs your answer". Without it only the frame shows. */
		header?: Snippet;
		/** `tabs` mode: the keys 1-9 pick the Nth option of the current question (toggle it for multiple choice). Ignored while typing in a text field. */
		numberKeys?: boolean;
		/** `tabs` mode: Ctrl/Cmd+Enter submits from anywhere, once every required question is answered. */
		submitOnModEnter?: boolean;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<div>`. `class` is added to it. */
		class?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<QuestionFormLabels>;
	} = $props();

	const L = useLabels('QuestionForm', DEFAULTS, () => labels);
	const submitText = $derived(submitLabel ?? L.submit);

	const uid = $props.id();
	const qs = untrack(() => questions);
	const tabs = untrack(() => mode) === 'tabs';
	const reviewMode = untrack(() => review);
	/** The review page exists: always for `always` and for an empty form, never for `never`, otherwise only for several questions. */
	const withReview = !tabs && (qs.length === 0 || reviewMode === 'always' || (reviewMode === 'auto' && qs.length > 1));
	/** One question and no review page: a single-choice pick submits at once. */
	const instant = !tabs && !withReview && qs.length === 1;
	let arrowed = false; // a radio picked with the arrow keys is only moved to: it is confirmed with Enter
	const total = qs.length;
	/** "Question N of M" is shown unless it would only say "1 of 1" without a review page. */
	const numbered = total > 1 || withReview;
	let page = $state(0); // `total` is the review page
	let editing = $state(false);
	let picked = $state<string[][]>(qs.map(() => []));
	let others = $state<string[]>(qs.map(() => ''));
	let head = $state<HTMLElement>();

	const lastPage = $derived(page === total - 1);
	const reviewing = $derived(withReview && page === total);
	const q = $derived(qs[page]);
	const parsed = $derived(parseQuestion(q.question));
	const isAnswered = (i: number) => picked[i].length > 0 || others[i].trim() !== '';
	const canNext = $derived(isAnswered(page) || !!q.optional);

	async function go(p: number) {
		page = p;
		await tick();
		head?.focus();
	}
	const next = () => {
		if (!canNext) return;
		if (!withReview && lastPage) return submit();
		if (editing) {
			editing = false;
			go(total);
		} else go(page + 1);
	};
	const back = () => {
		editing = false;
		go(page - 1);
	};
	const edit = (i: number) => {
		editing = true;
		go(i);
	};

	const order = (i: number, labels: string[]) => qs[i].options.map((o) => o.label).filter((l) => labels.includes(l));
	const setSingle = (i: number, v: string) => {
		picked[i] = [v];
		others[i] = '';
		if (instant && !arrowed) submit();
	};
	const toggle = (i: number, label: string, on: boolean) => {
		picked[i] = order(i, on ? [...picked[i], label] : picked[i].filter((l) => l !== label));
	};
	const setOther = (i: number, v: string) => {
		others[i] = v;
		if (!qs[i].multiSelect && v.trim()) picked[i] = [];
	};

	const answers = $derived(
		qs.map((_, i): QuestionAnswer => {
			const other = others[i].trim();
			return other ? { selected: picked[i], other } : { selected: picked[i] };
		})
	);
	const summary = (a: QuestionAnswer) => [...a.selected, ...(a.other ? [L.otherAnswer(a.other)] : [])].join(', ') || L.noAnswer;
	const submit = () => onsubmit?.($state.snapshot(answers));
	const canSubmit = $derived(qs.every((item, i) => item.optional || isAnswered(i)));
	const optionLabel = (o: Question['options'][number]) => (o.recommended ? L.recommended(o.label) : o.label);
	const tabLabel = (i: number) => qs[i].header ?? L.question(i + 1);
	const selectTab = (i: number, focus = false) => {
		page = (i + total) % total;
		if (focus) document.getElementById(`${uid}-tab-${page}`)?.focus();
	};

	function onTabKey(e: KeyboardEvent) {
		if (e.altKey || e.ctrlKey || e.metaKey) return;
		const to = { ArrowRight: page + 1, ArrowLeft: page - 1, Home: 0, End: total - 1 }[e.key];
		if (to === undefined) return;
		e.preventDefault();
		selectTab(to, true);
	}

	function onkeydown(e: KeyboardEvent) {
		arrowed = e.key.startsWith('Arrow');
		if (e.key === 'Escape') {
			if (!onskip) return;
			e.preventDefault();
			onskip();
			return;
		}
		if (tabs) return onTabsKey(e);
		if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.shiftKey) return;
		const t = e.target as HTMLElement;
		// buttons activate themselves; a multi-line "Other" answer keeps its Enter for the newline
		if (t.closest('button') || (t instanceof HTMLTextAreaElement && t.value.includes('\n'))) return;
		e.preventDefault();
		if (reviewing) submit();
		else next();
	}

	function onTabsKey(e: KeyboardEvent) {
		if (e.isComposing || e.keyCode === 229) return;
		if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
			e.preventDefault();
			selectTab(page + (e.key === 'ArrowRight' ? 1 : -1), true); // the focused option is replaced with the panel, so focus goes to the tab
		} else if (e.key === 'Enter' && submitOnModEnter && (e.ctrlKey || e.metaKey)) {
			e.preventDefault();
			if (canSubmit) submit();
		} else if (numberKeys && /^[1-9]$/.test(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey) {
			const t = e.target as HTMLElement;
			const o = q.options[Number(e.key) - 1];
			if (!o || t instanceof HTMLTextAreaElement) return;
			e.preventDefault();
			if (q.multiSelect) toggle(page, o.label, !picked[page].includes(o.label));
			else setSingle(page, o.label);
		}
	}

	/** Checkboxes have no arrow-key behaviour of their own: Up/Down (and Left/Right) move between the options. */
	function arrows(node: HTMLElement) {
		const onArrow = (e: KeyboardEvent) => {
			const move = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
			const t = e.target as HTMLElement;
			if (!move || !t.matches('input[type="checkbox"]')) return;
			const boxes = [...node.querySelectorAll<HTMLElement>('input[type="checkbox"]')];
			e.preventDefault();
			boxes[(boxes.indexOf(t) + move + boxes.length) % boxes.length].focus();
		};
		node.addEventListener('keydown', onArrow);
		return () => node.removeEventListener('keydown', onArrow);
	}
</script>

{#snippet question()}
	{#if q.header}<p class="header">{q.header}</p>{/if}
	<h3 class="title" id="{uid}-q" tabindex="-1" bind:this={head}>{parsed.title}</h3>
	<QuestionBody blocks={parsed.body} id="{uid}-qd" />
	{#if q.multiSelect}
		<fieldset class="opts" aria-labelledby="{uid}-q" aria-describedby={parsed.body.length ? `${uid}-qd` : undefined} {@attach arrows}>
			{#each q.options as o (o.label)}
				<Checkbox label={optionLabel(o)} description={o.description} bind:checked={() => picked[page].includes(o.label), (on) => toggle(page, o.label, on)} />
			{/each}
		</fieldset>
	{:else}
		<RadioGroup
			aria-labelledby="{uid}-q"
			aria-describedby={parsed.body.length ? `${uid}-qd` : undefined}
			options={q.options.map((o) => ({ value: o.label, label: optionLabel(o), description: o.description }))}
			bind:value={() => picked[page][0], (v) => setSingle(page, v as string)}
		/>
	{/if}
	{#if allowOther}
		<Textarea label={L.other} placeholder={L.otherPlaceholder} rows={1} autosize bind:value={() => others[page], (v) => setOther(page, v)} />
	{/if}
{/snippet}

<!-- the keydown handler lives on the wrapper so Enter and Escape work from any control inside -->
<div {...rest} data-tr-question-form class={['qf', klass]} role="group" aria-label={L.questions} {onkeydown} onkeyup={() => (arrowed = false)}>
	{#if header}<div class="attn">{@render header()}</div>{/if}
	{#if tabs}
		<div class="tabs" role="tablist" aria-label={L.questions} aria-orientation="horizontal">
			{#each qs as _, i (i)}
				<button type="button" role="tab" class="tab" id="{uid}-tab-{i}" aria-selected={page === i} aria-controls="{uid}-panel" tabindex={page === i ? 0 : -1} onclick={() => selectTab(i)} onkeydown={onTabKey}>
					{tabLabel(i)}{#if isAnswered(i)}<span class="tick"><Icon name="tick" /></span><span class="tr-visually-hidden"> {L.answered}</span>{/if}
				</button>
			{/each}
		</div>
	{/if}
	{#if reviewing}
		<p class="step">{L.review}</p>
		<h3 class="title" tabindex="-1" bind:this={head}>{L.reviewTitle}</h3>
		<ol class="review">
			{#each qs as item, i (i)}
				{const pq = $derived(parseQuestion(item.question))}
				<li>
					<div class="ra">
						<span class="rq">{pq.title}</span>
						<QuestionBody blocks={pq.body} />
						<span class="rv">{summary(answers[i])}</span>
					</div>
					<Button size="sm" variant="minimal" onclick={() => edit(i)} aria-label={L.editAnswer(pq.title)}>{L.edit}</Button>
				</li>
			{/each}
		</ol>
	{:else}
		{#key page}
			{#if tabs}
				<div class="panel" role="tabpanel" id="{uid}-panel" aria-labelledby="{uid}-tab-{page}">{@render question()}</div>
			{:else}
				{#if numbered || q.optional}<p class="step">{#if numbered}{L.step(page + 1, total)}{/if}{#if q.optional}{numbered ? ' · ' : ''}{L.optional}{/if}</p>{/if}
				{@render question()}
			{/if}
		{/key}
	{/if}

	<div class="nav">
		{#if onskip}<Button variant="minimal" onclick={onskip}>{L.skip}</Button>{/if}
		<span class="grow"></span>
		{#if tabs}
			{#if submitOnModEnter}<span class="hint"><Kbd keys="mod+enter" /></span>{/if}
			<Button disabled={!canSubmit} onclick={submit}>{submitText}</Button>
		{:else if reviewing}
			<Button variant="outlined" onclick={() => go(total - 1)}>{L.back}</Button>
			<Button onclick={submit}>{submitText}</Button>
		{:else}
			<Button variant="outlined" disabled={page === 0} onclick={back}>{L.back}</Button>
			<Button disabled={!canNext} onclick={next}>{!withReview && lastPage ? submitText : L.next}</Button>
		{/if}
	</div>
</div>

<style>
	/* an open question asks for attention: an accent frame, and an optional header row */
	.qf { display: flex; flex-direction: column; gap: var(--tr-space-3); min-width: 0; max-width: 100%; box-sizing: border-box; padding: var(--tr-space-4); border: 2px solid var(--tr-primary); border-radius: var(--tr-radius-lg); background: var(--tr-surface-container-low); }
	.attn { display: flex; align-items: center; gap: var(--tr-space-2); min-width: 0; margin: calc(-1 * var(--tr-space-4)) calc(-1 * var(--tr-space-4)) 0; padding: var(--tr-space-2) var(--tr-space-4); border-radius: calc(var(--tr-radius-lg) - 2px) calc(var(--tr-radius-lg) - 2px) 0 0; background: var(--tr-primary-container); color: var(--tr-on-primary-container); font-weight: 600; overflow-wrap: anywhere; }
	.step { margin: 0; color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); font-variant-numeric: tabular-nums; }
	.header { margin: 0; color: var(--tr-primary-text, var(--tr-primary)); font-size: var(--tr-text-sm); font-weight: 600; }
	.title { margin: 0; font-size: var(--tr-text-lg); line-height: 1.3; overflow-wrap: anywhere; }
	.title:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); border-radius: var(--tr-radius-sm); }
	.opts { display: flex; flex-direction: column; gap: var(--tr-space-1); min-width: 0; margin: 0; padding: 0; border: 0; }
	/* long labels wrap inside the narrowest column instead of widening the form */
	.qf :global(.cb), .qf :global(.opt) { max-width: 100%; }
	.qf :global(.text) { min-width: 0; overflow-wrap: anywhere; }
	.tabs { display: flex; flex-wrap: wrap; gap: var(--tr-space-1); border-bottom: 1px solid var(--tr-outline-variant); }
	.tab { display: inline-flex; align-items: center; gap: var(--tr-space-1); min-height: var(--tr-control-h-sm); padding: 0 var(--tr-space-3); border: 0; border-bottom: 2px solid transparent; background: none; color: var(--tr-on-surface-variant); font: inherit; cursor: pointer; }
	.tab[aria-selected='true'] { color: var(--tr-on-surface); border-bottom-color: var(--tr-primary); font-weight: 600; }
	.tab:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.tick { display: inline-flex; color: var(--tr-success); }
	.panel { display: flex; flex-direction: column; gap: var(--tr-space-3); min-width: 0; }
	.hint { color: var(--tr-on-surface-variant); }
	.review { display: flex; flex-direction: column; gap: var(--tr-space-2); margin: 0; padding: 0; list-style: none; }
	.review li { display: flex; align-items: center; justify-content: space-between; gap: var(--tr-space-2); padding-bottom: var(--tr-space-2); border-bottom: 1px solid var(--tr-outline-variant); }
	.ra { display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; }
	.rq { font-weight: 600; }
	.rv { color: var(--tr-on-surface-variant); }
	.nav { display: flex; flex-wrap: wrap; align-items: center; gap: var(--tr-space-2); margin-top: var(--tr-space-1); }
	.grow { flex: 1; }
</style>
