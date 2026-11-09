import { test, expect } from './fixtures';

const mount = (h: any, set = 'mixed', extra: Record<string, unknown> = {}, opts: Record<string, unknown> = {}) => h.mount('QuestionForm', { set, allowOther: true, skip: true, ...extra }, opts);
/** An option by its label, whether it is a radio or a checkbox. */
const pick = (h: any, label: string) => { const name = new RegExp(`^${label}\\b`); return h.stage.getByRole('radio', { name }).or(h.stage.getByRole('checkbox', { name })); };
const next = (h: any) => h.stage.getByRole('button', { name: 'Next', exact: true });
const back = (h: any) => h.stage.getByRole('button', { name: 'Back', exact: true });
const heading = (h: any) => h.stage.getByRole('heading', { level: 3 });
const step = (h: any) => h.stage.locator('.step');
const other = (h: any) => h.stage.getByRole('textbox', { name: 'Other' });
const focusedTag = (h: any) => h.page.evaluate(() => document.activeElement?.tagName);
const submitted = async (h: any) => (await h.events('submit')).map((e: any) => e.args[0]);

/** Walks the mixed form to its review page: OAuth, Types + Tests, no answer to the optional one. */
async function toReview(h: any) {
	await pick(h, 'OAuth').check();
	await next(h).click();
	await pick(h, 'Types').check();
	await pick(h, 'Tests').check();
	await next(h).click();
	await next(h).click();
}

test.describe('QuestionForm · flow', () => {
	test('one question per page with a "Question N of M" header', async ({ h }) => {
		await mount(h);
		await expect(step(h)).toHaveText('Question 1 of 3');
		await expect(h.stage.locator('.header')).toHaveText('Auth');
		await expect(heading(h)).toHaveText('Which method?');
		await expect(pick(h, 'Password')).toBeVisible();
		await expect(pick(h, 'Types')).toHaveCount(0);
		await expect(next(h)).toBeDisabled();
		await pick(h, 'Password').check();
		await next(h).click();
		await expect(step(h)).toHaveText('Question 2 of 3');
		await expect(heading(h)).toHaveText('Which checks?');
		await expect(h.stage.locator('.header')).toHaveCount(0);
	});

	test('Next waits for an answer, except on an optional question', async ({ h }) => {
		await mount(h);
		await expect(next(h)).toBeDisabled();
		await expect(back(h)).toBeDisabled();
		await pick(h, 'OAuth').check();
		await expect(next(h)).toBeEnabled();
		await next(h).click();
		await expect(next(h)).toBeDisabled();
		await pick(h, 'Lint').check();
		await expect(next(h)).toBeEnabled();
		await pick(h, 'Lint').uncheck();
		await expect(next(h)).toBeDisabled();
		await pick(h, 'Types').check();
		await next(h).click();
		await expect(step(h)).toContainText('optional');
		await expect(next(h)).toBeEnabled();
	});

	test('options show their descriptions and link them to the control', async ({ h }) => {
		await mount(h);
		await expect(h.stage.getByText('Sign in with a provider')).toBeVisible();
		const d = await pick(h, 'OAuth').getAttribute('aria-describedby');
		expect(await h.stage.locator(`[id="${d}"]`).textContent()).toBe('Sign in with a provider');
		await pick(h, 'OAuth').check();
		await next(h).click();
		expect(await pick(h, 'Types').getAttribute('aria-describedby')).toBeTruthy();
	});

	test('single choice picks one; multiple choice picks several', async ({ h }) => {
		await mount(h);
		await pick(h, 'OAuth').check();
		await pick(h, 'Password').check();
		await expect(pick(h, 'OAuth')).not.toBeChecked();
		await next(h).click();
		await pick(h, 'Lint').check();
		await pick(h, 'Types').check();
		await expect(pick(h, 'Lint')).toBeChecked();
		await expect(pick(h, 'Types')).toBeChecked();
		expect(await h.stage.getByRole('radio').count()).toBe(0);
	});

	test('Back keeps earlier answers, and the pages are groups named by their question', async ({ h }) => {
		await mount(h);
		await pick(h, 'Password').check();
		await next(h).click();
		await pick(h, 'Tests').check();
		await back(h).click();
		await expect(pick(h, 'Password')).toBeChecked();
		await expect(heading(h)).toHaveText('Which method?');
		await expect(h.stage.getByRole('radiogroup').or(h.stage.getByRole('group', { name: 'Which method?' }))).toBeVisible();
		await next(h).click();
		await expect(pick(h, 'Tests')).toBeChecked();
	});

	test('focus moves to each page heading', async ({ h }) => {
		await mount(h);
		await pick(h, 'OAuth').check();
		await next(h).click();
		await expect(heading(h)).toBeFocused();
		await back(h).click();
		await expect(heading(h)).toBeFocused();
		await next(h).click();
		await pick(h, 'Types').check();
		await next(h).click();
		await next(h).click();
		await expect(heading(h)).toHaveText('Review your answers');
		await expect(heading(h)).toBeFocused();
	});

	test('the form does not take focus when it appears', async ({ h }) => {
		await mount(h);
		expect(await focusedTag(h)).toBe('BODY');
	});
});

