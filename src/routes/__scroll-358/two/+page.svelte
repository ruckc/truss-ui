<script lang="ts">
	import { Shell } from '#lib';
	import Tall from '../Tall.svelte';
</script>

<!-- a second Shell inside the first one's main: only the outermost is driven, and its scrolling is never recorded for the outer one -->
<div style="height: 300px; position: relative; overflow: hidden; contain: layout paint;">
	<Shell><div data-testid="inner" style="height: 2000px;">inner</div></Shell>
</div>
<Tall name="two" />
