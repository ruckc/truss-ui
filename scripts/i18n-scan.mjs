// Finds the literal English strings that a user can see or hear in the library sources (#274), and compares them with
// scripts/i18n-baseline.json (file -> list of strings).
//
//   node scripts/i18n-scan.mjs            fails if a file has a string the baseline does not list (a new hard-coded string: route it through
//                                         `labels`, see src/lib/labels.ts) or the baseline lists a string that no longer exists (a stale entry:
//                                         a converted component must leave the baseline: run --update)
//   node scripts/i18n-scan.mjs --update   rewrites the baseline from the sources
//   node scripts/i18n-scan.mjs --list     prints what it finds, per file
//
// What counts: attribute values (aria-label, aria-roledescription, title, placeholder, alt, label-ish props of child components such as
// `label="Close"` or `emptyText="No results"`), visible text nodes with letters, and string literals passed to announce / toast / live-region
// helpers or assigned to announcement-like variables, plus prose strings built in `.ts` helpers. What does not: DEFAULTS label objects,
// CSS, class names, data-*, test ids, icon names, comments, `console.*`, `throw` and other developer-facing messages.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'svelte/compiler';
// TS 7 ships no classic compiler API; this is the TS team's compatibility package
import ts from '@typescript/typescript6';

const ROOTS = ['src/lib', ...readdirSync('packages').map((p) => `packages/${p}/src/lib`)];
const BASELINE = 'scripts/i18n-baseline.json';

// attributes that carry user-facing text on a plain element
const ELEMENT_ATTRS = new Set(['aria-label', 'aria-roledescription', 'aria-description', 'aria-placeholder', 'aria-valuetext', 'title', 'placeholder', 'alt']);
// props of components (and the camelCase spellings): label-ish names
const COMPONENT_PROP = /^(aria-label|aria-roledescription|aria-description|aria-valuetext|ariaLabel|ariaRoledescription|ariaDescription|title|placeholder|alt|label|tooltip|description|hint|caption|text|message|emptyText|helperText|errorText|[a-z]+Label|[a-z]+Text|[a-z]+Message)$/;
// object keys whose string values are shown or announced
const LABEL_KEYS = new Set(['label', 'title', 'ariaLabel', 'aria-label', 'placeholder', 'text', 'message', 'description', 'hint', 'caption', 'tooltip', 'heading', 'emptyText', 'summary', 'announce', 'announcement']);
// callees whose arguments are announced / toasted
const ANNOUNCE_CALL = /^(announce|announcement|toast|notify|speak|say|liveRegion|setLive|addToast|showToast|pushToast|flash|alert)$/i;
// variables that hold announced text
const ANNOUNCE_VAR = /^(announce|announcement|announced|liveText|liveMessage|statusText|srText|spoken|feedback)$/i;
const SKIP_CALL = /^(labelFor|useLabels|resolveLabels|configureLabels|setLabels|Error|TypeError|RangeError)$/;
// files whose strings are data, not interface text (token lists, proper names)
const SKIP_FILES = /(^|\/)(highlight|formatted)\.ts$/;
const SKIP_ELEMENTS = new Set(['style', 'script', 'code', 'pre', 'kbd']);

