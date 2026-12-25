<script module lang="ts">
	import type { RRuleText } from '../rrule.js';
	import type { TimePickerLabels } from './TimePicker.svelte';
	/** The schedule shapes the picker offers. `custom` is a rule it can show but not edit (an interval of 2 weeks, a COUNT with BYSETPOS-like days...). */
	export type RRuleInputPreset = 'minutes' | 'hours' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly' | 'custom';
	export type RRuleInputLabels = {
		/** Label of the schedule kind select. */
		repeat: string;
		/** Placeholder of the schedule kind select while there is no value. */
		choose: string;
		/** Option: every N minutes. */
		minutes: string;
		/** Option: every N hours. */
		hours: string;
		/** Option: daily at a time. */
		daily: string;
		/** Option: Monday to Friday at a time. */
		weekdays: string;
		/** Option: weekly on chosen days. */
		weekly: string;
		/** Option: monthly on a day or the nth weekday. */
		monthly: string;
		/** Option: yearly in chosen months, on a day or the nth weekday (#407). Since 1.85.0; optional, English when left out. */
		yearly?: string;
		/** Option shown for a rule the presets cannot edit. */
		custom: string;
		/** Label of the interval of the minutes preset. */
		everyMinutes: string;
		/** Label of the interval of the hours preset. */
		everyHours: string;
		/** Label of the start time of the minutes and hours presets. */
		from: string;
		/** Label of the time of the day, week and month presets. */
		at: string;
		/** @deprecated unused since #359: the daily preset has a TimePicker (`at`) instead of hour chips. Kept so older label objects still compile. */
		atHours?: string;
		/** @deprecated unused since #359: the daily preset has a TimePicker (`at`) instead of a minute field. Kept so older label objects still compile. */
		minute?: string;
		/** Texts of the time fields (the TimePickers of every preset): their button, popup and columns. */
		time?: Partial<TimePickerLabels>;
		/** Name of the day chips of the weekly preset. */
		days: string;
		/** Name of the month chips of the yearly preset. Since 1.85.0; optional, English when left out. */
		months?: string;
		/** Name of the day-of-month / weekday switch of the monthly and yearly presets. */
		monthlyBy: string;
		/** Monthly or yearly by day of the month. */
		byMonthDay: string;
		/** Monthly or yearly by the nth weekday (of the month). */
		byWeekday: string;
		/** Label of the day-of-month select. */
		day: string;
		/** The last day of the month in the day select. */
		lastDay: string;
		/** Label of the ordinal select ("Second" Tuesday). */
		which: string;
		/** An ordinal in the select: 1 to 5, and -1 for the last. */
		ordinal: (n: number) => string;
		/** Label of the weekday select. */
		weekday: string;
		/** Label of the time zone select. */
		timeZone: string;
		/** Name of the preview list. */
		preview: (n: number) => string;
		/** Shown when the rule has no further occurrence. */
		noRuns: string;
		/** Note under a rule that the presets cannot edit. */
		customNote: string;
		/** Error for a value that is not a supported RFC 5545 rule. */
		invalid: string;
		/** Wording of the summary (see `describeRRule`); missing keys keep the English. */
		text: Partial<RRuleText>;
	};
	const ORDINALS = ['First', 'Second', 'Third', 'Fourth', 'Fifth'];
	const DEFAULTS: RRuleInputLabels = {
		repeat: 'Repeat',
		choose: 'Choose a schedule',
		minutes: 'Every N minutes',
		hours: 'Every N hours',
		daily: 'Daily',
		weekdays: 'Weekdays',
		weekly: 'Weekly',
		monthly: 'Monthly',
		yearly: 'Yearly',
		custom: 'Custom rule',
		everyMinutes: 'Minutes between runs',
		everyHours: 'Hours between runs',
		from: 'Starting at',
		at: 'At',
		time: {},
		days: 'Days',
		months: 'Months',
		monthlyBy: 'Repeat on',
		byMonthDay: 'Day of the month',
		byWeekday: 'Weekday',
		day: 'Day',
		lastDay: 'Last day',
		which: 'Which',
		ordinal: (n) => ORDINALS[n - 1] ?? 'Last',
		weekday: 'Weekday',
		timeZone: 'Time zone',
		preview: (n) => (n === 1 ? 'Next run' : `Next ${n} runs`),
		noRuns: 'No upcoming runs',
		customNote: 'This rule was written elsewhere. Pick a schedule above to replace it.',
		invalid: 'This is not a supported recurrence rule.',
		text: {}
	};
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { useLabels } from '../labels.js';
	import Select from './Select.svelte';
	import NumberInput from './NumberInput.svelte';
	import TimePicker from './TimePicker.svelte';
	import ChipGroup from './ChipGroup.svelte';
	import SegmentedControl from './SegmentedControl.svelte';
	import { issueText, describe, ariaInvalid, type FieldIssue } from '../field.js';
	import { parseRRule, formatRRule, describeRRule, nextOccurrences, localDateTime, WEEKDAYS, type RRule, type RRuleWeekday } from '../rrule.js';

	/**
	 * A schedule picker for recurring jobs that writes RFC 5545 recurrence rules (never cron). The value is the RFC 5545 text, a `DTSTART`
	 * line with the time zone and an `RRULE` line, e.g. `DTSTART;TZID=America/New_York:20261209T070000\nRRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR`:
	 * the string a form posts and a database stores. A server expands it with `nextOccurrences` from `@ruckc/truss-ui/rrule` (no Svelte needed).
	 * Presets cover every N minutes or hours, daily, weekdays, weekly on chosen days, monthly on a day or the nth weekday, and yearly in chosen
	 * months on a day or the nth weekday (`FREQ=YEARLY;BYMONTH=11;BYDAY=4TH`, opt-in through `presets`), each of the last five at one time of the day (a TimePicker), with
	 * a time zone select (the browser's zone by default), a readable summary and a preview of the next runs. A rule the presets cannot edit (such
	 * as a daily rule at several times, `BYHOUR=6,18`) is kept as is, summarised and previewed, and only its zone can be changed.
	 */
	let {
		value = $bindable(),
		label,
		ariaLabel,
		hint,
		error,
		issues,
		disabled = false,
		required = false,
		name,
		timeZone,
		timeZones,
		presets: allowed,
		minMinutes = 5,
		previewCount = 5,
		previewFrom,
		locale,
		hour12,
		onchange,
		labels,
		type: _t,
		defaultValue: _dv,
		'aria-invalid': ariaInv
	}: {
		/** The rule as RFC 5545 text: `DTSTART;TZID=Zone:YYYYMMDDTHHMMSS` and `RRULE:...` joined by `\n` (`undefined` until a schedule is chosen). Read and write it as an object with `parseRRule` / `formatRRule`. */
		value?: string;
		/** Visible caption (the `<legend>` of the group). */
		label?: string;
		/** Accessible name of the group when there is no visible `label`. */
		ariaLabel?: string;
		/** Help text under the field. */
		hint?: string;
		error?: string;
		/** Validation issues (SvelteKit remote `form()`: `issues={f.schedule.issues()}`). Shown as the error text; `error` wins when both are set. */
		issues?: FieldIssue[];
		disabled?: boolean;
		/** Marks the field required: a `*` after the label, and `aria-required` on the schedule select. */
		required?: boolean;
		/** Form field name. A hidden `<input>` carries the RFC 5545 text, so a native form post submits it. */
		name?: string;
		/** IANA zone of a new rule. Defaults to the browser's zone. A value's own `TZID` wins. */
		timeZone?: string;
		/** The zones offered in the time zone select. Defaults to every zone the runtime knows (`Intl.supportedValuesOf('timeZone')`) plus UTC. */
		timeZones?: string[];
		/**
		 * The presets offered, in order. Default: every preset but `yearly`, which is opt-in (since 1.85.0): pass a list that includes it, e.g.
		 * `['daily', 'weekly', 'monthly', 'yearly']`. A value of a preset left out here (a YEARLY rule without `yearly`) shows as a custom rule:
		 * summarised and previewed, its zone editable, and kept as it is.
		 */
		presets?: Exclude<RRuleInputPreset, 'custom'>[];
		/** Smallest interval of the minutes preset (default 5), so nothing polls every minute by accident. A value below it shows as a custom rule. */
		minMinutes?: number;
		/** How many upcoming runs the preview lists (default 5, at most 10000; 0 hides it). */
		previewCount?: number;
		/** Start of the preview (default: now). */
		previewFrom?: Date;
		/** Locale of the summary, the preview and the day names (default: the browser's). */
		locale?: string;
		/** 12-hour times in the time fields. Defaults to the locale's custom. */
		hour12?: boolean;
		/** Called with the new text after each change the user makes. */
		onchange?: (value: string) => void;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<RRuleInputLabels>;
		/** Ignored (a `.as('text')` spread may carry it). */
		type?: string;
		/** Ignored (a `.as()` spread may carry it). */
		defaultValue?: unknown;
		/** Marks the field invalid (a `.as()` spread sets it when the server reports issues). */
		'aria-invalid'?: boolean | 'true' | 'false';
	} = $props();
	// DEFAULTS has every key, the 1.85.0 optional ones (yearly, months) included
	type AllLabels = RRuleInputLabels & Required<Pick<RRuleInputLabels, 'yearly' | 'months'>>;
	const L = useLabels<AllLabels>('RRuleInput', DEFAULTS as AllLabels, () => labels);
	const id = $props.id();

	const WORKDAYS: RRuleWeekday[] = ['MO', 'TU', 'WE', 'TH', 'FR'];
	const PRESETS = ['minutes', 'hours', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly'] as const;
	/** Offered without a `presets` prop: Yearly is opt-in (`presets` including 'yearly'), so existing apps offer what they did before 1.85.0. */
	const DEFAULT_PRESETS = PRESETS.filter((p) => p !== 'yearly');
	/** The days of the month the day select offers (and -1, the last day). */
	const MONTH_DAYS = [...Array.from({ length: 31 }, (_, i) => String(i + 1)), '-1'];
	/** The ordinals the "Which" select offers. */
	const ORDINAL_VALUES = ['1', '2', '3', '4', '5', '-1'];
	/** The longest a month (1-12) can be: February has a 29th in leap years. */
	const longest = (m: number) => new Date(Date.UTC(2000, m, 0)).getUTCDate();
	const p2 = (n: number) => String(n).padStart(2, '0');
	const browserZone = () => new Intl.DateTimeFormat().resolvedOptions().timeZone;
	const h12 = $derived(hour12 ?? /h1[12]/.test(String(new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle)));

	// ───── editable state (one set of fields per preset, so switching back and forth keeps what was chosen)
	let preset = $state<RRuleInputPreset | undefined>();
	let tz = $state(untrack(() => timeZone) ?? browserZone());
	let date = '';
	let extras: Pick<RRule, 'count' | 'until' | 'wkst'> = {};
	let everyMinutes = $state(15);
	let everyHours = $state(6);
	let time = $state('09:00');
	let days = $state<string[]>(['MO']);
	/** The day of the monthly and the yearly preset, each kept apart: a day of the month, or the nth weekday. */
	type DayChoice = { by: string; day: string; nth: string; nthDay: string };
	const dayChoice = $state<{ monthly: DayChoice; yearly: DayChoice }>({ monthly: { by: 'day', day: '1', nth: '1', nthDay: 'MO' }, yearly: { by: 'day', day: '1', nth: '1', nthDay: 'MO' } });
	/** The months of the yearly preset (1-12, as strings for the chips). */
	let months = $state<string[]>(['1']);
	const dc = $derived(dayChoice[preset === 'yearly' ? 'yearly' : 'monthly']);
	/** The text this component wrote last: a different `value` comes from outside and is loaded into the fields. */
	let written: string | undefined;

	const parsed = $derived.by(() => {
		if (!value) return undefined;
		try { return parseRRule(value); } catch { return null; }
	});

	function load(v: string | undefined) {
		written = v;
		// a new rule from scratch: today, and no COUNT, UNTIL or WKST carried over
		date = '';
		extras = {};
		let r: RRule;
		try { r = parseRRule(v!); } catch { preset = v ? 'custom' : undefined; return; }
		tz = r.tzid;
		date = r.dtstart.slice(0, 10);
		extras = { count: r.count, until: r.until, wkst: r.wkst };
		const h = r.byHour?.[0] ?? +r.dtstart.slice(11, 13), m = r.byMinute?.[0] ?? +r.dtstart.slice(14, 16);
		time = `${p2(h)}:${p2(m)}`;
		const one = (a?: unknown[]) => !a || a.length === 1;
		const single = one(r.byHour) && one(r.byMinute), plain = !r.byDay && !r.byMonthDay && !r.byHour && !r.byMinute;
		const ones = (r.interval ?? 1) === 1, dayList = r.byDay?.filter((b) => !b.n).map((b) => b.day);
		const ord = r.byDay?.find((b) => b.n);
		// BYMONTH limits a rule to some months (#407): only the yearly preset has a month picker
		if (r.byMonth && r.freq !== 'YEARLY') preset = 'custom';
		else if (plain && r.freq === 'MINUTELY') { preset = 'minutes'; everyMinutes = r.interval ?? 1; }
		else if (plain && r.freq === 'HOURLY') { preset = 'hours'; everyHours = r.interval ?? 1; }
		// daily is one time a day: several hours or minutes (BYHOUR=6,18) are a custom rule, kept and editable by zone (#359)
		else if (ones && single && r.freq === 'DAILY' && !r.byDay && !r.byMonthDay) preset = 'daily';
		else if (ones && single && !r.byMonthDay && !ord && (r.freq === 'WEEKLY' || r.freq === 'DAILY') && dayList?.length === 5 && WORKDAYS.every((d) => dayList.includes(d))) preset = 'weekdays';
		else if (ones && single && r.freq === 'WEEKLY' && dayList && !ord) { preset = 'weekly'; days = dayList; }
		else if (ones && single && r.freq === 'MONTHLY' && !r.byDay && one(r.byMonthDay)) { preset = 'monthly'; Object.assign(dayChoice.monthly, { by: 'day', day: String(r.byMonthDay?.[0] ?? +r.dtstart.slice(8, 10)) }); }
		else if (ones && single && r.freq === 'MONTHLY' && !r.byMonthDay && ord && r.byDay!.length === 1) { preset = 'monthly'; Object.assign(dayChoice.monthly, { by: 'weekday', nth: String(ord.n), nthDay: ord.day }); }
		// yearly: chosen months (or DTSTART's), on one day of the month (or DTSTART's) or one nth weekday counted in the month; an
		// ordinal counted in the whole year (no BYMONTH), days in every month (BYMONTHDAY without BYMONTH) or a day or ordinal the selects
		// do not offer are custom rules
		else if (ones && single && r.freq === 'YEARLY' && !r.byDay && one(r.byMonthDay) && (r.byMonth || !r.byMonthDay) && MONTH_DAYS.includes(String(r.byMonthDay?.[0] ?? 1))) {
			preset = 'yearly';
			months = (r.byMonth ?? [+r.dtstart.slice(5, 7)]).map(String);
			Object.assign(dayChoice.yearly, { by: 'day', day: String(r.byMonthDay?.[0] ?? +r.dtstart.slice(8, 10)) });
		} else if (ones && single && r.freq === 'YEARLY' && r.byMonth && !r.byMonthDay && ord && r.byDay!.length === 1 && ORDINAL_VALUES.includes(String(ord.n))) {
			preset = 'yearly';
			months = r.byMonth.map(String);
			Object.assign(dayChoice.yearly, { by: 'weekday', nth: String(ord.n), nthDay: ord.day });
		} else preset = 'custom';
		// a shape the picker may not offer here (`presets`, `minMinutes` and the interval fields' ranges) is shown, not edited
		const offered = preset === 'custom' || (allowed ?? DEFAULT_PRESETS).includes(preset);
		const inRange = preset === 'minutes' ? everyMinutes >= minMinutes && everyMinutes <= 1440 : preset !== 'hours' || everyHours <= 168;
		if (!offered || !inRange) preset = 'custom';
	}
	load(untrack(() => value));
	$effect(() => { const v = value; untrack(() => v !== written && load(v)); });

	function build(): RRule | undefined {
		const [h, m] = time.split(':').map(Number);
		date ||= localDateTime(tz).slice(0, 10);
		const at = (hh: number, mm: number) => `${date}T${p2(hh)}:${p2(mm)}:00`;
		const base = { tzid: tz, dtstart: at(h, m), ...extras };
		const n = (x: number) => (x > 1 ? x : undefined);
		if (preset === 'minutes') return { ...base, freq: 'MINUTELY', interval: n(everyMinutes) };
		if (preset === 'hours') return { ...base, freq: 'HOURLY', interval: n(everyHours) };
		if (preset === 'daily') return { ...base, freq: 'DAILY' };
		if (preset === 'weekdays') return { ...base, freq: 'WEEKLY', byDay: WORKDAYS.map((day) => ({ day })) };
		if (preset === 'weekly') return { ...base, freq: 'WEEKLY', byDay: WEEKDAYS.filter((d) => days.includes(d)).map((day) => ({ day })) };
		if (preset === 'monthly' || preset === 'yearly') {
			const c = dayChoice[preset], freq = preset === 'monthly' ? 'MONTHLY' : 'YEARLY';
			const byMonth = preset === 'yearly' ? [...new Set(months.map(Number))].sort((a, b) => a - b) : undefined;
			return c.by === 'day' ? { ...base, freq, byMonth, byMonthDay: [+c.day] } : { ...base, freq, byMonth, byDay: [{ day: c.nthDay as RRuleWeekday, n: +c.nth }] };
		}
		// a custom rule keeps everything but the zone, which the select can change
		return parsed ? { ...parsed, tzid: tz } : undefined;
	}

	/** Writes the rule the fields describe into `value`. */
	function commit() {
		const r = build();
		if (!r) return;
		let text: string;
		// the fields cannot write a rule that never occurs (the day select offers only days of the chosen months), but never throw from an input
		try { text = formatRRule(r); } catch { return; }
		if (text === value) return;
		written = value = text;
		onchange?.(text);
	}
	/** Picks a preset. Leaving a custom rule starts afresh: today in the zone, and none of its COUNT, UNTIL or WKST. */
	function choose(p: RRuleInputPreset | undefined) {
		if (preset === 'custom') {
			date = '';
			extras = {};
		}
		preset = p;
	}
	/** A setter for a function binding: stores the field, then commits. */
	const set = <T,>(apply: (v: T) => void) => (v: T) => { apply(v); commit(); };

	// ───── options
	const presetOptions = $derived([...(allowed ?? DEFAULT_PRESETS), ...(preset === 'custom' ? (['custom'] as const) : [])].map((p) => ({ value: p, label: L[p] })));
	const zoneOptions = $derived.by(() => {
		const list = timeZones ?? [...Intl.supportedValuesOf('timeZone'), 'UTC'];
		return [...new Set([...list, tz])].map((z) => ({ value: z, label: z.replaceAll('_', ' ') }));
	});
	const dayName = (d: string, width: 'short' | 'long') => new Intl.DateTimeFormat(locale, { weekday: width, timeZone: 'UTC' }).format(Date.UTC(2024, 0, 1 + WEEKDAYS.indexOf(d as RRuleWeekday)));
	const dayChips = $derived(WEEKDAYS.map((d) => ({ value: d, label: dayName(d, 'short') })));
	const weekdayOptions = $derived(WEEKDAYS.map((d) => ({ value: d, label: dayName(d, 'long') })));
	const monthChips = $derived(Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(Date.UTC(2000, i, 1)) })));
	/** The longest of the chosen months: the yearly day select offers only days that exist in one of them (no February 30th). */
	const longestOf = (list: string[]) => Math.max(...list.map((m) => longest(+m)));
	const monthDayOptions = $derived(MONTH_DAYS.filter((d) => preset !== 'yearly' || +d <= longestOf(months)).map((d) => ({ value: d, label: d === '-1' ? L.lastDay : d })));
	const ordinalOptions = $derived(ORDINAL_VALUES.map((v) => ({ value: v, label: L.ordinal(+v) })));
	/** Sets the months of the yearly preset; a day of the month none of them has becomes the last day they can have (31 in April is 30). */
	function setMonths(v: string[]) {
		months = v;
		const most = longestOf(v);
		if (+dayChoice.yearly.day > most) dayChoice.yearly.day = String(most);
	}

	// ───── summary and preview
	const summary = $derived(parsed ? describeRRule(parsed, { locale, text: L.text }) : '');
	const showPreview = $derived(!!parsed && previewCount >= 1);
	const runs = $derived.by(() => {
		if (!showPreview) return [];
		// a rule that parses but turns out never to occur (`DAILY;INTERVAL=146097;BYMONTHDAY=31`) has no upcoming runs
		try { return nextOccurrences(parsed!, { after: previewFrom ?? new Date(), count: Math.min(Math.floor(previewCount), 10_000) }); } catch { return []; }
	});
	const runFormat = $derived(new Intl.DateTimeFormat(locale, { timeZone: parsed?.tzid, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: h12 }));

	const err = $derived(error?.trim() || issueText(issues) || (parsed === null ? L.invalid : undefined));
	const invalid = $derived(!!err || ariaInvalid(ariaInv));
	const groupName = $derived(label ? undefined : ariaLabel);
