import { error } from '@sveltejs/kit';
import api from '../../../../docs/api.json';
import { slug } from '../../../../docs/slug';

export const prerender = true;

export function entries() {
	return api.map((c) => ({ component: slug(c.name) }));
}

export function load({ params }) {
	const i = api.findIndex((c) => slug(c.name) === params.component);
	if (i < 0) error(404, 'Unknown component');
	const c = api[i];
	const same = api.filter((x) => x.category === c.category);
	const k = same.findIndex((x) => x.name === c.name);
	return { c, prev: same[k - 1] ?? null, next: same[k + 1] ?? null };
}
