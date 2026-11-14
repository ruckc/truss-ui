import type { IconDef } from './icons/paths.js';

/** The data-type vocabulary shared by `TypeGlyph` and `DataTable` (`Column.dataType`). Each kind has a glyph and a `--tr-type-<kind>` colour token. */
export type DataKind = 'string' | 'number' | 'boolean' | 'datetime' | 'geo' | 'json' | 'ref' | 'vector' | 'sensitive';

export const dataKinds: readonly DataKind[] = ['string', 'number', 'boolean', 'datetime', 'geo', 'json', 'ref', 'vector', 'sensitive'];

/** The glyph of each kind: 16 x 16 outline icons, drawn so each kind is recognisable without its colour. */
export const kindIcons: Record<DataKind, IconDef> = {
	string: { path: '<path d="M3 4.5h10M8 4.5v8M6 12.5h4"/>' },
	number: { path: '<path d="M6.5 3L5.5 13M10.5 3l-1 10M3 6h10M3 10h10"/>' },
	boolean: { path: '<rect x="1.5" y="4.5" width="13" height="7"/><rect x="8.5" y="6.5" width="4" height="3" fill="currentColor" stroke="none"/>' },
	datetime: { path: '<circle cx="8" cy="8" r="5.5"/><path d="M8 4.8V8l2.4 1.6"/>' },
	geo: { path: '<path d="M8 14.5s4.5-4.3 4.5-8a4.5 4.5 0 00-9 0c0 3.7 4.5 8 4.5 8z"/><circle cx="8" cy="6.5" r="1.5"/>' },
	json: { path: '<path d="M6.5 2.5h-1a1 1 0 00-1 1v2.2a1.3 1.3 0 01-1.5 1.3 1.3 1.3 0 011.5 1.3v2.2a1 1 0 001 1h1M9.5 2.5h1a1 1 0 011 1v2.2a1.3 1.3 0 001.5 1.3a1.3 1.3 0 00-1.5 1.3v2.2a1 1 0 01-1 1h-1"/>' },
	ref: { path: '<path d="M2.5 8H10M7 5l3 3-3 3M13 3.5v9"/>' },
	vector: { path: '<path d="M3 13L13 3M7.5 3H13v5.5"/>' },
	sensitive: { path: '<rect x="3.5" y="7" width="9" height="6.5"/><path d="M5.5 7V5a2.5 2.5 0 015 0v2"/>' }
};

/** The CSS colour (a `--tr-type-<kind>` token) of a kind. */
export const kindColor = (kind: DataKind): string => `var(--tr-type-${kind})`;

/** Raw type names (SQL, JSON Schema, Arrow, common ORMs) and the kind each maps to. Keys are lower-case; `kindOfType` looks them up after normalising. */
export const typeKinds: Record<string, DataKind> = {
	// string
	text: 'string', string: 'string', varchar: 'string', char: 'string', character: 'string', 'character varying': 'string', nvarchar: 'string', nchar: 'string', bpchar: 'string', citext: 'string', name: 'string', uuid: 'string', enum: 'string', clob: 'string', tinytext: 'string', mediumtext: 'string', longtext: 'string', utf8: 'string', largeutf8: 'string',
	// number
	number: 'number', int: 'number', integer: 'number', smallint: 'number', bigint: 'number', tinyint: 'number', mediumint: 'number', int2: 'number', int4: 'number', int8: 'number', int16: 'number', int32: 'number', int64: 'number', uint: 'number', serial: 'number', bigserial: 'number', smallserial: 'number',
	float: 'number', float4: 'number', float8: 'number', float32: 'number', float64: 'number', double: 'number', 'double precision': 'number', real: 'number', decimal: 'number', numeric: 'number', money: 'number', long: 'number', short: 'number',
	// boolean
	boolean: 'boolean', bool: 'boolean', bit: 'boolean',
	// datetime
	date: 'datetime', time: 'datetime', timetz: 'datetime', timestamp: 'datetime', timestamptz: 'datetime', datetime: 'datetime', datetime2: 'datetime', interval: 'datetime', duration: 'datetime', 'date-time': 'datetime',
	// geo
	geometry: 'geo', geography: 'geo', point: 'geo', polygon: 'geo', linestring: 'geo', multipolygon: 'geo', geojson: 'geo', geo: 'geo', box: 'geo',
	// json (and structured values)
	json: 'json', jsonb: 'json', object: 'json', array: 'json', map: 'json', struct: 'json', record: 'json', hstore: 'json', variant: 'json', list: 'json',
	// ref
	ref: 'ref', reference: 'ref', foreignkey: 'ref', fk: 'ref',
	// vector
	vector: 'vector', halfvec: 'vector', sparsevec: 'vector', embedding: 'vector', tensor: 'vector',
	// sensitive
	secret: 'sensitive', password: 'sensitive', sensitive: 'sensitive', pii: 'sensitive', encrypted: 'sensitive'
};

/**
 * The kind of a raw type name: `varchar(255)` -> string, `TIMESTAMP WITH TIME ZONE` -> datetime, `int[]` -> json, `integer` -> number.
 * `map` overrides or extends `typeKinds` (its keys are matched lower-case). An unknown name is `string`.
 */
export function kindOfType(raw: string, map?: Record<string, DataKind>): DataKind {
	const all = map ? { ...typeKinds, ...Object.fromEntries(Object.entries(map).map(([k, v]) => [k.trim().toLowerCase(), v])) } : typeKinds;
	const t = raw.trim().toLowerCase().replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim();
	if (all[t]) return all[t];
	const base = t.replace(/ with(out)? time zone$/, '').replace(/ unsigned$/, '');
	if (all[base]) return all[base];
	if (base.endsWith('[]')) return all[base.slice(0, -2)] === 'vector' ? 'vector' : 'json';
	return all[base.split(' ')[0]] ?? 'string';
}

const ISO = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const GEO = new Set(['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon', 'GeometryCollection', 'Feature', 'FeatureCollection']);

/** The kind of a JavaScript value, or `undefined` for `null` / `undefined`. ISO date strings are `datetime`; an array of numbers is a `vector`; GeoJSON is `geo`; other objects and arrays are `json`. */
export function kindOfValue(v: unknown): DataKind | undefined {
	if (v === null || v === undefined) return undefined;
	if (typeof v === 'number' || typeof v === 'bigint') return 'number';
	if (typeof v === 'boolean') return 'boolean';
	if (v instanceof Date) return 'datetime';
	if (typeof v === 'string') return ISO.test(v) ? 'datetime' : 'string';
	if (Array.isArray(v)) return v.length && v.every((x) => typeof x === 'number') ? 'vector' : 'json';
	if (typeof v === 'object') return GEO.has((v as { type?: string }).type ?? '') ? 'geo' : 'json';
	return 'string';
}
