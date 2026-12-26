import { describe, expect, it } from 'vitest';
import { isSafeUrl, parseInline, parseMarkdown } from '../packages/markdown/src/lib/parse.js';

/** #381: `allowRelative` accepts `/` paths and `#` fragments, and nothing that a browser resolves to another origin or runs. */
const ok = { allowRelative: true };
const GOOD = ['/', '/records/abc', '/a/b?x=1&y=/z#frag', '/a//b', '/files/a%2Fb.pdf', '/a/../b', '/søk/日本', '/x:y', '/@me', '/a%20b', '#', '#notes', '#/route', '#a%20b', '/javascript:alert'];
const BAD = [
	'//evil.example', '///evil.example', '////evil.example', '//evil.example/%2e%2e', '/\\evil.example', '\\/evil.example', '\\\\evil.example', '/a\\b', '#a\\b',
	'/\t/evil.example', '/\n/evil.example', '/\r/evil.example', '\t//evil.example', ' /records', '/a b', '/\u0000/evil', '/\u0001x', '/\u007f', '/\u0085x', '/ x', '/ x', '/﻿x',
	'/./\\evil.example', '/.//evil.example', '/..//evil.example', '/%2e//evil.example', '/%2E%2e//evil.example', '/a/..//evil.example',
	'/./%2Fevil.example', '/../%2fevil.example', '/%2e/%5cevil.example', '/./%5cevil.example', '/a/../%2Fevil.example', '/%2E%2E/%2f/evil.example',
	'/%2Fevil.example', '/%2f%2fevil.example', '/%5Cevil.example', '/%5cevil.example', '/%09/evil.example', '/%0a/evil.example', '/%0D%0Ax', '/a%00', '/%7f', '#%0a',
	'javascript:alert(1)', 'JavaScript:alert(1)', 'java\tscript:alert(1)', '\u0001javascript:alert(1)', 'data:text/html,x', 'vbscript:x', 'blob:x', 'file:///etc/passwd',
	'https:evil.example', 'https:/evil.example', 'http:\\\\evil.example', '&#47;&#47;evil.example', '&sol;/evil.example', '&Tab;//evil.example', '', '?q=1', 'records/1', './x', '../x', '.', 'evil.example', '@evil.example'
];
const hrefs = (nodes: unknown): string[] => [...JSON.stringify(nodes).matchAll(/"type":"link","href":("(?:[^"\\]|\\.)*")/g)].map((m) => JSON.parse(m[1]) as string);

describe('markdown: links within the site (#381)', () => {
	it.each(GOOD)('accepts %j only with allowRelative', (url) => {
		expect(isSafeUrl(url)).toBe(false);
		expect(isSafeUrl(url, ok)).toBe(true);
		expect(new URL(url, 'https://app.example/docs/page').origin).toBe('https://app.example');
	});
	it.each(BAD)('rejects %j', (url) => {
		expect(isSafeUrl(url)).toBe(false);
		expect(isSafeUrl(url, ok)).toBe(false);
	});

	it('absolute links are unaffected', () => {
		for (const url of ['https://a.example/x', 'http://a.example', 'mailto:me@a.example']) expect([isSafeUrl(url), isSafeUrl(url, ok)]).toEqual([true, true]);
	});

	it('can be passed to filter() as it is (the index and the array mean nothing)', () => {
		expect(['https://a.example', '/x', 'javascript:alert(1)'].filter(isSafeUrl)).toEqual(['https://a.example']);
	});

	it('links everywhere in a document, and stays off by default', () => {
		const src = '# [a](/h)\n\n- [b](/li)\n  > [c](#q)\n\n| x |\n|---|\n| **[d](/td)** |\n\n![alt](/img.png) [bad](//evil.example) [worse](/\\evil.example) [js](javascript:alert)';
		expect(hrefs(parseMarkdown(src))).toEqual([]);
		for (const math of [false, true]) expect(hrefs(parseMarkdown(src, { ...ok, math }))).toEqual(['/h', '/li', '#q', '/td', '/img.png']);
		expect(parseInline('[bad](//evil.example)', ok)).toEqual([{ type: 'text', value: 'bad' }]);
		// entities are never decoded, backslash escapes are not read in an address, and a formula keeps its source
		expect(hrefs(parseInline('[a](&#47;&#47;evil.example) [b](/&#47;x) [c](\\/\\/evil.example) [d](/$a$)', { ...ok, math: true }))).toEqual(['/&#47;x', '/$a$']);
	});

	it('whatever it accepts stays on the origin (random strings of the dangerous characters)', () => {
		const parts = ['/', '/', '\\', '.', '..', '%2e', '%2f', '%5c', '%09', '\t', '\n', '\r', ' ', '\u0000', '#', '?', ':', '@', 'evil.example', 'a', 'javascript:', 'https:', '%', ' ', '&#47;', '﻿', '[', ']'];
		let seed = 381;
		const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
		let accepted = 0;
		for (let i = 0; i < 60_000; i++) {
			const url = (next(3) ? '/' : '') + Array.from({ length: 1 + next(6) }, () => parts[next(parts.length)]).join('');
			if (!isSafeUrl(url, ok) || /^https?:\/\/|^mailto:/i.test(url)) continue;
			accepted++;
			for (const base of ['https://app.example/', 'https://app.example/deep/er/page?x#y']) {
				const u = new URL(url, base);
				expect(u.origin, JSON.stringify(url)).toBe('https://app.example');
				// and once more after a router re-read the path, or decoded it once
				expect(new URL(u.pathname, base).origin, JSON.stringify(url)).toBe('https://app.example');
				let decoded = u.pathname;
				try {
					decoded = decodeURIComponent(u.pathname);
				} catch {
					/* a stray `%`: no router decodes it */
				}
				expect(new URL(decoded, base).origin, JSON.stringify(url)).toBe('https://app.example');
			}
		}
		expect(accepted).toBeGreaterThan(1000);
		// 60,000 fixed-seed URLs: about 2s alone, but past vitest's 5s default beside the other files on the shared CI cores
	}, 30_000);
});
