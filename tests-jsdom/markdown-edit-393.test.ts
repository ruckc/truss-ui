import { describe, expect, it } from 'vitest';
import { editMarkdown, type MarkdownCommand } from '../packages/markdown/src/lib/edit.js';
import { parseInline, parseMarkdown, type BlockNode, type InlineNode } from '../packages/markdown/src/lib/parse.js';

/** `«` and `»` mark the selection, `|` a caret. */
function read(s: string): { text: string; start: number; end: number } {
	const caret = s.includes('«') ? -1 : s.indexOf('|');
	if (caret >= 0) return { text: s.replace('|', ''), start: caret, end: caret };
	const a = s.indexOf('«');
	const b = s.indexOf('»') - 1;
	return { text: s.replace(/[«»]/g, ''), start: a, end: b };
}
const show = (text: string, a: number, b: number) => (a === b ? `${text.slice(0, a)}|${text.slice(a)}` : `${text.slice(0, a)}«${text.slice(a, b)}»${text.slice(b)}`);
function run(command: MarkdownCommand, s: string, math = false): string | null {
	const { text, start, end } = read(s);
	const e = editMarkdown(command, text, start, end, { math });
	if (!e) return null;
	return show(text.slice(0, e.from) + e.text + text.slice(e.to), e.start, e.end);
}