test.describe('QuestionForm · Other', () => {
	test('single choice: Other replaces the option, and choosing an option clears Other', async ({ h }) => {
		await mount(h, 'single', { review: 'always' });
		await pick(h, 'OAuth').check();
		await other(h).fill('Magic link');
		await expect(pick(h, 'OAuth')).not.toBeChecked();
		await expect(next(h)).toBeEnabled();
		await pick(h, 'Passkey').check();
		await expect(other(h)).toHaveValue('');
		await other(h).fill('  Magic link  ');
		await next(h).click();
		await h.stage.getByRole('button', { name: 'Submit' }).click();
		expect(await submitted(h)).toEqual([[{ selected: [], other: 'Magic link' }]]);
	});

	test('multiple choice: Other adds to the chosen options', async ({ h }) => {
		await mount(h, 'multi', { review: 'always' });
		await pick(h, 'Types').check();
		await other(h).fill('Security scan');
		await expect(pick(h, 'Types')).toBeChecked();
		await next(h).click();
		await expect(h.stage.locator('.rv')).toHaveText('Types, Other: Security scan');
		await h.stage.getByRole('button', { name: 'Submit' }).click();
		expect(await submitted(h)).toEqual([[{ selected: ['Types'], other: 'Security scan' }]]);
	});

	test('Other alone answers a multiple choice question; blank Other is not an answer', async ({ h }) => {
		await mount(h, 'multi', { review: 'always' });
		await other(h).fill('   ');
		await expect(next(h)).toBeDisabled();
		await other(h).fill('Only this');
		await expect(next(h)).toBeEnabled();
	});

	test('allowOther={false} removes the field', async ({ h }) => {
		await mount(h, 'single', { allowOther: false });
		await expect(other(h)).toHaveCount(0);
	});

	test('selected options come back in option order whatever the click order', async ({ h }) => {
		await mount(h, 'multi', { review: 'always' });
		await pick(h, 'Lint').check();
		await pick(h, 'Types').check();
		await next(h).click();
		await h.stage.getByRole('button', { name: 'Submit' }).click();
		expect(await submitted(h)).toEqual([[{ selected: ['Types', 'Lint'] }]]);
	});
});

