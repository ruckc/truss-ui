import { test, expect } from './fixtures';

// #274: configureLabels, setLabels (object, nested, function) and the non-component readers, in the browser.
// The harness (LabelsLabHarness) calls the API; two Paginations show the result, one of them inside a nested setLabels.

test.describe('configureLabels, setLabels and the readers', () => {
	const top = (h: any) => h.page.getByRole('navigation', { name: 'Pagination', exact: true });
	const inner = (h: any) => h.page.getByRole('navigation', { name: 'Inner pages' });

	test('no configuration: English defaults, and the helpers fall back', async ({ h }) => {
		await h.mount('LabelsLab', {});
		await expect(top(h).getByRole('button', { name: 'Next page' })).toBeVisible();
		await expect(top(h).getByRole('button', { name: 'Previous page' })).toBeVisible();
		await expect(h.stage.getByTestId('for')).toHaveText('dflt');
		await expect(h.stage.getByTestId('resolve')).toHaveText('Alpha|Prop|2 beta');
	});

	test('configureLabels is app-wide and merges per key; labelFor and resolveLabels read it', async ({ h }) => {
		await h.mount('LabelsLab', { config: true });
		await expect(top(h).getByRole('button', { name: 'Config previous' })).toBeVisible();
		await expect(top(h).getByRole('button', { name: 'Next page' })).toBeVisible();
		await expect(h.stage.getByTestId('for')).toHaveText('from config');
		await expect(h.stage.getByTestId('resolve')).toHaveText('Config A|Prop|2 beta');
	});

	test('setLabels beats configureLabels; a nested setLabels merges over its parent', async ({ h }) => {
		await h.mount('LabelsLab', { config: true, outer: true, inner: true });
		await expect(top(h).getByRole('button', { name: 'Outer previous' })).toBeVisible();
		await expect(top(h).getByRole('button', { name: 'Outer next' })).toBeVisible();
		await expect(inner(h).getByRole('button', { name: 'Inner next' })).toBeVisible();
		await expect(inner(h).getByRole('button', { name: 'Outer previous' })).toBeVisible();
		// a component the nested map does not mention still reads the parent's
		await expect(h.stage.getByTestId('inner').locator('[aria-label="Outer close"]')).toHaveCount(1);
	});

	test('a nested setLabels without a parent one, and the labels prop beats the context', async ({ h }) => {
		await h.mount('LabelsLab', { inner: true, outer: true }, { props: { prop: { next: 'Prop next' } } });
		await expect(top(h).getByRole('button', { name: 'Prop next' })).toBeVisible();
		await expect(inner(h).getByRole('button', { name: 'Inner next' })).toBeVisible();
		await h.mount('LabelsLab', { inner: true });
		await expect(inner(h).getByRole('button', { name: 'Inner next' })).toBeVisible();
		await expect(inner(h).getByRole('button', { name: 'Previous page' })).toBeVisible();
	});

	test('setLabels with a function follows state', async ({ h }) => {
		await h.mount('LabelsLab', { reactive: true });
		await expect(top(h).getByRole('button', { name: 'Reactive A' })).toBeVisible();
		await h.stage.getByRole('button', { name: 'switch' }).click();
		await expect(top(h).getByRole('button', { name: 'Reactive B' })).toBeVisible();
	});
});
