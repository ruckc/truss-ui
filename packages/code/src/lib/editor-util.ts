import type { CodeMarker, CompletionContext, CompletionItem, CompletionKind, MarkerSeverity } from './types.js';

type Provide = (ctx: CompletionContext) => CompletionItem[] | undefined | Promise<CompletionItem[] | undefined>;
/** The `completions` prop: a provider function, or one with the characters that open suggestions when typed. */
export type CompletionsOption = Provide | { provide: Provide; triggerCharacters?: string[] };

/** The provider and trigger characters of a `completions` prop. */
export const completionProvider = (c: CompletionsOption | undefined): { provide: Provide; triggerCharacters?: string[] } | undefined => (typeof c === 'function' ? { provide: c } : c);

/** Monaco's `MarkerSeverity` enum (numeric), passed in so these helpers stay independent of the Monaco bundle. */
export interface SeverityEnum { Error: number; Warning: number; Info: number; Hint: number }

export const markerSeverity = (s: MarkerSeverity, e: SeverityEnum): number => (s === 'error' ? e.Error : s === 'warning' ? e.Warning : s === 'hint' ? e.Hint : e.Info);

/** Column just past the word that starts at `col` (1-based) in `lineText`; one column when there is no word there. */
export function wordEnd(lineText: string, col: number): number {
	const m = /^[\w$]+/.exec(lineText.slice(col - 1));
	return col + (m ? m[0].length : 1);
}

/** A `CodeMarker` as Monaco's `IMarkerData`. */
export function toMonacoMarker(m: CodeMarker, sev: SeverityEnum, lineText = '') {
	const endLineNumber = m.endLine ?? m.line;
	return {
		severity: markerSeverity(m.severity, sev),
		message: m.message,
		startLineNumber: m.line,
		startColumn: m.col,
		endLineNumber,
		endColumn: m.endCol ?? (endLineNumber === m.line ? wordEnd(lineText, m.col) : 1),
		...(m.source ? { source: m.source } : {}),
		...(m.code ? { code: m.code } : {})
	};
}

/** Monaco's `CompletionItemKind` entries used here. */
export type KindEnum = Record<'Text' | 'Keyword' | 'Function' | 'Method' | 'Variable' | 'Field' | 'Class' | 'Interface' | 'Module' | 'Property' | 'Constant' | 'Snippet' | 'Value', number>;

export function completionKind(k: CompletionKind | undefined, e: KindEnum): number {
	switch (k) {
		case 'keyword': return e.Keyword;
		case 'function': return e.Function;
		case 'method': return e.Method;
		case 'variable': return e.Variable;
		case 'field': case 'column': return e.Field;
		case 'class': case 'table': return e.Class;
		case 'interface': return e.Interface;
		case 'module': return e.Module;
		case 'property': return e.Property;
		case 'constant': return e.Constant;
		case 'snippet': return e.Snippet;
		case 'value': return e.Value;
		default: return e.Text;
	}
}

/** A `CompletionItem` as Monaco's suggestion for the word range `range`. `snippetRule` is `CompletionItemInsertTextRule.InsertAsSnippet`. */
export function toMonacoCompletion(item: CompletionItem, kinds: KindEnum, range: { startLineNumber: number; endLineNumber: number; startColumn: number; endColumn: number }, snippetRule: number) {
	return {
		label: item.label,
		kind: completionKind(item.kind, kinds),
		insertText: item.insertText ?? item.label,
		range,
		...(item.detail ? { detail: item.detail } : {}),
		...(item.documentation ? { documentation: item.documentation } : {}),
		...(item.sortText ? { sortText: item.sortText } : {}),
		...(item.snippet ? { insertTextRules: snippetRule } : {})
	};
}
