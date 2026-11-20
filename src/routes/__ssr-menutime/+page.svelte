<script lang="ts">
	// Test-only page (see tests/menu-time-246.spec.ts): a server-rendered Menu whose rows carry a time.
	import { Menu } from '#lib';
	const items = [{ label: 'Weekly headcount', meta: 'draft', time: Date.UTC(2026, 0, 1, 9, 30), shortcut: 'mod+k', action: { icon: 'archive', label: 'Archive', onselect() {} } }];
</script>

<Menu {items} label="Chats" />
