/**
 * Type-level checks for Select's `onchange` parameter. Never executed: `npm run check` compiles it, so a regression in the
 * generic option typing fails the build. `Equal` resolves to `true` only for identical types.
 */
import { Select } from '#lib';
import type { ComponentProps } from 'svelte';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const assert = <T extends true>(): T | void => {};

type OnChange<V extends string | number | null> = NonNullable<ComponentProps<typeof Select<V>>['onchange']>;

// no null option: the value is never null
assert<Equal<Parameters<OnChange<string>>[0], string>>();
assert<Equal<Parameters<OnChange<'a' | 'b'>>[0], 'a' | 'b'>>();
assert<Equal<Parameters<OnChange<number>>[0], number>>();
// a null option widens it
assert<Equal<Parameters<OnChange<string | null>>[0], string | null>>();

// inference from the options: `value` of a null option produces `string | null`, otherwise `string`
declare function infer<V extends string | number | null>(p: { options: { value: V; label: string }[]; onchange?: (v: V) => void }): V;
const plain = infer({ options: [{ value: 'a', label: 'A' }], onchange: (v) => assert<Equal<typeof v, 'a'>>() });
const withNone = infer({ options: [{ value: null, label: 'None' }, { value: 'a', label: 'A' }], onchange: (v) => assert<Equal<typeof v, 'a' | null>>() });
void plain; void withNone;

export {};
