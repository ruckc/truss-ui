<script lang="ts">
	// Type-level check only (never mounted): `npm run check` fails here when an avatar stops taking referrerpolicy / crossorigin (#431), or takes wrong values.
	import { Avatar, AvatarGroup, Menu, type AppShellUser, type AvatarSource, type MenuEntry, type MenuHeader } from '#lib';
	import { Comment } from '@ruckc/truss-chat';

	const src: AvatarSource = { name: 'Jane Doe', src: 'https://lh3.googleusercontent.com/a/x', referrerpolicy: 'no-referrer', crossorigin: 'anonymous' };
	const bare: AvatarSource = { name: 'Jane Doe' };
	const header: MenuHeader = { type: 'header', label: 'Jane Doe', avatar: { name: 'Jane Doe', src: 'x', referrerpolicy: 'strict-origin-when-cross-origin', crossorigin: 'use-credentials' } };
	const entries: MenuEntry[] = [header, { type: 'header', label: 'Jane Doe', avatar: src }, { label: 'One' }];
	const user: AppShellUser = { name: 'Jane Doe', email: 'j@example.com', avatarUrl: 'x', avatarReferrerpolicy: 'no-referrer', avatarCrossorigin: 'anonymous' };
	// @ts-expect-error not a referrer policy
	const badPolicy: AvatarSource = { name: 'J', referrerpolicy: 'none' };
	// @ts-expect-error the empty string is not offered: 'anonymous' says the same
	const badCors: AvatarSource = { name: 'J', crossorigin: '' };
	// @ts-expect-error not a CORS setting
	const badUserCors: AppShellUser = { name: 'J', email: 'j@example.com', avatarCrossorigin: 'include' };
	void [bare, user, badPolicy, badCors, badUserCors];
</script>

<Avatar name="Jane Doe" src="x" referrerpolicy="no-referrer" crossorigin="anonymous" />
<Avatar name="Jane Doe" />
<!-- @ts-expect-error not a referrer policy -->
<Avatar name="Jane Doe" referrerpolicy="nope" />
<AvatarGroup people={[src, { name: 'Bob', referrerpolicy: 'origin' }]} />
<Menu items={entries} label="Account" />
<Comment author="Jane Doe" avatar="x" avatarReferrerpolicy="no-referrer" avatarCrossorigin="use-credentials" />
