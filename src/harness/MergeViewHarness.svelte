<script lang="ts">
	import { MergeView, type MergeState } from '@ruckc/truss-code';

	/** MergeView in a themed box, at a wide or a narrow width (the matrix cannot set either from outside). */
	let {
		theme = 'light',
		narrow = false,
		base = '',
		ours = '',
		theirs = '',
		path,
		language,
		labels,
		highlight,
		result = $bindable(''),
		conflicts = $bindable(0),
		onresolve
	}: {
		theme?: 'light' | 'dark';
		narrow?: boolean;
		base?: string;
		ours?: string;
		theirs?: string;
		path?: string;
		language?: string;
		labels?: { base?: string; ours?: string; theirs?: string };
		highlight?: boolean;
		result?: string;
		conflicts?: number;
		onresolve?: (s: MergeState) => void;
	} = $props();

	let view: ReturnType<typeof MergeView>;
	// the exported methods of the component, for tests (`__h.call`)
	export const next = () => view.next();
	export const prev = () => view.prev();
	export const goto = (where: number | 'first' | 'last') => view.goto(where);
</script>

<div data-theme={theme} style="width: {narrow ? 360 : 960}px; background: var(--tr-surface); color: var(--tr-on-surface); padding: 8px; box-sizing: border-box">
	<MergeView bind:this={view} {base} {ours} {theirs} {path} {language} {labels} {highlight} bind:result bind:conflicts {onresolve} />
</div>