describe('MarkdownEditor edits (#393)', () => {
	const cases: [MarkdownCommand, string, string][] = [
		['bold', 'a «word» b', 'a **«word»** b'],
		['bold', 'a « word » b', 'a  **«word»**  b'],
		['bold', 'a wo|rd b', 'a **wo|rd** b'],
		['bold', 'a | b', 'a **|** b'],
		['bold', '|', '**|**'],
		['bold', '**|**', '|'],
		['bold', 'a **«word»** b', 'a «word» b'],
		['bold', 'a «**word**» b', 'a «word» b'],
		['bold', 'a **two wo|rds** b', 'a two wo|rds b'],
		['bold', 'a __two «words»__ b', 'a two «words» b'],
		['bold', '«a **b** c»', '**«a b c»**'],
		['bold', '«*x*»', '**«*x*»**'],
		['bold', '***«x»***', '*«x»*'],
		['bold', '- «one\n- two»', '- **«one**\n- **two»**'],
		['bold', '> # «one\n\ntwo\n»three', '> # **«one**\n\n**two»**\nthree'],
		['bold', '- **«one**\n- **two»**', '- «one\n- two»'],
		['bold', '- **«one**\n- two»', '- **«one**\n- **two»**'],
		['bold', '\\*\\*«x»\\*\\*', '\\*\\***«x»**\\*\\*'],
		['italic', 'a «word» b', 'a *«word»* b'],
		['italic', '*|*', '|'],
		['italic', '**|**', '***|***'],
		['italic', '**«word»**', '***«word»***'],
		['italic', '***«word»***', '**«word»**'],
		['italic', 'an _«emphatic»_ word', 'an «emphatic» word'],
		['italic', 'snake_ca|se_x', '*snake_ca|se_x*'],
		['italic', '日本«語»', '日本*«語»*'],
		['code', 'a «word» b', 'a `«word»` b'],
		['code', 'a `wo|rd` b', 'a wo|rd b'],
		['code', '|', '`|`'],
		['code', '`|`', '|'],
		['code', '«a`b»', '``«a`b»``'],
		['code', '«`a` b`»', '`` «`a` b`» ``'],
		['code', 'x\n«a\nb»\ny', 'x\n```\n«a\nb»\n```\ny'],
		['code', 'x\n```\n«a\nb»\n```\ny', 'x\n«a\nb»\ny'],
		['code', '```ts\na|b\n```', 'a|b'],
		['code', '«```\na\n```»', '«a»'],
		['code', '«a\n```\nb»', '````\n«a\n```\nb»\n````'],
		['heading', 'Ti|tle', '## Ti|tle'],
		['heading', '### Ti|tle', 'Ti|tle'],
		['heading', '|', '## |'],
		['heading', '- It|em', '## It|em'],
		['heading', '> Ti|tle', '> ## Ti|tle'],
		['list', '«one\n\ntwo»', '- «one\n\n- two»'],
		['list', '- «one\n- two»', '«one\ntwo»'],
		['list', '- [x] do|ne', 'do|ne'],
		['list', '1. «one\n2. two»', '- «one\n- two»'],
		['list', '- «one\ntwo»', '- «one\n- two»'],
		['list', '  - ne|sted', '  ne|sted'],
		['list', '|', '- |'],
		['quote', '«one\n\ntwo»', '> «one\n>\n> two»'],
		['quote', '> «one\n>\n> two»', '«one\n\ntwo»'],
		['quote', '> > de|ep', '> de|ep'],
		['quote', '|', '> |'],
		['link', 'see «the docs» now', 'see [the docs](«url») now'],
		['link', 'see do|cs', 'see [docs](«url»)'],
		['link', 'see |', 'see [|](url)'],
		['link', '«https://a.example/x»', '[|](https://a.example/x)'],
		['link', 'see [the d|ocs](https://a.example) now', 'see «the docs» now'],
		['link', '«a [b]»', '[a \\[b\\]](«url»)'],
		['link', '«one\ntwo»', '[one](«url»)\ntwo'],
		// a selection that cuts through formatting takes it whole
		['bold', 'a **wo«rd** b»', 'a **«word b»**'],
		['bold', '«a **wo»rd** b', '**«a word»** b'],
		['bold', 'a «b `c» d` e', 'a **«b `c d`»** e'],
		['bold', 'a `«b»` c', 'a **«`b`»** c'],
		['bold', 'see [the «docs](/x) now»', 'see **«[the docs](/x) now»**'],
		['bold', 'see [the «docs»](/x)', 'see [the **«docs»**](/x)'],
		['bold', 'see [docs](/«x»)', 'see **«[docs](/x)»**'],
		['bold', 'https://«a.example»/x', '**«https://a.example/x»**'],
		['code', 'a `b «c` d»', 'a `` «`b c` d» ``'],
		['code', 'a **b «c** d»', 'a `«**b c** d»`'],
		// italic next to bold: a marker that the parser reads, or the whole of the bold text
		['italic', '**a «b»**', '**a _«b»_**'],
		['italic', '**«b» c**', '***«b»* c**'],
		['italic', 'a **wo«rd** b»', 'a _«**word** b»_'],
		['italic', '«a **b** c»', '_«a **b** c»_'],
		['italic', 'a**b«c»**d', 'a*«**bc**»*d'],
		// the text stays what it is
		['bold', '**1. «Intro»**', '1\\. «Intro»'],
		['bold', '**«- x»**', '\\«- x»'],
		['bold', '# «Title #»', '# **«Title»** #'],
		['bold', '| «a | b» |\n|---|---|\n| c | d |', '| **«a** | **b»** |\n|---|---|\n| c | d |'],
		['bold', '«| a | b |\n|---|---|\n| c | d |»', '| **«a** | **b** |\n|---|---|\n| **c** | **d»** |'],
		['quote', '| a |\n|---|\n| «b» |', '> | a |\n> |---|\n> | «b» |'],
		['quote', '```\n«a»\n```', '> ```\n> «a»\n> ```'],
		['list', '«one\n```\na\n```\ntwo»', '- «one\n```\na\n```\n- two»'],
		['code', 'a\n«b\n```\nc»\n```', 'a\n````\n«b\n```\nc\n```»\n````'],
		// links: after the line's markers, on one line, never in one another
		['link', '«- item»', '- [item](«url»)'],
		['link', '«# Title»', '# [Title](«url»)'],
		['link', '«- one\n- two»', '- [one](«url»)\n- two'],
		['link', '«one\n\ntwo»', '[one](«url»)\n\ntwo'],
		['link', 'a [b \\[c|\\]](/x)', 'a «b [c]»'],
		['link', 'see «the [docs](/x) now»', 'see [the docs now](«/x»)'],
		['link', 'see «the [do»cs](/x) now', 'see [the docs](«/x») now'],
		['link', '«[a](/x) [b](/y)»', '[a b](«url»)'],
		['link', '[«- x»](/x)', '«\\- x»'],
		['link', '«<https://a.example>»', '[|](https://a.example)'],
		['link', '| «a | b» |\n|---|---|', '| [a](«url») | b |\n|---|---|']
	];
	for (const [command, before, after] of cases) it(`${command}: ${JSON.stringify(before)} → ${JSON.stringify(after)}`, () => expect(run(command, before)).toBe(after));

	it.each<[MarkdownCommand, string, string | null]>([
		['bold', 'a «$x +» y$ b', 'a **«$x + y$»** b'],
		['italic', 'a $«x»$ b', 'a *«$x$»* b'],
		['bold', 'a $$x «+» y$$ b', 'a **«$$x + y$$»** b'],
		['bold', 'a \\(x «+» y\\) b', 'a **«\\(x + y\\)»** b'],
		['bold', 'a x|y $b$', 'a **x|y** $b$'],
		['bold', 'a $x|$ b', 'a **$x|$** b'],
		['bold', 'a $x | y$ b', null],
		['link', 'a $x | y$ b', null],
		['code', 'a $«x»$ b', 'a `«$x$»` b'],
		['link', 'a $«x»$ b', 'a [$x$](«url») b'],
		['bold', '$«5» and $10', '$**«5»** and $10'],
		['bold', '| $|«x»|$ | b |\n|---|---|', '| **«$|x|$»** | b |\n|---|---|'],
		['bold', '$$\n«x»\n$$', null],
		['italic', 'a $x «+\ny»$ b', null]
	])('with math, %s treats a formula as one piece: %j → %j', (command, before, after) => expect(run(command, before, true)).toBe(after));
	it('without math, dollars are text', () => expect(run('bold', 'a «$x +» y$ b')).toBe('a **«$x +»** y$ b'));
	it('in a code span, also between two words: code off, and nothing else', () => {
		expect(run('code', 'a `b | c` d')).toBe('a b | c d');
		expect(run('bold', 'a `b | c` d')).toBeNull();
		expect(run('link', '```\n|\n```')).toBeNull();
	});

	it.each<[MarkdownCommand, string]>([['bold', '```\n«a»\n```'], ['italic', '```\nx «a\n```\n»'], ['link', '```\n«a»\n```'], ['bold', '~~~\na|b\n~~~'], ['heading', '```\n«a»\n```'], ['list', '```\n- «a»\n```'], ['heading', '| «a» |\n|---|'], ['bold', '«# »a'], ['link', '«![a](/b)»']])('%s does nothing where it cannot be written: %j', (command, s) => expect(run(command, s)).toBeNull());

	it('every command undoes itself on any selection of plain text, and stays in bounds', () => {
		const text = 'One two three\nfour five\n\nsix';
		for (const command of ['bold', 'italic', 'code', 'heading', 'list', 'quote'] as const)
			for (let a = 0; a <= text.length; a++)
				for (let b = a; b <= text.length; b++) {
					const e = editMarkdown(command, text, a, b);
					if (!e) continue;
					const next = text.slice(0, e.from) + e.text + text.slice(e.to);
					expect(e.start).toBeGreaterThanOrEqual(0);
					expect(e.end).toBeGreaterThanOrEqual(e.start);
					expect(e.end).toBeLessThanOrEqual(next.length);
					const back = editMarkdown(command, next, e.start, e.end)!;
					expect(next.slice(0, back.from) + back.text + next.slice(back.to), `${command} ${a}-${b}: ${JSON.stringify(next)}`).toBe(text);
				}
	});

	// whatever is formatted already, a command changes the formatting and not a word of the text, as the preview's own parser reads it
	const visible = (list: (BlockNode | InlineNode)[]): string => list.map((n): string => {
		if (n.type === 'br') return '\n';
		if (n.type === 'text' || (n.type === 'code' && 'value' in n)) return n.value;
		if (n.type === 'math') return n.tex;
		if (n.type === 'list') return `(list ${n.items.map((i) => `${visible(i.children)} ${visible(i.blocks)}`).join(' / ')})`;
		if (n.type === 'table') return `(table ${[n.head, ...n.rows].map((r) => r.map(visible).join(' | ')).join(' / ')})`;
		if ('children' in n) return /^(?:strong|em|del|link)$/.test(n.type) ? visible(n.children) : `(${n.type} ${visible(n.children)})`;
		return `(${n.type} ${'text' in n ? n.text : ''})`;
	}).join('');
	it.each([false, true])('never changes the visible text of formatted text (random documents and selections, math: %s)', (math) => {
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
					expect(visible(parseMarkdown(t, { math })), `${command}: ${at} → ${show(t, s, e)}`).toBe(visible(parseMarkdown(text, { math })));
				}
			}
		}
		// and it does format nearly every selection
		expect(count.runs).toBeGreaterThan(500);
		expect((count.none + count.stuck) / count.runs).toBeLessThan(0.1);
	});

	it('what it writes is what the parser reads', () => {
		const ast = (s: string) => parseMarkdown(run('bold', s)!.replace(/[«»|]/g, ''));
		expect(ast('- «one\n- two»')).toMatchObject([{ type: 'list', items: [{ children: [{ type: 'strong' }] }, { children: [{ type: 'strong' }] }] }]);
		expect(parseMarkdown(run('code', '«`a` b`»')!.replace(/[«»|]/g, ''))).toEqual([{ type: 'paragraph', children: [{ type: 'code', value: '`a` b`' }] }]);
		expect(parseMarkdown(run('quote', '«one\n\ntwo»')!.replace(/[«»|]/g, ''))).toHaveLength(1);
	});

	it('stays quick over many fenced blocks', () => {
		const text = 'some text\n```\ncode\n```\n'.repeat(5000);
		const t = performance.now();
		for (const c of ['bold', 'heading', 'list'] as const) expect(editMarkdown(c, text, 0, text.length)).not.toBeNull();
		expect(performance.now() - t).toBeLessThan(3000);
	});

	it('is linear on long hostile text', () => {
		for (const text of ['*'.repeat(50_000), '`'.repeat(50_000), '*a '.repeat(20_000), '[' .repeat(50_000), '> '.repeat(20_000), '```\n'.repeat(20_000)]) {
			const t = performance.now();
			for (const c of ['bold', 'italic', 'code', 'heading', 'list', 'quote', 'link'] as const) editMarkdown(c, text, text.length - 1, text.length);
			expect(performance.now() - t).toBeLessThan(3000);
		}
	});
});

