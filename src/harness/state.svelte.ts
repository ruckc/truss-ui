/** Reactive scratch state the harness exposes to tests: bound values and fired callbacks. */
function safe(v: unknown): unknown {
	try {
		return JSON.parse(JSON.stringify(v, (_, x) => (x instanceof Event ? `[${x.type} event]` : x instanceof Node ? `[${x.nodeName}]` : typeof x === 'function' ? '[fn]' : x)));
	} catch {
		return String(v);
	}
}

class HarnessState {
	vals = $state<Record<string, any>>({});
	events: { name: string; args: unknown[] }[] = [];
	/** How many times the component wrote each bound prop (its setter calls), e.g. to check a prop is not rewritten when nothing changed. */
	writes: Record<string, number> = {};
	/** Bumped on every reset so writes from a previous mount can be ignored. */
	gen = 0;
	reset() {
		this.gen++;
		this.vals = {};
		this.events = [];
		this.writes = {};
	}
	event(name: string, args: unknown[]) {
		this.events.push({ name, args: args.map(safe) });
	}
	snapshot() {
		return { vals: $state.snapshot(this.vals), events: this.events, writes: { ...this.writes } };
	}
}

export const hs = new HarnessState();