test.describe('QuestionForm · review and submit', () => {
	test('lists every question and answer, with "No answer" for a passed optional question', async ({ h }) => {
		await mount(h);
		await toReview(h);
		await expect(step(h)).toHaveText('Review');
		await expect(h.stage.locator('.review li')).toHaveCount(3);
		await expect(h.stage.locator('.rq')).toHaveText(['Which method?', 'Which checks?', 'Anything else?']);
		await expect(h.stage.locator('.rv')).toHaveText(['OAuth', 'Types, Tests', 'No answer']);
		await expect(h.stage.getByRole('button', { name: /^Edit answer/ })).toHaveCount(3);
	});

	test('Edit jumps back to that question, and Next returns to the review', async ({ h }) => {
		await mount(h);
		await toReview(h);
		await h.stage.getByRole('button', { name: 'Edit answer: Which checks?' }).click();
		await expect(step(h)).toHaveText('Question 2 of 3');
		await expect(heading(h)).toBeFocused();
		await expect(pick(h, 'Types')).toBeChecked();
		await pick(h, 'Tests').uncheck();
		await pick(h, 'Lint').check();
		await next(h).click();
		await expect(heading(h)).toHaveText('Review your answers');
		await expect(h.stage.locator('.rv')).toHaveText(['OAuth', 'Types, Lint', 'No answer']);
	});

	test('Back during an edit goes to the previous question and ends the shortcut', async ({ h }) => {
		await mount(h);
		await toReview(h);
		await h.stage.getByRole('button', { name: 'Edit answer: Anything else?' }).click();
		await back(h).click();
		await expect(step(h)).toHaveText('Question 2 of 3');
		await next(h).click();
		await expect(step(h)).toContainText('Question 3 of 3');
	});

	test('Back on the review returns to the last question', async ({ h }) => {
		await mount(h);
		await toReview(h);
		await back(h).click();
		await expect(step(h)).toContainText('Question 3 of 3');
	});

	test('Submit sends one answer per question', async ({ h }) => {
		await mount(h);
		await toReview(h);
		await h.stage.getByRole('button', { name: 'Submit' }).click();
		expect(await submitted(h)).toEqual([[{ selected: ['OAuth'] }, { selected: ['Types', 'Tests'] }, { selected: [] }]]);
	});

	test('an answer to the optional question is included; submitLabel renames the button', async ({ h }) => {
		await mount(h, 'mixed', {}, { props: { submitLabel: 'Send answers' } });
		await pick(h, 'Password').check();
		await next(h).click();
		await pick(h, 'Lint').check();
		await next(h).click();
		await pick(h, 'Yes').check();
		await next(h).click();
		await h.stage.getByRole('button', { name: 'Send answers' }).click();
		expect(await submitted(h)).toEqual([[{ selected: ['Password'] }, { selected: ['Lint'] }, { selected: ['Yes'] }]]);
	});

	test('a form with no questions goes straight to an empty review', async ({ h }) => {
		await mount(h, 'mixed', {}, { props: { questions: [] } });
		await expect(heading(h)).toHaveText('Review your answers');
		await h.stage.getByRole('button', { name: 'Submit' }).click();
		expect(await submitted(h)).toEqual([[]]);
	});
});

test.describe('QuestionForm · skip', () => {
	test('Skip calls onskip', async ({ h }) => {
		await mount(h);
		await h.stage.getByRole('button', { name: 'Skip' }).click();
		expect(await h.events('skip')).toHaveLength(1);
		expect(await h.events('submit')).toHaveLength(0);
	});

	test('Escape skips from anywhere in the form, including the Other field', async ({ h }) => {
		await mount(h);
		await pick(h, 'OAuth').focus();
		await h.page.keyboard.press('Escape');
		await other(h).focus();
		await h.page.keyboard.press('Escape');
		expect(await h.events('skip')).toHaveLength(2);
	});

	test('without onskip there is no Skip button and Escape does nothing', async ({ h }) => {
		await mount(h, 'mixed', { skip: false });
		await expect(h.stage.getByRole('button', { name: 'Skip' })).toHaveCount(0);
		await pick(h, 'OAuth').focus();
		await h.page.keyboard.press('Escape');
		await expect(heading(h)).toHaveText('Which method?');
	});
});

