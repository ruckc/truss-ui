/** Pure helpers behind `TableOfContents`. */

/** One entry of the list: the id of the heading it links to, its text, and an optional depth (1 = top level) used for indentation. */
export type TocItem = { id: string; label: string; level?: number };

/** `Getting started!` becomes `getting-started`. */
export function slugifyHeading(text: string): string {
	return text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section';
}

/**
 * The headings under `root` that match `selector`, as items plus their elements. A heading without an id is given
 * one from its text (made unique with a numeric suffix); the level comes from the tag (`h2` is 1 when `h2` is the shallowest matched).
 */
export function collectHeadings(root: ParentNode, selector: string): { items: TocItem[]; elements: HTMLElement[] } {
	const elements = [...root.querySelectorAll<HTMLElement>(selector)].filter((el) => el.textContent.trim());
	const taken = new Set<string>(elements.map((el) => el.id).filter(Boolean));
	const rank = (el: HTMLElement) => (/^H([1-6])$/.test(el.tagName) ? +el.tagName[1] : 1);
	const top = Math.min(...elements.map(rank), 6);
	const items = elements.map((el) => {
		if (!el.id) {
			const base = slugifyHeading(el.textContent);
			let id = base;
			for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
			taken.add(id);
			el.id = id;
		}
		return { id: el.id, label: el.textContent.trim(), level: rank(el) - top + 1 };
	});
	return { items, elements };
}

/** The nearest ancestor that scrolls vertically (`null` when the page itself scrolls). */
export function scrollParent(el: Element): HTMLElement | null {
	for (let p = el.parentElement; p; p = p.parentElement) {
		if (/(auto|scroll|overlay)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight) return p;
	}
	return null;
}

/**
 * Which heading is current: the last one whose top is at or above `line` (all `tops` measured from the same origin),
 * the first one while none has reached it, and the last one once the scroller is at its end (a short last section can never reach the line).
 */
export function activeIndex(tops: readonly number[], line: number, atEnd = false): number {
	if (!tops.length) return -1;
	if (atEnd) return tops.length - 1;
	let at = 0;
	tops.forEach((t, i) => { if (t <= line) at = i; });
	return at;
}
