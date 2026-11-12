<script lang="ts">
	import { Panel } from '#lib';
</script>

<!-- a scrolling flex column shorter than its content: Panels must keep their content height and the column scrolls -->
<div data-testid="col" style="display:flex;flex-direction:column;gap:8px;height:240px;overflow:auto">
	<Panel title="Tall"><div data-testid="tall" style="height:600px">tall content</div></Panel>
	<Panel title="Second"><div data-testid="second" style="height:100px">second</div></Panel>
</div>
