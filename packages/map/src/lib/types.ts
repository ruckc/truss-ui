export type MarkerKind = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

export type MapMarker = {
	id: string;
	lon: number;
	lat: number;
	label?: string;
	description?: string;
	kind?: MarkerKind;
};

/** Basemap: OpenStreetMap tiles, none (themed graticule — works offline), or any XYZ tile source. */
export type Basemap = 'osm' | 'none' | { url: string; attribution?: string; maxZoom?: number };

export type MapSelection =
	| { type: 'marker'; marker: MapMarker }
	| { type: 'feature'; id?: string | number; properties: Record<string, unknown> };
