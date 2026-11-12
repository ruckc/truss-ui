<script lang="ts">
	import { MergeView, type MergeState } from '@ruckc/truss-code';

	/** MergeView in a themed box, at a wide or a narrow width (the matrix cannot set either from outside). */
	let {
		theme = 'light',
		narrow = false,
		base = undefined,
		ours = undefined,
		theirs = undefined,
		path,
		language,
		labels,
		highlight,
		load,
		loadAll,
		boxHeight,
		flexColumn = false,
		result = $bindable(''),
		conflicts = $bindable(0),
		onresolve,
		...rest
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
		load?: (side: 'base' | 'ours' | 'theirs') => Promise<string>;
		loadAll?: () => Promise<{ base: string; ours: string; theirs: string }>;
		/** A fixed height for the wrapper (so `height="fill"` has a parent to fill). */
		boxHeight?: string;
		/** Make the wrapper a clipping flex column (as a Panel is), to test the view in a parent whose children can shrink. */
		flexColumn?: boolean;
		[attr: string]: unknown;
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

<div data-theme={theme} style="width: {narrow ? 360 : 960}px; background: var(--tr-surface); color: var(--tr-on-surface); padding: 8px; box-sizing: border-box{boxHeight ? `; height: ${boxHeight}` : ''}">
	<MergeView bind:this={view} {base} {ours} {theirs} {path} {language} {labels} {highlight} {load} {loadAll} {...rest} bind:result bind:conflicts {onresolve} />
</div>
