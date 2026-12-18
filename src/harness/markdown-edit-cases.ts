// #393: what each MarkdownEditor command does to a text, shared by tests-jsdom/markdown-edit-393.test.ts and tests/markdown-edit-393.spec.ts
// (the browser one, which runs them in the page because only browser and server runs count for coverage). No test framework here.
import { editMarkdown, type MarkdownCommand } from '../../packages/markdown/src/lib/edit';
import { parseMarkdown, type BlockNode, type InlineNode } from '../../packages/markdown/src/lib/parse';

/** `«` and `»` mark the selection, `|` a caret. */
export function read(s: string): { text: string; start: number; end: number } {
	const caret = s.includes('«') ? -1 : s.indexOf('|');
	if (caret >= 0) return { text: s.replace('|', ''), start: caret, end: caret };
	const a = s.indexOf('«');
	const b = s.indexOf('»') - 1;
	return { text: s.replace(/[«»]/g, ''), start: a, end: b };
}
export const show = (text: string, a: number, b: number) => (a === b ? `${text.slice(0, a)}|${text.slice(a)}` : `${text.slice(0, a)}«${text.slice(a, b)}»${text.slice(b)}`);
/** The text after a command, with the selection marked; null when it does nothing. */
export function run(command: MarkdownCommand, s: string, math = false): string | null {
	const { text, start, end } = read(s);
	const e = editMarkdown(command, text, start, end, { math });
	if (!e) return null;
	return show(text.slice(0, e.from) + e.text + text.slice(e.to), e.start, e.end);
}