const clean = (s) => s.replace(/\s+/g, ' ').trim();
/** A standalone word of two letters or more (not glued to a placeholder or a unit such as `px`). */
const hasWord = (s) => /(^|[\s(–—])[A-Za-z]{2,}(?=[\s.,:;!?)…]|$)/.test(s.replace(/\{\}/g, '\u0000'));
const letters = (s) => /[A-Za-z]{2,}/.test(s.replace(/\{\}/g, ' '));
/** A lowercase token with no space: an id, a CSS value, an event or an icon name, not prose. */
const technical = (s) => /^[a-z0-9_.:/#{}@-]+$/.test(s);
/** A key combination as the `shortcut` props take it (`mod+shift+h`): the hint shown for it is made of translated key names. */
const KEYS = /^(?:mod|ctrl|alt|shift|meta)\+\S+$/;

/** The literal strings an expression can evaluate to (`a ? 'x' : 'y'`, `` `n {} items` ``, `v ?? 'x'`). */
function exprStrings(node) {
	if (!node) return [];
	switch (node.type) {
		case 'Literal': return typeof node.value === 'string' ? [node.value] : [];
		case 'TemplateLiteral': return [node.quasis.map((q) => q.value.cooked).join('{}')];
		case 'ConditionalExpression': return [...exprStrings(node.consequent), ...exprStrings(node.alternate)];
		case 'LogicalExpression': return [...exprStrings(node.left), ...exprStrings(node.right)];
		case 'TSAsExpression': case 'TSNonNullExpression': return exprStrings(node.expression);
		default: return [];
	}
}

// ───────────────────────── TypeScript (script blocks and .ts files)
// A `*_DEFAULTS` / `*Labels` object is the label table itself. A `LABELS` / `WORDS` array of plain strings is not (it is shown as is): it is scanned.
const isLabelsDecl = (node) =>
	ts.isVariableDeclaration(node) && ((ts.isIdentifier(node.name) && (/(^|_)DEFAULTS$|Labels$/.test(node.name.text) || (/(^|_)LABELS$/.test(node.name.text) && !isStringList(node.initializer)))) || (node.type && /Labels\b/.test(node.type.getText())));
// A `*_CREDIT` / `*_CREDITS` constant holds a third party's attribution, shown verbatim as its licence requires (a map provider's copyright
// line): it is never translated, so it is not interface text.
const isCreditDecl = (node) => ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && /(^|_)CREDITS?$/.test(node.name.text);
/** An array literal held by a variable named `*_LABELS`, `*_WORDS`, `*_NAMES` or `*_TEXTS` (a list of words that are shown as is). */
const inWordList = (p) => {
	let d = p.parent;
	while (d && (ts.isAsExpression(d) || ts.isParenthesizedExpression(d) || ts.isSatisfiesExpression(d))) d = d.parent;
	return ts.isArrayLiteralExpression(p) && !!d && ts.isVariableDeclaration(d) && ts.isIdentifier(d.name) && /(^|_)(LABELS|WORDS|NAMES|TEXTS)$/.test(d.name.text);
};
/** `['Weak', 'Fair'] as const`: an array whose items are all string literals. */
function isStringList(n) {
	while (n && (ts.isAsExpression(n) || ts.isParenthesizedExpression(n) || ts.isSatisfiesExpression(n))) n = n.expression;
	return !!n && ts.isArrayLiteralExpression(n) && n.elements.length > 0 && n.elements.every((e) => tsString(e) !== undefined);
}
const keyName = (n) => (ts.isIdentifier(n) || ts.isStringLiteral(n) ? n.text : undefined);
const calleeName = (e) => (ts.isIdentifier(e) ? e.text : ts.isPropertyAccessExpression(e) ? e.name.text : undefined);

/** The string value of a literal-ish node, with `{}` for a placeholder; undefined when it is not one. */
function tsString(n) {
	if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
	if (ts.isTemplateExpression(n)) return n.head.text + n.templateSpans.map((s) => '{}' + s.literal.text).join('');
	return undefined;
}
/** All string values an expression can take, looking through `?:`, `??`, `||`, parentheses. */
function tsStrings(n) {
	if (!n) return [];
	if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n)) return tsStrings(n.expression);
	if (ts.isConditionalExpression(n)) return [...tsStrings(n.whenTrue), ...tsStrings(n.whenFalse)];
	if (ts.isBinaryExpression(n) && [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.PlusToken].includes(n.operatorToken.kind)) return [...tsStrings(n.left), ...tsStrings(n.right)];
	if (ts.isArrowFunction(n) && !ts.isBlock(n.body)) return tsStrings(n.body);
	const s = tsString(n);
	return s === undefined ? [] : [s];
}

