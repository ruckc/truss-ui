import { getContext, setContext } from 'svelte';
import type { EdtfApproximation } from './edtf.js';
import type { HistoricalDateInputLabels } from './components/HistoricalDateInput.svelte';

/**
 * Defaults for every `HistoricalDateInput` below a component, set with {@link setHistoricalDateDefaults} (#424). Each key is the prop of
 * the same name; a prop given to a field wins over it, also when it is `undefined` (`minYear={undefined}` lifts a default `minYear`,
 * `emptyValue={undefined}` undoes a default `''`), just as a key set to `undefined` in a nested call wins over its parent's.
 * `labels` merge key by key: the field's own `labels` over these, over `setLabels`, over `configureLabels`. Their `text` (the
 * wording of descriptions and errors) merges key by key across all four the same way, so rewording one phrase keeps the others.
 */
export type HistoricalDateDefaults = {
	/** Locale of the readable text and of month names accepted besides English (the `locale` prop). */
	locale?: string;
	/** How to read an all-numeric date such as 4/12/1921 (the `numericOrder` prop). */
	numericOrder?: 'dmy' | 'mdy';
	/** How far an approximate date reaches in the preview's span (the `approximate` prop). */
	approximate?: EdtfApproximation;
	/** The earliest year accepted (the `minYear` prop). */
	minYear?: number;
	/** Keep a date that straddles `minYear`, its range starting on 1 January of it (the `clampMinYear` prop). */
	clampMinYear?: boolean;
	/** What `value` holds when there is no date: `undefined` or `''` (the `emptyValue` prop). */
	emptyValue?: '' | undefined;
	/** Texts (the `labels` prop): merged under the field's own `labels` and over `setLabels` and `configureLabels`, key by key, `text` too. */
	labels?: Partial<HistoricalDateInputLabels>;
};

const KEY = Symbol.for('@ruckc/truss-ui:historical-date-defaults');
type Lookup = () => HistoricalDateDefaults;
const none: Lookup = () => ({});

/** Two label sets, the second winning, with their `text` merged too; either may be missing. */
export function mergeHistoricalDateLabels(under?: Partial<HistoricalDateInputLabels>, over?: Partial<HistoricalDateInputLabels>): Partial<HistoricalDateInputLabels> | undefined {
	if (!under || !over) return over ?? under;
	return { ...under, ...over, ...(under.text && over.text && { text: { ...under.text, ...over.text } }) };
}

/**
 * Sets defaults for every `HistoricalDateInput` below the calling component (call it during initialisation, e.g. in a layout or a form
 * component), so locale, approximation, labels, `minYear` and the empty value need not be passed to each field. A nested call merges over
 * its parent's (a key it sets to `undefined` wins too); a prop on a field wins over both, also an explicit `undefined`. Pass a function to follow reactive state: `setHistoricalDateDefaults(() => ({ locale }))`.
 *
 * ```svelte
 * <script>
 *   import { setHistoricalDateDefaults } from '@ruckc/truss-ui';
 *   setHistoricalDateDefaults({ locale: 'en-GB', approximate: { years: 10 }, minYear: 1, clampMinYear: true, emptyValue: '' });
 * </script>
 * ```
 */
export function setHistoricalDateDefaults(defaults: HistoricalDateDefaults | (() => HistoricalDateDefaults)): void {
	const parent = getContext<Lookup | undefined>(KEY) ?? none;
	const own = typeof defaults === 'function' ? defaults : () => defaults;
	setContext<Lookup>(KEY, () => {
		const up = parent(), mine = own();
		return { ...up, ...mine, labels: mergeHistoricalDateLabels(up.labels, mine.labels) };
	});
}

/** @internal The defaults set above the calling component, read when called. Call during component initialisation (it reads context). */
export function useHistoricalDateDefaults(): Lookup {
	return getContext<Lookup | undefined>(KEY) ?? none;
}
