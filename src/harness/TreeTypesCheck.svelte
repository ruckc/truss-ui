<script lang="ts">
	// Type-level check only (never mounted): `npm run check` fails here when Tree stops taking clickAction, actionsVisibility or nodeStatus (#434), or takes wrong values.
	import { Tree, type TreeNode } from '#lib';

	const nodes: TreeNode[] = [{ id: 'g', label: 'Group', children: [{ id: 'a', label: 'A' }] }];
</script>

{#snippet status(n: TreeNode)}<span>{n.label}</span>{/snippet}
{#snippet noArgs()}<span></span>{/snippet}
{#snippet wrongArgs(n: string)}<span>{n}</span>{/snippet}

<Tree {nodes} clickAction="select" actionsVisibility="hover" />
<Tree {nodes} checkable clickAction="check" actionsVisibility="always" nodeStatus={status} />
<Tree {nodes} clickAction="none" nodeStatus={noArgs} />
<!-- @ts-expect-error clickAction is 'select', 'check' or 'none' -->
<Tree {nodes} clickAction="toggle" />
<!-- @ts-expect-error actionsVisibility is 'hover' or 'always' -->
<Tree {nodes} actionsVisibility="never" />
<!-- @ts-expect-error nodeStatus gets the node, not a string -->
<Tree {nodes} nodeStatus={wrongArgs} />
