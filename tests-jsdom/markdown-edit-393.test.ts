import { describe, expect, it } from 'vitest';
import { editMarkdown } from '../packages/markdown/src/lib/edit.js';
import { CASES, fuzz, run, roundTrip } from '../src/harness/markdown-edit-cases';
import { parseInline, parseMarkdown } from '../packages/markdown/src/lib/parse.js';

describe('MarkdownEditor edits (#393)', () => {
	// the cases are shared with tests/markdown-edit-393.spec.ts, which runs them in the browser (coverage counts only that)
	it.each(CASES)('%s: %j → %j (math: %s)', (command, before, after, math) => expect(run(command, before, math)).toBe(after));
	it('every command undoes itself on any selection of plain text, and stays in bounds', () => expect(roundTrip()).toEqual([]));
	it.each([false, true])('never changes the visible text of formatted text (random documents and selections, math: %s)', (math) => {
		const r = fuzz(math);
		expect(r.failures).toEqual([]);
		// and it does format nearly every selection
		expect(r.runs).toBeGreaterThan(500);
		expect(r.idle / r.runs).toBeLessThan(0.1);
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
