import type { Column } from './types.js';

export type ExportFormat = 'csv' | 'tsv' | 'json';
/** Custom serializer, e.g. SQL `VALUES`. Receives the rows and the columns being exported. */
export type ExportSerializer<T> = (rows: T[], columns: Column<T>[]) => string;

export type ExportOptions = {
	/** Include a header line (CSV / TSV). Default true. */
	header?: boolean;
	/** Locale for the default display formatters. Defaults to the runtime locale. */
	locale?: string;
	/**
	 * Guard CSV / TSV text against spreadsheet formula injection (CWE-1236) with `guardFormula`. In CSV, each piece after a `;` is
	 * guarded as well (`x;=cmd` becomes `x;'=cmd`) and fields holding `;` are quoted, because Excel in locales whose list separator
	 * is `;` (German, French, Dutch...) splits fields there. Default true; set false only when the file goes to a program that is not
	 * a spreadsheet and must see the text exactly. JSON is never changed.
	 */
	formulaGuard?: boolean;
};

const nf = new Map<string, Intl.NumberFormat>();
const df = new Map<string, Intl.DateTimeFormat>();
function numberFormat(locale?: string) {
	const k = locale ?? '';
	let f = nf.get(k);
	if (!f) nf.set(k, (f = new Intl.NumberFormat(locale, { maximumFractionDigits: 20 })));
	return f;
}
function dateFormat(locale: string | undefined, kind: 'date' | 'datetime', utc: boolean) {
	const k = `${locale ?? ''}|${kind}|${utc}`;
	let f = df.get(k);
	if (!f) df.set(k, (f = new Intl.DateTimeFormat(locale, kind === 'date' ? { dateStyle: 'medium', timeZone: utc ? 'UTC' : undefined } : { dateStyle: 'medium', timeStyle: 'short' })));
	return f;
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})(?:[T ]00:00(?::00(?:\.0+)?)?(?:Z|[+-]00:?00)?)?$/;
const pad = (n: number) => String(n).padStart(2, '0');

/** Parse a date-ish value. `dateOnly` is true for `YYYY-MM-DD` strings (optionally with a midnight time), which carry no time zone. */
function toDate(v: unknown, type: 'date' | 'datetime'): { d: Date; dateOnly: boolean } | null {
	if (typeof v === 'string') {
		const s = v.trim();
		const m = DATE_ONLY.exec(s);
		if (m && (type === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(s))) {
			return { d: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])), dateOnly: true };
		}
	}
	const d = v instanceof Date ? v : new Date(v as string | number);
	return Number.isNaN(d.getTime()) ? null : { d, dateOnly: false };
}

/** The unambiguous (ISO 8601) form of a date / datetime value, or undefined. Date-only values never gain a time. */
export function isoValue(v: unknown, type: 'date' | 'datetime'): string | undefined {
	if (v == null || v === '') return undefined;
	const p = toDate(v, type);
	if (!p) return undefined;
	if (p.dateOnly) return p.d.toISOString().slice(0, 10);
	if (type === 'date') return `${p.d.getFullYear()}-${pad(p.d.getMonth() + 1)}-${pad(p.d.getDate())}`;
	return p.d.toISOString();
}

function safeJson(v: unknown): string {
	try { return JSON.stringify(v) ?? ''; } catch { return String(v); }
}

/**
 * The text the table shows for a cell: `Column.format` if set, otherwise the value formatted by `Column.type`
 * (numbers, dates and datetimes follow `locale`; null shows nothing). Use it inside a custom `cell` snippet to
 * fall back to the default for columns you do not customise: `{displayValue(row, column, locale)}`.
 */
export function displayValue<T>(row: T, column: Column<T>, locale?: string): string {
	const v = (row as Record<string, unknown>)[column.key];
	if (column.format) return column.format(v as never, row);
	if (v == null) return '';
	switch (column.type) {
		case 'number':
			return typeof v === 'bigint' || (typeof v === 'number' && Number.isFinite(v)) ? numberFormat(locale).format(v) : String(v);
		case 'date':
		case 'datetime': {
			const p = toDate(v, column.type);
			if (!p) return String(v);
			return dateFormat(locale, column.type, column.type === 'date' && p.dateOnly).format(p.d);
		}
		case 'json':
			return typeof v === 'string' ? v : safeJson(v);
		default:
			return typeof v === 'object' && !(v instanceof Date) ? safeJson(v) : String(v);
	}
}

/** ISO tooltip for date / datetime columns (undefined otherwise). */
export function titleValue<T>(row: T, column: Column<T>): string | undefined {
	if (column.type !== 'date' && column.type !== 'datetime') return undefined;
	return isoValue((row as Record<string, unknown>)[column.key], column.type);
}

/** Characters that make a spreadsheet read a cell as a formula (TAB and CR: it may drop them, then read what follows). */
const FORMULA_START = /^[=+\-@\t\r]/;
/** The same after leading whitespace, which a spreadsheet may trim on import: `" =1"` is guarded too. */
const FORMULA_AFTER_SPACE = /^\s+[=+\-@]/;
/** A plain number such as `-12.5`, `+3`, `1e-9` or `.5` (surrounding spaces allowed): a spreadsheet reads it as a number, never a formula. */
const PLAIN_NUMBER = /^ *[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)? *$/i;
/**
 * A number as a column's `format` may write it: one optional sign, an optional currency symbol, digits with grouping and decimal
 * separators (`,` `.` space, no-break space, narrow no-break space) and an optional trailing `%`, e.g. `-1,000`, `-$1,000`,
 * `-1.234,5`, `-12 %`. Nothing else (no second sign, `=`, `@`, `(`, `|` or letters), so it cannot hold a formula.
 */
