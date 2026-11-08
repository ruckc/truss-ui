import { test, expect } from './fixtures';

// #112: isInside / ensureId walk popover owner chains.
test('isInside walks popover owner chains and tolerates odd input', async ({ h }) => {
	const r = await h.page.evaluate(() => {
		const p = (window as any).__h.lib.popover;
		const d = document.createElement('div');
		d.innerHTML = `
			<div id="root"><button id="trig">t</button><span id="plain">x</span></div>
			<div id="pop1" data-tr-popover data-tr-owner="trig"><b id="in1">a</b>
				<div id="pop2" data-tr-popover data-tr-owner="pop1"><i id="in2">b</i></div></div>
			<div id="foreign" data-tr-popover data-tr-owner="nope"><u id="in3">c</u></div>
			<div id="loopA" data-tr-popover data-tr-owner="loopB"><s id="in4">d</s></div>
			<div id="loopB" data-tr-popover data-tr-owner="loopA"></div>
			<div id="noowner" data-tr-popover><em id="in5">e</em></div>
			<p id="away">f</p>`;
		document.body.append(d);
		const g = (id: string) => document.getElementById(id)!;
		const root = g('root');
		const out = {
			nullRoot: p.isInside(g('in1'), null),
			nullTarget: p.isInside(null, root),
			self: p.isInside(root, root),
			child: p.isInside(g('plain'), root),
			owned: p.isInside(g('in1'), root),
			nested: p.isInside(g('in2'), root),
			textNode: p.isInside(g('in2').firstChild, root),
			missingOwner: p.isInside(g('in3'), root),
			loop: p.isInside(g('in4'), root),
			noOwnerAttr: p.isInside(g('in5'), root),
			away: p.isInside(g('away'), root),
			detached: p.isInside(document.createTextNode('x'), root),
			idKeep: p.ensureId(g('trig'), 'zzz'),
			idSet: p.ensureId(document.createElement('i'), 'gen')
		};
		d.remove();
		return out;
	});
	expect(r).toEqual({ nullRoot: false, nullTarget: false, self: true, child: true, owned: true, nested: true, textNode: true, missingOwner: false, loop: false, noOwnerAttr: false, away: false, detached: false, idKeep: 'trig', idSet: 'gen' });
});
