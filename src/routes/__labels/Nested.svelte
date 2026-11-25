<script lang="ts">
	// A subtree with its own `setLabels`: it merges over the parent's map (the French Pagination stays French).
	import { Dialog, Pagination, setLabels } from '#lib';
	setLabels({ Dialog: { close: 'Fermer (imbriqué)' } });
</script>

<Dialog open={false} title="T">Body</Dialog>
<Pagination total={25} />
