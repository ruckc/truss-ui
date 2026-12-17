import type { DOMAttributes } from 'svelte/elements';

/**
 * Event handlers for a component that renders one element or another (a link with `href`, a button without). They must have the same type in
 * every branch of the props union: TypeScript does not tell the branches apart when `href` is absent, so handlers that differ per branch leave
 * the event in an inline `onclick={(e) => …}` without a type (#398). `E` is the *intersection* of the elements, which accepts exactly the
 * handlers that the union of the separate types did (written for either element, or for any `MouseEvent`).
 */
export type SharedHandlers<E extends EventTarget> = Omit<DOMAttributes<E>, 'children'>;
/** The attributes of one element without its handlers (and `children`), to combine with `SharedHandlers`. */
export type WithoutHandlers<A> = Omit<A, keyof DOMAttributes<EventTarget>>;
