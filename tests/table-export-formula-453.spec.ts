import { test, expect } from './fixtures';

// #453: CSV and TSV exports guard text against spreadsheet formula injection (CWE-1236): text that a spreadsheet would run as a
// formula gets a leading apostrophe, inside the RFC 4180 quoting. Numbers stay numbers, JSON is unchanged, and `formulaGuard`
// (false) turns it off. Leading whitespace is trim-aware: " =1" is guarded too, because a spreadsheet may trim it on import.

type Fn = (m: any) => unknown;
const run = <T>(h: any, f: Fn): Promise<T> => h.page.evaluate((src: string) => new Function('m', `return (${src})(m)`)((window as any).__h.lib.tableExport), f.toString());

test.describe('table-export formula guard (#453)', () => {
	test('guardFormula: each trigger character, numbers, leading whitespace and ordinary text', async ({ h }) => {
		const inputs = ['=1+2', '+1+2', '-1+2', '@SUM(A1)', '\t=1', '\rx', '=HYPERLINK("evil","y")', '-12.5', '+3', '-.5', '1e-9', ' -7 ', '-', '+', '-1-2',
			' =1', '  +cmd', '\n@x', 'a=1', 'plain', '', '12', ' plain', '\t12', '-Infinity'];
		const out = await run<string[]>(h, (m) => ['=1+2', '+1+2', '-1+2', '@SUM(A1)', '\t=1', '\rx', '=HYPERLINK("evil","y")', '-12.5', '+3', '-.5', '1e-9', ' -7 ', '-', '+', '-1-2',
			' =1', '  +cmd', '\n@x', 'a=1', 'plain', '', '12', ' plain', '\t12', '-Infinity'].map(m.guardFormula));
		expect(out).toEqual([
			"'=1+2", "'+1+2", "'-1+2", "'@SUM(A1)", "'\t=1", "'\rx", `'=HYPERLINK("evil","y")`,
			'-12.5', '+3', '-.5', '1e-9', ' -7 ', // plain numbers are left alone, so they stay numbers
			"'-", "'+", "'-1-2", // a sign that is not the start of a number
			"' =1", "'  +cmd", "'\n@x", // trim-aware: a trigger after leading whitespace
			'a=1', 'plain', '', '12', ' plain',
			"'\t12", // TAB itself is a trigger, even in front of digits
			"'-Infinity"
		]);
		expect(out).toHaveLength(inputs.length);
	});

	test('CSV and TSV: guarded text, numbers in numeric columns and as text, quoting still valid, JSON unchanged', async ({ h }) => {
		const out = await run<string[]>(h, (m) => {
			const cols = [
				{ key: 't', header: 'Text' },
				{ key: 'n', header: 'Num', type: 'number' },
				{ key: 'f', header: 'Fmt', format: (v: string) => v },
				{ key: 'o', header: 'Obj' },
				{ key: 'd', header: 'Date', type: 'date' }
			];
			const rows = [
				{ t: '=1+2', n: -12.5, f: '@x', o: null, d: 'not a date' },
				{ t: '+3', n: 3, f: '-12.5', o: { a: 1 }, d: '2024-03-01' },
				{ t: '=A1,B1', n: 10n, f: 'ok', o: null, d: '-x' },
				{ t: '=say "hi"', n: -0.5, f: '\tx', o: null, d: null },
				{ t: ' -cmd', n: Number.NEGATIVE_INFINITY, f: '\r=1', o: null, d: null }
			];
			const guardedHeader = [{ key: 't', header: '=Header' }];
			return [
				m.toCsv(rows, cols), m.toTsv(rows, cols), m.toJson(rows.slice(0, 2), cols.slice(0, 2)),
				m.toCsv([{ t: 'x' }], guardedHeader), m.toCsv([{ t: '=1' }], guardedHeader, { formulaGuard: false }),
				m.serializeRows(rows.slice(0, 1), cols, 'tsv', { header: false, formulaGuard: false }),
				m.serializeRows(rows.slice(0, 1), cols, 'csv', { header: false })
			];
		});
		expect(out[0].split('\r\n')).toEqual([
			'Text,Num,Fmt,Obj,Date',
			"'=1+2,-12.5,'@x,,not a date",
			'+3,3,-12.5,"{""a"":1}",2024-03-01',
			`"'=A1,B1",10,ok,,'-x`, // the apostrophe goes inside the quotes
			`"'=say ""hi""",-0.5,'\tx,,`, // a TAB needs no quoting in CSV
			`' -cmd,-Infinity,"'\r=1",,` // a raw number is never guarded; CR still forces quoting
		]);
		expect(out[1].split('\n')).toEqual([
			'Text\tNum\tFmt\tObj\tDate',
			"'=1+2\t-12.5\t'@x\t\tnot a date",
			'+3\t3\t-12.5\t"{""a"":1}"\t2024-03-01', // TSV quotes a field holding a quote, as before
			"'=A1,B1\t10\tok\t\t'-x",
			`"'=say ""hi"""\t-0.5\t"'\tx"\t\t`, // TAB is the delimiter: quoted, apostrophe inside
			`' -cmd\t-Infinity\t"'\r=1"\t\t`
		]);
		expect(JSON.parse(out[2])).toEqual([{ t: '=1+2', n: -12.5 }, { t: '+3', n: 3 }]); // JSON is unchanged
		expect(out[3]).toBe("'=Header\r\nx"); // headers are guarded too
		expect(out[4]).toBe('=Header\r\n=1'); // opt-out: exactly as before
		expect(out[5]).toBe('=1+2\t-12.5\t@x\t\tnot a date');
		expect(out[6]).toBe("'=1+2,-12.5,'@x,,not a date");
	});

	test('formatted numbers stay numbers (sign, currency, grouping, decimals, %); anything more is guarded', async ({ h }) => {
		const kept = ['-1,000', '-$1,000', '-1.234,5', '+1 234,5', '-1\u00a0234', '-1\u202f234,5', '-12%', '-12,5 %', '- 5', '-€1.000,00', '+£3', '-¥100', '-$ 1,000.50', ' -1,000 ', '-1e3', '+3'];
		const guarded = ['-1+1', '+1-1', '-2+3', '-1e3+cmd', '-0x1F', '-1,000=cmd', '-1 000(', '-1|2', '-$', '-%', '-1,000abc', '-1,0@0', '-12%%', '-$$1', '-1\t2', '+A1', '-e3'];
		const out = await h.page.evaluate(([k, g]) => {
			const m = (window as any).__h.lib.tableExport;
			return [k.map(m.guardFormula), g.map(m.guardFormula), m.toCsv([{ v: -1000, f: -1000 }], [{ key: 'v', header: 'V' }, { key: 'f', header: 'F', format: (v: number) => `-$${Math.abs(v).toLocaleString('en-US')}` }])];
		}, [kept, guarded] as const);
		expect(out[0]).toEqual(kept);
		expect(out[1]).toEqual(guarded.map((t) => `'${t}`));
		expect(out[2]).toBe('V,F\r\n-1000,"-$1,000"'); // a column's formatted negative amount stays a number (quoted for its comma)
	});

	test('CSV: a ";" followed by a trigger gets the apostrophe after it, and fields holding ";" are quoted (de/fr/nl Excel splits on ";")', async ({ h }) => {
		const out = await run<string[]>(h, (m) => {
			const cols = [{ key: 't', header: 'A;=B' }];
			const rows = [{ t: "x;=cmd|' /C calc'!A0" }, { t: 'a; @SUM(1)' }, { t: 'a;b' }, { t: '1;-2' }, { t: '=a;=b' }, { t: 'a;\t=1' }, { t: 'a;-1+1' }];
			return [m.toCsv(rows, cols), m.toTsv(rows.slice(0, 1), cols), m.toCsv(rows.slice(0, 1), cols, { formulaGuard: false })];
		});
		expect(out[0].split('\r\n')).toEqual([
			`"A;'=B"`,
			`"x;'=cmd|' /C calc'!A0"`,
			`"a;' @SUM(1)"`,
			'"a;b"', // quoted, nothing to guard
			'"1;-2"', // a number after the ";" stays a number
			`"'=a;'=b"`,
			`"a;'\t=1"`,
			`"a;'-1+1"`
		]);
		expect(out[1]).toBe("A;=B\nx;=cmd|' /C calc'!A0"); // TSV: ";" is not a separator there
		expect(out[2]).toBe("A;=B\r\nx;=cmd|' /C calc'!A0"); // opt-out: as before
	});

	test('DataTable: TSV copy is guarded; formulaGuard={false} copies the text as it is', async ({ h }) => {
		await h.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
		const columns = [{ key: 'id', header: '#', type: 'number' }, { key: 'name', header: 'Name' }, { key: 'delta', header: 'Delta', type: 'number' }];
		const rows = [{ id: 1, name: '=HYPERLINK("evil","y")', delta: -3 }, { id: 2, name: '@cmd', delta: 4.5 }, { id: 3, name: '-12.5', delta: 0 }];
		const clip = () => h.page.evaluate(() => navigator.clipboard.readText());
		const copy = async (item: string) => { await h.stage.getByRole('button', { name: 'Copy / Export' }).click(); await h.page.getByRole('menuitem', { name: item }).click(); };

		await h.mount('DataTable', { rows: 3 }, { props: { columns, rows, pagination: false } });
		await copy('Copy as TSV');
		await expect.poll(clip).toBe(`#\tName\tDelta\n1\t"'=HYPERLINK(""evil"",""y"")"\t-3\n2\t'@cmd\t4.5\n3\t-12.5\t0`);
		await copy('Copy as CSV');
		await expect.poll(clip).toBe(`#,Name,Delta\r\n1,"'=HYPERLINK(""evil"",""y"")",-3\r\n2,'@cmd,4.5\r\n3,-12.5,0`);

		await h.mount('DataTable', { rows: 3 }, { props: { columns, rows, pagination: false, formulaGuard: false } });
		await copy('Copy as TSV');
		await expect.poll(clip).toBe(`#\tName\tDelta\n1\t"=HYPERLINK(""evil"",""y"")"\t-3\n2\t@cmd\t4.5\n3\t-12.5\t0`);
	});
});
