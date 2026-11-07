<script lang="ts">
	import { Container, Footer, Navbar } from '#lib';

	let { size = true, sticky = false, variant = 'solid' }: { size?: boolean | 'sm' | 'md' | 'lg'; sticky?: boolean; variant?: 'solid' | 'translucent' } = $props();
	const cs = $derived(size === true ? 'lg' : size || 'full');
</script>

<Navbar contained={size} {sticky} {variant}>
	{#snippet start()}<strong data-testid="nb-start">Brand</strong>{/snippet}
	{#snippet end()}<span data-testid="nb-end">End</span>{/snippet}
</Navbar>
<Container size={cs}><div data-testid="ct">Body</div></Container>
<Footer contained={size} variant="bordered">
	{#snippet start()}<span data-testid="ft-start">Copyright</span>{/snippet}
	{#snippet center()}<a href="#c">Links</a>{/snippet}
	{#snippet end()}<a href="#s" data-testid="ft-end">Social</a>{/snippet}
</Footer>
<Footer contained={size} variant="bordered">
	<span data-testid="ft-free">Free form</span>
</Footer>