/** A command, the text before it, the text after it (null: nothing happens) and whether the text is read with math. */
export const CASES: [MarkdownCommand, string, string | null, boolean][] = [
	['bold', 'a «word» b', 'a **«word»** b', false],
	['bold', 'a « word » b', 'a  **«word»**  b', false],
	['bold', 'a wo|rd b', 'a **wo|rd** b', false],
	['bold', 'a | b', 'a **|** b', false],
	['bold', '|', '**|**', false],
	['bold', '**|**', '|', false],
	['bold', 'a **«word»** b', 'a «word» b', false],
	['bold', 'a «**word**» b', 'a «word» b', false],
	['bold', 'a **two wo|rds** b', 'a two wo|rds b', false],
	['bold', 'a __two «words»__ b', 'a two «words» b', false],
	['bold', '«a **b** c»', '**«a b c»**', false],
	['bold', '«*x*»', '**«*x*»**', false],
	['bold', '***«x»***', '*«x»*', false],
	['bold', '- «one\n- two»', '- **«one**\n- **two»**', false],
	['bold', '> # «one\n\ntwo\n»three', '> # **«one**\n\n**two»**\nthree', false],
	['bold', '- **«one**\n- **two»**', '- «one\n- two»', false],
	['bold', '- **«one**\n- two»', '- **«one**\n- **two»**', false],
	['bold', '\\*\\*«x»\\*\\*', '\\*\\***«x»**\\*\\*', false],
	['italic', 'a «word» b', 'a *«word»* b', false],
	['italic', '*|*', '|', false],
	['italic', '**|**', '***|***', false],
	['italic', '**«word»**', '***«word»***', false],
	['italic', '***«word»***', '**«word»**', false],
	['italic', 'an _«emphatic»_ word', 'an «emphatic» word', false],
	['italic', 'snake_ca|se_x', '*snake_ca|se_x*', false],
	['italic', '日本«語»', '日本*«語»*', false],
	['code', 'a «word» b', 'a `«word»` b', false],
	['code', 'a `wo|rd` b', 'a wo|rd b', false],
	['code', '|', '`|`', false],
	['code', '`|`', '|', false],
	['code', '«a`b»', '``«a`b»``', false],
	['code', '«`a` b`»', '`` «`a` b`» ``', false],
	['code', 'x\n«a\nb»\ny', 'x\n```\n«a\nb»\n```\ny', false],
	['code', 'x\n```\n«a\nb»\n```\ny', 'x\n«a\nb»\ny', false],
	['code', '```ts\na|b\n```', 'a|b', false],
	['code', '«```\na\n```»', '«a»', false],
	['code', '«a\n```\nb»', '````\n«a\n```\nb»\n````', false],
	['heading', 'Ti|tle', '## Ti|tle', false],
	['heading', '### Ti|tle', 'Ti|tle', false],
	['heading', '|', '## |', false],
	['heading', '- It|em', '## It|em', false],
	['heading', '> Ti|tle', '> ## Ti|tle', false],
	['list', '«one\n\ntwo»', '- «one\n\n- two»', false],
	['list', '- «one\n- two»', '«one\ntwo»', false],
	['list', '- [x] do|ne', 'do|ne', false],
	['list', '1. «one\n2. two»', '- «one\n- two»', false],
	['list', '- «one\ntwo»', '- «one\n- two»', false],
	['list', '  - ne|sted', '  ne|sted', false],
	['list', '|', '- |', false],
	['quote', '«one\n\ntwo»', '> «one\n>\n> two»', false],
	['quote', '> «one\n>\n> two»', '«one\n\ntwo»', false],
	['quote', '> > de|ep', '> de|ep', false],
	['quote', '|', '> |', false],
	['link', 'see «the docs» now', 'see [the docs](«url») now', false],
	['link', 'see do|cs', 'see [docs](«url»)', false],
	['link', 'see |', 'see [|](url)', false],
	['link', '«https://a.example/x»', '[|](https://a.example/x)', false],
	['link', 'see [the d|ocs](https://a.example) now', 'see «the docs» now', false],
	['link', '«a [b]»', '[a \\[b\\]](«url»)', false],
	['link', '«one\ntwo»', '[one](«url»)\ntwo', false],
	// a selection that cuts through formatting takes it whole
	['bold', 'a **wo«rd** b»', 'a **«word b»**', false],
	['bold', '«a **wo»rd** b', '**«a word»** b', false],
	['bold', 'a «b `c» d` e', 'a **«b `c d`»** e', false],
	['bold', 'a `«b»` c', 'a **«`b`»** c', false],
	['bold', 'see [the «docs](/x) now»', 'see **«[the docs](/x) now»**', false],
	['bold', 'see [the «docs»](/x)', 'see [the **«docs»**](/x)', false],
	['bold', 'see [docs](/«x»)', 'see **«[docs](/x)»**', false],
	['bold', 'https://«a.example»/x', '**«https://a.example/x»**', false],
	['code', 'a `b «c` d»', 'a `` «`b c` d» ``', false],
	['code', 'a **b «c** d»', 'a `«**b c** d»`', false],
	// italic next to bold: a marker that the parser reads, or the whole of the bold text
	['italic', '**a «b»**', '**a _«b»_**', false],
	['italic', '**«b» c**', '***«b»* c**', false],
	['italic', 'a **wo«rd** b»', 'a _«**word** b»_', false],
	['italic', '«a **b** c»', '_«a **b** c»_', false],
	['italic', 'a**b«c»**d', 'a*«**bc**»*d', false],
	// a target that cannot take the marker: the formatting around it, the nearest first
	['bold', '*a _b(u|)_ c*', '*a ___b(u|)___ c*', false],
	// an empty code span is still one: the text around it is what changes
	['bold', '«a ` ` b»', '**«a ` ` b»**', false],
	// the text stays what it is
	['bold', '**1. «Intro»**', '1\\. «Intro»', false],
	['bold', '**«- x»**', '\\«- x»', false],
	['bold', '# «Title #»', '# **«Title»** #', false],
	['bold', '| «a | b» |\n|---|---|\n| c | d |', '| **«a** | **b»** |\n|---|---|\n| c | d |', false],
	['bold', '| a«» | b |\n|---|---|', '| **a|** | b |\n|---|---|', false],
	['bold', '| a | b |\n|---|---|\n| c «»| d |', '| a | b |\n|---|---|\n| c **|**| d |', false],
	// the outer pipes are optional
	['bold', '«a» | b\n--|--\nc | d', '**«a»** | b\n--|--\nc | d', false],
	['bold', 'a | «b»\n--|--\nc | d', 'a | **«b»**\n--|--\nc | d', false],
	['bold', 'a «| b\n--|--\nc |» d', 'a | **«b**\n--|--\n**c»** | d', false],
	// the closing `#`s of a heading are not its text: a caret after them formats at the end of the text
	['bold', '## x ##|', '## x**|** ##', false],
	['bold', '«| a | b |\n|---|---|\n| c | d |»', '| **«a** | **b** |\n|---|---|\n| **c** | **d»** |', false],
	['quote', '| a |\n|---|\n| «b» |', '> | a |\n> |---|\n> | «b» |', false],
	['quote', '```\n«a»\n```', '> ```\n> «a»\n> ```', false],
	['list', '«one\n```\na\n```\ntwo»', '- «one\n```\na\n```\n- two»', false],
	['code', 'a\n«b\n```\nc»\n```', 'a\n````\n«b\n```\nc\n```»\n````', false],
	['code', '```\n«ab»', '«ab»', false],
	// links: after the line's markers, on one line, never in one another
	['link', '«- item»', '- [item](«url»)', false],
	['link', '«# Title»', '# [Title](«url»)', false],
	['link', '«- one\n- two»', '- [one](«url»)\n- two', false],
	['link', '«one\n\ntwo»', '[one](«url»)\n\ntwo', false],
	['link', 'a [b \\[c|\\]](/x)', 'a «b [c]»', false],
	['link', 'see «the [docs](/x) now»', 'see [the docs now](«/x»)', false],
	['link', 'see «the [do»cs](/x) now', 'see [the docs](«/x») now', false],
	['link', '«[a](/x) [b](/y)»', '[a b](«url»)', false],
	['link', 'see «[x]() y»', 'see [x y](«url»)', false],
	['link', '[«- x»](/x)', '«\\- x»', false],
	['link', '«<https://a.example>»', '[|](https://a.example)', false],
	['link', '| «a | b» |\n|---|---|', '| [a](«url») | b |\n|---|---|', false],
	// with math, a formula is one piece
	['bold', 'a «$x +» y$ b', 'a **«$x + y$»** b', true],
	['italic', 'a $«x»$ b', 'a *«$x$»* b', true],
	['bold', 'a $$x «+» y$$ b', 'a **«$$x + y$$»** b', true],
	['bold', 'a \\(x «+» y\\) b', 'a **«\\(x + y\\)»** b', true],
	['bold', 'a x|y $b$', 'a **x|y** $b$', true],
	['bold', 'a $x|$ b', 'a **$x|$** b', true],
	['bold', 'a $x | y$ b', null, true],
	['link', 'a $x | y$ b', null, true],
	['code', 'a $«x»$ b', 'a `«$x$»` b', true],
	['link', 'a $«x»$ b', 'a [$x$](«url») b', true],
	['bold', '$«5» and $10', '$**«5»** and $10', true],
	['bold', '| $|«x»|$ | b |\n|---|---|', '| **«$|x|$»** | b |\n|---|---|', true],
	['bold', '$$\n«x»\n$$', null, true],
	['italic', 'a $x «+\ny»$ b', null, true],
	['bold', 'a «$x +» y$ b', 'a **«$x +»** y$ b', false],
	// in a code span, also between two words: code off, and nothing else
	['code', 'a `b | c` d', 'a b | c d', false],
	['bold', 'a `b | c` d', null, false],
	// a code span that would change the reading of the rest of the line
	['code', 'a `b «c» d', null, false],
	['link', '```\n|\n```', null, false],
	// where it cannot be written
	['bold', '```\n«a»\n```', null, false],
	['italic', '```\nx «a\n```\n»', null, false],
	['link', '```\n«a»\n```', null, false],
	['bold', '~~~\na|b\n~~~', null, false],
	['heading', '```\n«a»\n```', null, false],
	['list', '```\n- «a»\n```', null, false],
	['heading', '| «a» |\n|---|', null, false],
	['bold', '«# »a', null, false],
	['link', '«![a](/b)»', null, false],
];

