<script module lang="ts">
	import type { EdtfText } from '../edtf.js';
	export type HistoricalDateInputLabels = {
		/**
		 * The preview of how the text was read: the description and, for a fuzzy date, the span it covers when it adds something ("Understood
		 * as: about 1850 (1845–1855)", but "Understood as: about 1990" when `approximate` does not widen it).
		 */
		understood: (description: string, span?: string) => string;
		/** Accessible name of the button that shows the accepted forms, and the heading of that list. */
		help: string;
		/** First line of the list of accepted forms. */
		helpIntro: string;
		/** Accepted form: exact dates. */
		helpExact: string;
		/** Accepted form: approximate dates. */
		helpApproximate: string;
		/** Accepted form: uncertain dates. */
		helpUncertain: string;
		/** Accepted form: seasons and quarters. */
		helpSeason: string;
		/** Accepted form: decades and centuries. */
		helpDecade: string;
		/** Accepted form: ranges. */
		helpRange: string;
		/** Accepted form: open ranges. */
		helpOpen: string;
		/** Accepted form: EDTF itself. */
		helpEdtf: string;
		/** Placeholder of the empty field (when no `placeholder` is given). */
		placeholder: string;
		/**
		 * The issue of a value given to the field that is not EDTF but reads as a date (a legacy "abt 1850"), from the text: the field
		 * asks the user to check how it was understood and confirm it (Enter, or an edit) before a form can be submitted.
		 */
		notStandard: (text: string) => string;
		/** Wording of the description and of the error messages (see `EdtfText` in `@ruckc/truss-ui/edtf`); missing keys keep the English. */
		text: Partial<EdtfText>;
	};
	const DEFAULTS: HistoricalDateInputLabels = {
		understood: (d, s) => (s ? `Understood as: ${d} (${s})` : `Understood as: ${d}`),
		help: 'Accepted forms',
		helpIntro: 'Type the date as you would write it:',
		helpExact: 'Exact: 12 March 1850, March 1850, 1850, 1850-03-12',
		helpApproximate: 'Approximate: c. 1850, circa 1850, about 1850, ca 1850, roughly 1850',
		helpUncertain: 'Uncertain: 1850?, probably 1850, likely 1850',
		helpSeason: 'Seasons, as words: spring 1921, summer, autumn or fall, winter; Q1 1921',
		helpDecade: 'Decades and centuries: 1850s, 19th century',
		helpRange: 'Ranges: 1850-1855, 1850-55, 1850 to 1855, between 1850 and 1855',
		helpOpen: 'Open ranges: before 1900, after 1900, by 1900, since 1900, 1900 onwards',
		helpEdtf: 'EDTF: 1850~, 185X, 1850/1855, ../1900',
		placeholder: 'e.g. c. 1850, spring 1921 or 1850s',
		notStandard: (t) => `"${t}" is not saved as a standard date yet: check how it was understood, then press Enter to save it.`,
		text: {}
	};
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import type { HTMLAttributes, HTMLInputAttributes } from 'svelte/elements';
	import { resolveLabels, useLabels } from '../labels.js';
	import Button from './Button.svelte';
	import { ariaInvalid, describe, issueText, type FieldIssue } from '../field.js';
	import { edtfRange, formatDateRange, formatEDTF, isEDTF, parseHistoricalDate, type EdtfApproximation, type HistoricalDate, type HistoricalDateError } from '../edtf.js';
	import { mergeHistoricalDateLabels, useHistoricalDateDefaults, type HistoricalDateDefaults } from '../historical-date-defaults.js';

	/**
	 * A free-text field for fuzzy historical dates that stores EDTF (ISO 8601-2): "c. 1850" is `1850~`, "spring 1921" `1921-21`,
	 * "1850s" `185X`, "1850 to 1855" or "1850-55" `1850/1855`, "before 1900" `../1899` and "by 1900" `../1900`. A live preview under the field says how the text was
	 * read ("Understood as: about 1850 (1845–1855)", announced politely), a help button lists the accepted forms, and text that cannot be
	 * read shows an inline error once the field is left. The bound `value` is the EDTF string; the field shows it as readable text. Read
	 * and sort values on a server with `parseHistoricalDate`, `formatEDTF` and `edtfRange` from `@ruckc/truss-ui/edtf`.
	 *
	 * A `value` that is not EDTF is never rewritten on load: one that reads as a date (a legacy "abt 1850") shows as typed, with how it
	 * was understood and an issue asking to confirm it, and blocks a native submit until the user presses Enter or edits it (then the EDTF
	 * is written and `onchange` called); one that does not read shows its error. The qualifier and range words are English.
	 *
	 * `value` is `undefined` (or `emptyValue`) both for an empty field and for text that cannot be read: `bind:valid` (or `onvalidity`)
	 * tells them apart, for a form that submits from script with `novalidate` and so never sees the browser's validation.
	 *
	 * `setHistoricalDateDefaults({ locale, approximate, labels, minYear, emptyValue, ... })` in a parent component sets defaults for every field
	 * below it; a prop on the field wins, also an explicit `undefined` (`minYear={undefined}` for no limit, `emptyValue={undefined}`).
	 *
	 * An error shows once the field is left, without moving what follows the field: while there is text that cannot be read, the line the
	 * error will take is kept free (invisible), so a click on a button below the field (Save) lands on it on the first press.
	 *
	 * `class` and any other attribute (`data-testid`, `id`, `aria-*`, ...) go to the `<input>`; `fieldClass` and `fieldAttrs` go to the outer `.tr-field` `<div>`.
	 */
	let {
		value = $bindable(),
		valid = $bindable(),
		label,
		ariaLabel,
		hint,
		error,
		issues,
		name,
		disabled = false,
		required = false,
		size = 'md',
		placeholder,
		// locale, numericOrder, approximate, minYear, clampMinYear and emptyValue stay in `rest`: whether the field was given one, even
		// `undefined`, decides whether it wins over setHistoricalDateDefaults (see `own`), and a destructured prop cannot tell
		onchange,
		onvalidity,
		labels,
		fieldClass,
		fieldAttrs,
		type: _t,
		defaultValue: _dv,
		'aria-invalid': ariaInv,
		...rest
	}: Omit<HTMLInputAttributes, 'value' | 'size' | 'children' | 'oninput' | 'onchange' | 'type' | 'defaultValue' | 'placeholder' | 'required' | 'disabled' | 'name'> & {
		/** The date as EDTF (`1850~`, `1921-21`, `185X`, `1850/1855`, `../1900`...), or `emptyValue` (`undefined` by default) while the field is empty or cannot be read. Bindable. */
		value?: string;
		/**
		 * Whether the text can be saved, kept up to date as the user types (bindable, read-only: what you pass is replaced): `true` when the
		 * field is empty (and not `required`) or its text was understood, `false` when there is text that was not understood (unreadable,
		 * ambiguous, a date that does not exist, too early for `minYear`), a value from outside that is not EDTF yet and awaits confirmation,
		 * or a `required` field is empty. `value` is `undefined` both for an empty field and for unreadable text: check `valid` before saving
		 * a form that submits from script (`novalidate`), where the browser does not block the submit. `error` and `issues` do not change it.
		 */
		valid?: boolean;
		label?: string;
		/** Accessible name when no visible `label` is shown. */
		ariaLabel?: string;
		/** Help text under the field. */
		hint?: string;
		error?: string;
		/** Validation issues (SvelteKit remote `form()`: `issues={f.born.issues()}`). Shown as the error text; the control gets `aria-invalid` and `aria-describedby`. `error` wins when both are set. */
		issues?: FieldIssue[];
		/** Form field name. A hidden `<input>` carries the EDTF string, so a native form post submits that rather than the typed text. */
		name?: string;
		disabled?: boolean;
		/** Marks the field required (native `required` on the text input). */
		required?: boolean;
		size?: 'sm' | 'md' | 'lg';
		placeholder?: string;
		/**
		 * Locale of the readable text and of month names accepted besides English. Default: that of `setHistoricalDateDefaults`, else the
		 * browser's, once mounted; the server and the first render in the browser use `en-US`, so hydration matches whatever the server's
		 * locale is. Give one for text that never changes.
		 */
		locale?: string;
		/** How to read an all-numeric date such as 4/12/1921 (`dmy` or `mdy`). Default: that of `setHistoricalDateDefaults`, else the order of `locale` (month first in `en-US`). */
		numericOrder?: 'dmy' | 'mdy';
		/** How far an approximate date reaches in the preview's span (default: that of `setHistoricalDateDefaults`, else 5 years, 1 month or 7 days, by its precision; 0 for none). The value stays plain EDTF (`1850~`). */
		approximate?: EdtfApproximation;
		/** The earliest year accepted: text whose range starts earlier is an error (see `minYear` of `parseHistoricalDate`). `1` refuses year 0. Default: that of `setHistoricalDateDefaults`, else none. */
		minYear?: number;
		/**
		 * With `minYear`, keep a date that straddles it (`1st century`, `000X` with `minYear: 1`) instead of refusing it: its range starts
		 * on 1 January of `minYear`; a date wholly before it is still an error (see `clampMinYear` of `parseHistoricalDate`). Default: that of
		 * `setHistoricalDateDefaults`, else `false`.
		 */
		clampMinYear?: boolean;
		/**
		 * What `value` (and `onchange`) holds when there is no date (an empty field, or text that cannot be read): `undefined` or `''`, for a
		 * form model that keeps "no date" as an empty string. A `value` of `''` or `undefined` from outside is an empty field either way.
		 * Default: that of `setHistoricalDateDefaults`, else `undefined`.
		 */
		emptyValue?: '' | undefined;
		/**
		 * Called with the new EDTF value (or `undefined`) when an edit is committed (the field is left, Enter pressed, or Escape undoes the
		 * edits) and the value differs from the one last reported, not on every keystroke: "1850" is not reported as `0185` on its way.
		 * `bind:value` follows the typing (and the hidden input with it).
		 */
		onchange?: (value: string | undefined) => void;
		/** Called with `valid` (see there) once mounted and then each time it changes, as the user types. */
		onvalidity?: (valid: boolean) => void;
		/**
		 * Replaces the built-in texts (translation). Missing keys keep those of `setHistoricalDateDefaults`, `setLabels` and `configureLabels`
		 * (in that order) and then the built-in ones; `text` merges key by key through the same layers.
		 */
		labels?: Partial<HistoricalDateInputLabels>;
		/** Extra class for the outer `.tr-field` wrapper `<div>`. */
		fieldClass?: string;
		/** Attributes for the outer `.tr-field` wrapper `<div>`. */
		fieldAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'>;
		/** Ignored (a `.as('text')` spread may carry it). */
		type?: string;
		/** Ignored: a `.as()` spread carries it, but `value` is the source of truth. */
		defaultValue?: unknown;
		/** Marks the field invalid (a `.as()` spread sets it when the server reports issues). */
		'aria-invalid'?: boolean | 'true' | 'false';
	} = $props();
	/** What `setHistoricalDateDefaults` set above this field: each prop wins over it. */
	const D = useHistoricalDateDefaults();
	/** The props a field can take from `setHistoricalDateDefaults`; they are not passed on to the `<input>`. */
	const OWN = ['locale', 'numericOrder', 'approximate', 'minYear', 'clampMinYear', 'emptyValue'] as const;
	/**
	 * A prop the field was given wins over the defaults, also when it is `undefined` (`minYear={undefined}` lifts a default `minYear`,
	 * `emptyValue={undefined}` undoes a default `''`), as a key set to `undefined` in a nested `setHistoricalDateDefaults` does.
	 */
	const own = <K extends (typeof OWN)[number]>(k: K): HistoricalDateDefaults[K] => (k in rest ? (rest as HistoricalDateDefaults)[k] : D()[k]);
	/** The attributes for the `<input>`: `rest` without the props above. */
	const attrs = $derived(Object.fromEntries(Object.entries(rest).filter(([k]) => !(OWN as readonly string[]).includes(k))) as typeof rest);
	const ownLabels = () => mergeHistoricalDateLabels(D().labels, labels);
	const L = useLabels('HistoricalDateInput', DEFAULTS, ownLabels);
	/** `setLabels` over `configureLabels`, without this field's labels and the defaults' (whose `text` would replace theirs whole). */
	const app = useLabels('HistoricalDateInput', { text: {} as Partial<EdtfText> }, () => undefined);
	/**
	 * The wording of descriptions and errors, merged key by key across every layer: the field's `labels.text` over the defaults'
	 * (`setHistoricalDateDefaults`) over `setLabels`' over `configureLabels`', so a context that rewords one phrase keeps the app's others.
	 */
	const words = $derived<Partial<EdtfText>>({ ...resolveLabels('HistoricalDateInput', { text: {} as Partial<EdtfText> }).text, ...app.text, ...ownLabels()?.text });
	const numeric = $derived(own('numericOrder'));
	const approx = $derived(own('approximate'));
	const min = $derived(own('minYear'));
	const clamp = $derived(own('clampMinYear'));
	const empty = $derived(own('emptyValue'));
	const uid = $props.id();
	const id = $derived(rest.id ?? uid);

	let input = $state<HTMLInputElement>();
	/** Mounted: the browser's locale applies from now on. Until then the server and the hydrating render agree on `en-US`. */
	let mounted = $state(false);
	$effect(() => { mounted = true; });
	const loc = $derived(own('locale') ?? (mounted ? undefined : 'en-US'));
	let text = $state('');
	/** The text shown for the value last loaded or normalised: it is not read again (a translated description may not parse back). */
	let shown = '';
	/** The value `shown` describes: typing back to the same text while the value is another one reads the text again. */
	let shownFor: string | undefined;
	const show = (t: string, v: string | undefined) => { text = shown = t; shownFor = v; };
	/** The value this component wrote last: a different `value` comes from outside and is shown as readable text. */
	let written: string | undefined;
	/** Errors show once the field was left or Enter pressed, not while the first characters are typed. */
	let touched = $state(false);
	let helpOpen = $state(false);
	/** The value when the field took focus, for Escape. */
	let focusValue: string | undefined;
	/** The value `onchange` last reported (or that came from outside): a commit reports a different one. */
	let reported: string | undefined;
	/** The value came from outside and is not EDTF: it is shown and flagged, never rewritten, until the user confirms or edits it. */
	let unsaved = $state(false);

	const readable = (v: string) => formatEDTF(v, loc, words);
	function load(v: string | undefined) {
		written = reported = v;
		show(v ? readable(v) : '', v);
		unsaved = touched = !!v && !isEDTF(v);
	}
	load(untrack(() => value));
	$effect(() => { const v = value; untrack(() => v !== written && load(v)); });
	// the locale changed (the browser's after mount, or the prop): the readable text follows unless the user is editing it
	$effect(() => {
		void loc;
		untrack(() => { if (text === shown && value === shownFor && value && isEDTF(value)) show(readable(value), value); });
	});

	const result = $derived.by((): HistoricalDate | HistoricalDateError | undefined => {
		if (!text.trim()) return undefined;
		const options = { locale: loc, text: words, numericOrder: numeric, approximate: approx, minYear: min, clampMinYear: clamp };
		if (text === shown && value === shownFor && value && isEDTF(value)) {
			try {
				return { ok: true, edtf: value, range: edtfRange(value, options), description: shown };
			} catch {
				// a stored value too early for minYear (by the year it names, not widened for approximation, as parseHistoricalDate checks it): its
				// error (read from the value, as the shown text may be a translation)
				return parseHistoricalDate(value, options);
			}
		}
		return parseHistoricalDate(text, options);
	});
	const good = $derived(result?.ok ? result : undefined);
	/**
	 * A fuzzy value (unspecified digits, a season, an approximate date that `approximate` widens) also shows the span it covers, when that
	 * adds something: not "about 1990 (1990)" with no widening, nor "1850 (1850)" for `1850-XX`.
	 */
	const span = $derived.by(() => {
		if (!good?.range.earliest || !good.range.latest) return undefined;
		const { earliest, latest } = good.range;
		const widened = () => { const r = edtfRange(good.edtf, { approximate: { years: 0, months: 0, days: 0 }, minYear: min, clampMinYear: clamp }); return r.earliest !== earliest || r.latest !== latest; };
		const fuzzy = /X/.test(good.edtf) || good.edtf.split('/').some((p) => /^[\dX]{4}-(2[1-9]|3\d|4[01])\b/.test(p)) || (/[~%]/.test(good.edtf) && widened());
		const s = fuzzy ? formatDateRange(earliest, latest, loc, words) : undefined;
		return s && !good.description.includes(s) ? s : undefined;
	});
	const preview = $derived(good ? L.understood(good.description, span) : '');
	/** What keeps a form from being submitted: text that was not understood, or a value from outside that is not EDTF yet. */
	const parseError = $derived(result && !result.ok ? result.message : unsaved && good ? L.notStandard(text) : undefined);
	const err = $derived(error?.trim() || issueText(issues) || (touched ? parseError : undefined));
	/**
	 * The messages the line under the field may show and is not showing (the parse error before the field is left, the hint while an error
	 * shows): kept there invisible, so the line is as tall as any of them and the content below does not move when the error appears (#424).
	 */
	const reserved = $derived([hint, parseError].filter((t) => t && t !== (err ?? hint)));
	const invalid = $derived(!!err || ariaInvalid(ariaInv));

	// `valid` and `onvalidity`: whether the text can be saved, also when no browser validation runs (a form submitted from script)
	const isValid = $derived(!parseError && !(required && !text.trim()));
	valid = untrack(() => isValid);
	let validReported: boolean | undefined;
	$effect.pre(() => {
		const v = isValid;
		if (valid !== v) valid = v;
		untrack(() => { if (validReported !== v) { validReported = v; onvalidity?.(v); } });
	});

	// a form cannot be submitted with text that was not understood: the browser shows the message
	const validity = () => input?.setCustomValidity(parseError ?? '');
	$effect(validity);

	// the screen-reader copy of the preview: only for what the user typed (not a value already there on load), after a pause in typing
	let live = $state('');
	let typed = $state(false);
	$effect(() => {
		const next = !typed ? '' : preview || (touched ? (parseError ?? '') : '');
		const t = setTimeout(() => (live = next), 500);
		return () => clearTimeout(t);
	});

	function set(v: string | undefined) {
		written = v;
		if (v !== value) value = v;
	}
	/**
	 * Reports the value to `onchange` when it differs from the one last reported. `''` and `undefined` are both "no date": a field loaded
	 * with `undefined` whose `emptyValue` is `''` reports nothing when it is left empty, or with text that cannot be read.
	 */
	function commit() {
		if (value === reported || (!value && !reported)) return;
		reported = value;
		onchange?.(value);
	}
	function onInput(e: Event & { currentTarget: HTMLInputElement }) {
		text = e.currentTarget.value;
		typed = true;
		unsaved = false;
		set(result?.ok ? result.edtf : empty);
	}
	/** Leaving the field (or Enter): show any error, write a value that was understood as its readable text, and report it. */
	function settle(confirm = false) {
		touched = true;
		// a value from outside that is not EDTF is saved only when the user confirms it (Enter), not by passing through the field
		if (unsaved && confirm && good) {
			const read = good;
			unsaved = false;
			set(read.edtf);
			show(read.description, read.edtf);
		} else if (!unsaved && good && (text !== shown || value !== shownFor)) show(good.description, good.edtf);
		commit();
		validity(); // now, so the Enter that confirms can also submit
	}
