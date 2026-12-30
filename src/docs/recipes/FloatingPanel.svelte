<script lang="ts">
	import { Avatar, Button, FloatingPanel, MenuButton, Switch } from '@ruckc/truss-ui';
	import type { MenuEntry } from '@ruckc/truss-ui';

	const account: MenuEntry[] = [
		{ type: 'header', label: 'Ada Lovelace', description: 'ada@example.com', avatar: { name: 'Ada Lovelace' } },
		{ label: 'Profile', icon: 'user', onselect: () => {} },
		{ label: 'Saved places', icon: 'map-pin', onselect: () => {} },
		{ label: 'Settings', icon: 'cog', onselect: () => {} },
		{ divider: true },
		{ label: 'Sign out', icon: 'sign-out', danger: true, onselect: () => {} }
	];

	const pillCode = `<div class="map" style="position: relative; height: 100vh">
  <!-- first in the stack: a round control that hugs its avatar -->
  <FloatingPanel anchor="top-right" stack shape="pill" toggle="never" label="Account">
    <MenuButton label="AL, Account: Ada Lovelace" align="end" items={account}>
      {#snippet trigger()}<Avatar name="Ada Lovelace" />{/snippet}
    </MenuButton>
  </FloatingPanel>
  <!-- stacked below it, offset by the pill's measured height -->
  <FloatingPanel anchor="top-right" stack title="Layers">…</FloatingPanel>
</div>`;

	const bareCode = `<div class="map" style="position: relative; height: 100vh">
  <!-- just the avatar and its shadow: no background, blur or border -->
  <FloatingPanel anchor="top-right" stack shape="pill" surface="bare" padding="none" toggle="never" label="Account and pages">
    <MenuButton label="AL, Account: Ada Lovelace" align="end" items={account}>
      {#snippet trigger()}<Avatar name="Ada Lovelace" />{/snippet}
    </MenuButton>
  </FloatingPanel>
  <!-- offset by the bare pill's real height -->
  <FloatingPanel anchor="top-right" stack title="Layers">…</FloatingPanel>
</div>`;

	const hugCode = `<FloatingPanel anchor="top-left" minWidth="0" label="Scale">1 km</FloatingPanel>`;

	const code = `<div class="canvas" style="position: relative; height: 100vh">
  <FloatingPanel anchor="top-left" stack autohide title="Layers">…</FloatingPanel>
  <FloatingPanel anchor="top-left" stack autohide title="Settings">…</FloatingPanel>
</div>`;

	const toolbarCode = `<FloatingPanel anchor="top-left" padding="none" label="Tools">…</FloatingPanel>`;
</script>

<h2>Recipe: controls over a full-bleed canvas</h2>
<p>
	Put the panels inside a positioned element that fills the space (a map, a visualisation). Panels with <code>stack</code> at the same anchor sit one under the next, offset by their
	measured heights, and follow when one grows or is tucked away. With <code>autohide</code> they fade while a mouse is in the middle of the canvas, and come back when it nears an
	edge, hovers a panel, or while a drag that started inside one is in progress or focus is within. The round button tucks a panel on touch screens (<code>toggle="always"</code>
	shows it everywhere). The surface is translucent with a blur, and turns opaque where blur is unsupported or reduced transparency is requested.
</p>
<div class="demo">
	<div class="cell">
		<div class="canvas">
			<FloatingPanel anchor="top-left" stack toggle="always" title="Layers"><Switch>Grid</Switch></FloatingPanel>
			<FloatingPanel anchor="top-left" stack toggle="always" title="Settings"><Switch>Labels</Switch></FloatingPanel>
			<FloatingPanel anchor="bottom-right" label="Legend" toggle="never">Legend</FloatingPanel>
		</div>
	</div>
</div>
<pre><code>{code}</code></pre>

<h2>Height and outside clicks</h2>
<p>
	A panel never grows past its positioned parent: by default its height is capped to the space left below its anchor offset and the panels stacked before it
	(<code>calc(100% - 24px - offset)</code>), recomputed whenever the parent or the stack resizes. The header stays visible and only the body scrolls. Set
	<code>maxHeight</code> (any CSS length), or the <code>--tr-fp-max-h</code> custom property, to choose the cap yourself.
</p>
<p>
	<code>closeOnOutside</code> closes the panel (<code>open</code> becomes <code>false</code> and <code>onclose</code> is called) on a pointerdown outside it, except inside a
	floating surface that the panel owns, such as a Select listbox or a Menu opened from it, however deeply nested (see Layering: outside clicks and Escape under Utilities).
</p>

<h2>Recipe: a bare toolbar</h2>
<p><code>padding="none"</code> (or <code>"sm"</code>) lets the content sit at the panel edge, which suits a toolbar of icon buttons; the default <code>md</code> is 12px.</p>
<div class="demo">
	<div class="cell">
		<div class="canvas short">
			<FloatingPanel anchor="top-left" padding="none" toggle="never" label="Tools"><Button variant="minimal" icon="plus" aria-label="Add" /><Button variant="minimal" icon="cog" aria-label="Settings" /></FloatingPanel>
		</div>
	</div>
</div>
<pre><code>{toolbarCode}</code></pre>