/** Every command undoes itself on any selection of plain text, and stays in bounds: the selections where not. */
export function roundTrip(): string[] {
	const text = 'One two three\nfour five\n\nsix';
	const out: string[] = [];
	for (const command of ['bold', 'italic', 'code', 'heading', 'list', 'quote'] as const)
		for (let a = 0; a <= text.length; a++)
			for (let b = a; b <= text.length; b++) {
				const e = editMarkdown(command, text, a, b);
				if (!e) continue;
				const next = text.slice(0, e.from) + e.text + text.slice(e.to);
				const back = e.start >= 0 && e.end >= e.start && e.end <= next.length && editMarkdown(command, next, e.start, e.end);
				if (!back || next.slice(0, back.from) + back.text + next.slice(back.to) !== text) out.push(`${command} ${a}-${b}: ${JSON.stringify(next)}`);
			}
	return out;
}

/** What a reader sees, block by block, whatever the formatting. */
export const visible = (list: (BlockNode | InlineNode)[]): string => list.map((n): string => {
	if (n.type === 'br') return '\n';
	if (n.type === 'text' || (n.type === 'code' && 'value' in n)) return n.value;
	if (n.type === 'math') return n.tex;
	if (n.type === 'list') return `(list ${n.items.map((i) => `${visible(i.children)} ${visible(i.blocks)}`).join(' / ')})`;
	if (n.type === 'table') return `(table ${[n.head, ...n.rows].map((r) => r.map(visible).join(' | ')).join(' / ')})`;
	if ('children' in n) return /^(?:strong|em|del|link)$/.test(n.type) ? visible(n.children) : `(${n.type} ${visible(n.children)})`;
	return `(${n.type} ${'text' in n ? n.text : ''})`;
}).join('');