/** @param {boolean} prose also flag multi-word prose strings outside the label contexts (for `.ts` helpers) */
function scanTs(code, out, prose) {
	const sf = ts.createSourceFile('x.ts', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
	const add = (s) => { const c = clean(s); if (c && letters(c) && !KEYS.test(c)) out.add(c); };
	const claimed = new Set();
	const claim = (n) => tsStrings(n).forEach(add);
	const mark = (n) => { // string nodes reached through a label context are done: the prose pass skips them
		if (!n) return;
		if (tsString(n) !== undefined) claimed.add(n);
		ts.forEachChild(n, mark);
	};
	function visit(n) {
		if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n) || ts.isThrowStatement(n) || isLabelsDecl(n) || isCreditDecl(n)) return;
		if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
			const name = calleeName(n.expression);
			if (name && SKIP_CALL.test(name)) return;
			if (ts.isPropertyAccessExpression(n.expression) && ts.isIdentifier(n.expression.expression) && /^(console|logger)$/.test(n.expression.expression.text)) return;
			if (name && ANNOUNCE_CALL.test(name)) for (const a of n.arguments ?? []) { claim(a); mark(a); }
			if (ts.isPropertyAccessExpression(n.expression) && ts.isIdentifier(n.expression.expression) && /^(toast|toaster|toasts)$/i.test(n.expression.expression.text)) for (const a of n.arguments ?? []) { claim(a); mark(a); }
		}
		if (ts.isPropertyAssignment(n)) {
			const k = keyName(n.name);
			if (k && LABEL_KEYS.has(k)) { for (const s of tsStrings(n.initializer)) if (!technical(clean(s))) add(s); mark(n.initializer); }
		}
		if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(n.left) && ANNOUNCE_VAR.test(n.left.text)) { claim(n.right); mark(n.right); }
		if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && ANNOUNCE_VAR.test(n.name.text) && n.initializer) { claim(n.initializer); mark(n.initializer); }
		if (prose) {
			const s = tsString(n);
			if (s !== undefined && !claimed.has(n) && !(ts.isTemplateExpression(n) && ts.isTemplateSpan(n.parent))) {
				const c = clean(s);
				const p = n.parent;
				const compared = ts.isBinaryExpression(p) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken, ts.SyntaxKind.InKeyword].includes(p.operatorToken.kind);
				// text searched for in the input (`row.startsWith('Binary files ')`: git's own wording in a patch the parser reads), never shown
				const matched = ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression) && /^(startsWith|endsWith|includes|indexOf)$/.test(p.expression.name.text) && p.arguments.includes(n);
				const code = matched || ts.isCaseClause(p) || ts.isElementAccessExpression(p) || ts.isLiteralTypeNode(p) || ts.isImportDeclaration(p) || ts.isExternalModuleReference(p) || ts.isTaggedTemplateExpression(p);
				// a prose string has a space and a standalone word, begins with a capital or a placeholder, and no code-ish characters
				// a lone capitalised word ("Weak", "Cancel", "Ctrl") is a label when it is a fallback (`?? 'Cancel'`), a result (`return`, `a ? 'x' : 'y'`) or a property value
				const word = /^(?:[A-Z][a-z]{1,}|OK)$/.test(c) && !compared && !code &&
					(ts.isReturnStatement(p) || ts.isConditionalExpression(p) || ts.isPropertyAssignment(p) || inWordList(p) ||
						(ts.isBinaryExpression(p) && [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(p.operatorToken.kind) && p.right === n));
				if (word && !(ts.isPropertyAssignment(p) && ts.isIdentifier(p.name) && /^(type|kind|id|key|name|mode|variant|role|tag|format|style|status|as)$/.test(p.name.text))) add(s);
				else if (!compared && !code && /\s/.test(c) && hasWord(c) && /^([A-Z{]|\d)/.test(c) && !/[;=<>[\]\\|]|\/\/|=>|px\b|\bvar\(|--/.test(c) && !/[{}]/.test(c.replace(/\{\}/g, ''))) add(s);
			}
		}
		ts.forEachChild(n, visit);
	}
	visit(sf);
}

// ───────────────────────── Svelte markup
function scanSvelte(source, out) {
	const ast = parse(source, { modern: true });
	const add = (s) => { const c = clean(s); if (c && letters(c) && !KEYS.test(c)) out.add(c); };
	for (const script of [ast.instance, ast.module]) if (script) scanTs(source.slice(script.content.start, script.content.end), out, true);

	/** The text of an attribute value: literal text plus `{}` for each interpolation, or the literal strings of one expression. */
	function attrStrings(attr) {
		const v = attr.value;
		if (v === true) return [];
		if (!Array.isArray(v)) return v.type === 'Text' ? [v.data] : exprStrings(v.expression);
		if (v.length === 1 && v[0].type === 'ExpressionTag') return exprStrings(v[0].expression);
		return [v.map((p) => (p.type === 'Text' ? p.data : '{}')).join('')];
	}
	function expr(node) { // run the script rules over an expression of the markup (handlers calling announce(...), etc.)
		if (node?.start != null) scanTs('(' + source.slice(node.start, node.end) + ')', out, false);
	}
	function walk(node, parent) {
		if (!node || typeof node !== 'object') return;
		if (Array.isArray(node)) return node.forEach((n) => walk(n, parent));
		switch (node.type) {
			case 'Text':
				if (!SKIP_ELEMENTS.has(parent?.name)) add(node.data);
				return;
			case 'ExpressionTag':
				for (const s of exprStrings(node.expression)) if (hasWord(clean(s)) || /^[A-Z]/.test(clean(s))) add(s);
				expr(node.expression);
				return;
			case 'Comment': return;
			case 'Attribute': {
				const isComp = /^[A-Z]/.test(parent?.name ?? '') || parent?.type === 'Component' || parent?.type === 'SvelteComponent';
				if (isComp ? COMPONENT_PROP.test(node.name) : ELEMENT_ATTRS.has(node.name)) {
					for (const s of attrStrings(node)) { const c = clean(s); if (letters(c) && !technical(c)) add(c); }
				}
				if (/^on[a-z]+$/.test(node.name) && node.value !== true) for (const p of [node.value].flat()) if (p?.type === 'ExpressionTag') expr(p.expression);
				return;
			}
		}
		if (node.type === 'RegularElement' && SKIP_ELEMENTS.has(node.name) && node.name !== 'kbd') return;
		const next = node.type === 'RegularElement' || node.type === 'Component' || node.type === 'SvelteElement' || node.type === 'SvelteComponent' ? node : parent;
		for (const [k, v] of Object.entries(node)) {
			if (k === 'expression' || k === 'test' || k === 'start' || k === 'end' || k === 'metadata') continue;
			if (v && typeof v === 'object') walk(v, next);
		}
	}
	walk(ast.fragment, undefined);
}

