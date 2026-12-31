<script lang="ts">
	import { Button, ButtonGroup, MenuButton } from '@ruckc/truss-ui';

	let bold = $state(true);
	let tool = $state<'select' | 'draw'>('select');
	let log = $state('');
	const truncCode = `<!-- a dock header: the title shrinks and ends in an ellipsis, the chevron and the icon buttons stay whole -->
<div style="display: flex; gap: 4px; width: 390px">
  <MenuButton label={conversation.title} items={items} />
  <Button icon="plus" aria-label="New" variant="minimal" />
</div>`;

	const softCode = `<Button disabled={running} disabledReason="A load is already running" onclick={backfill}>Re-backfill</Button>
<Button href="/admin" disabled={!canAdmin} disabledReason="You need write access">Admin</Button>
<Tooltip text="Waiting for the load"><Button aria-disabled="true">Re-backfill</Button></Tooltip>`;
	const tipCode =`<Button icon="plus" aria-label="Add item" />            <!-- shows "Add item" on hover and focus -->
<Button icon="plus" aria-label="Add item" tooltip={false} />  <!-- no tooltip -->
<Button icon="plus" aria-label="Add" tooltip="Add a new item" shortcut="mod+n" />`;
	const fabCode = `<!-- the map container is the positioning context; the FAB itself has no position -->
<div class="map" style="position: relative">
  <Map ... />
  <Button variant="fab" size="lg" icon="plus" aria-label="Add marker"
    style="position: absolute; right: 16px; bottom: 16px" onclick={addMarker} />
</div>
<!-- over the whole page: position: fixed; right: 16px; bottom: calc(16px + env(safe-area-inset-bottom)) -->`;
	const countCode = `<Button icon="bell" count={3} aria-label="Notifications" />   <!-- name: "Notifications, 3"; 120 shows 99+ -->
<Button icon="bell" count={12} countMax={9} aria-label="Messages" />   <!-- shows 9+; name: "Messages, 9+" -->
<Button icon="bell" count={3} countDisplay="dot" aria-label="Updates" />   <!-- a dot; name: "Updates, 3" -->`;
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

<h2>Recipe: a disabled button that says why</h2>
<p>
	A natively disabled button gets no hover and no focus, so a tooltip around it never shows. <code>disabledReason</code> (with <code>disabled</code>) makes it <em>soft disabled</em>: it renders <code>aria-disabled="true"</code>
	instead of <code>disabled</code>, so it can still be hovered and reached with Tab, shows the reason as a tooltip on hover and focus, and has it as its accessible description. It looks disabled, and a click, Enter, Space or a form
	submit does nothing (a link button, with <code>href</code>, does not navigate and drops its <code>href</code>). <code>focusableWhenDisabled</code> gives the same mode without a reason, for a <code>Tooltip</code> or text of your own; a
	<code>Button</code> you give <code>aria-disabled="true"</code> inside a <code>Tooltip</code> is blocked the same way. A <code>loading</code> button stays natively disabled. A soft disabled button keeps the keyboard focus ring in every variant.
</p>
<div class="demo">
	<Button variant="outlined" disabled disabledReason="A load is already running">Re-backfill</Button>
	<Button variant="outlined" href="#soft" disabled disabledReason="You need write access">Open</Button>
</div>
<pre><code>{softCode}</code></pre>

<h2>Recipe: tooltips on icon-only buttons</h2>
<p>
	An icon-only button (an <code>icon</code> and no children) shows its accessible name (<code>aria-label</code>) as a tooltip on hover and focus, automatically. <code>tooltip="..."</code> shows other text on any
	button (also <code>MenuButton</code>); <code>tooltip={'{false}'}</code> turns the automatic one off, and setting <code>title</code> yourself does too. It reuses the <code>shortcut</code> tooltip, so keys show beside the text.
	A tooltip that only repeats the accessible name is hidden from screen readers (the button has no extra description); one that adds text becomes the button's accessible description.
	Opening a modal <code>Dialog</code>, <code>Drawer</code> or <code>Lightbox</code> closes every open tooltip (the page behind it is inert), a mouse press on the control closes its tip and its focus does not reopen it,
	and when the dialog closes and gives focus back to the trigger the tip stays closed until the pointer moves over the control again or focus arrives by Tab.
	With <code>collapseLabelBelow</code> the collapsed button keeps its native <code>title</code> and gets no second tooltip, unless you give a <code>tooltip</code>, which replaces the title.
