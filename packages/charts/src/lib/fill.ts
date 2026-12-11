/**
 * Shared `height="fill"` measuring for the charts. Reports the plot height: the wrapper `el`'s height minus the frame's chrome, where
 * the chrome is the frame `<figure>`'s (`el`'s own child) height minus the plot element's (marked `data-plot`) current height: title,
 * legend, a LineChart readout, a DensityChart key, padding, whatever they are and however deep they sit. The result is floored at 120px.
 *
 * It measures again whenever the wrapper or the figure resizes, so chrome that appears, wraps or goes away later is picked up, and
 * the table view (no plot: nothing is measured) is left alone. When only the wrapper resized (the page gave the chart a new height),
 * it measures at once, in the ResizeObserver delivery: the write resizes the figure, which sits deeper than the wrapper, so the
 * observer delivers that in the same frame without a `ResizeObserver loop` error. A figure resize (chrome changed, or the plot took the
 * height reported here) is measured on the next animation frame (coalesced) instead, as writing then would resize the figure inside its
 * own delivery. When the plot took the reported height the chrome is unchanged, the height comes out the same and nothing is written:
 * it settles in one step. A height is written only when it changed by a pixel or more.
 * Returns a disposer that disconnects the observer and drops a pending frame.
 */
export function watchFill(el: HTMLElement, onHeight: (h: number) => void): () => void {
	let last = NaN, frame = 0;
	const measure = () => {
		const fig = el.querySelector(':scope > figure'), plot = fig?.querySelector('[data-plot]');
		if (!fig || !plot) return;
		const chrome = fig.getBoundingClientRect().height - plot.getBoundingClientRect().height;
		const h = Math.max(120, Math.floor(el.clientHeight - chrome));
		if (Math.abs(h - last) < 1) return;
		last = h;
		onHeight(h);
	};
	const ro = new ResizeObserver((entries) => {
		cancelAnimationFrame(frame);
		if (entries.every((e) => e.target === el)) measure();
		else frame = requestAnimationFrame(measure);
	});
	ro.observe(el);
	for (const fig of el.querySelectorAll(':scope > figure')) ro.observe(fig);
	measure();
	return () => { ro.disconnect(); cancelAnimationFrame(frame); };
}
