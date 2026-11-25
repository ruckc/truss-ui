<script lang="ts">
	import { Tour, type TourStep } from '#lib';
	import type { ComponentProps } from 'svelte';
	import { fn } from './kit';

	let {
		mode = $bindable('steps'),
		open = $bindable(true),
		step = $bindable(0),
		missing = false,
		content = false,
		far = false,
		plain = false,
		intro = false,
		placement = undefined,
		bare = false,
		connector = undefined,
		markers = true,
		group = false,
		radius = undefined,
		stepper = undefined,
		stepTitles = false,
		overview = false,
		tourLabel = false,
		late = undefined,
		labels = undefined
	}: {
		labels?: ComponentProps<typeof Tour>['labels'];
		mode?: 'steps' | 'overview';
		open?: boolean;
		step?: number;
		missing?: boolean;
		content?: boolean;
		far?: boolean;
		/** adds steps without a target: a welcome first and a closing tip last */
		plain?: boolean;
		/** overview: a header, children above the list and a custom footer */
		intro?: boolean;
		placement?: 'centre' | 'bottom';
		/** overview: a custom footer with nothing focusable in it */
		bare?: boolean;
		connector?: 'straight' | 'curve' | 'none';
		markers?: boolean;
		/** adds a leading step whose target is a group: a selector and an element */
		group?: boolean;
		radius?: number;
		stepper?: 'dots' | 'segments';
		stepTitles?: boolean;
		/** always offer "Back to overview" in steps mode */
		overview?: boolean;
		/** the overview offers "Take the tour" */
		tourLabel?: boolean;
		/** adds a last step whose target `onstep` creates: right away (`sync`) or after a delay (`async`) */
		late?: 'sync' | 'async';
	} = $props();

	let tour = $state<{ remeasure: () => void }>();
	let pageEl = $state<HTMLElement>();
	/** re-read the positions of the targets (the Tour's `remeasure()`) */
	export function remeasure() { tour?.remeasure(); }
	const onstep = (i: number) => {
		fn('onstep')(i, !!document.getElementById('t-late'));
		if (late && i === steps.length - 1) {
			const make = () => {
				const b = document.createElement('button');
				b.id = 't-late'; b.textContent = 'Late'; b.style.cssText = 'position:absolute;left:300px;top:100px';
				pageEl?.append(b);
			};
			if (late === 'sync') make(); else return new Promise<void>((r) => setTimeout(() => { make(); r(); }, 150));
		}
	};

	let el = $state<HTMLElement>();
	const steps = $derived<TourStep[]>([
		...(group ? [{ target: ['#t-a', ...(el ? [el] : [])], title: 'Toolbar', text: 'These controls belong together.', placement: 'bottom' as const }] : []),
		...(plain ? [{ title: 'Welcome', text: 'A short tour.' }] : []),
		{ target: '#t-a', title: 'First', text: 'This is the first control.', placement: 'right' },
		...(missing ? [{ target: '#t-missing', title: 'Gone', text: 'Never shown.' }, { target: '[', title: 'Bad selector' }] : []),
		{ target: '#t-b', title: 'Second', text: 'Second control.', content: content ? richSnippet : undefined, placement: 'left' },
		...(el ? [{ target: el, title: 'Third', content: content ? richSnippet : undefined, placement: 'left' as const }] : []),
		{ target: '#t-c', title: 'Fourth', text: 'Last control.' },
		...(late ? [{ target: '#t-late', title: 'Late', text: 'Appears when you get here.' }] : []),
		...(plain ? [{ title: 'Tip', content: richSnippet }] : [])
	]);
</script>

{#snippet richSnippet()}<em data-testid="rich">Extra content</em> <input data-testid="rich-input" aria-label="Note" />{/snippet}

<div data-testid="page" bind:this={pageEl} style="position:relative;width:560px;height:{far ? 1900 : 400}px">
	<button type="button" id="t-start" data-testid="start" onclick={() => (open = true)} style="position:absolute;left:240px;top:0">Start</button>
	<button type="button" id="t-a" style="position:absolute;left:20px;top:60px">Alpha</button>
	<button type="button" id="t-b" style="position:absolute;right:20px;top:160px">Bravo</button>
	<button type="button" id="t-els" bind:this={el} style="position:absolute;left:40%;top:240px">Charlie</button>
	<span id="t-note">Note</span>
	<button type="button" id="t-c" aria-describedby="t-note" style="position:absolute;left:200px;top:{far ? 1700 : 330}px">Delta</button>
</div>

{#snippet head()}<img alt="" data-testid="logo" width="24" height="24" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" /> <strong data-testid="intro-title">Welcome to Maps</strong> <span>Plan your next route.</span>{/snippet}
{#snippet lead()}<p data-testid="intro-lead">Pick up where you left off.</p>{/snippet}
{#snippet foot(a: { finish: () => void; skip: () => void; tour: () => void })}
	<small data-testid="disclaimer">Not for navigation.</small>
	{#if tourLabel}<button type="button" data-testid="f-tour" onclick={a.tour}>Tour</button>{/if}
	<button type="button" data-testid="f-skip" onclick={a.skip}>Not now</button>
	<button type="button" data-testid="f-go" onclick={a.finish}>Let's go</button>
{/snippet}
{#snippet bareFoot()}<small data-testid="disclaimer">Not for navigation.</small>{/snippet}

{#if intro}
	<Tour bind:this={tour} {steps} {labels} bind:open bind:step bind:mode {placement} {connector} {markers} {radius} {stepper} {stepTitles} {overview} tourLabel={tourLabel ? 'Take the tour' : undefined} {onstep} header={head} footer={foot} onfinish={fn('finish')} onskip={fn('skip')}>{@render lead()}</Tour>
{:else}
	<Tour bind:this={tour} {steps} {labels} bind:open bind:step bind:mode {placement} {connector} {markers} {radius} {stepper} {stepTitles} {overview} tourLabel={tourLabel ? 'Take the tour' : undefined} {onstep} header={bare ? head : undefined} footer={bare ? bareFoot : undefined} onfinish={fn('finish')} onskip={fn('skip')} />
{/if}