</p>
<div class="demo">
	<Button icon="plus" variant="outlined" aria-label="Add item" />
	<Button icon="cog" variant="outlined" aria-label="Settings (no tooltip)" tooltip={false} />
	<Button icon="cart-plus" variant="outlined" aria-label="Add to cart" tooltip="Add to your cart" shortcut="mod+k" />
</div>
<pre><code>{tipCode}</code></pre>

<h2>Recipe: long labels truncate</h2>
<p>
	In a constrained container (a flex row, a <code>max-width</code>) the label of a <code>Button</code> or <code>MenuButton</code> shrinks and ends in an ellipsis, while the icon, the <code>rightIcon</code> (a menu's chevron) and the
	<code>count</code> keep their size. The accessible name stays the full label. While the label is cut, hover or focus shows the full text as a tooltip (none when it fits); <code>tooltip="..."</code> replaces that text, and
	<code>tooltip={'{false}'}</code> or your own <code>title</code> turns it off. A <code>MenuButton</code> wrapper shrinks the same way inside a flex row.
</p>
<div class="demo" style="display: flex; gap: 4px; width: 260px; max-width: 100%">
	<MenuButton label="A very long conversation title that cannot possibly fit" items={[{ label: 'Open' }]} />
	<Button icon="plus" aria-label="New" variant="minimal" />
</div>
<pre><code>{truncCode}</code></pre>

<h2>Recipe: a floating action button</h2>
<p>
	<code>variant="fab"</code> is a round, elevated, icon-only button for the main action of a screen. It requires an <code>icon</code> and an <code>aria-label</code> (a console warning says so in the browser, and children are not rendered),
	follows <code>size</code> (<code>sm</code>, <code>md</code>, <code>lg</code>) and <code>intent</code>, shows the usual icon-only tooltip, and lifts one elevation step on hover. It does not position itself, so you
	float it where you need it: <code>position: absolute</code> inside a <code>position: relative</code> container (a map, a card), or <code>position: fixed</code> for the viewport.
</p>
<div class="demo fabdemo">
	<span>A map-like area</span>
	<Button variant="fab" size="lg" icon="plus" aria-label="Add marker" class="fab" />
</div>
<pre><code>{fabCode}</code></pre>

<h2>Recipe: a count on an icon button</h2>
<p>
	<code>count</code> overlays a number on the corner (a notification bell), capped at <code>99+</code> and hidden at 0. It is added to the accessible name: <code>Notifications, 3</code>.
	<code>countMax</code> sets the cap (<code>countMax={9}</code> shows <code>9+</code>, in the name too), and <code>countDisplay="dot"</code> draws a dot for tight bars while the name still carries the count.
</p>
<div class="demo">
	<Button icon="bell" variant="minimal" intent="neutral" count={3} aria-label="Notifications" />
	<Button icon="bell" variant="minimal" intent="neutral" count={120} aria-label="Alerts" />
	<Button icon="bell" variant="minimal" intent="neutral" count={12} countMax={9} aria-label="Messages" />
	<Button icon="bell" variant="minimal" intent="neutral" count={3} countDisplay="dot" aria-label="Updates" />
</div>
<pre><code>{countCode}</code></pre>

<style>
	.fabdemo { position: relative; height: 160px; background: var(--tr-surface-container); }
	.fabdemo :global(.fab) { position: absolute; right: 16px; bottom: 16px; }
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
