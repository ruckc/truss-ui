import type { ApplyOps, Id, NetworkEntity, NetworkItem, NetworkLink, NetworkOp } from './types.js';

/**
 * Applies a field patch to an item: a value sets the field, `null` deletes it, `undefined` (a key that is present but unset) is ignored, and
 * `id` / `kind` never change. Returns the same object when nothing changed, so an unchanged item keeps its identity.
 */
export function patchItem<T extends NetworkItem>(item: T, patch: Record<string, unknown>): T {
	let out: Record<string, unknown> | null = null;
	for (const k of Object.keys(patch)) {
		const v = patch[k];
		const own = Object.hasOwn(item, k);
		const skip = k === 'id' || k === 'kind' || v === undefined || (v === null && !own) || (v !== null && Object.is((item as Record<string, unknown>)[k], v));
		if (skip) continue;
		out ??= { ...item };
		if (v === null) delete out[k];
		else out[k] = v;
	}
	return (out ?? item) as T;
}

/** One collection being edited: a copy made on the first change, with an index by id built once. */
class Draft<T extends { id: Id }> {
	items: T[];
	private at: Map<Id, number> | null = null;
	constructor(src: readonly T[]) {
		this.items = src.slice();
	}
	private index(): Map<Id, number> {
		this.at ??= new Map(this.items.map((it, i) => [it.id, i]));
		return this.at;
	}
	put(item: T) {
		const idx = this.index();
		const i = idx.get(item.id);
		if (i === undefined) {
			idx.set(item.id, this.items.length);
			this.items.push(item);
		} else this.items[i] = item;
	}
	/** Replaces an existing item only (a `move` / `set` / `replace` of a missing id is ignored). */
	swap(id: Id, fn: (cur: T) => T) {
		const i = this.index().get(id);
		if (i !== undefined) this.items[i] = fn(this.items[i]);
	}
	remove(id: Id) {
		if (!this.index().has(id)) return;
		this.items = this.items.filter((it) => it.id !== id);
		this.at = null;
	}
}

/**
 * The reference semantics of a batch of operations, on plain arrays (enough for an app without a CRDT, and what the tests hold the component
 * to). Operations apply in order:
 * - `add` puts the item at the end, or replaces an item with the same id (so replaying a batch is idempotent);
 * - `remove` takes the item out (attached links are removed only by their own `remove` ops, which the component always emits);
 * - `move` sets `y`, and `x` when present, of an entity;
 * - `set` patches fields (`null` deletes one, back to its default; `id` and `kind` never change);
 * - `replace` swaps an entity for another (of any kind) under the same id.
 * Operations on an id that is not there are ignored. Returns new arrays; unchanged items keep their identity.
 */
export const applyOps: ApplyOps = (doc, ops) => {
	const entities = new Draft<NetworkEntity>(doc.entities);
	const links = new Draft<NetworkLink>(doc.links);
	for (const op of ops) applyOne(entities, links, op);
	return { entities: entities.items, links: links.items };
};

function applyOne(entities: Draft<NetworkEntity>, links: Draft<NetworkLink>, op: NetworkOp) {
	switch (op.op) {
		case 'add':
			if (op.type === 'entity') entities.put(op.item as NetworkEntity);
			else links.put(op.item as NetworkLink);
			return;
		case 'remove':
			(op.type === 'entity' ? entities : links).remove(op.id);
			return;
		case 'move':
			entities.swap(op.id, (e) => patchItem(e, op.x === undefined ? { y: op.y } : { x: op.x, y: op.y }));
			return;
		case 'set':
			if (op.type === 'entity') entities.swap(op.id, (e) => patchItem(e, op.patch));
			else links.swap(op.id, (l) => patchItem(l, op.patch));
			return;
		case 'replace':
			entities.swap(op.id, () => ({ ...op.item, id: op.id }));
			return;
	}
}

/** The ids an op touches, for telling the component's own echoes from remote changes. */
export const opId = (op: NetworkOp): Id => (op.op === 'add' ? op.item.id : op.id);
