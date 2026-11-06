<script lang="ts">
	import { Input, Textarea, NumberInput, Select, Combobox, MultiSelect, DatePicker, DateRangePicker, TimePicker, DateTimePicker, DateTimeRangePicker, TimeRangePicker, DurationInput, Slider, Checkbox, Switch, RadioGroup } from '#lib';
	import type { DateRange, Option } from '#lib';

	const people: Option[] = ['Ada Lovelace', 'Alan Turing', 'Grace Hopper', 'Linus Torvalds', 'Margaret Hamilton', 'Dennis Ritchie', 'Barbara Liskov', 'Ken Thompson']
		.map((n) => ({ value: n.toLowerCase().replace(/ /g, '-'), label: n, description: 'Engineer' }));

	// Pretend server search with latency + abort support
	async function search(q: string, signal: AbortSignal): Promise<Option[]> {
		await new Promise((r, j) => { const t = setTimeout(r, 400); signal.addEventListener('abort', () => { clearTimeout(t); j(new Error('aborted')); }); });
		return people.filter((p) => p.label.toLowerCase().includes(q.toLowerCase()));
	}

	let who = $state<string>();
	let remote = $state<string>();
	let tags = $state<string[]>(['svelte']);
	let reviewers = $state<string[]>([]);
	let date = $state<string>();
	let range = $state<DateRange>({});
	let t24 = $state<string>('14:30');
	let t12 = $state<string>();
	let n = $state<number | null>(5);
	let notes = $state('');
	let agree = $state(false);
	let all = $state(false);
	let on = $state(true);
	let size = $state<string>('m');
	let sel = $state<string>();
	let dt = $state<string>();
	let dtr = $state<{ start?: string; end?: string }>({});
	let tr = $state<{ start?: string; end?: string }>({ start: '09:00', end: '17:30' });
	let dur = $state<number | null>(5400);
	let vol = $state(40);
	let band = $state<[number, number]>([20, 70]);
</script>

<div class="pg">
	<header><h1>Form controls</h1><a href="/">← Console</a></header>
	<p class="note">No native <code>&lt;select&gt;</code>, date or time inputs — every popover, list and picker is our own.</p>

	<div class="grid">
		<section><h2>Dropdown</h2>
			<Select label="Assignee" bind:value={sel} options={people.map((p) => ({ value: p.value, label: p.label }))} />
		</section>
		<section><h2>Autocomplete (local)</h2>
			<Combobox label="Person" options={people} bind:value={who} placeholder="Type a name…" />
			<p class="v">value: {who ?? '—'}</p>
		</section>
		<section><h2>Autocomplete (async, debounced)</h2>
			<Combobox label="Remote search" loadOptions={search} bind:value={remote} />
		</section>
		<section><h2>Free-text autocomplete</h2>
			<Combobox label="Label" options={[{ value: 'bug', label: 'bug' }, { value: 'feature', label: 'feature' }]} allowCustom placeholder="Pick or type…" />
		</section>
		<section><h2>Multi + create</h2>
			<MultiSelect label="Tags" options={[{ value: 'svelte', label: 'svelte' }, { value: 'ui', label: 'ui' }, { value: 'a11y', label: 'a11y' }]} allowCreate bind:value={tags} />
			<p class="v">{JSON.stringify(tags)}</p>
		</section>
		<section><h2>Multi (async)</h2>
			<MultiSelect label="Reviewers" loadOptions={search} bind:value={reviewers} />
		</section>
		<section><h2>Date</h2>
			<DatePicker label="Due date" bind:value={date} min="2026-01-01" />
			<p class="v">value: {date ?? '—'}</p>
		</section>
		<section><h2>Date range</h2>
			<DateRangePicker label="Reporting period" bind:value={range} />
			<p class="v">{range.start ?? '…'} → {range.end ?? '…'}</p>
		</section>
		<section><h2>Time</h2>
			<div class="two"><TimePicker label="24-hour" bind:value={t24} /><TimePicker label="12-hour" hour12 bind:value={t12} /></div>
		</section>
		<section><h2>Date + time</h2>
			<DateTimePicker label="Deploy at" bind:value={dt} />
			<p class="v">{dt ?? '—'}</p>
		</section>
		<section class="span2"><h2>Date-time range</h2>
			<DateTimeRangePicker label="Maintenance window" bind:value={dtr} />
			<p class="v">{dtr.start ?? '…'} → {dtr.end ?? '…'}</p>
		</section>
		<section><h2>Time range</h2>
			<TimeRangePicker label="Business hours" bind:value={tr} />
			<p class="v">{tr.start} → {tr.end}</p>
		</section>
		<section><h2>Duration</h2>
			<DurationInput label="Timeout" bind:value={dur} />
			<p class="v">{dur ?? '—'} s</p>
		</section>
		<section><h2>Slider</h2>
			<Slider label="Volume" bind:value={vol} format={(n) => `${n}%`} />
			<div style="height:10px"></div>
			<Slider label="Latency band (ms)" bind:value={band} min={0} max={100} step={5} marks />
		</section>
		<section><h2>Number</h2>
			<NumberInput label="Replicas" bind:value={n} min={0} max={20} hint="0–20" />
		</section>
		<section><h2>Text</h2>
			<Input label="Name" placeholder="Jane" icon="search" />
			<div style="height:8px"></div>
			<Textarea label="Notes" autosize bind:value={notes} placeholder="Grows as you type" />
		</section>
		<section><h2>Choices</h2>
			<Checkbox bind:checked={agree}>I agree</Checkbox><br />
			<Checkbox bind:checked={all} indeterminate={!all && agree} hint="Indeterminate when partial">Select all</Checkbox><br />
			<Switch bind:checked={on}>Notifications {on ? 'on' : 'off'}</Switch>
			<div style="height:8px"></div>
			<RadioGroup label="Size" bind:value={size} options={[{ value: 's', label: 'Small' }, { value: 'm', label: 'Medium' }, { value: 'l', label: 'Large' }]} />
		</section>
	</div>
</div>

<style>
	.pg { max-width: 1000px; margin: 0 auto; padding: 24px 16px 200px; }
	header { display: flex; justify-content: space-between; align-items: center; }
	header a { color: var(--tr-primary); font-weight: 600; text-decoration: none; }
	h1 { font-size: var(--tr-text-xl); }
	h2 { font-size: var(--tr-text-sm); text-transform: uppercase; letter-spacing: 0.06em; color: var(--tr-on-surface-variant); margin: 0 0 8px; }
	.note { color: var(--tr-on-surface-variant); }
	.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 24px 20px; margin-top: 16px; }
	.v { margin: 6px 0 0; font: var(--tr-text-sm) var(--tr-font-mono); color: var(--tr-on-surface-variant); }
	.span2 { grid-column: span 2; }
	@media (max-width: 700px) { .span2 { grid-column: auto; } }
	.two { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
</style>