test.describe('QuestionForm · keyboard', () => {
	test('arrow keys move through radio options and select them', async ({ h }) => {
		await mount(h, 'single');
		await pick(h, 'OAuth').focus();
		await h.page.keyboard.press('ArrowDown');
		await expect(pick(h, 'Password')).toBeChecked();
		await h.page.keyboard.press('ArrowDown');
		await expect(pick(h, 'Passkey')).toBeChecked();
		await h.page.keyboard.press('ArrowUp');
		await expect(pick(h, 'Password')).toBeChecked();
	});

	test('arrow keys move focus between checkboxes without toggling, wrapping around', async ({ h }) => {
		await mount(h, 'multi');
		await pick(h, 'Types').focus();
		await h.page.keyboard.press('ArrowDown');
		await expect(pick(h, 'Tests')).toBeFocused();
		await h.page.keyboard.press('ArrowRight');
		await expect(pick(h, 'Lint')).toBeFocused();
		await h.page.keyboard.press('ArrowDown');
		await expect(pick(h, 'Types')).toBeFocused();
		await h.page.keyboard.press('ArrowUp');
		await expect(pick(h, 'Lint')).toBeFocused();
		await h.page.keyboard.press('ArrowLeft');
		await expect(pick(h, 'Tests')).toBeFocused();
		expect(await h.stage.getByRole('checkbox', { checked: true }).count()).toBe(0);
		await h.page.keyboard.press('Space');
		await expect(pick(h, 'Tests')).toBeChecked();
		await h.page.keyboard.press('Home'); // other keys keep their default behaviour
		await expect(pick(h, 'Tests')).toBeFocused();
	});

	test('Enter on an option goes to the next page; on the review it submits', async ({ h }) => {
		await mount(h);
		await pick(h, 'OAuth').check();
		await h.page.keyboard.press('Enter');
		await expect(step(h)).toHaveText('Question 2 of 3');
		await h.page.keyboard.press('Enter'); // nothing chosen yet: nothing happens
		await expect(step(h)).toHaveText('Question 2 of 3');
		await pick(h, 'Types').check();
		await h.page.keyboard.press('Enter');
		await h.page.keyboard.press('Enter'); // the optional page
		await expect(heading(h)).toHaveText('Review your answers');
		await expect(heading(h)).toBeFocused();
		await h.page.keyboard.press('Enter');
		expect(await submitted(h)).toHaveLength(1);
	});

	test('Enter in a single-line Other advances; Shift+Enter and multi-line text keep the newline', async ({ h }) => {
		await mount(h, 'mixed');
		await other(h).fill('first');
		await other(h).press('Shift+Enter');
		await other(h).type('second');
		await expect(step(h)).toHaveText('Question 1 of 3');
		expect(await other(h).inputValue()).toBe('first\nsecond');
		await other(h).press('Enter'); // multi-line: Enter is a newline
		expect(await other(h).inputValue()).toBe('first\nsecond\n');
		await expect(step(h)).toHaveText('Question 1 of 3');
		await other(h).fill('single line');
		await other(h).press('Enter');
		await expect(step(h)).toHaveText('Question 2 of 3');
	});

	test('Enter during IME composition does not advance', async ({ h }) => {
		await mount(h, 'single', { review: 'always' });
		await other(h).fill('にほん');
		const fire = (init: KeyboardEventInit & { keyCode?: number }) => other(h).evaluate((el: any, i: any) => {
			const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...i });
			if (i.keyCode) Object.defineProperty(e, 'keyCode', { value: i.keyCode });
			el.dispatchEvent(e);
		}, init);
		await fire({ isComposing: true });
		await fire({ keyCode: 229 });
		await expect(step(h)).toHaveText('Question 1 of 1');
		await other(h).press('Shift+Enter');
		await expect(step(h)).toHaveText('Question 1 of 1');
	});

	test('Enter on a focused button activates that button, not Next', async ({ h }) => {
		await mount(h);
		await pick(h, 'OAuth').check();
		await next(h).click();
		await pick(h, 'Types').check();
		await back(h).focus();
		await h.page.keyboard.press('Enter');
		await expect(step(h)).toHaveText('Question 1 of 3');
	});

	test('a full pass by keyboard alone', async ({ h }) => {
		await mount(h, 'mixed', { skip: false });
		await pick(h, 'OAuth').focus();
		await h.page.keyboard.press('Space');
		await h.page.keyboard.press('Enter');
		await pick(h, 'Types').focus();
		await h.page.keyboard.press('Space');
		await h.page.keyboard.press('Enter');
		await h.page.keyboard.press('Enter');
		await expect(heading(h)).toHaveText('Review your answers');
		await h.page.keyboard.press('Enter');
		expect(await submitted(h)).toEqual([[{ selected: ['OAuth'] }, { selected: ['Types'] }, { selected: [] }]]);
	});
});

