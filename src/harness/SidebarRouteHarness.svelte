<script lang="ts">
	// #450: a Sidebar whose links are real SvelteKit navigations on the harness route (?sb450=…), with a beforeNavigate guard the test arms.
	// The spec puts the URL back to /__harness after each test.
	import { beforeNavigate, goto } from '$app/navigation';
	import { onMount, untrack } from 'svelte';
	import { Sidebar } from '#lib';

	let { active = $bindable(), followRoute, variant }: {
		active?: string;
		followRoute?: boolean;
		/** `app`: a home link every other link is under (an app served under a base path). `relative`: relative hrefs, for a test that adds a <base>. */
		variant?: 'app' | 'relative';
	} = $props();
	let block = false;
	beforeNavigate((nav) => { if (block) nav.cancel(); });
	onMount(() => {
		(window as any).__sb450 = {
			goto, block: (v: boolean) => (block = v),
			/** a new array with the same items, as a parent that rebuilds its list passes; `without` leaves those ids out */
			items: (without: string[] = []) => (items = all.filter((e) => !without.includes((e as { id?: string }).id ?? '')))
		};
		return () => delete (window as any).__sb450;
	});
	const routes = [
		{ heading: 'Routes' },
		// first, so that on ?sb450=one#sb450-hash One (query only) comes after a better match
		{ id: 'hash', label: 'Hash', href: '#sb450-hash' },
		{ id: 'root', label: 'Root', icon: 'home' as const, href: '/' },
		{ id: 'one', label: 'One', icon: 'file' as const, href: '/__harness?sb450=one' },
		// the same URL as One: of two equal matches, the one clicked wins
		{ id: 'one-again', label: 'One again', icon: 'file' as const, href: '/__harness?sb450=one' },
		{ id: 'two', label: 'Two', icon: 'file' as const, href: '?sb450=two' },
		// two parameters, which a URL holds in any order among others
		{ id: 'multi', label: 'Multi', icon: 'file' as const, href: '/__harness?b=2&sb450=multi' },
		// a parent path: /docs/button/ (reached by a shallow goto, so the harness stays on screen) matches it
		{ id: 'deep', label: 'Deep', icon: 'folder' as const, href: '/docs/' },
		{ id: 'away', label: 'Away', href: 'https://example.invalid/__harness' },
		// does not parse as a URL: never matches
		{ id: 'bad', label: 'Bad', href: 'http://[' },
		{ id: 'btn', label: 'Button', icon: 'cog' as const },
		{ id: 'grp', label: 'Group', icon: 'folder' as const, children: [{ id: 'kid', label: 'Kid', href: '/__harness?sb450=kid' }, { id: 'kidbtn', label: 'Kid button' }] }
	];
	const app = [
		{ id: 'home', label: 'Home', icon: 'home' as const, href: '/docs/' },
		{ id: 'theming', label: 'Theming', icon: 'file' as const, href: '/docs/theming/' },
		{ id: 'forms', label: 'Forms', icon: 'file' as const, href: '/docs/forms/' }
	];
	const relative = [
		{ id: 'theming', label: 'Theming', icon: 'file' as const, href: 'theming/' },
		{ id: 'cafe', label: 'Café', icon: 'file' as const, href: 'caf%c3%a9/' }
	];
	// the set is chosen once, at mount
	const all = untrack(() => (variant === 'app' ? app : variant === 'relative' ? relative : routes));
	let items = $state.raw<typeof routes>(all);
</script>

<Sidebar {items} bind:active {followRoute} />
