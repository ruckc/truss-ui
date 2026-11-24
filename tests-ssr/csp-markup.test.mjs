// #251: no truss component may render a `style=` attribute / `style:` directive (blocked by a CSP without 'unsafe-inline' when server-rendered)
// or its own <style> element (it must go through GeneratedStyle, which carries the nonce). Dynamic values go through the CSSOM
// (`cssvars` / `csstext` attachments); a first paint that needs them uses `SsrStyle` (a nonced rule). The allowlist below is what is left on purpose.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');

function* svelteFiles(dir) {
	for (const n of readdirSync(dir)) {
		const p = join(dir, n);
		if (n === 'node_modules' || n === 'dist') continue;
		if (statSync(p).isDirectory()) yield* svelteFiles(p);
		else if (n.endsWith('.svelte')) yield p;
	}
}

const libs = [join(root, 'src', 'lib'), ...readdirSync(join(root, 'packages')).map((p) => join(root, 'packages', p, 'src', 'lib'))];
const files = libs.flatMap((d) => { try { return [...svelteFiles(d)]; } catch { return []; } });

/** markup with the `<style>` blocks, `<script>` blocks and comments removed */
const markup = (src) => src.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<!--[\s\S]*?-->/g, '');

/**
 * Allowed on purpose: the consumer's own `style` prop passed through to the root of the layout primitives (their markup, their CSP concern).
 * Nothing else: every other site is converted.
 */
const PASS_THROUGH = 'style={style || undefined}';

test('no component renders a style= attribute or style: directive (the consumer style prop pass-through aside)', () => {
	const bad = [];
	for (const f of files) {
		const m = markup(readFileSync(f, 'utf8')).split(PASS_THROUGH).join('');
		const hits = m.match(/[\s"'}]style(:[\w-]+)?=|\sstyle:[\w-]+|\s\{style\}/g);
		if (hits) bad.push(`${f.slice(root.length + 1)}: ${hits.length}`);
	}
	assert.deepEqual(bad, [], 'convert to scoped CSS / a data attribute / the cssvars or csstext attachments (src/lib/cssvars.ts), see the Content Security Policy docs page');
});

test('the only <style> element a component creates is GeneratedStyle (it carries the CSP nonce)', () => {
	const bad = files
		.filter((f) => !f.endsWith('GeneratedStyle.svelte'))
		.filter((f) => /<svelte:element\s+this=\{\s*['"]style['"]\s*\}|createElement\(['"]style['"]\)|insertAdjacentHTML/.test(markup(readFileSync(f, 'utf8')) + readFileSync(f, 'utf8').replace(/<style[\s\S]*?<\/style>/g, '')))
		.map((f) => f.slice(root.length + 1));
	assert.deepEqual(bad, []);
});

test('no component writes the style attribute from script', () => {
	const bad = files.filter((f) => /setAttribute\(\s*['"]style['"]/.test(readFileSync(f, 'utf8'))).map((f) => f.slice(root.length + 1));
	assert.deepEqual(bad, []);
});
