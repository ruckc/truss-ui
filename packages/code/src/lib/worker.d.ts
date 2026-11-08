// Vite's `?worker` imports (the consuming app's bundler resolves them).
declare module '*?worker' {
	const WorkerCtor: new () => Worker;
	export default WorkerCtor;
}
