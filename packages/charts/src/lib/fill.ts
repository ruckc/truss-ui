/**
 * Shared `height="fill"` measuring for the charts. Observes `el` (the fill wrapper) and reports the plot height:
 * the wrapper's height minus the frame's own chrome (title, legend, key, padding), found by comparing the
 * `<figure>` with the plot element matched by `probe`. The result is floored at 120px.
 * Returns a disposer that disconnects the observer.
 */
export function watchFill(el: HTMLElement, probe: string, onHeight: (h: number) => void): () => void {
	const measure = () => {
		const fig = el.querySelector('figure'), plot = el.querySelector(probe);
		if (!fig || !plot) return;
		onHeight(Math.max(120, Math.floor(el.clientHeight - (fig.getBoundingClientRect().height - plot.getBoundingClientRect().height))));
	};
	const ro = new ResizeObserver(measure);
	ro.observe(el);
	measure();
	return () => ro.disconnect();
}