/** Whatever is formatted already, a command changes the formatting and not a word of the text, as the preview's own parser reads it: random documents and selections, each formatted up to four times. */
export function fuzz(math: boolean) {
	const failures: string[] = [];
	const words = [...(math ? ['$a*b$', '$x_1 + y$', '$$z$$', '\\(p q\\)', '$|n|$'] : []), 'one', 'two words', '**bold two**', '*it*', '_it em_', '__st__', '`co de`', '[li nk](https://a.example)', 'https://b.example/p', '***both***', '**a *b* c**', '~~del~~', '\\*esc\\*', 'a*b', 'snake_case', '[**b** c](/y)', '![alt](/i.png)', '5 * 3', '日本'];
	let seed = 393;
	const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
	const line = () => Array.from({ length: 1 + next(4) }, () => words[next(words.length)]).join([' ', ' ', '', ', '][next(4)]);
	const blocks = [line, () => `${line()}\n${line()}`, () => `- ${line()}\n- ${line()}`, () => `# ${line()}`, () => `> ${line()}\n> ${line()}`, () => `1. ${line()}\n   - ${line()}`, () => `| ${line()} | ${line()} |\n|---|---|\n| ${line()} | x |`, () => `\`\`\`\n${line()}\n\`\`\``];
	const count = { runs: 0, none: 0, stuck: 0 };
	for (let i = 0; i < 300; i++) {
		const text = Array.from({ length: 1 + next(2) }, () => blocks[next(blocks.length)]()).join('\n\n');
		const [a, b] = [next(text.length), next(text.length + 1)].sort((x, y) => x - y);
		if (!/[a-z]/.test(text.slice(a, b)) || text.includes('```')) continue;
		for (const command of ['bold', 'italic', 'link'] as const) {
			count.runs++;
			let [t, s, e] = [text, a, b];
			for (let round = 0; round < 4; round++) {
				const at = show(t, s, e);
				const c = editMarkdown(command, t, s, e, { math });
				if (!c) {
					count[round ? 'stuck' : 'none']++;
					break;
				}
				t = t.slice(0, c.from) + c.text + t.slice(c.to);
				[s, e] = [c.start, c.end];
				if (t.includes('[](')) break; // an address became a link's target: the text is asked for
				if (visible(parseMarkdown(t, { math })) !== visible(parseMarkdown(text, { math }))) failures.push(`${command}: ${at} → ${show(t, s, e)}`);
			}
		}
	}
	return { failures, runs: count.runs, idle: count.none + count.stuck };
}