test.describe('QuestionForm · tabs mode', () => {
	const tab = (h: any, name: string | RegExp) => h.stage.getByRole('tab', { name });
	const submit = (h: any) => h.stage.getByRole('button', { name: 'Submit', exact: true });
	const tabsMount = (h: any, set = 'mixed', extra: Record<string, unknown> = {}) => mount(h, set, { tabs: true, ...extra });

	test('wizard stays the default: no tabs, review page', async ({ h }) => {
		await mount(h);
		await expect(h.stage.getByRole('tablist')).toHaveCount(0);
		await expect(step(h)).toHaveText('Question 1 of 3');
	});

	test('questions are ARIA tabs with one panel, and a Submit button instead of a review page', async ({ h }) => {
		await tabsMount(h);
		await expect(h.stage.getByRole('tablist')).toBeVisible();
		await expect(h.stage.getByRole('tab')).toHaveText(['Auth', 'Question 2', 'Question 3']);
		await expect(tab(h, 'Auth')).toHaveAttribute('aria-selected', 'true');
		await expect(tab(h, 'Auth')).toHaveAttribute('tabindex', '0');
		await expect(tab(h, 'Question 2')).toHaveAttribute('tabindex', '-1');
		const panel = h.stage.getByRole('tabpanel');
		await expect(panel).toHaveAttribute('aria-labelledby', (await tab(h, 'Auth').getAttribute('id'))!);
		expect(await tab(h, 'Auth').getAttribute('aria-controls')).toBe(await panel.getAttribute('id'));
		await expect(panel.getByRole('heading', { level: 3 })).toHaveText('Which method?');
		await expect(step(h)).toHaveCount(0);
		await expect(next(h)).toHaveCount(0);
		await expect(submit(h)).toBeDisabled();
		expect(await h.audit()).toEqual([]);
	});

	test('clicking a tab shows its question; answers survive, and answered tabs get a tick', async ({ h }) => {
		await tabsMount(h);
		await expect(tab(h, 'Auth').locator('.tick')).toHaveCount(0);
		await pick(h, 'OAuth').check();
		await expect(tab(h, /^Auth/)).toContainText('(answered)');
		await expect(submit(h)).toBeDisabled();
		await tab(h, 'Question 2').click();
		await expect(heading(h)).toHaveText('Which checks?');
		await pick(h, 'Types').check();
		await tab(h, /^Auth/).click();
		await expect(pick(h, 'OAuth')).toBeChecked();
		await tab(h, /^Question 2/).click();
		await expect(pick(h, 'Types')).toBeChecked();
		await expect(submit(h)).toBeEnabled();
		await submit(h).click();
		expect(await submitted(h)).toEqual([[{ selected: ['OAuth'] }, { selected: ['Types'] }, { selected: [] }]]);
	});

	test('Left/Right/Home/End move between tabs (wrapping) and select them', async ({ h }) => {
		await tabsMount(h);
		await tab(h, 'Auth').focus();
		await h.page.keyboard.press('ArrowRight');
		await expect(tab(h, 'Question 2')).toBeFocused();
		await expect(tab(h, 'Question 2')).toHaveAttribute('aria-selected', 'true');
		await h.page.keyboard.press('End');
		await expect(tab(h, 'Question 3')).toBeFocused();
		await h.page.keyboard.press('ArrowRight');
		await expect(tab(h, 'Auth')).toBeFocused();
		await h.page.keyboard.press('ArrowLeft');
		await expect(tab(h, 'Question 3')).toBeFocused();
		await h.page.keyboard.press('Home');
		await expect(tab(h, 'Auth')).toBeFocused();
		await h.page.keyboard.press('Space');
		await expect(heading(h)).toHaveText('Which method?');
	});

	test('Alt+Left/Right switch tabs from an option or a tab, and focus goes to the tab', async ({ h }) => {
		await tabsMount(h);
		await pick(h, 'OAuth').focus();
		await h.page.keyboard.press('Alt+ArrowRight');
		await expect(tab(h, 'Question 2')).toHaveAttribute('aria-selected', 'true');
		await expect(tab(h, 'Question 2')).toBeFocused();
		await h.page.keyboard.press('Alt+ArrowLeft');
		await h.page.keyboard.press('Alt+ArrowLeft');
		await expect(tab(h, 'Question 3')).toHaveAttribute('aria-selected', 'true');
		await tab(h, 'Question 3').focus();
		await h.page.keyboard.press('Alt+ArrowRight');
		await expect(tab(h, 'Auth')).toBeFocused();
	});

	test('number keys pick option N (single) or toggle it (multiple); not while typing', async ({ h }) => {
		await tabsMount(h, 'mixed', { skip: false });
		await tab(h, 'Auth').focus();
		await h.page.keyboard.press('2');
		await expect(pick(h, 'Password')).toBeChecked();
		await h.page.keyboard.press('1');
		await expect(pick(h, 'OAuth')).toBeChecked();
		await h.page.keyboard.press('9'); // no such option
		await expect(pick(h, 'OAuth')).toBeChecked();
		await h.page.keyboard.press('0');
		await h.page.keyboard.press('Control+1'); // not a plain digit
		await expect(pick(h, 'OAuth')).toBeChecked();
		await other(h).focus();
		await h.page.keyboard.type('1');
		await expect(other(h)).toHaveValue('1');
		await expect(pick(h, 'OAuth')).not.toBeChecked(); // typing "Other" replaced the single choice
		await tab(h, /Question 2/).click();
		await tab(h, /Question 2/).focus();
		await h.page.keyboard.press('1');
		await h.page.keyboard.press('3');
		await expect(pick(h, 'Types')).toBeChecked();
		await expect(pick(h, 'Lint')).toBeChecked();
		await h.page.keyboard.press('1');
		await expect(pick(h, 'Types')).not.toBeChecked();
	});

	test('Ctrl/Cmd+Enter submits from anywhere once the required questions are answered', async ({ h }) => {
		await tabsMount(h);
		await tab(h, 'Auth').focus();
		await h.page.keyboard.press('Control+Enter');
		expect(await submitted(h)).toEqual([]);
		await h.page.keyboard.press('1');
		await tab(h, /Question 2/).click();
		await h.page.keyboard.press('Space');
		await pick(h, 'Types').check();
		await other(h).focus();
		await h.page.keyboard.press('Meta+Enter');
		expect(await submitted(h)).toEqual([[{ selected: ['OAuth'] }, { selected: ['Types'] }, { selected: [] }]]);
	});

	test('plain Enter does not advance in tabs mode, IME keys are ignored, Escape still skips', async ({ h }) => {
		await tabsMount(h, 'mixed', { skip: true });
		await pick(h, 'OAuth').check();
		await pick(h, 'OAuth').focus();
		await h.page.keyboard.press('Enter');
		await expect(heading(h)).toHaveText('Which method?');
		await pick(h, 'OAuth').evaluate((el: any) => el.dispatchEvent(new KeyboardEvent('keydown', { key: '2', bubbles: true, cancelable: true, isComposing: true })));
		await expect(pick(h, 'OAuth')).toBeChecked();
		await h.page.keyboard.press('Escape');
		expect(await h.events('skip')).toHaveLength(1);
	});

	test('submitOnModEnter and numberKeys are opt-in', async ({ h }) => {
		await h.mount('QuestionForm', { set: 'single', allowOther: true, skip: false }, { props: { mode: 'tabs', numberKeys: undefined, submitOnModEnter: undefined } });
		await tab(h, 'Auth').focus();
		await h.page.keyboard.press('1');
		await expect(pick(h, 'OAuth')).not.toBeChecked();
		await pick(h, 'OAuth').check();
		await h.page.keyboard.press('Control+Enter');
		expect(await submitted(h)).toEqual([]);
		await expect(h.stage.locator('.hint')).toHaveCount(0);
	});

	test('with the shortcuts on, the Submit button shows the Ctrl+Enter hint', async ({ h }) => {
		await tabsMount(h, 'single');
		await expect(h.stage.locator('.hint')).toBeVisible();
	});

	test('a recommended option is marked in the label, and the answer keeps the plain label', async ({ h }) => {
		await tabsMount(h, 'single');
		await expect(h.stage.getByRole('radio', { name: /^Passkey \(Recommended\)/ })).toBeVisible();
		await pick(h, 'Passkey').check();
		await submit(h).click();
		expect(await submitted(h)).toEqual([[{ selected: ['Passkey'] }]]);
		await mount(h, 'multi', {}, { props: { questions: [{ question: 'Q', multiSelect: true, options: [{ label: 'A', recommended: true }, { label: 'B' }] }] } });
		await expect(h.stage.getByRole('checkbox', { name: /^A \(Recommended\)/ })).toBeVisible();
	});
});