<h2>Recipe: a round map control above a panel</h2>
<p>
	<code>shape="pill"</code> makes a compact floating control in the visual language of a map's zoom and scale buttons: fully rounded, hugging its content, with
	<code>sm</code> (4px) padding so a 32px icon button or Avatar sits in an even ring, and the content laid out in a centred row (a few icon buttons make a stadium).
	A pill has no header, so name it with <code>label</code>: that is the region's accessible name (a <code>title</code> is used as the name too, but is never shown).
	A pill with neither is a plain section rather than a region called "Panel", and warns in development; <code>actions</code> is not shown and warns as well.
	<code>padding</code> and <code>minWidth</code> still apply when you pass them (<code>padding="none"</code> lets a round button fill the pill). Its content is not
	clipped, so a focus ring shows whole, and its height is not capped: when the parent is too narrow the controls wrap onto more rows and stay inside it, and
	panels stacked after it move down by its real height. The tuck button works as for a card; a pill holding one control usually sets <code>toggle="never"</code>,
	as there is nothing to tuck away.
</p>
<p>
	With <code>stack</code>, each panel lines up with its anchor's edge whatever its width (the right edge for <code>top-right</code> and <code>bottom-right</code>), and the
	next panel is offset by the narrow one's real measured height plus the 8px gap. Anchors are physical: <code>top-right</code> stays at the right in a right-to-left page,
	where the tuck button stays on that edge too. To mirror the layout for RTL, choose the anchor from the direction (<code>anchor=&#123;rtl ? 'top-left' : 'top-right'&#125;</code>).
</p>
<div class="demo">
	<div class="cell">
		<div class="canvas">
			<FloatingPanel anchor="top-right" stack shape="pill" toggle="never" label="Account">
				<MenuButton label="AL, Account: Ada Lovelace" align="end" items={account}>
					{#snippet trigger()}<Avatar name="Ada Lovelace" />{/snippet}
				</MenuButton>
			</FloatingPanel>
			<FloatingPanel anchor="top-right" stack toggle="never" title="Layers"><Switch>Satellite</Switch><Switch>Labels</Switch></FloatingPanel>
		</div>
	</div>
</div>
<pre><code>{pillCode}</code></pre>

<h2>Recipe: an avatar floating with only a shadow</h2>
<p>
	<code>surface="bare"</code> paints no background, blur, border or box-shadow. What is left is a soft drop shadow (a CSS <code>filter</code>) that follows the shape the
	content paints, not the panel's box. With <code>shape="pill"</code> and <code>padding="none"</code> the pill is the size of its control, so an account Avatar floats over
	the map with a shadow that starts at its own round edge and no ring around it (the pill is the size of the MenuButton trigger, the 32px Avatar plus the trigger's
	2px padding, and that transparent padding gets no shadow; a plain 32px Avatar gives a 32 by 32 pill). The control keeps its own hover and focus ring, which are
	not clipped, and its menu opens in the top layer as usual; <code>stack</code> still offsets the panels below by the pill's real height, and the tuck button works
	as usual (here <code>toggle="never"</code>, as there is nothing to tuck away). This is not the <code>padding="none"</code> toolbar above, which keeps the surface.
</p>
<p>
	The shadow comes from the <code>--tr-fp-bare-shadow</code> theme hook, not an elevation token, because themes' elevations carry rings and inset highlights that
	would draw on the canvas around the control. A theme may set it to other <code>drop-shadow()</code> layers; keep them soft and offset, with no zero-blur ring.
</p>
<p>
	It is meant for a pill around a control that draws its own surface. A card may be bare too, but the shadow follows everything it paints, every glyph of text
	included, and its header would sit straight on the canvas, so a
	<code>title</code> or <code>actions</code> on a bare card warns in development: name it with <code>label</code>. In forced colors (Windows High Contrast), where shadows
	are not drawn, the bare surface drops its filter and gets a transparent 1px outline that the browser paints in a system colour, so the control keeps a visible boundary without moving.
	The surface is styled from a data attribute, so a strict Content Security Policy is fine.
</p>
<div class="demo">
	<div class="cell">
		<div class="canvas">
			<FloatingPanel anchor="top-right" stack shape="pill" surface="bare" padding="none" toggle="never" label="Account and pages">
				<MenuButton label="AL, Account: Ada Lovelace" align="end" items={account}>
					{#snippet trigger()}<Avatar name="Ada Lovelace" />{/snippet}
				</MenuButton>
			</FloatingPanel>
			<FloatingPanel anchor="top-right" stack toggle="never" title="Layers"><Switch>Satellite</Switch><Switch>Labels</Switch></FloatingPanel>
		</div>
	</div>
</div>
<pre><code>{bareCode}</code></pre>

<h2>Hugging the content</h2>
<p>
	A card is at least 12rem wide. <code>minWidth</code> takes any CSS length (it sets <code>--tr-fp-min-w</code>, through the CSSOM, so a strict Content Security Policy is
	fine); <code>minWidth="0"</code> makes a card hug its content. A pill defaults to <code>0</code>, set on the pill itself, so a <code>--tr-fp-min-w</code> that a theme sets on an ancestor for the cards does not widen it.
</p>
<pre><code>{hugCode}</code></pre>

<style>
	.canvas { position: relative; height: 18rem; background: repeating-linear-gradient(45deg, var(--tr-surface-container), var(--tr-surface-container) 12px, var(--tr-surface-container-high) 12px, var(--tr-surface-container-high) 24px); border-radius: var(--tr-radius-md); }
	.canvas.short { height: 6rem; }
</style>
