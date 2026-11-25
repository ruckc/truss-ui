<script lang="ts">
	import { setLabels, type LabelOverrides } from '#lib';
	import { FR } from '../../harness/french';
	import Nested from './Nested.svelte';
	setLabels(FR as unknown as LabelOverrides);
</script>

<Nested />
