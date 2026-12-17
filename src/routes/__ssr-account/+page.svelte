<script lang="ts">
	// Test-only page (see tests/app-shell-342.spec.ts): a server-rendered AppShell whose account picture cannot be decoded.
	import { onMount } from 'svelte';
	import { AppShell } from '#lib';
	onMount(() => { document.documentElement.dataset.hydrated = 'true'; });
</script>

<AppShell name="Account" user={{ name: 'Jane Doe', email: 'jane@example.com', avatarUrl: 'data:image/png;base64,AAAA' }} hosts={false}><p>Content</p></AppShell>
