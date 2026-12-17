import { test, expect } from './fixtures';

/** #381 links within the site: `allowRelative` on Markdown and on the chat components that render it. The parser's rules are in tests-jsdom/markdown-relative-381.test.ts. */
const TEXT = 'See [Station 123](/records/abc), [notes](#notes), [out](https://example.com) and [evil](//evil.example) or [evil](/\\evil.example).';

test.describe('Markdown · allowRelative (#381)', () => {
	test('off by default: the links are text', async ({ h }) => {
		await h.mount('Markdown', { sample: 'plain', offset: 2 }, { props: { text: TEXT } });
		expect(await h.stage.locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(['https://example.com']);
	});

	test('a relative link opens in this tab, an absolute one keeps its target and rel, an escape to another host stays text', async ({ h }) => {
		await h.mount('Markdown', { sample: 'plain', offset: 2 }, { props: { text: TEXT, allowRelative: true } });
		expect(await h.stage.locator('a').evaluateAll((as) => as.map((a) => [a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel'), (a as HTMLAnchorElement).origin === location.origin]))).toEqual([
			['/records/abc', null, null, true],
			['#notes', null, null, true],
			['https://example.com', '_blank', 'noopener noreferrer', false]
		]);
		await expect(h.stage.locator('p')).toHaveText('See Station 123, notes, out and evil or evil.');
		expect(await h.axe()).toEqual([]);
	});

	for (const via of ['message', 'reasoning', 'thread', 'comment', 'proposal', 'thread-proposal'])
		test(`${via} forwards it, and its link snippet gets the relative links`, async ({ h }) => {
			await h.mount('MarkdownRelative', { via, allowRelative: true, link: false });
			await expect(h.stage.locator('a[href="/records/abc"]')).toHaveCount(1);
			await expect(h.stage.locator('a[href="/records/abc"]')).not.toHaveAttribute('target', /./);
			await h.mount('MarkdownRelative', { via, allowRelative: true, link: true });
			expect(await h.stage.getByTestId('custom-link').evaluateAll((as) => as.map((a) => a.getAttribute('data-href')))).toEqual(['/records/abc', '#notes', 'https://example.com']);
			await h.mount('MarkdownRelative', { via, allowRelative: false, link: true });
			expect(await h.stage.getByTestId('custom-link').evaluateAll((as) => as.map((a) => a.getAttribute('data-href')))).toEqual(['https://example.com']);
		});

	test("a message's own setting wins over the thread's", async ({ h }) => {
		await h.mount('MarkdownRelative', { via: 'thread', allowRelative: true, own: false, link: false });
		await expect(h.stage.locator('a')).toHaveCount(1);
		await h.mount('MarkdownRelative', { via: 'thread', allowRelative: false, own: true, link: false });
		await expect(h.stage.locator('a')).toHaveCount(3);
	});
});