const FORMATTED_NUMBER = /^ *[+-]? ?[$€£¥]? ?\d[\d,. \u00a0\u202f]*%? *$/;

/**
 * Guards one text value against spreadsheet formula injection (CWE-1236, OWASP "CSV Injection"): text that starts with `=`, `+`,
 * `-`, `@`, TAB or CR, or with `=`, `+`, `-` or `@` after leading whitespace, gets a leading `'`, so Excel, Sheets and LibreOffice
 * show it as text instead of running it. Numbers are returned unchanged, so they stay numbers: plain ones (`-12.5`, `+3`, `1e-9`)
 * and formatted ones (`-1,000`, `-$1,000`, `-1.234,5`, `-12 %`); `-1+1` or `-0x1F` are guarded. Quote the
 * result for the format afterwards (the `'` goes inside the quotes). DataTable's CSV and TSV use it; call it from a custom exporter
 * that writes a format a spreadsheet opens.
 */
export function guardFormula(text: string): string {
	return (FORMULA_START.test(text) || FORMULA_AFTER_SPACE.test(text)) && !PLAIN_NUMBER.test(text) && !FORMATTED_NUMBER.test(text) ? `'${text}` : text;
}

/**
 * Plain text for export: `Column.format` when given, otherwise the raw value (ISO dates, un-grouped numbers, JSON).
 * `guard` applies `guardFormula` to text; a raw number (or bigint) is a number and never guarded.
 */
function exportText<T>(row: T, c: Column<T>, guard: boolean): string {
	const v = (row as Record<string, unknown>)[c.key];
	const g = (s: string) => (guard ? guardFormula(s) : s);
	if (c.format) return g(c.format(v as never, row));
	if (v == null) return '';
	if (c.type === 'date' || c.type === 'datetime') return g(isoValue(v, c.type) ?? String(v));
	if (typeof v === 'number' || typeof v === 'bigint') return String(v);
	if (v instanceof Date) return v.toISOString();
	if (typeof v === 'object') return g(safeJson(v));
	return g(String(v));
}

/** RFC 4180: quote a field holding a quote, delimiter, CR or LF (or `extra`); double embedded quotes. */
function field(s: string, delim: string, extra?: string) {
	return s.includes('"') || s.includes(delim) || s.includes('\n') || s.includes('\r') || (!!extra && s.includes(extra)) ? `"${s.replaceAll('"', '""')}"` : s;
}

/**
 * Excel in locales whose list separator is `;` (German, French, Dutch...) splits an unquoted CSV field at `;`, so `x;=cmd` opens
 * as two cells and the second runs. Each piece after a `;` is guarded like a field of its own (`x;'=cmd`).
 */
const guardPieces = (s: string) => (s.includes(';') ? s.split(';').map((p, i) => (i ? guardFormula(p) : p)).join(';') : s);

function delimited<T>(rows: T[], columns: Column<T>[], delim: string, eol: string, opts: ExportOptions) {
	const guard = opts.formulaGuard !== false;
	// CSV only: TSV is never split at `;`. Fields holding `;` are quoted too, so such an Excel keeps them whole.
	const semi = guard && delim === ',';
	const cell = (s: string) => field(semi ? guardPieces(s) : s, delim, semi ? ';' : undefined);
	const lines: string[] = [];
	if (opts.header !== false) lines.push(columns.map((c) => cell(guard ? guardFormula(c.header) : c.header)).join(delim));
	for (const r of rows) lines.push(columns.map((c) => cell(exportText(r, c, guard))).join(delim));
	return lines.join(eol);
}

/** CSV per RFC 4180 (comma separated, CRLF line breaks, no trailing newline). Text is guarded with `guardFormula` unless `formulaGuard: false`. */
export const toCsv = <T>(rows: T[], columns: Column<T>[], opts: ExportOptions = {}) => delimited(rows, columns, ',', '\r\n', opts);
/** Tab separated, spreadsheet-friendly: fields with tabs, quotes or line breaks are quoted the way Excel and Sheets expect. Text is guarded with `guardFormula` unless `formulaGuard: false`. */
export const toTsv = <T>(rows: T[], columns: Column<T>[], opts: ExportOptions = {}) => delimited(rows, columns, '\t', '\n', opts);
/** JSON array of objects keyed by column key. Values keep their type (numbers stay numbers; dates become ISO strings); `Column.format` is not applied. */
export function toJson<T>(rows: T[], columns: Column<T>[]): string {
	const out = rows.map((r) => {
		const o: Record<string, unknown> = {};
		for (const c of columns) {
			const v = (r as Record<string, unknown>)[c.key];
			o[c.key] = (c.type === 'date' || c.type === 'datetime') && v != null ? (isoValue(v, c.type) ?? v) : (v ?? null);
		}
		return o;
	});
	return JSON.stringify(out, null, 2);
}

/** Serialize rows with the given columns. Pure: no DOM, no clipboard. */
export function serializeRows<T>(rows: T[], columns: Column<T>[], format: ExportFormat | ExportSerializer<T>, opts: ExportOptions = {}): string {
	if (typeof format === 'function') return format(rows, columns);
	return format === 'csv' ? toCsv(rows, columns, opts) : format === 'tsv' ? toTsv(rows, columns, opts) : toJson(rows, columns);
}
