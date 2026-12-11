/**
 * Shared `height="fill"` measuring for the charts. Reports the plot height: the wrapper `el`'s height minus the frame's chrome, where
 * the chrome is the `<figure>`'s height minus the plot element's (matched by `probe`) current height: title, legend, a LineChart readout,
 * a DensityChart key, padding, whatever they are and however deep they sit. The result is floored at 120px.
 *
 * It measures again whenever the wrapper or the figure resizes, so chrome that appears, wraps or goes away later is picked up, and
 * the table view (no plot: nothing is measured) is left alone. The figure also resizes when the plot takes the height reported here,
 * but then the chrome is unchanged, the height comes out the same and nothing is written: it settles in one step. The write is
 * deferred to the next animation frame (coalesced), never made inside the ResizeObserver delivery, so there is no
 * `ResizeObserver loop` error, and it happens only when the height changed by a pixel or more.
 * Returns a disposer that disconnects the observer and drops a pending frame.
 */
export function watchFill(el: HTMLElement, probe: string, onHeight: (h: number) => void): () => void {
	let last = NaN, frame = 0;
	const measure = () => {
		const fig = el.querySelector('figure'), plot = el.querySelector(probe);
		if (!fig || !plot) return;
		const chrome = fig.getBoundingClientRect().height - plot.getBoundingClientRect().height;
		const h = Math.max(120, Math.floor(el.clientHeight - chrome));
		if (Math.abs(h - last) < 1) return;
		last = h;
		onHeight(h);
	};
	const ro = new ResizeObserver(() => {
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(measure);
	});
	ro.observe(el);
	for (const fig of el.querySelectorAll('figure')) ro.observe(fig);
	measure();
	return () => { ro.disconnect(); cancelAnimationFrame(frame); };
}
