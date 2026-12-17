/**
 * @internal Where a row of a form's `rows` value came from: the row of the original value it was made from, or `null` for one the user added. `schemaToFields`
 * marks the rows it makes from a value, `FormState` carries the mark along as rows are added and removed, and `toValue` reads it to give every row its own
 * keys back. The mark is a symbol that is not enumerable: it shows in no loop, comparison or JSON, and a copy of the row does not have it.
 */
const ORIGIN = Symbol('row origin');

export type RowOrigin = object | null;

export function markRow<T extends object>(row: T, origin: RowOrigin): T {
	return Object.defineProperty(row, ORIGIN, { value: origin, configurable: true });
}
/** `undefined`: nobody said. */
export const rowOrigin = (row: object): RowOrigin | undefined => (row as { [ORIGIN]?: RowOrigin })[ORIGIN];
