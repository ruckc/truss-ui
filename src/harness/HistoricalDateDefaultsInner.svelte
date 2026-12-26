<script lang="ts">
	// #424: a nested setHistoricalDateDefaults merges over its parent's (an object, not a function), labels key by key.
	import { HistoricalDateInput, setHistoricalDateDefaults } from '#lib';
	setHistoricalDateDefaults({ locale: 'fr-FR', labels: { help: 'Formes acceptées', text: { uncertain: (d) => `${d} ?` } } });
</script>

<HistoricalDateInput label="Nested" data-testid="c" />
