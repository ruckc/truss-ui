import { untrack } from 'svelte';
import { hotkeys } from './hotkeys.svelte.js';
import type { IconSource } from './types.js';

export type Command = {
	/** Unique id. Registering the same id again replaces the earlier command. */
	id: string;
	label: string;
	/** Heading the command is listed under in the palette and the shortcut sheet. */
	group?: string;
	icon?: IconSource;
	/** Extra words the palette's search matches. */
	keywords?: string[];
	/** Bound globally while registered: `mod+shift+n`, `g h`... */
	shortcut?: string;
	/** Return false to hide the command from the palette and pause its shortcut. */
	when?: () => boolean;
	/** Let the shortcut fire while the user is typing in a field. */
	allowInInput?: boolean;
	run: () => void | Promise<void>;
};

/**
 * Registry behind `<CommandPalette>` and `<ShortcutSheet>`. Registration is reactive, so palettes update as screens
 * register and unregister their own commands.
 */
class CommandStore {
	#items = $state.raw<Command[]>([]);
	#unbind = new Map<string, () => void>();

	/** Every registered command. */
	get all(): Command[] { return this.#items; }
	/** The commands whose `when` currently allows them. */
	get available(): Command[] { return this.#items.filter((c) => !c.when || c.when()); }

	register(cmd: Command): () => void {
		return untrack(() => {
			this.#remove(cmd.id);
			this.#items = [...this.#items, cmd];
			if (cmd.shortcut)
				this.#unbind.set(cmd.id, hotkeys.register(cmd.shortcut, () => void cmd.run(), { description: cmd.label, group: cmd.group, when: cmd.when, allowInInput: cmd.allowInInput }));
			return () => untrack(() => { if (this.#items.includes(cmd)) this.#remove(cmd.id); });
		});
	}
	#remove(id: string) {
		this.#unbind.get(id)?.();
		this.#unbind.delete(id);
		this.#items = this.#items.filter((c) => c.id !== id);
	}
	/** Run a command by id (regardless of `when`). Returns false if there is none. */
	async run(id: string): Promise<boolean> {
		const c = this.#items.find((x) => x.id === id);
		if (!c) return false;
		await c.run();
		return true;
	}
}

export const commands = new CommandStore();

/** Register a command; returns the function that unregisters it (call it from `onDestroy` / an effect cleanup). */
export const registerCommand = (cmd: Command): (() => void) => commands.register(cmd);

/**
 * Fuzzy subsequence score of `query` in `text`: -1 when the letters do not appear in order, otherwise higher is better
 * (consecutive letters and word starts score more).
 */
export function fuzzyScore(query: string, text: string): number {
	const q = query.toLowerCase().replace(/\s+/g, ''), t = text.toLowerCase();
	if (!q) return 0;
	let ti = 0, score = 0, run = 0;
	for (const ch of q) {
		const at = t.indexOf(ch, ti);
		if (at < 0) return -1;
		run = at === ti && ti > 0 ? run + 1 : 0;
		score += 1 + run * 2 + (at === 0 || /[\s\-_/.]/.test(t[at - 1]) ? 3 : 0);
		ti = at + 1;
	}
	return score - t.length * 0.01 + (t.startsWith(q) ? 5 : t.includes(q) ? 3 : 0);
}
