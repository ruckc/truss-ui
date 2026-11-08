<script lang="ts" module>
	/** One question: a prompt with options to pick from. */
	export type Question = {
		/** A short topic shown above the question, e.g. "Auth method". */
		header?: string;
		question: string;
		options: { label: string; description?: string }[];
		/** Several options can be chosen. Otherwise exactly one. */
		multiSelect?: boolean;
		/** The question can be passed without an answer. */
		optional?: boolean;
	};
	/** What was answered to one question. `selected` holds option labels; `other` is the free-text answer. */
	export type QuestionAnswer = { selected: string[]; other?: string };
</script>

<script lang="ts">
	import { tick, untrack } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Button, Checkbox, RadioGroup, Textarea } from '@ruckc/truss-ui';

	let {
		questions,
		allowOther = true,
		onsubmit,
		onskip,
		submitLabel = 'Submit',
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
		/** Text of the final button on the review page. */
		submitLabel?: string;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<div>`. `class` is added to it. */
		class?: string;
	} = $props();

	const uid = $props.id();
	const qs = untrack(() => questions);
	const total = qs.length;
	let page = $state(0); // `total` is the review page
	let editing = $state(false);
	let picked = $state<string[][]>(qs.map(() => []));
	let others = $state<string[]>(qs.map(() => ''));
	let head = $state<HTMLElement>();

	const review = $derived(page === total);
	const q = $derived(qs[page]);
	const isAnswered = (i: number) => picked[i].length > 0 || others[i].trim() !== '';
	const canNext = $derived(isAnswered(page) || !!q.optional);

	async function go(p: number) {
		page = p;
		await tick();
		head?.focus();
	}
	const next = () => {
		if (!canNext) return;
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
	const summary = (a: QuestionAnswer) => [...a.selected, ...(a.other ? [`Other: ${a.other}`] : [])].join(', ') || 'No answer';
	const submit = () => onsubmit?.($state.snapshot(answers));

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			if (!onskip) return;
			e.preventDefault();
			onskip();
			return;
		}
		if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.shiftKey) return;
		const t = e.target as HTMLElement;
		// buttons activate themselves; a multi-line "Other" answer keeps its Enter for the newline
		if (t.closest('button') || (t instanceof HTMLTextAreaElement && t.value.includes('\n'))) return;
		e.preventDefault();
		if (review) submit();
		else next();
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

<!-- the keydown handler lives on the wrapper so Enter and Escape work from any control inside -->
<div {...rest} class={['qf', klass]} role="group" aria-label="Questions" {onkeydown}>
	{#if review}
		<p class="step">Review</p>
		<h3 class="title" tabindex="-1" bind:this={head}>Review your answers</h3>
		<ol class="review">
			{#each qs as item, i (i)}
				<li>
					<div class="ra">
						<span class="rq">{item.question}</span>
						<span class="rv">{summary(answers[i])}</span>
					</div>
					<Button size="sm" variant="minimal" onclick={() => edit(i)} aria-label={`Edit answer: ${item.question}`}>Edit</Button>
				</li>
			{/each}
		</ol>
	{:else}
		{#key page}
			<p class="step">Question {page + 1} of {total}{#if q.optional} · optional{/if}</p>
			{#if q.header}<p class="header">{q.header}</p>{/if}
			<h3 class="title" id="{uid}-q" tabindex="-1" bind:this={head}>{q.question}</h3>
			{#if q.multiSelect}
				<fieldset class="opts" aria-labelledby="{uid}-q" {@attach arrows}>
					{#each q.options as o (o.label)}
						<Checkbox label={o.label} description={o.description} bind:checked={() => picked[page].includes(o.label), (on) => toggle(page, o.label, on)} />
					{/each}
				</fieldset>
			{:else}
				<RadioGroup
					aria-labelledby="{uid}-q"
					options={q.options.map((o) => ({ value: o.label, label: o.label, description: o.description }))}
					bind:value={() => picked[page][0], (v) => setSingle(page, v as string)}
				/>
			{/if}
			{#if allowOther}
				<Textarea label="Other" placeholder="Type your own answer" rows={1} autosize bind:value={() => others[page], (v) => setOther(page, v)} />
			{/if}
		{/key}
	{/if}

	<div class="nav">
		{#if onskip}<Button variant="minimal" onclick={onskip}>Skip</Button>{/if}
		<span class="grow"></span>
		{#if review}
			<Button variant="outlined" onclick={() => go(total - 1)}>Back</Button>
			<Button onclick={submit}>{submitLabel}</Button>
		{:else}
			<Button variant="outlined" disabled={page === 0} onclick={back}>Back</Button>
			<Button disabled={!canNext} onclick={next}>Next</Button>
		{/if}
	</div>
</div>

<style>
	.qf { display: flex; flex-direction: column; gap: var(--tr-space-3); min-width: 0; max-width: 100%; padding: var(--tr-space-4); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-lg); background: var(--tr-surface-container-low); }
	.step { margin: 0; color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); font-variant-numeric: tabular-nums; }
	.header { margin: 0; color: var(--tr-primary-text, var(--tr-primary)); font-size: var(--tr-text-sm); font-weight: 600; }
	.title { margin: 0; font-size: var(--tr-text-lg); line-height: 1.3; overflow-wrap: anywhere; }
	.title:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); border-radius: var(--tr-radius-sm); }
	.opts { display: flex; flex-direction: column; gap: var(--tr-space-1); min-width: 0; margin: 0; padding: 0; border: 0; }
	/* long labels wrap inside the narrowest column instead of widening the form */
	.qf :global(.cb), .qf :global(.opt) { max-width: 100%; }
	.qf :global(.text) { min-width: 0; overflow-wrap: anywhere; }
	.review { display: flex; flex-direction: column; gap: var(--tr-space-2); margin: 0; padding: 0; list-style: none; }
	.review li { display: flex; align-items: center; justify-content: space-between; gap: var(--tr-space-2); padding-bottom: var(--tr-space-2); border-bottom: 1px solid var(--tr-outline-variant); }
	.ra { display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; }
	.rq { font-weight: 600; }
	.rv { color: var(--tr-on-surface-variant); }
	.nav { display: flex; flex-wrap: wrap; align-items: center; gap: var(--tr-space-2); margin-top: var(--tr-space-1); }
	.grow { flex: 1; }
</style>