test.describe('QuestionForm · a single question (review)', () => {
	test('auto: no review page, no "Question 1 of 1", and a single-choice pick submits at once', async ({ h }) => {
		await mount(h, 'single');
		await expect(step(h)).toHaveCount(0);
		await expect(h.stage.getByRole('button', { name: 'Submit', exact: true })).toBeDisabled();
		await pick(h, 'Password').check();
		expect(await submitted(h)).toEqual([[{ selected: ['Password'] }]]);
	});

	test('arrow keys only move the choice: Enter confirms it', async ({ h }) => {
		await mount(h, 'single');
		await pick(h, 'OAuth').focus();
		await h.page.keyboard.press('ArrowDown');
		await expect(pick(h, 'Password')).toBeChecked();
		expect(await submitted(h)).toEqual([]);
		await h.page.keyboard.press('Enter');
		expect(await submitted(h)).toEqual([[{ selected: ['Password'] }]]);
	});

	test('multiple choice and Other end in the Submit button (submitLabel) with no review', async ({ h }) => {
		await mount(h, 'multi');
		await expect(next(h)).toHaveCount(0);
		await pick(h, 'Types').check();
		expect(await submitted(h)).toEqual([]);
		await h.stage.getByRole('button', { name: 'Submit', exact: true }).click();
		expect(await submitted(h)).toEqual([[{ selected: ['Types'] }]]);
		await mount(h, 'single');
		await other(h).fill('Magic link');
		await h.stage.getByRole('button', { name: 'Submit', exact: true }).click();
		expect(await submitted(h)).toEqual([[{ selected: [], other: 'Magic link' }]]);
	});

	test('an optional single question can be passed with Submit and shows "optional"', async ({ h }) => {
		await mount(h, 'optional');
		await expect(step(h)).toHaveText('optional');
		await h.stage.getByRole('button', { name: 'Submit', exact: true }).click();
		expect(await submitted(h)).toEqual([[{ selected: [] }]]);
	});

	test('review="always" keeps the review page for one question', async ({ h }) => {
		await mount(h, 'single', { review: 'always' });
		await expect(step(h)).toHaveText('Question 1 of 1');
		await pick(h, 'OAuth').check();
		expect(await submitted(h)).toEqual([]);
		await next(h).click();
		await expect(heading(h)).toHaveText('Review your answers');
	});

	test('several questions keep the review page under auto; never ends on a Submit button', async ({ h }) => {
		await mount(h, 'mixed');
		await pick(h, 'OAuth').check();
		await next(h).click();
		await expect(step(h)).toHaveText('Question 2 of 3');
		await mount(h, 'mixed', { review: 'never' });
		await pick(h, 'OAuth').check();
		await next(h).click();
		await pick(h, 'Types').check();
		await next(h).click();
		await expect(next(h)).toHaveCount(0);
		await h.stage.getByRole('button', { name: 'Submit', exact: true }).click();
		expect(await submitted(h)).toEqual([[{ selected: ['OAuth'] }, { selected: ['Types'] }, { selected: [] }]]);
		await mount(h, 'mixed', { review: 'never' });
		await pick(h, 'OAuth').check();
		await next(h).click();
		await pick(h, 'Types').check();
		await pick(h, 'Types').focus();
		await h.page.keyboard.press('Enter');
		await h.page.keyboard.press('Enter');
		expect((await submitted(h)).length).toBe(1);
	});
});

