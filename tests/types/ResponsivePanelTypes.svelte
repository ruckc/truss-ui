<script lang="ts">
	// Type-level check only (never mounted): ResponsivePanel's resizable props (#437). `npm run check` fails when a shape stops being accepted,
	// or when a `@ts-expect-error` below stops being an error.
	import { ResponsivePanel } from '#lib';

	let px = $state(320);
	let css = $state('22rem');
	let unset = $state<number | undefined>();
</script>

<ResponsivePanel width="360px"><p>unchanged string usage</p></ResponsivePanel>
<ResponsivePanel resizable bind:width={px} minWidth={200} maxWidth="40rem" persist="layers-width"><p>number</p></ResponsivePanel>
<ResponsivePanel resizable side="right" bind:width={css} minWidth="12rem" maxWidth={600} handleLabel="Resize layers"><p>string</p></ResponsivePanel>
<ResponsivePanel resizable bind:width={unset} reserve={200}><p>undefined until a resize</p></ResponsivePanel>
<ResponsivePanel resizable={false} width={280} labels={{ resize: 'Redimensionner' }}><p>plain number</p></ResponsivePanel>
<!-- @ts-expect-error width is a length or a number -->
<ResponsivePanel width={true}><p>x</p></ResponsivePanel>
<!-- @ts-expect-error persist is a storage key -->
<ResponsivePanel resizable persist={1}><p>x</p></ResponsivePanel>
<!-- @ts-expect-error reserve is px -->
<ResponsivePanel resizable reserve="2rem"><p>x</p></ResponsivePanel>
<!-- @ts-expect-error resizable is a boolean -->
<ResponsivePanel resizable="yes"><p>x</p></ResponsivePanel>
