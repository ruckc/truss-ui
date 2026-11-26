/** A line-structured question: the first line is the heading, the rest is body text. */
export type QuestionBlock = { p: string } | { ul: string[] };
export type QuestionText = { title: string; body: QuestionBlock[] };

const ITEM = /^[-*]\s+(.*)$/;

/**
 * Splits a question on line breaks. The first non-blank line is the title; each following line is a paragraph,
 * and a run of `- item` / `* item` lines is one list. Blank lines are dropped. A single-line question has no body.
 */
export function parseQuestion(text: string): QuestionText {
	const lines = text.split(/\r\n|\r|\n/).map((l) => l.trim()).filter(Boolean);
	const title = lines.shift() ?? '';
	const body: QuestionBlock[] = [];
	for (const line of lines) {
		const item = ITEM.exec(line);
		const last = body[body.length - 1];
		if (item) {
			if (last && 'ul' in last) last.ul.push(item[1]);
			else body.push({ ul: [item[1]] });
		} else body.push({ p: line });
	}
	return { title, body };
}
