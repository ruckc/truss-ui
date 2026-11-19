/** Pure helpers behind `PinInput`. */

export type PinType = 'numeric' | 'alphanumeric' | 'text';

const DROP: Record<PinType, RegExp> = { numeric: /[^0-9]/g, alphanumeric: /[^a-zA-Z0-9]/g, text: /\s/g };

/** Drop the characters the pin does not accept (and whitespace) and cut it to `length`. */
export function sanitizePin(raw: string, type: PinType, length: number): string {
	return raw.replace(DROP[type], '').slice(0, length);
}

/** The value as `length` cells, empty ones as `''`. */
export function pinCells(value: string, length: number): string[] {
	return Array.from({ length }, (_, i) => value[i] ?? '');
}

/**
 * The value after typing or pasting `chars` (already sanitized) into cell `index`: they overwrite from there on
 * (never leaving a gap), and focus goes to the cell after the last one written.
 */
export function pinInsert(value: string, index: number, chars: string, length: number): { value: string; focus: number } {
	const at = Math.min(index, value.length);
	const next = (value.slice(0, at) + chars + value.slice(at + chars.length)).slice(0, length);
	return { value: next, focus: Math.min(at + chars.length, length - 1) };
}

/** The value after Backspace in cell `index`: it removes that character, or the last one when the cell is empty. Focus goes to where it was removed. */
export function pinBackspace(value: string, index: number): { value: string; focus: number } {
	const at = index < value.length ? index : Math.max(0, value.length - 1);
	return { value: value.slice(0, at) + value.slice(at + 1), focus: at };
}