</script>

<div {...fieldAttrs} class={['tr-field', 'hdate', fieldClass, fieldAttrs?.class]}>
	{#if label}<label class="tr-label" for={id}>{label}{#if required}<span class="req" aria-hidden="true"> *</span>{/if}</label>{/if}
	<div class="tr-control" data-trail="true" data-size={size} data-invalid={invalid} data-disabled={disabled}>
		<input
			autocomplete="off" spellcheck="false" {...attrs} class={['tr-bare', rest.class]} {id} type="text" bind:this={input} value={text} {disabled} {required}
			placeholder={placeholder ?? L.placeholder} aria-label={label ? undefined : ariaLabel} aria-invalid={invalid || undefined}
			aria-describedby={describe(rest['aria-describedby'], good && `${id}-preview`, helpOpen && `${id}-help`, (err || hint) && `${id}-msg`)}
			oninput={onInput}
			onfocus={(e) => { focusValue = value; rest.onfocus?.(e); }}
			onblur={(e) => { settle(); rest.onblur?.(e); }}
			onkeydown={(e) => {
				if (e.key === 'Enter') settle(true);
				else if (e.key === 'Escape' && (value !== focusValue || text !== shown)) {
					// undo the edits since the field took focus
					e.preventDefault();
					e.stopPropagation();
					set(focusValue);
					commit();
					load(focusValue);
				}
				rest.onkeydown?.(e);
			}}
		/>
		<Button variant="minimal" intent="neutral" size="sm" icon="help" aria-label={L.help} aria-expanded={helpOpen} aria-controls={helpOpen ? `${id}-help` : undefined} {disabled} onclick={() => (helpOpen = !helpOpen)} />
	</div>
	<div class="preview" id="{id}-preview" data-empty={!preview}>{preview}</div>
	<div class="tr-visually-hidden" role="status" aria-live="polite" aria-atomic="true">{live}</div>
	{#if helpOpen}
		<div class="help" id="{id}-help" role="region" aria-label={L.help}>
			<p>{L.helpIntro}</p>
			<ul>
				<li>{L.helpExact}</li>
				<li>{L.helpApproximate}</li>
				<li>{L.helpUncertain}</li>
				<li>{L.helpSeason}</li>
				<li>{L.helpDecade}</li>
				<li>{L.helpRange}</li>
				<li>{L.helpOpen}</li>
				<li>{L.helpEdtf}</li>
			</ul>
		</div>
	{/if}
	{#if name}<input type="hidden" {name} value={value ?? ''} {disabled} />{/if}
	{#if err || hint || reserved.length}
		<div class="msg">
			{#if err || hint}<div class="tr-hint" id="{id}-msg" data-error={!!err}>{err ?? hint}</div>{/if}
			{#each reserved as t}<div class="reserve" aria-hidden="true">{t}</div>{/each}
		</div>
	{/if}
</div>

<style>
	.req { color: var(--tr-danger); }
	.tr-control[data-size='sm'] { min-height: var(--tr-control-h-sm); font-size: var(--tr-text-sm); }
	.tr-control[data-size='lg'] { min-height: var(--tr-control-h-lg); }
	.preview { margin-top: 4px; font-size: var(--tr-text-sm); color: var(--tr-on-surface); }
	.preview[data-empty='true'] { display: none; }
	.help { margin-top: 6px; padding: 8px 10px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm); background: var(--tr-surface-container-low); font-size: var(--tr-text-sm); color: var(--tr-on-surface); }
	.help p { margin: 0 0 4px; }
	.help ul { margin: 0; padding-left: 1.25em; }
	/* the shown message and the reserved ones share one cell: the line is as tall as the tallest, shown or not */
	.msg { display: grid; }
	.msg > * { grid-area: 1 / 1; min-width: 0; }
	.reserve { visibility: hidden; margin-top: 4px; font-size: var(--tr-text-sm); }
</style>
