/**
 * Shared `height="fill"` measuring for the charts. Observes `el` (the fill wrapper) and reports the plot height:
 * the wrapper's height minus the frame's own chrome (title, legend, key, padding), found by comparing the
 * `<figure>` with the plot element matched by `probe`. The result is floored at 120px.
 * It measures again when the wrapper resizes or a piece of the chrome does (a legend or a LineChart readout that wraps): the
 * figure's children that do not hold the plot, and the plot's siblings. Never the plot or the figure, which follow the height
 * reported here: watching them would re-measure on every change of the plot, and loop (`ResizeObserver loop` errors).
 * Returns a disposer that disconnects the observer.
 */
export function watchFill(el: HTMLElement, probe: string, onHeight: (h: number) => void): () => void {
	const ro = new ResizeObserver(() => measure());
	const measure = () => {
		const fig = el.querySelector('figure'), plot = el.querySelector(probe);
		if (!fig || !plot) return;
		// re-collected each time: the plot (and its siblings) are rebuilt when the table view is toggled; observing a node twice is a no-op
		for (const c of [...fig.children, ...plot.parentElement!.children]) if (!c.contains(plot)) ro.observe(c);
		onHeight(Math.max(120, Math.floor(el.clientHeight - (fig.getBoundingClientRect().height - plot.getBoundingClientRect().height))));
	};
	ro.observe(el);
	measure();
	return () => ro.disconnect();
}