/** The strings found in one file's source, sorted and unique. */
export function scanSource(path, source) {
	const out = new Set();
	if (SKIP_FILES.test(path)) return [];
	if (path.endsWith('.svelte')) scanSvelte(source, out);
	else if (/\.(svelte\.)?ts$/.test(path) && !path.endsWith('.d.ts')) scanTs(source, out, true);
	return [...out].sort();
}

function files(dir) {
	const found = [];
	for (const name of readdirSync(dir)) {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) found.push(...files(p));
		else if (/\.(svelte|ts)$/.test(name) && !name.endsWith('.d.ts') && !/\.(test|spec)\./.test(name)) found.push(p);
	}
	return found;
}

/** Scans the library sources: file -> strings (files without any are left out). */
export function scanAll() {
	const result = {};
	for (const root of ROOTS)
		for (const f of files(root)) {
			const strings = scanSource(f, readFileSync(f, 'utf8'));
			if (strings.length) result[f.split(sep).join('/')] = strings;
		}
	return Object.fromEntries(Object.entries(result).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** Differences between a scan and a baseline: strings the baseline lacks, strings it lists that are gone. */
export function compare(found, baseline) {
	const added = [], stale = [];
	for (const f of new Set([...Object.keys(found), ...Object.keys(baseline)])) {
		const now = new Set(found[f] ?? []), was = new Set(baseline[f] ?? []);
		for (const s of now) if (!was.has(s)) added.push([f, s]);
		for (const s of was) if (!now.has(s)) stale.push([f, s]);
	}
	return { added, stale };
}

function main() {
	const args = process.argv.slice(2);
	const found = scanAll();
	if (args.includes('--list')) {
		for (const [f, ss] of Object.entries(found)) console.log(`${f}\n${ss.map((s) => `  ${JSON.stringify(s)}`).join('\n')}`);
		return;
	}
	if (args.includes('--update')) {
		writeFileSync(BASELINE, JSON.stringify(found, null, '\t') + '\n');
		const n = Object.values(found).reduce((a, b) => a + b.length, 0);
		console.log(`${BASELINE}: ${n} strings in ${Object.keys(found).length} files`);
		return;
	}
	const baseline = JSON.parse(readFileSync(BASELINE, 'utf8'));
	const { added, stale } = compare(found, baseline);
	for (const [f, s] of added) console.error(`${f}: hard-coded string ${JSON.stringify(s)}: route it through \`labels\` (see src/lib/labels.ts), or run \`node scripts/i18n-scan.mjs --update\` if it is not user-facing`);
	for (const [f, s] of stale) console.error(`${f}: ${JSON.stringify(s)} is in ${BASELINE} but no longer in the source: run \`node scripts/i18n-scan.mjs --update\``);
	if (added.length || stale.length) process.exit(1);
	const n = Object.values(baseline).reduce((a, b) => a + b.length, 0);
	console.log(`i18n: ${n} hard-coded strings in ${Object.keys(baseline).length} files, none new`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
// keep `relative` referenced for callers that want repo-relative paths
export const repoPath = (p) => relative(process.cwd(), p).split(sep).join('/');
