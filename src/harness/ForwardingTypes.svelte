<script lang="ts">
	// Type-level check only (never mounted): `npm run check` fails here when a component stops accepting data-*, aria-*, id or class.
	import { Checkbox, Switch, NumberInput, FormGroup, DataTable, FileUpload, Dialog, Tree } from '#lib';
	import { Graph } from '@ruckc/truss-graph';

	let on = $state(false);
	let open = $state(false);
</script>

<Checkbox bind:checked={on} data-testid="t" aria-describedby="x" id="i" class="c" name="n" tabindex={-1} />
<Switch bind:checked={on} data-testid="t" aria-describedby="x" id="i" class="c" name="n" />
<NumberInput data-testid="t" aria-describedby="x" id="i" class="c" name="n" />
<FormGroup label="L" data-testid="t" aria-describedby="x" id="i" class="c">x</FormGroup>
<DataTable caption="C" columns={[]} rows={[]} rowKey={() => ''} data-testid="t" aria-describedby="x" id="i" class="c" />
<FileUpload data-testid="t" aria-describedby="x" id="i" class="c" />
<Dialog bind:open title="T" data-testid="t" aria-describedby="x" id="i" class="c">x</Dialog>
<Tree nodes={[]} data-testid="t" aria-describedby="x" id="i" class="c" />
<Graph legend legendAttrs={{ 'data-testid': 't', 'aria-describedby': 'x', id: 'i', class: 'c' }} />
