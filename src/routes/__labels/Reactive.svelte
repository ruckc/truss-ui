<script lang="ts">
	// `setLabels` with a function: read each time a label is used, so a language switcher (`lang` is state) re-translates the subtree.
	import { Dialog, setLabels } from '#lib';

	let { lang = $bindable('fr') }: { lang?: 'fr' | 'en' } = $props();
	const dict = { fr: { Dialog: { close: 'Fermer' } }, en: { Dialog: { close: 'Close' } } };
	setLabels(() => dict[lang]);
</script>

<button type="button" onclick={() => (lang = lang === 'fr' ? 'en' : 'fr')}>{lang}</button>
<Dialog open={false} title="T">Body</Dialog>
