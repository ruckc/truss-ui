import { test, expect } from './fixtures';

const mountBatch = (h: any, extra: Record<string, unknown> = {}) => h.mount('QuestionForm', { set: 'batch', allowOther: true, skip: true, ...extra });

test.describe('QuestionForm · multi-line question (#272)', () => {
	test('first line is the heading, other lines are body text, "- " lines are a list', async ({ h }) => {
		await mountBatch(h);
		await expect(h.stage.getByRole('heading', { level: 3 })).toHaveText('Fix these 3 pull requests?');
		const body = h.stage.locator('.qbody');
		await expect(body.locator('p')).toHaveText(['#12 Add retry', '#15 Fix the date test']);
		await expect(body.locator('ul > li')).toHaveText(['Own branch each', 'No auto-merge']);
		expect(await body.evaluate((e) => getComputedStyle(e).fontWeight)).toBe('400');
		// the group is named by the first line and described by the rest
		const group = h.stage.getByRole('group', { name: 'Fix these 3 pull requests?' });
		await expect(group).toHaveAccessibleDescription(/#12 Add retry/);
		expect(await h.audit()).toEqual([]);
	});

	test('a single-line question is unchanged: no body, no description', async ({ h }) => {
		await h.mount('QuestionForm', { set: 'single', allowOther: true, skip: true });
		await expect(h.stage.getByRole('heading', { level: 3 })).toHaveText('Which method?');
		await expect(h.stage.locator('.qbody')).toHaveCount(0);
		await expect(h.stage.getByRole('group', { name: 'Which method?' })).not.toHaveAttribute('aria-describedby', /./);
	});

	test('a multiple-choice question is described too', async ({ h }) => {
		await mountBatch(h, { set: 'batchMulti' });
		await expect(h.stage.getByRole('group', { name: 'Run these checks?' })).toHaveAccessibleDescription(/lint/);
		expect(await h.audit()).toEqual([]);
	});

	test('the review page keeps the heading and body; Edit is named by the heading', async ({ h }) => {
		await mountBatch(h, { review: 'always' });
		await h.stage.getByRole('radio', { name: /^Fix all/ }).check();
		await h.stage.getByRole('button', { name: 'Next', exact: true }).click();
		await expect(h.stage.locator('.rq')).toHaveText('Fix these 3 pull requests?');
		await expect(h.stage.locator('.review .qbody ul > li')).toHaveCount(2);
		await expect(h.stage.getByRole('button', { name: 'Edit answer: Fix these 3 pull requests?' })).toBeVisible();
		expect(await h.audit()).toEqual([]);
	});

	test('QuestionAnswers shows the heading with the body beneath', async ({ h }) => {
		await h.mount('QuestionAnswers', { set: 'batch' });
		await expect(h.stage.locator('dt')).toContainText('Fix these 3 pull requests?');
		await expect(h.stage.locator('dt .qbody ul > li')).toHaveCount(2);
		expect(await h.audit()).toEqual([]);
	});

	test('blank lines and CRLF are dropped; "* " items list; an empty question has no heading text', async ({ h }) => {
		await mountBatch(h, { set: 'batchOdd' });
		await expect(h.stage.getByRole('heading', { level: 3 })).toHaveText('First');
		await expect(h.stage.locator('.qbody > *')).toHaveCount(3);
		await expect(h.stage.locator('.qbody ul > li')).toHaveText(['star item', 'next list']);
		await expect(h.stage.locator('.qbody p')).toHaveText('plain');
		await h.stage.getByRole('radio', { name: 'A' }).check();
		await h.stage.getByRole('button', { name: 'Next', exact: true }).click();
		await expect(h.stage.getByRole('heading', { level: 3 })).toHaveText('');
	});

	test('a French labels run is unaffected', async ({ h }) => {
		await mountBatch(h, { labels: true });
		await expect(h.stage.getByRole('heading', { level: 3 })).toHaveText('Fix these 3 pull requests?');
		await expect(h.stage.locator('.qbody ul > li')).toHaveCount(2);
		expect(await h.audit()).toEqual([]);
	});
});