</script>

<fieldset class="tr-field rrule" aria-label={groupName} aria-describedby={describe(summary && `${id}-sum`, (err || hint) && `${id}-msg`)} {disabled} data-invalid={invalid} data-preset={preset}>
	{#if label}<legend class="tr-label">{label}{#if required}<span class="req" aria-hidden="true"> *</span>{/if}</legend>{/if}
	<div class="row">
		<Select label={L.repeat} options={presetOptions} bind:value={() => preset, set(choose)} placeholder={L.choose} searchable={false} {disabled} aria-required={required || undefined} aria-invalid={invalid || undefined} fieldClass="kind" />
		{#if preset}
			<Select label={L.timeZone} options={zoneOptions} bind:value={() => tz, set((z: string | null | undefined) => (tz = z!))} {disabled} fieldClass="zone" />
		{/if}
	</div>

	{#if preset === 'minutes' || preset === 'hours'}
		<div class="row">
			{#if preset === 'minutes'}
				<NumberInput label={L.everyMinutes} min={minMinutes} max={1440} allowEmpty={false} {disabled} bind:value={() => everyMinutes, set((v: number | string | null) => (everyMinutes = +v!))} />
			{:else}
				<NumberInput label={L.everyHours} min={1} max={168} allowEmpty={false} {disabled} bind:value={() => everyHours, set((v: number | string | null) => (everyHours = +v!))} />
			{/if}
			<TimePicker label={L.from} labels={L.time} hour12={h12} {disabled} bind:value={() => time, set((t: string | number | undefined) => (time = t ? String(t) : time))} />
		</div>
	{:else if preset === 'daily' || preset === 'weekdays' || preset === 'weekly' || preset === 'monthly' || preset === 'yearly'}
		{#if preset === 'weekly'}
			<div class="tr-label sub" aria-hidden="true">{L.days}</div>
			<ChipGroup label={L.days} options={dayChips} multiple allowEmpty={false} size="sm" bind:value={() => days, set((v: string | string[] | undefined) => (days = v as string[]))} />
		{:else if preset === 'monthly' || preset === 'yearly'}
			{#if preset === 'yearly'}
				<div class="tr-label sub" aria-hidden="true">{L.months}</div>
				<ChipGroup label={L.months} options={monthChips} multiple allowEmpty={false} size="sm" bind:value={() => months, set((v: string | string[] | undefined) => setMonths(v as string[]))} />
			{/if}
			<div class="tr-label sub" aria-hidden="true">{L.monthlyBy}</div>
			<SegmentedControl label={L.monthlyBy} size="sm" options={[{ value: 'day', label: L.byMonthDay }, { value: 'weekday', label: L.byWeekday }]} bind:value={() => dc.by, set((v: string | undefined) => (dc.by = v!))} />
		{/if}
		<div class="row">
			{#if (preset === 'monthly' || preset === 'yearly') && dc.by === 'day'}
				<Select label={L.day} options={monthDayOptions} searchable={false} {disabled} bind:value={() => dc.day, set((v: string | null | undefined) => (dc.day = v!))} fieldClass="narrow" />
			{:else if preset === 'monthly' || preset === 'yearly'}
				<Select label={L.which} options={ordinalOptions} searchable={false} {disabled} bind:value={() => dc.nth, set((v: string | null | undefined) => (dc.nth = v!))} fieldClass="narrow" />
				<Select label={L.weekday} options={weekdayOptions} searchable={false} {disabled} bind:value={() => dc.nthDay, set((v: string | null | undefined) => (dc.nthDay = v!))} fieldClass="narrow" />
			{/if}
			<TimePicker label={L.at} labels={L.time} hour12={h12} {disabled} bind:value={() => time, set((t: string | number | undefined) => (time = t ? String(t) : time))} />
		</div>
	{:else if preset === 'custom' && parsed}
		<p class="tr-hint">{L.customNote}</p>
	{/if}

	{#if summary}<p class="summary" id="{id}-sum">{summary}</p>{/if}
	{#if showPreview}
		<div class="tr-label sub" id="{id}-prev">{L.preview(previewCount)}</div>
		{#if runs.length}
			<ol class="preview" aria-labelledby="{id}-prev">
				{#each runs as run (+run)}<li><time datetime={run.toISOString()}>{runFormat.format(run)}</time></li>{/each}
			</ol>
		{:else}
			<p class="tr-hint">{L.noRuns}</p>
		{/if}
	{/if}
	{#if name}<input type="hidden" {name} value={value ?? ''} {disabled} />{/if}
	{#if err || hint}<div class="tr-hint" id="{id}-msg" data-error={!!err}>{err ?? hint}</div>{/if}
</fieldset>

<style>
	.rrule { border: 0; margin: 0; padding: 0; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
	.rrule legend { padding: 0; }
	.req { color: var(--tr-danger); }
	.row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: flex-start; }
	.row > :global(.tr-field) { min-width: 140px; }
	.row > :global(.zone) { flex: 1 1 220px; }
	.row > :global(.kind) { flex: 0 1 200px; }
	.sub { margin-bottom: -4px; }
	.summary { margin: 0; font-weight: 600; color: var(--tr-on-surface); }
	.preview { margin: 0; padding-left: 1.5em; font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); font-variant-numeric: tabular-nums; }
</style>
