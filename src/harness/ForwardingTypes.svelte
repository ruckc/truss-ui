<script lang="ts">
	// Type-level check only (never mounted): `npm run check` fails here when a component stops accepting data-*, aria-*, id or class.
	import { Checkbox, Switch, NumberInput, FormGroup, DataTable, FileUpload, Dialog, Tree, Tabs, DataTable as DT2, Select, Combobox, ChipGroup, SegmentedControl, ToggleChip, Tag, ProgressBar, EmptyState, MultiSelect, TagInput } from '#lib';
	import { Graph } from '@ruckc/truss-graph';
	import { CodeEditor } from '@ruckc/truss-code';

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
<CodeEditor data-testid="t" aria-describedby="x" id="i" class="c" style="margin: 0" onchange={(v: string) => void v} completions={{ provide: () => [], triggerCharacters: ['.'] }} />
<ProgressBar value={50} data-testid="t" aria-describedby="x" id="i" class="c" style="margin: 0" />
<EmptyState title="T" data-testid="t" aria-describedby="x" id="i" class="c" style="margin: 0" />
<MultiSelect options={[]} data-testid="t" aria-describedby="x" id="i" class="c" style="margin: 0" />
<Graph legend legendAttrs={{ 'data-testid': 't', 'aria-describedby': 'x', id: 'i', class: 'c' }} />

<!-- Plain (non-Event) callbacks must type-check for props named like a DOM handler (#99): the HTML type must omit them. -->
<Tabs tabs={[]} onclose={(id: string) => void id} onreorder={(ids: string[]) => void ids} onchange={(v: string) => void v} />
<DT2 caption="C" columns={[]} rows={[]} rowKey={() => ''} oncancel={() => {}} />
<Tree nodes={[]} onselect={(n) => void n} ondrop={(s, t, p) => void [s, t, p]} />
<Dialog bind:open title="T" onclose={() => {}}>x</Dialog>
<Select options={[]} onchange={(v: string) => void v} />
<MultiSelect options={[]} onchange={(v: string[]) => void v} />
<TagInput onchange={(v: string[]) => void v} />
<NumberInput onchange={(v: number | null) => void v} />
<Checkbox bind:checked={on} onchange={(e: Event) => void e} />
<Switch bind:checked={on} onchange={(c: boolean) => void c} />
<ChipGroup options={[]} onchange={(v) => void v} />
<SegmentedControl options={[]} onchange={(v: string) => void v} />
<ToggleChip onchange={(p: boolean) => void p}>x</ToggleChip>
<Tag onclick={(e: MouseEvent) => void e} onremove={() => {}}>x</Tag>
