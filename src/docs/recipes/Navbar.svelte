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
