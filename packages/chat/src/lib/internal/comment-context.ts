import { getContext, setContext } from 'svelte';

/**
 * Whether the component is a direct entry of a CommentThread's `<ol>`, where a card must be a list item itself.
 * CommentThread sets it; every entry that hosts content of its own (Comment, ThreadEvent, ProposalCard) sets it back to `false`
 * for what it renders, so a card nested in a comment, or in a dialog opened from one, stays a plain article.
 */
const KEY = Symbol('truss-chat-comment-list');
export const setCommentList = (direct: boolean) => setContext(KEY, direct);
export const inCommentList = () => getContext<boolean | undefined>(KEY) === true;
