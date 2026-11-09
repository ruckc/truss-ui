import { segmentLine, splitLines, type Seg } from './highlight.js';
import type { Role } from './theme.js';

/**
 * A small, dependency-free tokenizer used when Monaco is not available (see `setMonacoLoader`). It colours by shape, not by parsing:
 * comments, strings, numbers, a short keyword list per language family and, for markup, tags. It knows far fewer languages than Monaco
 * and never tokenizes an unknown language (plain text), but it costs a few hundred bytes instead of megabytes.
 */
type Family = 'c' | 'hash' | 'sql' | 'json' | 'markup';

const FAMILY: Record<string, Family> = {
	javascript: 'c', typescript: 'c', java: 'c', c: 'c', cpp: 'c', csharp: 'c', go: 'c', rust: 'c', kotlin: 'c', swift: 'c', scala: 'c', dart: 'c', php: 'c', css: 'c', scss: 'c', less: 'c',
	python: 'hash', ruby: 'hash', shell: 'hash', yaml: 'hash', ini: 'hash', dockerfile: 'hash', perl: 'hash', r: 'hash', powershell: 'hash', toml: 'hash',
	sql: 'sql', pgsql: 'sql', mysql: 'sql', 'truss-sqlite': 'sql',
	json: 'json', jsonc: 'json',
	html: 'markup', xml: 'markup', svelte: 'markup', vue: 'markup'
};

const words = (list: string) => new Set(list.split(' '));
const KEYWORDS: Record<Family, Set<string>> = {
	c: words('as async await break case catch class const continue default delete do else enum export extends finally for from function if implements import in instanceof interface let new of package private protected public return static super switch throw try type typeof var void while yield fn func impl mod pub struct trait use mut match self this true false null undefined nil None'),
	hash: words('and as assert break class continue def del elif else except finally for from global if import in is lambda not or pass raise return try while with yield end do then fi done esac function local export true false null None True False'),
	sql: words('select from where and or not insert into values update set delete create alter drop table index view join left right inner outer full cross on group by order having limit offset union all distinct as case when then else end null is in like between exists primary key foreign references default unique check constraint with returning pragma begin commit rollback true false'),
	json: words('true false null'),
	markup: new Set()
};

const RULES: Record<Family, [Role, RegExp][]> = {
	c: [['comment', /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y], ['string', /"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|`(?:[^`\\]|\\[\s\S])*`?/y], ['number', /\b\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\b0[xX][\da-fA-F]+\b/y]],
	hash: [['comment', /#[^\n]*/y], ['string', /"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?/y], ['number', /\b\d[\d_]*(?:\.\d+)?\b/y]],
	sql: [['comment', /--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y], ['string', /'(?:[^']|'')*'?/y], ['number', /\b\d+(?:\.\d+)?\b/y]],
	json: [['attribute', /"(?:[^"\\\n]|\\.)*"(?=\s*:)/y], ['string', /"(?:[^"\\\n]|\\.)*"?/y], ['number', /-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/y]],
	markup: [['comment', /<!--[\s\S]*?(?:-->|$)/y], ['tag', /<\/?[A-Za-z][\w:.-]*|\/?>/y], ['string', /"[^"\n]*"?|'[^'\n]*'?/y]]
};
const WORD = /[A-Za-z_][\w$]*/y;

/** Tokenizes `text` as `language`, one `Seg[]` per line (the same shape Monaco's tokenizers give `highlight`). */
export function fallbackHighlight(text: string, language: string): Seg[][] {
	const family = FAMILY[language];
	if (!family || !/\S/.test(text)) return splitLines(text).map((l) => segmentLine(l, []));
	text = text.replace(/\r\n?/g, '\n');
	const rules = RULES[family], keywords = KEYWORDS[family], ci = family === 'sql';
	const out: Seg[][] = [[]];
	const push = (chunk: string, role?: Role) => {
		chunk.split('\n').forEach((part, i) => {
			if (i) out.push([]);
			if (!part) return;
			const row = out[out.length - 1], last = row[row.length - 1];
			if (last && last.role === role) last.text += part;
			else row.push({ text: part, role });
		});
	};
	let i = 0;
	while (i < text.length) {
		let hit: [Role | undefined, string] | undefined;
		for (const [role, re] of rules) {
			re.lastIndex = i;
			const m = re.exec(text);
			if (m && m[0]) { hit = [role, m[0]]; break; }
		}
		if (!hit) {
			WORD.lastIndex = i;
			const m = WORD.exec(text);
			hit = m ? [keywords.has(ci ? m[0].toLowerCase() : m[0]) ? 'keyword' : undefined, m[0]] : [undefined, text[i]];
		}
		push(hit[1], hit[0]);
		i += hit[1].length;
	}
	return out;
}
