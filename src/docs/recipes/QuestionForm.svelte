<script lang="ts">
	import { QuestionForm, QuestionAnswers, type QuestionAnswer } from '@ruckc/truss-chat';
	import { Icon } from '@ruckc/truss-ui';

	const questions = [
		{ header: 'Auth', question: 'Which sign-in method should I add?', options: [{ label: 'OAuth', description: 'Sign in with a provider' }, { label: 'Password' }, { label: 'Passkey', description: 'No password to remember' }] },
		{ question: 'Which checks should run?', multiSelect: true, options: [{ label: 'Types' }, { label: 'Tests', description: 'Unit and end-to-end' }, { label: 'Lint' }] },
		{ question: 'Anything else?', optional: true, options: [{ label: 'No' }, { label: 'Yes, ask me later' }] }
	];

	const batch = [{ header: 'Pull requests', question: 'Fix these 3 pull requests?\n#12 Add retry to the uploader\n#15 Fix the flaky date test\n#19 Bump svelte\n- Each fix gets its own branch\n- Nothing is merged without review', options: [{ label: 'Fix all three' }, { label: 'Only the failing one' }] }];
	const batchUsage = `// Line breaks in \`question\` are kept. The first line is the heading (and the form's accessible name);
// the lines after it are normal-weight body text, linked with aria-describedby. "- item" lines make a list.
const questions = [{
  question: 'Fix these 3 pull requests?\n#12 Add retry to the uploader\n#15 Fix the flaky date test\n- Each fix gets its own branch',
  options: [{ label: 'Fix all three' }, { label: 'Only the failing one' }]
}];
// QuestionAnswers and the review page show the same heading and body.`;
	let stored = $state<QuestionAnswer[] | undefined>();
	let result = $state('');
	let key = $state(0);
	const submit = (answers: QuestionAnswer[]) => ((stored = answers), (result = JSON.stringify(answers)));
	const skip = () => (result = 'skipped');
	const again = () => { result = ''; stored = undefined; key++; };

	const acp = `// An ACP form elicitation asks one string (single choice) or string[] (multiple choice) per question,
// named question_0, question_1, ... plus an optional question_N_custom for free text.
const questions = schema.questions; // the same array you pass to <QuestionForm {questions} />

function onsubmit(answers) {
  const content = {};
  answers.forEach((a, i) => {
    content[\`question_\${i}\`] = questions[i].multiSelect ? a.selected : (a.selected[0] ?? '');
    if (a.other) content[\`question_\${i}_custom\`] = a.other; // the "Other" text
  });
  respond({ action: 'accept', content });
}

function onskip() {
  respond({ action: 'decline' }); // or 'cancel'
}`;
	const usage = `<QuestionForm {questions} onsubmit={onsubmit} onskip={onskip} />

// questions: { header?: string; question: string; options: { label: string; description?: string }[];
//              multiSelect?: boolean; optional?: boolean }[]
// answers[i]: { selected: string[]; other?: string }`;
	const tabsUsage = `<!-- questions as tabs: Left/Right/Home/End move between them, an answered tab shows a tick,
     Alt+Left/Right works from anywhere, 1-9 pick option N, Ctrl/Cmd+Enter submits -->
<QuestionForm {questions} mode="tabs" numberKeys submitOnModEnter onsubmit={onsubmit} onskip={onskip} />

// an option can be marked: { label: 'OAuth', recommended: true } shows "OAuth (Recommended)"`;
	const answered = `<!-- while open: an attention frame, plus an optional header row -->
<QuestionForm {questions} onsubmit={save}>
  {#snippet header()}<Icon name="help" /> Claude needs your answer{/snippet}
</QuestionForm>

<!-- afterwards (also after a reload, from what onsubmit returned): read-only, like the user's reply -->
<QuestionAnswers {questions} answers={saved} />
<QuestionAnswers {questions} declined />   <!-- the form was skipped -->

<!-- one question: no review page; a single-choice pick submits at once. review="always" | "never" overrides -->
<QuestionForm questions={[one]} onsubmit={save} />`;
</script>

<h2>Recipe: asking the user questions</h2>
<p>
	One question per page, with Back and Next, then a review page that lists every answer with an <em>Edit</em> button before <em>Submit</em>. Choose with the arrow keys, press <kbd>Enter</kbd>
	for Next (or Submit), and <kbd>Escape</kbd> to skip. In a single-choice question the <em>Other</em> text replaces the chosen option; in a multiple-choice question it is added to them. Focus moves to each
	page's heading, and the form works in a 320px sidebar.
</p>
<div class="demo">
	{#key key}<QuestionForm {questions} onsubmit={submit} onskip={skip} />{/key}
	{#if result}
		<p class="result"><code>{result}</code> <button type="button" onclick={again}>Try again</button></p>
	{/if}
</div>
<pre><code>{usage}</code></pre>

<h3>Open and answered in the thread</h3>
<p>
	An open form sits in an accent frame, and a <code>header</code> snippet adds a header row (an icon and "Claude needs your answer"). With exactly one question <code>review="auto"</code> (the default) skips the review page:
	a single-choice pick submits at once (moving with the arrow keys only selects; <kbd>Enter</kbd> confirms), and multiple choice or <em>Other</em> ends in the Submit button. Use <code>review="always"</code> to keep the page or <code>"never"</code> to drop it for several questions.
	<code>QuestionAnswers</code> shows the exchange afterwards, built from the same <code>Question[]</code> and <code>QuestionAnswer[]</code>.
</p>
<div class="demo">
	{#key key}
		<QuestionForm questions={questions.slice(0, 1)} onsubmit={submit} onskip={skip}>
			{#snippet header()}<Icon name="help" /> Claude needs your answer{/snippet}
		</QuestionForm>
	{/key}
	{#if stored}<QuestionAnswers questions={questions.slice(0, 1)} answers={stored} />{/if}
</div>
<pre><code>{answered}</code></pre>

<h3>Batch confirmation</h3>
<p>
	A question can have several lines. The first line is the heading and the question's name; the lines after it show as normal-weight text, and a run of <code>- item</code> or <code>* item</code> lines becomes a list.
	The text is plain: nothing is parsed as Markdown or injected as HTML. The review page and <code>QuestionAnswers</code> use the same layout.
</p>
<div class="demo">
	{#key key}<QuestionForm questions={batch} onsubmit={submit} onskip={skip} />{/key}
</div>
<pre><code>{batchUsage}</code></pre>

<h3>Tabs mode</h3>
<p>
	<code>mode="tabs"</code> shows every question as a tab (the ARIA tabs pattern) with a Submit button that is enabled once each required question is answered, and no review page. A tick marks answered tabs.
	<code>numberKeys</code> makes <kbd>1</kbd> to <kbd>9</kbd> pick (or toggle) that option, except while typing in <em>Other</em>, and <code>submitOnModEnter</code> submits with <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Enter</kbd>.
	The default is still <code>mode="wizard"</code>.
</p>
<pre><code>{tabsUsage}</code></pre>

<h3>Mapping an ACP form elicitation</h3>
<p>
	Questions come in as the plain array above, and the answers go back as <code>question_N</code> and <code>question_N_custom</code> fields in the elicitation response's <code>content</code>.
</p>
<pre><code>{acp}</code></pre>

<style>
	.demo { max-width: 360px; margin: 12px 0 16px; }
	.result { margin: 8px 0 0; overflow-wrap: anywhere; font-size: var(--tr-text-sm); }
	.result button { margin-left: 8px; }
</style>
