// Type-level checks, run by `npm run check`: label sets written for an earlier release keep compiling when a release adds keys.
// Not imported anywhere: svelte-check type-checks it, and a key made required again fails the check.
import type { HistoricalDateInputLabels, RRuleInputLabels } from '@ruckc/truss-ui';
import type { RRuleText } from '@ruckc/truss-ui/rrule';
import { EDTF_TEXT, type EdtfText } from '@ruckc/truss-ui/edtf';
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
