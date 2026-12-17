import type { Component } from 'svelte';
import { error } from '@sveltejs/kit';
import api from '../../../../docs/api.json';
import { slug } from '../../../../docs/slug';

export const prerender = true;

/** Hand-written recipes shown after the playground: src/docs/recipes/<Component>.svelte. A page loads its own only (#362). */
const recipes = import.meta.glob<{ default: Component }>('../../../../docs/recipes/*.svelte');

export function entries() {
	return api.map((c) => ({ component: slug(c.name) }));
}

export async function load({ params }) {
	const i = api.findIndex((c) => slug(c.name) === params.component);
	if (i < 0) error(404, 'Unknown component');
	const c = api[i];
	const same = api.filter((x) => x.category === c.category);
	const k = same.findIndex((x) => x.name === c.name);
	const recipe = await recipes[`../../../../docs/recipes/${c.name}.svelte`]?.();
	return { c, Recipe: recipe?.default, prev: same[k - 1] ?? null, next: same[k + 1] ?? null };
}
