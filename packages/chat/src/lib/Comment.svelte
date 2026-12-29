<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { setCommentList } from './internal/comment-context.js';
	import { Avatar, Badge, RelativeTime, type Intent, type TimeValue } from '@ruckc/truss-ui';
	import { Markdown } from '@ruckc/truss-markdown';

	let {
		author,
		avatar,
		avatarReferrerpolicy,
		avatarCrossorigin,
		role,
		roleIntent = 'neutral',
		tone = 'other',
		time,
		timeFormat = 'long',
		text,
		plain = false,
		code,
		link,
		allowRelative = false,
		class: klass = '',
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLLIElement>, 'children' | 'class'> & {
		/** The author's name: the avatar's name (initials without `avatar`), the heading of the entry and, with the time, its accessible name. */
		author: string;
		/** The avatar image URL. Without it, or when it fails to load, the author's initials are shown. */
		avatar?: string;
		/** The avatar image's `referrerpolicy` (`'no-referrer'` for hosts that refuse a picture depending on the `Referer`, such as Google sign-in pictures). */
		avatarReferrerpolicy?: ReferrerPolicy;
		/** The avatar image's `crossorigin`. */
		avatarCrossorigin?: 'anonymous' | 'use-credentials';
		/** A badge next to the name: "Customer", "Team", "Bot"... */
		role?: string;
		/** Colour of the role badge. */
		roleIntent?: Intent;
		/** `self` tints the body as the reader's own comment; `other` (default) is neutral. */
		tone?: 'self' | 'other';
		/** When it was written (a `Date`, epoch ms or ISO string). Rendered with `RelativeTime`: the server and the first client render show the absolute UTC time, the relative text replaces it once mounted, and the title is always the absolute time. */
		time?: TimeValue;
		/** `long` is "3 days ago", `narrow` is "3d". */
		timeFormat?: 'long' | 'narrow';
		/** The body as Markdown (rendered from the parsed tree, nothing is injected as HTML). Used when `children` is not given. */
		text?: string;
		/** Show `text` as plain text, with line breaks kept, instead of Markdown. */
		plain?: boolean;
		/** Renders a fenced code block of the Markdown in place of the default `<pre><code>`, e.g. with `truss-code`. */
		code?: Snippet<[{ lang: string; text: string }]>;
		/** Renders a Markdown link in place of the default `<a>`, e.g. for client-side routing. */
		link?: Snippet<[{ href: string; children: Snippet }]>;
		/** Also render the Markdown's links within your site, `/` paths and `#` fragments (`allowRelative` of `Markdown`). They open in the same tab, and reach `link` like the others. */
		allowRelative?: boolean;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<li>`. `class` is added to it. */
		class?: string;
		/** The body in place of `text`. */
		children?: Snippet;
	} = $props();

	setCommentList(false); // what this entry renders is inside its <li>, not a direct entry of the list

	const id = $props.id();
</script>

<li {...rest} class={['cm', klass]} data-tone={tone}>
	<article aria-labelledby="{id}-a{time === undefined ? '' : ` ${id}-t`}" class="art">
		<Avatar name={author} src={avatar} referrerpolicy={avatarReferrerpolicy} crossorigin={avatarCrossorigin} />
		<div class="main">
			<header class="head">
				<strong id="{id}-a" class="author">{author}</strong>
				{#if role}<Badge intent={roleIntent}>{role}</Badge>{/if}
				{#if time !== undefined}<RelativeTime value={time} format={timeFormat} live id="{id}-t" class="time" />{/if}
			</header>
			<div class="body">
				{#if children}{@render children()}{:else if text}{#if plain}<div class="plain">{text}</div>{:else}<Markdown {text} {code} {link} {allowRelative} />{/if}{/if}
			</div>
		</div>
	</article>
</li>

<style>
	.cm { display: block; min-width: 0; max-width: 100%; }
	.art { display: flex; gap: var(--tr-space-3); min-width: 0; }
	.main { flex: 1; min-width: 0; }
	.head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--tr-space-1) var(--tr-space-2); min-width: 0; margin-bottom: var(--tr-space-1); }
	.author { min-width: 0; overflow-wrap: anywhere; color: var(--tr-on-surface); }
	.head :global(.time) { color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); }
	.body { min-width: 0; max-width: 100%; overflow-wrap: anywhere; line-height: 1.5; color: var(--tr-on-surface); padding: var(--tr-space-2) var(--tr-space-3); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface); }
	[data-tone='self'] .body { background: var(--tr-primary-container); color: var(--tr-on-primary-container); border-color: transparent; }
	[data-tone='self'] .body :global(a) { color: inherit; }
	.plain { white-space: pre-wrap; }
</style>