describe('escaped brackets in a link text (#393)', () => {
	const links = (s: string) => parseInline(s).flatMap((n) => (n.type === 'link' ? [[n.href, n.children.map((c) => ('value' in c ? c.value : c.type)).join('')]] : []));
	it.each([
		['[a \\[b\\]](https://a.example)', 'https://a.example', 'a [b]'],
		['[a\\]b](https://a.example)', 'https://a.example', 'a]b'],
		['![shot \\[1\\]](https://a.example/1.png)', 'https://a.example/1.png', 'shot [1]'],
		['[C:\\dir\\](https://a.example)', 'https://a.example', 'C:\\dir\\']
	])('%s', (source, href, text) => {
		expect(links(source)).toEqual([[href, text]]);
		expect(parseInline(source)).toHaveLength(1);
	});
	it('a label that ends in a backslash does not take in what follows it, at any point of a stream', () => {
		const text = 'Saved to [C:\\out\\](https://a.example/1), see [the log](https://a.example/2)';
		const first = ['https://a.example/1', 'C:\\out\\'];
		expect(links(text)).toEqual([first, ['https://a.example/2', 'the log']]);
		for (let i = text.indexOf(',') + 1; i < text.length; i++) expect(links(text.slice(0, i))[0], text.slice(0, i)).toEqual(first);
	});
	it('never takes in a link or an address that was one before', () => {
		expect(links('[a \\] [b](https://b.example)')).toEqual([['https://b.example', 'b']]);
		expect(links('[a https://a.example \\]](https://b.example)').map(([href]) => href)).toContain('https://a.example');
		expect(links('[a \\]](www.b.example)').map(([href]) => href)).toEqual(['https://www.b.example']);
	});
	it('quotes nest 100 deep; more is text', () => {
		expect(JSON.stringify(parseMarkdown('> '.repeat(100) + 'x')).match(/blockquote/g)).toHaveLength(100);
		expect(JSON.stringify(parseMarkdown('> '.repeat(20_000) + 'x')).match(/blockquote/g)).toHaveLength(100);
	});
});
