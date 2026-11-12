<script lang="ts">
	import { Panel } from '#lib';
	import { MergeView, DiffFiles, DiffView } from '@ruckc/truss-code';

	/** A page like softshop's: a viewport-height column, a scrolling flex body, and tall Panel / MergeView / DiffFiles children (#159). */
	let { collapsible = false, minHeight0 = true }: { collapsible?: boolean; minHeight0?: boolean } = $props();
	const base = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
	const ours = base.replace('line 5', 'ours 5').replace('line 20', 'ours 20');
	const theirs = base.replace('line 5', 'theirs 5').replace('line 20', 'theirs 20');
	const files = [{ path: 'a.ts', old: base, new: base.replace('line 3', 'changed 3').replace('line 25', 'changed 25') }];
</script>

<div data-testid="viewport" style="height:600px;display:flex;flex-direction:column">
	<div data-testid="screen" style="display:flex;flex-direction:column;flex:1;{minHeight0 ? 'min-height:0;' : ''}min-width:0">
		<header>page header</header>
		<div data-testid="body" style="flex:1;{minHeight0 ? 'min-height:0;' : ''}overflow:auto;padding:16px;display:flex;flex-direction:column;gap:16px">
			<div style="display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:16px;align-items:start">
				<Panel title="Checks">
					{#snippet actions()}<button type="button">Run</button>{/snippet}
					<div style="height:120px">checks</div>
				</Panel>
				<Panel title="Approvals"><div style="height:120px">approvals</div></Panel>
			</div>
			<Panel title="Conflicts" subtitle="1 file" {collapsible}>
				{#snippet actions()}<button type="button">Resolve all</button>{/snippet}
				<div style="display:grid;gap:12px">
					<section>
						<div style="display:flex;gap:8px;align-items:center">head</div>
						<MergeView {base} {ours} {theirs} path="a.txt" height="auto" />
					</section>
				</div>
			</Panel>
			<DiffFiles {files} highlight={false} />
			<DiffView old={base} new={files[0].new} highlight={false} />
		</div>
	</div>
</div>
