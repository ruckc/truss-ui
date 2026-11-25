<script lang="ts">
	import { Pagination, type PaginationLabels } from '#lib';

	// the `labels` prop is state: toggling it must re-translate the component without remounting it
	let labels = $state<Partial<PaginationLabels> | undefined>(undefined);
</script>

<button type="button" id="fr" onclick={() => (labels = { next: 'Suivante', page: (n) => `Page n°${n}` })}>fr</button>
<button type="button" id="reset" onclick={() => (labels = undefined)}>reset</button>
<Pagination total={50} {labels} />
