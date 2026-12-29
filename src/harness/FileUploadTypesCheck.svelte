<script lang="ts">
	// Type-level check only (never mounted): `npm run check` fails here when FileUpload's button variant (#435) loses or widens its props.
	import { FileUpload } from '#lib';
	import type { ComponentProps } from 'svelte';

	type P = ComponentProps<typeof FileUpload>;
	const zone: P = { variant: 'zone' };
	const button: P = { variant: 'button', size: 'sm', buttonVariant: 'tonal', hint: 'PNG or PDF', accept: 'image/*,.pdf', maxFiles: 3, list: false };
	const all: P['buttonVariant'][] = ['filled', 'tonal', 'outlined', 'minimal', undefined];
	// @ts-expect-error not a variant
	const badVariant: P = { variant: 'link' };
	// @ts-expect-error the button variant has no lg size
	const badSize: P = { variant: 'button', size: 'lg' };
	// @ts-expect-error fab is icon-only: it cannot carry the label
	const badButton: P = { variant: 'button', buttonVariant: 'fab' };
	void [zone, button, all, badVariant, badSize, badButton];
</script>

<FileUpload variant="button" size="sm" buttonVariant="minimal" label="Add files" />
<FileUpload variant="zone" />