test.describe('QuestionForm · attention', () => {
	test('the open form has an accent frame, and a header row when a header snippet is given', async ({ h }) => {
		await mount(h, 'mixed');
		await expect(h.stage.locator('.attn')).toHaveCount(0);
		expect(await h.stage.locator('.qf').evaluate((el: HTMLElement) => getComputedStyle(el).borderTopWidth)).toBe('2px');
		await mount(h, 'mixed', { header: true });
		await expect(h.stage.locator('.attn')).toHaveText('Needs your answer');
		await expect(h.stage.getByTestId('attn-icon')).toBeVisible();
		expect(await h.audit()).toEqual([]);
	});
});

test.describe('QuestionAnswers', () => {
	const sets = {
		answers: [{ selected: ['OAuth'] }, { selected: ['Types', 'Lint'], other: 'Security' }, { selected: [] }]
	};
	const mountA = (h: any, extra: Record<string, unknown> = {}, opts: Record<string, unknown> = {}) => h.mount('QuestionAnswers', { set: 'mixed', ...extra }, opts);

	test('reads like the user reply: a heading, each question with its answers and Other text', async ({ h }) => {
		await mountA(h, {}, { props: { answers: sets.answers } });
		const root = h.stage.getByRole('region', { name: 'You answered' });
		await expect(root).toBeVisible();
		await expect(root.locator('dt')).toHaveText(['AuthWhich method?', 'Which checks?', 'Anything else?']);
		await expect(root.locator('dd')).toHaveText(['OAuth', 'Types', 'Lint', 'Other: Security', 'No answer']);
		expect(await root.evaluate((el: HTMLElement) => getComputedStyle(el).alignSelf)).toMatch(/end/);
		expect(await h.audit()).toEqual([]);
	});

	test('declined shows its own heading and every question unanswered; a missing answers array too', async ({ h }) => {
		await mountA(h, { declined: true }, { props: { answers: sets.answers } });
		await expect(h.stage.getByRole('region', { name: 'You declined to answer' })).toBeVisible();
		await expect(h.stage.locator('dd')).toHaveText(['No answer', 'No answer', 'No answer']);
		await mountA(h);
		await expect(h.stage.locator('dd')).toHaveText(['No answer', 'No answer', 'No answer']);
	});

	test('labels can be translated', async ({ h }) => {
		await mountA(h, {}, { props: { answers: sets.answers, label: 'Du hast geantwortet', emptyLabel: 'Keine Antwort' } });
		await expect(h.stage.getByRole('region', { name: 'Du hast geantwortet' })).toBeVisible();
		await expect(h.stage.locator('dd').last()).toHaveText('Keine Antwort');
	});

	test('takes the stored output of QuestionForm and fits a narrow column', async ({ h }) => {
		await h.page.setViewportSize({ width: 375, height: 667 });
		await mountA(h, {}, { width: 320, props: { answers: sets.answers } });
		const ok = await h.stage.locator('.qa').evaluate((el: HTMLElement) => el.scrollWidth <= el.clientWidth + 1);
		expect(ok).toBe(true);
	});
});

