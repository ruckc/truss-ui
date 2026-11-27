import type { Attachment } from 'svelte/attachments';

/**
 * @internal The sliding selection indicator of Tabs and SegmentedControl (#288). Attach it to the (positioned) container: it measures the
 * container's selected item (`selector`), writes its box as `--slide-x`, `--slide-y`, `--slide-w`, `--slide-h` on the container and sets `data-slid` on it.
 * The component's CSS then paints the selected pill on the container's `::before` (before that, on the item itself, so server-rendered and
 * unhydrated markup look the same) and transitions its box, so moving the selection slides the pill. A pseudo-element keeps the container's
 * children exactly its items (a tablist holds only tabs). `key` is read so the attachment re-measures when the selection changes; `on`
 * false leaves the container alone. Re-measures on resize (fonts loading, labels changing, the container showing up from `display: none`).
 * Sets properties through the CSSOM, so a strict CSP is fine.
 */
export function slideIndicator(selector: string, key: () => unknown, on: () => boolean = () => true): Attachment<HTMLElement> {
	return (box) => {
		key();
		if (!on()) return;
		const place = () => {
			const b = box.getBoundingClientRect();
			const r = box.querySelector(selector)?.getBoundingClientRect();
			if (!r?.width || !b.width) return;
			box.style.setProperty('--slide-x', `${r.left - b.left - box.clientLeft + box.scrollLeft}px`);
			box.style.setProperty('--slide-y', `${r.top - b.top - box.clientTop + box.scrollTop}px`);
			box.style.setProperty('--slide-w', `${r.width}px`);
			box.style.setProperty('--slide-h', `${r.height}px`);
			box.setAttribute('data-slid', '');
		};
		place();
		const ro = new ResizeObserver(place);
		ro.observe(box);
		for (const el of box.children) ro.observe(el);
		return () => ro.disconnect();
	};
}
