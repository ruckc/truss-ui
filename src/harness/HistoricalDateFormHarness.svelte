<script lang="ts">
	// #424: HistoricalDateInput in a form with a Save button below it (the first click on Save from a focused field with text it cannot
	// read must reach the button), and under setHistoricalDateDefaults (shared defaults, a nested provider, props that override them).
	import { Button, HistoricalDateInput, setHistoricalDateDefaults } from '#lib';
	import { fn } from './kit';
	import Inner from './HistoricalDateDefaultsInner.svelte';

	let { novalidate = false, hint = false, defaults = false }: { novalidate?: boolean; hint?: boolean; defaults?: boolean } = $props();
	const click = fn('click');
	const submit = fn('submit');
	const invalid = fn('invalid');
	// a reactive default: the button widens the approximation of every field that takes the default
	let years = $state(10);
	// svelte-ignore state_referenced_locally
	if (defaults)
		setHistoricalDateDefaults(() => ({
			locale: 'en-GB',
			numericOrder: 'mdy',
			approximate: { years },
			minYear: 1,
			clampMinYear: true,
			emptyValue: '',
			labels: { placeholder: 'A date, as written', text: { approximate: (d) => `circa ${d}` } }
		}));
	let a = $state<string | undefined>('1850~'), b = $state<string | undefined>(), d = $state<string | undefined>();
	const show = (v: string | undefined) => (v === undefined ? '(none)' : JSON.stringify(v));
</script>

{#if defaults}
	<button type="button" data-testid="wider" onclick={() => (years = 20)}>wider</button>
	<HistoricalDateInput label="Defaults" bind:value={a} data-testid="a" onchange={fn('change-a')} />
	<output data-testid="value-a">{show(a)}</output>
	<!-- every default overridden by a prop; labels merge key by key, text too -->
	<HistoricalDateInput
		label="Own" bind:value={b} data-testid="b" locale="en-US" numericOrder="dmy" approximate={{ years: 0 }} minYear={1900} clampMinYear={false}
		labels={{ text: { uncertain: (d) => `${d} (?)` } }} onchange={fn('change-b')}
	/>
	<output data-testid="value-b">{show(b)}</output>
	<!-- an explicit undefined wins over the default too: no minYear, "no date" as undefined, the built-in approximation -->
	<HistoricalDateInput label="Undefined" bind:value={d} data-testid="d" minYear={undefined} emptyValue={undefined} approximate={undefined} onchange={fn('change-d')} />
	<output data-testid="value-d">{show(d)}</output>
	<Inner />
{:else}
	<form class="narrow" {novalidate} onsubmit={(e) => { e.preventDefault(); submit(new FormData(e.currentTarget).get('born')); }} oninvalidcapture={() => invalid()}>
		<HistoricalDateInput label="Born" name="born" locale="en-US" hint={hint ? 'As the record gives it' : undefined} data-testid="hdate" />
		<Button type="submit" data-testid="save" onclick={() => click()}>Save</Button>
		<p data-testid="after">Content after the button</p>
	</form>
{/if}

<style>
	/* narrow, so a long error wraps over more lines than the hint */
	.narrow { max-width: 320px; }
</style>
