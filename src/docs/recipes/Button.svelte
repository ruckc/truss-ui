<script lang="ts">
	import { Button, ButtonGroup } from '@ruckc/truss-ui';

	let bold = $state(true);
	let tool = $state<'select' | 'draw'>('select');
	let log = $state('');

	const toggleCode = `<Button toggle variant="minimal" bind:pressed={bold} onpressedchange={(p) => save(p)}>Bold</Button>`;
	const toolCode = `<!-- a single-choice tool strip: you control pressed, no toggle -->
<Button variant="minimal" pressed={tool === 'select'} onclick={() => (tool = 'select')}>Select</Button>
<Button variant="minimal" pressed={tool === 'draw'} onclick={() => (tool = 'draw')}>Draw</Button>`;
</script>

<h2>Recipe: a toggle button</h2>
<p>
	<code>pressed</code> sets <code>aria-pressed</code> and a selected look that is the same on every variant and intent: the intent's container colour with a 2px intent ring.
	Add <code>toggle</code> and a click flips it; <code>onpressedchange</code> receives the new state for user clicks only, not for programmatic changes to <code>pressed</code>.
	Link buttons (<code>href</code>) are navigation, so they have no pressed state.
</p>
<div class="demo">
	<Button toggle variant="minimal" bind:pressed={bold} onpressedchange={(p) => (log = String(p))}>Bold</Button>
	<p>Pressed: <code>{bold}</code>, last user change: <code>{log || 'none'}</code></p>
</div>
<pre><code>{toggleCode}</code></pre>

<h2>Recipe: a tool strip</h2>
<p>Without <code>toggle</code> you decide what is pressed, which suits one-of-many tools.</p>
<div class="demo">
	<ButtonGroup>
		<Button variant="outlined" pressed={tool === 'select'} onclick={() => (tool = 'select')}>Select</Button>
		<Button variant="outlined" pressed={tool === 'draw'} onclick={() => (tool = 'draw')}>Draw</Button>
	</ButtonGroup>
</div>
<pre><code>{toolCode}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
