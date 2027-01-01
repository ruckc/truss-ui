// Vite's `?worker` import, with the parameter that keeps a consuming app's dependency optimizer off it (see layout-client.ts).
declare module '*?worker&external=.marko' {
	const WorkerCtor: new () => Worker;
	export default WorkerCtor;
}
