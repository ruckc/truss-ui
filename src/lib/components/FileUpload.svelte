<script module lang="ts">
	// File ids: unique per page load, no `crypto.randomUUID` (secure contexts only).
	const idPrefix = Math.random().toString(36).slice(2, 8);
	let idSeq = 0;
	const nextId = () => `file-${idPrefix}-${++idSeq}`;
	export type FileUploadLabels = {
		/** Accessible name of the drop zone (when no `label` is given). */
		label: string;
		/** Bold part of the default prompt. */
		dropFiles: string;
		/** The word between the two parts of the default prompt. */
		or: string;
		/** Link-styled part of the default prompt. */
		browse: string;
		/** Hint listing the accepted types (when no `hint` is given). */
		accepted: (accept: string) => string;
		/** Hint giving the size limit, from the formatted size. */
		max: (size: string) => string;
		/** A file size: the number (one decimal for KB and MB) and its unit. */
		size: (value: string, unit: 'B' | 'KB' | 'MB') => string;
		/** Accessible name of the file list. */
		files: string;
		/** Error for a file whose type is not accepted. */
		typeNotAllowed: string;
		/** Error for a file over `maxSize`, from the formatted limit. */
		tooLarge: (size: string) => string;
		/** Error for a file over `maxFiles`. */
		tooMany: (max: number) => string;
		/** Error when the upload failed without a message. */
		failed: string;
		/** Accessible name of the retry button, from the file name. */
		retry: (name: string) => string;
		/** Accessible name of the button that cancels a running upload, from the file name. */
		cancel: (name: string) => string;
		/** Accessible name of the button that removes a file, from the file name. */
		remove: (name: string) => string;
	};
	const DEFAULTS: FileUploadLabels = {
		label: 'Upload files',
		dropFiles: 'Drop files here',
		or: 'or',
		browse: 'browse',
		accepted: (a) => `Accepted: ${a}`,
		max: (s) => `Max ${s}`,
		size: (v, u) => `${v} ${u}`,
		files: 'Files',
		typeNotAllowed: 'File type not allowed',
		tooLarge: (s) => `Larger than ${s}`,
		tooMany: (n) => `Limit of ${n} files`,
		failed: 'Upload failed',
		retry: (n) => `Retry ${n}`,
		cancel: (n) => `Cancel ${n}`,
		remove: (n) => `Remove ${n}`
	};
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import Button from './Button.svelte';
	import Icon from '../icons/Icon.svelte';
	import ProgressBar from './ProgressBar.svelte';
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import type { UploadItem, UploadResult } from '../types.js';

	/** Any other attribute (`data-*`, `aria-*`, `id`, `class`, ...) is forwarded to the root `<div>` that holds the drop zone and the file list (not to the drop zone itself). */
	let {
		files = $bindable([]),
		accept,
		multiple = true,
		maxSize,
		maxFiles,
		upload,
		label,
		hint,
		disabled = false,
		paste = false,
		onfiles,
		list = true,
		prompt,
		class: cls,
		labels,
		...rest
	}: {
		files?: UploadItem[];
		/** e.g. ".csv,image/*,application/pdf" */
		accept?: string;
		multiple?: boolean;
		/** Bytes. */
		maxSize?: number;
		maxFiles?: number;
		/**
		 * Your uploader (or any per-file work, e.g. parsing in the browser). Report progress 0–100.
		 * Resolve to mark the file done; resolve with `{ error: 'message' }` to mark it failed without throwing; throw to mark it failed too.
		 * The signal aborts when the file is removed or replaced. Omit to just collect files.
		 * With `multiple={false}` or `maxFiles={1}`, choosing another file replaces the current one.
		 */
		upload?: (file: File, onProgress: (pct: number) => void, signal: AbortSignal) => Promise<UploadResult>;
		label?: string;
		hint?: string;
		disabled?: boolean;
		/**
		 * Accept files from the clipboard (e.g. a pasted screenshot). `true` / `'zone'`: when the drop zone has focus.
		 * `'document'`: anywhere on the page (the listener is removed on unmount). Pasted files go through the same
		 * `accept`, `maxSize`, `maxFiles` and replace-mode rules as chosen or dropped ones. Pasted text is left alone.
		 */
		paste?: boolean | 'zone' | 'document';
		/**
		 * Called with the files that passed validation, as soon as they are added (choose, drop or paste), with or without `upload`.
		 * Without `upload`, the items simply stay `ready`: they never enter an uploading or done state.
		 */
		onfiles?: (files: File[]) => void;
		/** Show the list of files below the zone. Set false when you consume the file yourself; a rejected file is then reported in one line under the zone. */
		list?: boolean;
		/** Replaces the visible "Drop files here or browse" text. The whole zone stays a button that opens the file picker, named by `label`. */
		prompt?: string | Snippet;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<FileUploadLabels>;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'prompt'> = $props();
	const L = useLabels('FileUpload', DEFAULTS, () => labels);
	// ids of files that failed validation (size, count): retrying cannot help, whatever language their message is in
	const final = new Set<string>();

	/** One file at a time: a new file replaces the current one. */
	const single = $derived(!multiple || maxFiles === 1);
	let input: HTMLInputElement;
	let over = $state(false);
	let depth = 0;
	const ctrls = new Map<string, AbortController>();

	const fmt = (n: number) => (n < 1024 ? L.size(String(n), 'B') : n < 1048576 ? L.size((n / 1024).toFixed(1), 'KB') : L.size((n / 1048576).toFixed(1), 'MB'));
	function accepted(f: File) {
		if (!accept) return true;
		return accept.split(',').map((a) => a.trim().toLowerCase()).filter(Boolean).some((a) =>
			a.startsWith('.') ? f.name.toLowerCase().endsWith(a) : a.endsWith('/*') ? f.type.toLowerCase().startsWith(a.slice(0, -1)) : f.type.toLowerCase() === a);
	}
	const patch = (id: string, p: Partial<UploadItem>) => (files = files.map((x) => (x.id === id ? { ...x, ...p } : x)));

	async function run(it: UploadItem) {
		if (!upload) return;
		const c = new AbortController();
		ctrls.set(it.id, c);
		patch(it.id, { status: 'uploading', progress: 0, error: undefined });
		try {
			const r = await upload(it.file, (pct) => patch(it.id, { progress: Math.min(100, Math.max(0, pct)) }), c.signal);
			if (r && typeof r === 'object' && 'error' in r) patch(it.id, { status: 'error', error: r.error || L.failed });
			else patch(it.id, { status: 'done', progress: 100 });
		} catch (e) {
			if (!c.signal.aborted) patch(it.id, { status: 'error', error: e instanceof Error ? e.message : L.failed });
		} finally { ctrls.delete(it.id); }
	}
	function add(list: FileList | File[]) {
		let incoming = [...list];
		if (single) {
			for (const c of ctrls.values()) c.abort();
			files = [];
			incoming = incoming.slice(0, 1);
		}
		const fresh: UploadItem[] = incoming.map((file) => {
			const id = nextId();
			let error: string | undefined;
			if (!accepted(file)) error = L.typeNotAllowed;
			else if (maxSize != null && file.size > maxSize) { error = L.tooLarge(fmt(maxSize)); final.add(id); }
			else if (maxFiles != null && files.filter((f) => f.status !== 'error').length + incoming.indexOf(file) >= maxFiles) { error = L.tooMany(maxFiles); final.add(id); }
			return { id, file, status: error ? 'error' : 'ready', progress: 0, error };
		});
		files = [...files, ...fresh];
		const ok = fresh.filter((f) => f.status === 'ready');
		if (ok.length) onfiles?.(ok.map((f) => f.file));
		fresh.filter((f) => f.status === 'ready').forEach(run);
	}
	function remove(it: UploadItem) {
		ctrls.get(it.id)?.abort();
		files = files.filter((f) => f.id !== it.id);
	}
	function pasted(e: ClipboardEvent) {
		if (disabled || e.defaultPrevented || !e.clipboardData?.files.length) return;
		e.preventDefault();
		add(e.clipboardData.files);
	}
	$effect(() => {
		if (paste !== 'document') return;
		document.addEventListener('paste', pasted);
		return () => document.removeEventListener('paste', pasted);
	});
	const firstError = $derived(files.find((f) => f.status === 'error'));
	function drop(e: DragEvent) {
		e.preventDefault();
		over = false; depth = 0;
		if (!disabled && e.dataTransfer?.files.length) add(e.dataTransfer.files);
	}
</script>

<div class={['fu', cls]} {...rest}>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="zone" role="button" tabindex={disabled ? -1 : 0} aria-label={label ?? L.label} aria-disabled={disabled} data-over={over}
		onclick={() => !disabled && input.click()}
		onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && !disabled && (e.preventDefault(), input.click())}
		ondragenter={(e) => { e.preventDefault(); depth++; over = true; }}
		ondragover={(e) => e.preventDefault()}
		ondragleave={() => { if (--depth <= 0) { over = false; depth = 0; } }}
		ondrop={drop}
		onpaste={paste === true || paste === 'zone' ? pasted : undefined}
	>
		<span class="ic"><Icon name="upload" size={20} /></span>
		{#if typeof prompt === 'string'}<div>{prompt}</div>
		{:else if prompt}{@render prompt()}
		{:else}<div><strong>{L.dropFiles}</strong> {L.or} <span class="link">{L.browse}</span></div>{/if}
		{#if hint || accept || maxSize}
			<div class="hint">{hint ?? [accept && L.accepted(accept), maxSize != null && L.max(fmt(maxSize))].filter(Boolean).join(' · ')}</div>
		{/if}
		<input bind:this={input} type="file" class="tr-visually-hidden" {accept} multiple={!single} {disabled} tabindex="-1" aria-hidden="true"
			onchange={(e) => { add(e.currentTarget.files!); /* a type="file" input always has a FileList */ e.currentTarget.value = ''; }} />
	</div>

	{#if !list}
		{#if firstError}<div class="err solo" role="alert">{firstError.file.name}: {firstError.error}</div>{/if}
	{:else if files.length}
		<ul class="list" aria-label={L.files}>
			{#each files as it (it.id)}
				<li data-status={it.status}>
					<span class="fi"><Icon name={it.status === 'done' ? 'success' : it.status === 'error' ? 'error' : 'file'} /></span>
					<div class="meta">
						<div class="name"><span>{it.file.name}</span><span class="size">{fmt(it.file.size)}</span></div>
						{#if it.status === 'uploading'}<ProgressBar value={it.progress} size="sm" />
						{:else if it.status === 'error'}<div class="err">{it.error}</div>{/if}
					</div>
					{#if it.status === 'error' && upload && accepted(it.file) && !final.has(it.id)}
						<Button size="sm" variant="minimal" icon="refresh" aria-label={L.retry(it.file.name)} onclick={() => run(it)} />
					{/if}
					<Button size="sm" variant="minimal" intent="neutral" icon={it.status === 'uploading' ? 'cross' : 'trash'} aria-label={(it.status === 'uploading' ? L.cancel : L.remove)(it.file.name)} onclick={() => remove(it)} />
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.zone { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 24px 16px; text-align: center; color: var(--tr-on-surface-variant); background: var(--tr-surface-container-low); border: 1.5px dashed var(--tr-outline); border-radius: var(--tr-radius-md); cursor: pointer; transition: background-color var(--tr-dur) var(--tr-ease), border-color var(--tr-dur) var(--tr-ease); }
	.zone:hover:not([aria-disabled='true']) { background: var(--tr-surface-container); }
	.zone[data-over='true'] { border-color: var(--tr-primary); background: color-mix(in srgb, var(--tr-primary-container) 55%, transparent); border-style: solid; }
	.zone:focus-visible { outline: none; border-color: var(--tr-primary); box-shadow: var(--tr-focus-ring); }
	.zone[aria-disabled='true'] { opacity: 0.5; cursor: not-allowed; }
	strong { color: var(--tr-on-surface); }
	.link { color: var(--tr-primary-text, var(--tr-primary)); font-weight: 600; text-decoration: underline; }
	.ic { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; background: var(--tr-primary-container); color: var(--tr-on-primary-container); }
	.hint { font-size: var(--tr-text-sm); }
	.list { margin: 8px 0 0; padding: 0; list-style: none; display: grid; gap: 6px; }
	li { display: flex; align-items: center; gap: 10px; padding: 6px 6px 6px 10px; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	li[data-status='error'] { border-color: var(--tr-danger); }
	.fi { color: var(--tr-on-surface-variant); }
	li[data-status='done'] .fi { color: var(--tr-success); }
	li[data-status='error'] .fi { color: var(--tr-danger); }
	.meta { flex: 1; min-width: 0; }
	.name { display: flex; gap: 8px; justify-content: space-between; }
	.name span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
	.size { color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); font-variant-numeric: tabular-nums; flex: none; }
	.solo { margin-top: 6px; }
	.err { color: var(--tr-danger); font-size: var(--tr-text-sm); }
</style>