test.describe('QuestionForm · narrow and phone', () => {
	const overflow = (h: any) => h.stage.evaluate((el: HTMLElement) => {
		const form = el.querySelector('.qf') as HTMLElement;
		const r = form.getBoundingClientRect();
		const outside = [...form.querySelectorAll<HTMLElement>('*')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > r.right + 1 || b.left < r.left - 1); }).map((e) => e.className || e.tagName);
		return { sw: form.scrollWidth, cw: form.clientWidth, outside };
	});

	for (const [name, width, viewport] of [['sidebar 320px', 320, undefined], ['phone 375px', 375, { width: 375, height: 667 }]] as const)
		test(`every page fits (${name})`, async ({ h }) => {
			if (viewport) await h.page.setViewportSize(viewport);
			try {
				await h.mount('QuestionForm', { set: 'mixed', allowOther: true, skip: true }, { width, props: { questions: [
					{ header: 'A long topic header that has to wrap', question: 'A rather long question that should wrap onto several lines in a narrow column?', options: [{ label: 'An option with a long label that wraps', description: 'And a description that is also long enough to wrap in a narrow column' }, { label: 'Short' }] },
					{ question: 'Pick several', multiSelect: true, options: [{ label: 'A_very_long_unbroken_option_label_to_test_wrapping_behaviour', description: 'x' }, { label: 'B' }] }
				] } });
				const check = async () => { const o = await overflow(h); expect(o.sw, 'scrollWidth').toBeLessThanOrEqual(o.cw + 1); expect(o.outside).toEqual([]); };
				await check();
				await pick(h, 'Short').check();
				await other(h).fill('x'.repeat(80));
				await next(h).click();
				await check();
				await pick(h, 'B').check();
				await next(h).click();
				await check();
				await expect(h.stage.getByRole('button', { name: 'Submit' })).toBeVisible();
				expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
			} finally {
				await h.page.setViewportSize({ width: 1100, height: 900 });
			}
		});

	test('controls keep a usable touch size', async ({ h }) => {
		await mount(h);
		for (const loc of [next(h), h.stage.getByRole('button', { name: 'Skip' })]) expect((await loc.boundingBox())!.height).toBeGreaterThanOrEqual(24);
		expect(await other(h).evaluate((el: any) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12);
		await h.stage.evaluate((el: HTMLElement) => el.style.setProperty('--tr-text-input-min', '16px'));
		expect(await other(h).evaluate((el: any) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
	});
});
