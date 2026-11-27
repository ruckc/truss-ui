<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	type Props = Omit<HTMLAttributes<HTMLElement>, 'children' | 'title'> & {
		/** Small overline above the title. */
		eyebrow?: Snippet;
		/** The heading content. Rendered in the display font. */
		title: Snippet;
		/** The supporting paragraph under the title. */
		lede?: Snippet;
		/** Calls to action under the lede (usually Buttons). */
		actions?: Snippet;
		/** An image or other visual: beside the text on wide screens, below it on narrow ones or when centred. */
		media?: Snippet;
		/** Text alignment. `center` stacks the media under the text. */
		align?: 'start' | 'center';
		/** Heading level, 1 to 6. */
		level?: 1 | 2 | 3 | 4 | 5 | 6;
		/** The element to render. */
		as?: string;
	};

	let { eyebrow, title, lede, actions, media, align = 'start', level = 1, as = 'section', class: klass = '', ...rest }: Props = $props();
	const id = $props.id();
	const heading = $derived(`h${level}`);
</script>

<svelte:element this={as} class="tr-hero {klass}" data-align={align} data-media={!!media} aria-labelledby="{id}-t" {...rest}>
	<div class="txt">
		{#if eyebrow}<p class="eyebrow">{@render eyebrow()}</p>{/if}
		<svelte:element this={heading} class="title" id="{id}-t">{@render title()}</svelte:element>
		{#if lede}<p class="lede">{@render lede()}</p>{/if}
		{#if actions}<div class="act">{@render actions()}</div>{/if}
	</div>
	{#if media}<div class="media">{@render media()}</div>{/if}
</svelte:element>

<style>
	.tr-hero { display: grid; gap: var(--tr-space-8) var(--tr-space-9); align-items: center; }
	.tr-hero[data-media='true'][data-align='start'] { grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); }
	.tr-hero[data-align='center'] { justify-items: center; text-align: center; }
	.txt { display: flex; flex-direction: column; align-items: flex-start; gap: var(--tr-space-4); min-width: 0; }
	.tr-hero[data-align='center'] .txt { align-items: center; }
	.eyebrow { margin: 0; font-size: var(--tr-text-sm); font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.8; }
	.title { margin: 0; font-family: var(--tr-font-display); font-size: var(--tr-text-4xl); font-weight: var(--tr-display-weight, 700); font-variation-settings: var(--tr-display-axes, normal); line-height: var(--tr-leading-tight); letter-spacing: var(--tr-display-tracking); text-transform: var(--tr-display-transform); text-wrap: balance; }
	.lede { margin: 0; max-width: 40rem; font-size: var(--tr-text-xl); line-height: var(--tr-leading-normal); opacity: 0.85; }
	.act { display: flex; flex-wrap: wrap; gap: var(--tr-space-3); margin-top: var(--tr-space-2); }
	.tr-hero[data-align='center'] .act { justify-content: center; }
	.media { min-width: 0; max-width: 100%; }
	.media :global(:is(img, video, svg)) { display: block; max-width: 100%; height: auto; border-radius: var(--tr-radius-lg); }
</style>
