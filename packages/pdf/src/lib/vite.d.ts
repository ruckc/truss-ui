// Vite's imports with the parameter that keeps the dependency optimizer off them (see pdfjs.ts).
declare module '*?url&external=.marko' {
	const url: string;
	export default url;
}
declare module '*/assets.js?external=.marko' {
	export function bundledDataOptions(found?: boolean): Record<string, unknown>;
}
