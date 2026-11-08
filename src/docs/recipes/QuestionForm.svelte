<script lang="ts">
	import { QuestionForm, type QuestionAnswer } from '@ruckc/truss-chat';

	const questions = [
		{ header: 'Auth', question: 'Which sign-in method should I add?', options: [{ label: 'OAuth', description: 'Sign in with a provider' }, { label: 'Password' }, { label: 'Passkey', description: 'No password to remember' }] },
		{ question: 'Which checks should run?', multiSelect: true, options: [{ label: 'Types' }, { label: 'Tests', description: 'Unit and end-to-end' }, { label: 'Lint' }] },
		{ question: 'Anything else?', optional: true, options: [{ label: 'No' }, { label: 'Yes, ask me later' }] }
	];

	let result = $state('');
	let key = $state(0);
	const submit = (answers: QuestionAnswer[]) => (result = JSON.stringify(answers));
	const skip = () => (result = 'skipped');
	const again = () => { result = ''; key++; };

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
