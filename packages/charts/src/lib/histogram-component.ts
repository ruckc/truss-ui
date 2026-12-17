import type { Component, ComponentConstructorOptions, ComponentProps, SvelteComponent } from 'svelte';
import Generic from './Histogram.svelte';
import type { HistogramX } from './histogram.js';

/** The props of `Histogram`. `X` is the kind of value on the axis: `number`, `Date` or `string` (ISO 8601). */
export type HistogramProps<X extends HistogramX = number> = ComponentProps<InstanceType<typeof Generic<X>>>;

/** `ComponentProps` of a generic component is `never`, and `mount` cannot tell its type. Both read the last signature, so these keep them at the
 * props of a chart of numbers, as before `Histogram` took dates. Markup uses the first one that fits, the generic one. */
type OfNumbers = Component<HistogramProps, {}, 'range'> & (new (options: ComponentConstructorOptions<HistogramProps>) => SvelteComponent<HistogramProps> & { $$bindings?: 'range' });
export const Histogram = Generic as typeof Generic & OfNumbers;
/** A mounted `Histogram`. */
export type Histogram<X extends HistogramX = number> = InstanceType<typeof Generic<X>>;
