<script lang="ts">
	// Type-level check only (never mounted). `npm run check` fails here when a Button-wrapping component's props type becomes
	// too complex for TypeScript ("Expression produces a union type that is too complex to represent", #259).
	// Note: the error only shows from the packaged .d.ts; from source it does not reproduce, so this is a smoke check for
	// the props shapes and `scripts/check-consumer-types.mjs` type-checks the same file against `dist`.
	import { CopyButton, MenuButton, SplitButton, ProviderButton, ConfirmPopover, Button, AppShell, createPwa, Textarea, SchemaFieldset, schemaToFields, type SchemaFields } from '../../dist/types/index.js';
	import type { HTMLTextareaAttributes } from 'svelte/elements';
	// #343: the documented `installPrompt={pwa}` with `pwa = createPwa()` type-checks as is
	const pwa = createPwa();

	// #382: `bind:this` of SchemaFieldset has `validate`, and the type `SchemaFields` is still the result of `schemaToFields`
	const schema = { type: 'object' };
	let fieldset = $state<SchemaFieldset>();
	let settings = $state<Record<string, unknown>>({});
	const checked = (): boolean => fieldset?.validate() ?? false;
	const built: SchemaFields = schemaToFields(schema);

	const token = 'abc';
	let copied = $state<boolean | undefined>();
	let open = $state(false);
	const items = [{ label: 'One', onclick: () => {} }];
	// A wrapper forwarding textarea attributes (as truss-chat's ChatComposer does): Svelte 5.60 types `autocorrect` as `'on' | 'off' | '' | null`,
	// so Textarea's own `autocorrect` must accept the same, or the spread fails (and TypeScript also reports a union too complex to represent)
	let draft = $state('');
	const inputAttrs = $state<Omit<HTMLTextareaAttributes, 'value' | 'defaultValue' | 'rows' | 'children'>>();
</script>

<CopyButton text={token} />
<CopyButton text={() => token} label="Copy token" copiedLabel="Done" iconOnly oncopy={(ok) => (copied = ok)} />
<CopyButton text={token} variant="outlined" intent="primary" size="md" class="x" aria-label="Copy" disabled data-testid="c" id="c" title="t" tooltip="Copy it" onfocus={() => {}} />
<MenuButton label="Menu" {items} variant="tonal" size="sm" class="x" data-testid="m" />
<SplitButton label="Save" {items} onclick={() => {}} variant="filled" size="lg" />
<ProviderButton provider="github" onclick={() => {}} />
<ConfirmPopover bind:open message="Sure?" onconfirm={() => {}}>
	{#snippet trigger(props)}<Button {...props} variant="minimal">Delete</Button>{/snippet}
</ConfirmPopover>
<Button href="/x" variant="tonal">Link</Button>
<SchemaFieldset bind:this={fieldset} {schema} bind:value={settings} onchange={(v) => void v} data-n={built.fields.length} />
<Button onclick={() => checked()}>Save</Button>
<AppShell user={null} installPrompt={pwa} signInHref="/login"><p>Page</p></AppShell>
<Textarea {...inputAttrs} bind:value={draft} minRows={1} maxRows={8} autosize placeholder="Message" aria-label={inputAttrs?.['aria-label'] ?? 'Message'} onkeydown={() => {}} class={['field', inputAttrs?.class]} />
