<h2>Recipe: collapsing without a layout shift</h2>
<p>
	With <code>collapseBelow</code> the server renders both the menu button and the expanded links, and a small generated <code>@media (max-width: ...)</code> rule shows one of them. The first paint is therefore correct at any width and without JavaScript, with no swap after hydration.
	<code>matchMedia</code> only decides when the drawer may open, and removes the inline links once the bar is collapsed.
</p>
<h2>Recipe: the Drawer is loaded on demand</h2>
<p>
	The Navbar does not import the Drawer statically. It is fetched the first time the menu opens collapsed, so a bar without <code>collapseBelow</code>, or one that is never opened, ships none of the Drawer's JS or CSS.
	<code>tests-ssr/navbar-bundle.test.mjs</code> bundles the Navbar and asserts that the Drawer chunk is a dynamic import and not in the entry's static imports.
</p>
<h2>Recipe: a left-hand menu on phones</h2>
<p>
	Set <code>menuPosition="left"</code> with <code>collapseBelow</code> for the usual mobile pattern: the hamburger sits at the start of the bar, before the brand, and the menu opens in a drawer from the left.
	Put account or theme controls at the bottom of the drawer with <code>menuFooter</code>. The default, <code>right</code>, keeps the button in the end region and the drawer on the right.
	The server renders the button in its final place and the same generated media rule shows it, so there is no layout shift; in a right-to-left page the button and the drawer mirror to the right edge.
	With <code>menuHiddenBelow</code> (primary navigation moved to a <code>BottomNav</code>) the button and the drawer are not rendered on phones whichever side is chosen.
</p>
<pre><code>&lt;Navbar collapseBelow=&#123;640&#125; menuPosition="left" menuLabel="Navigation"&gt;
	&#123;#snippet brand()&#125;Acme&#123;/snippet&#125;
	&#123;#snippet menu()&#125;&lt;NavList items=&#123;items&#125; /&gt;&#123;/snippet&#125;
	&#123;#snippet menuFooter()&#125;&lt;ThemeToggle /&gt;&#123;/snippet&#125;
&lt;/Navbar&gt;</code></pre>
