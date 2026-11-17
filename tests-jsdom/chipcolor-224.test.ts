import { describe, expect, it } from 'vitest';
import { chipColor, chipHex, chipStyle } from '../src/lib/chipcolor.js';
import { contrast } from '../src/lib/color.js';

// #224: the hex validation and the derived 4.5:1 text colours of Tag, ToggleChip and ChipGroup `color`.
describe('chip colour helper', () => {
	it('accepts only 3 and 6 digit hex colours', () => {
		for (const ok of ['#fff', '#FFAA00', '#12ab9f']) expect(chipHex(ok)).toBeTruthy();
		for (const bad of ['fff', '#ff', '#fffff', '#ffffffff', 'red', 'rgb(0,0,0)', '#fff;x:y', 5, null, undefined]) expect(chipHex(bad as any)).toBeUndefined();
		expect(chipColor('red')).toBeUndefined();
		expect(chipStyle('red')).toBeUndefined();
		expect(chipStyle('red', 'margin:0')).toBe('margin:0');
		expect(chipStyle('#fff', 5)).toBe(chipColor('#fff'));
		expect(chipStyle('#fff', 'margin:0')).toBe(`${chipColor('#fff')};margin:0`);
	});
	it('derives text that reads at 4.5:1 in light and dark for a sweep of colours', () => {
		const parse = (s: string) => { const m = s.match(/#[0-9a-f]{6}/g)!; return m; };
		const rgb = (h: string) => ({ r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16) });
		const light = rgb('#fbfbfe'), dark = rgb('#111318');
		for (let i = 0; i < 4096; i += 37) {
			const hex = '#' + (i * 4093 % 0x1000000).toString(16).padStart(6, '0');
			const css = chipColor(hex)!;
			const get = (name: string) => parse(css.split(';').find((p) => p.startsWith(name))!);
			const [tl, td] = get('--chip-tint'), [xl, xd] = get('--chip-text'), [ol, od] = get('--chip-ot');
			const [on] = get('--chip-on'), [c] = get('--chip-c');
			expect(contrast(rgb(xl), rgb(tl)), `${hex} tonal light`).toBeGreaterThanOrEqual(4.5);
			expect(contrast(rgb(xd), rgb(td)), `${hex} tonal dark`).toBeGreaterThanOrEqual(4.5);
			expect(contrast(rgb(ol), light), `${hex} outlined light`).toBeGreaterThanOrEqual(4.5);
			expect(contrast(rgb(od), dark), `${hex} outlined dark`).toBeGreaterThanOrEqual(4.5);
			expect(contrast(rgb(on), rgb(c)), `${hex} solid`).toBeGreaterThanOrEqual(4.5);
		}
	});
});
