/**
 * Shared `height="fill"` measuring for the charts. Observes `el` (the fill wrapper) and reports the plot height:
 * the wrapper's height minus the frame's own chrome (title, legend, key, padding), found by comparing the
 * `<figure>` with the plot element matched by `probe`, again whenever the wrapper or the figure resizes. The result is floored at 120px.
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
	// the frame's chrome can change height on its own (a LineChart readout that wraps, a legend that wraps): measure again then.
	// When only the plot grows, the chrome is unchanged and the height measured is the same, so this does not loop.
	for (const fig of el.querySelectorAll('figure')) ro.observe(fig);
	measure();
	return () => ro.disconnect();
}
