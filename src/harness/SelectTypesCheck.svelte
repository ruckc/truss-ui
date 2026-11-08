<script lang="ts">
	// Compile-time only (see select-types.ts): `npm run check` fails if Select's inferred onchange type regresses.
	import { Select } from '#lib';

	let plain = $state<string | null | undefined>('a');
	let withNone = $state<string | null | undefined>('a');
	let nums = $state<number | undefined>(1);
	const takeString = (_: string) => {};
	const takeNumber = (_: number) => {};
	const takeStringOrNull = (_: string | null) => {};
</script>

<!-- no null option: onchange receives a plain string -->
<Select ariaLabel="A" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} bind:value={plain} onchange={(v) => takeString(v)} data-testid="plain" />
<Select ariaLabel="N" options={[{ value: 1, label: 'One' }]} bind:value={nums} onchange={(v) => takeNumber(v)} />
<!-- a null option: the parameter includes null -->
<Select ariaLabel="B" options={[{ value: null, label: 'None' }, { value: 'a', label: 'A' }]} bind:value={withNone} onchange={(v) => takeStringOrNull(v)} />
