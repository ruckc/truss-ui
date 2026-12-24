<script lang="ts">
	// Type-level check only (never mounted), see #398: every inline event handler must be contextually typed (no `(e: MouseEvent)` needed), with and
	// without `href`, with a conditional `href`, and when other props are spread.
	import type { MouseEventHandler } from 'svelte/elements';
	import { Button, Card, ProviderButton, SplitButton, Link, NavLink } from '../../dist/types/index.js';

	const attrs: { id?: string } = { id: 'x' };
	const named = { 'aria-label': 'Add', 'data-testid': 't' };
	const forButton: MouseEventHandler<HTMLButtonElement> = () => {};
	const forAnchor: MouseEventHandler<HTMLAnchorElement> = () => {};
	const anyKey = (e: KeyboardEvent) => void e.key;
	let maybe = $state<string | undefined>();
</script>

<Button size="sm" variant="minimal" icon="plus" aria-label="Add child" onclick={(e) => { e.stopPropagation(); }} />
<Button onclick={(e) => e.preventDefault()}>Add</Button>
<Button onclick={(e) => void e.currentTarget.form} onkeydown={(e) => void e.key}>Add</Button>
<Button {...attrs} onclick={(e) => e.preventDefault()}>Add</Button>
<Button {...named} icon="plus" onclick={(e) => e.preventDefault()} onfocus={(e) => void e.relatedTarget} />
<Button href="/x" onclick={(e) => e.preventDefault()} onkeydown={(e) => void e.key}>Link</Button>
<Button href="/x" onclick={(e) => void e.currentTarget.hash}>Link</Button>
<Button {...attrs} href="/x" target="_blank" onclick={(e) => e.preventDefault()}>Link</Button>
<Button {...named} href={maybe} onclick={(e) => e.preventDefault()}>Maybe</Button>
<Button href={maybe} onclick={(e) => e.preventDefault()}>Maybe</Button>
<ProviderButton provider="github" onclick={(e) => e.preventDefault()} />
<ProviderButton {...attrs} provider="github" onclick={(e) => e.preventDefault()} />
<ProviderButton provider="github" href="/x" onclick={(e) => e.preventDefault()} />
<ProviderButton {...attrs} provider="github" href="/x" onclick={(e) => e.preventDefault()} />
<Card onclick={(e) => e.preventDefault()}>x</Card>
<Card {...attrs} onclick={(e) => e.preventDefault()}>x</Card>
<Card onclick={(e) => e.preventDefault()} onkeydown={(e) => void e.key}>x</Card>
<Card href="/x" onkeydown={(e) => void e.key}>x</Card>
<Card onkeydown={(e) => void e.key}>x</Card>
<Link href="/x" onclick={(e) => e.preventDefault()}>x</Link>
<NavLink href="/x" onclick={(e) => e.preventDefault()}>x</NavLink>
<SplitButton label="Save" items={[]} onclick={(e) => e.preventDefault()} />

<!-- Handlers written for one element, or for any event, are still accepted -->
<Button onclick={forButton} onkeydown={anyKey}>x</Button>
<Button href="/x" onclick={forAnchor} onkeydown={anyKey}>x</Button>
<ProviderButton onclick={forButton} />
<ProviderButton href="/x" onclick={forAnchor} />
<Card href="/x" onkeydown={anyKey} onfocusin={(e) => void e.relatedTarget}>x</Card>
