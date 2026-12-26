// Type-level checks, run by `npm run check`: label sets written for an earlier release keep compiling when a release adds keys.
// Not imported anywhere: svelte-check type-checks it, and a key made required again fails the check.
import type { ComponentProps } from 'svelte';
import type { HistoricalDateInput, HistoricalDateInputLabels, RRuleInputLabels } from '@ruckc/truss-ui';
import type { RRuleText } from '@ruckc/truss-ui/rrule';
import { EDTF_TEXT, edtfRange, parseEDTF, type EdtfText, type HistoricalRangeLabelOptions, type ParseHistoricalDateOptions } from '@ruckc/truss-ui/edtf';
import { FR } from './french';

// a complete RRuleInput label set as of 1.84.0: no `yearly` or `months`, and a `text` without `yearly`, `inMonths` or `everyYears`
const { yearly: _yearly, months: _months, text, ...rest } = FR.RRuleInput;
const { yearly: _y, inMonths: _inMonths, everyYears: _everyYears, ...text184 } = text;
export const RRULE_INPUT_LABELS_184 = { ...rest, text: text184 } satisfies RRuleInputLabels;

// a full RRuleText of 1.84.0, whose `every` knows only the units of that release
const units184 = { minute: 'minute', hour: 'heure', day: 'jour', week: 'semaine', month: 'mois' } satisfies Record<'minute' | 'hour' | 'day' | 'week' | 'month', string>;
export const RRULE_TEXT_184 = { ...text184, every: (n: number, unit: keyof typeof units184) => `${n} ${units184[unit]}` } satisfies RRuleText;

// #417/#418: a complete HistoricalDateInput label set of 1.85.0, whose `text` has no `unknownMonth`, `unknownDay` or `tooEarly`
const { text: hdText, ...hdRest } = FR.HistoricalDateInput;
const { unknownMonth: _unknownMonth, unknownDay: _unknownDay, tooEarly: _tooEarly, ...hdText185 } = hdText;
export const HISTORICAL_DATE_INPUT_LABELS_185 = { ...hdRest, text: hdText185 } satisfies HistoricalDateInputLabels;

// a full EdtfText of 1.85.0: every key it had, none of the keys added since
const { unknownMonth: _m, unknownDay: _d, tooEarly: _t, ...edtfText185 } = EDTF_TEXT;
export const EDTF_TEXT_185 = { ...edtfText185 } satisfies EdtfText;

// #423/#424: a complete HistoricalDateInput label set of 1.86.0 (the French set, written for 1.86: its `text` has none of the
// historicalRangeLabel keys added since), and a full EdtfText of 1.86.0 without `same`, `pairOpen` and the lone-value keys
export const HISTORICAL_DATE_INPUT_LABELS_186 = { ...hdRest, text: { ...hdText } } satisfies HistoricalDateInputLabels;
const { same: _same, pairOpen: _pairOpen, spanStart: _ss, spanEnd: _se, lifespanStart: _ls, lifespanEnd: _le, pointStart: _ps, pointEnd: _pe, ...edtfText186 } = EDTF_TEXT;
export const EDTF_TEXT_186 = { ...edtfText186 } satisfies EdtfText;

// the options and props of 1.86.0: no clampMinYear, no emptyValue, and edtfRange / parseEDTF called as in 1.86
export const PARSE_OPTIONS_186 = { locale: 'en-US', numericOrder: 'dmy', approximate: { years: 10 }, minYear: 1, text: hdText } satisfies ParseHistoricalDateOptions;
export const RANGE_LABEL_OPTIONS_186 = { context: 'lifespan', locale: 'en-US', spaced: true, text: hdText } satisfies HistoricalRangeLabelOptions;
export const RANGE_186 = edtfRange('1850~', { years: 2 });
export const PARSED_186 = parseEDTF('1850~');
export const HISTORICAL_DATE_INPUT_PROPS_186 = { label: 'Né', locale: 'fr-FR', minYear: 1, approximate: { years: 10 }, labels: HISTORICAL_DATE_INPUT_LABELS_186 } satisfies ComponentProps<typeof HistoricalDateInput>;
