<script lang="ts">
	import { MediaPlayer } from '#lib';
	import { pic, vtt, wav } from './media-fixtures';

	let { kind = 'video', tracks = 0, sources = 'single', poster = false, seconds = 3, defaultTrack = false, ...rest }: { kind?: 'video' | 'audio'; tracks?: number; sources?: 'single' | 'multiple'; poster?: boolean; seconds?: number; defaultTrack?: boolean; [k: string]: any } = $props();
	const audio = $derived(wav(seconds));
	const list = $derived(Array.from({ length: tracks }, (_, i) => ({ src: vtt(`Caption ${i + 1}`), label: i ? 'Francais' : 'English', srclang: i ? 'fr' : 'en', default: defaultTrack && !i })));
</script>

<div style="width:480px;max-width:100%">
	<MediaPlayer
		{kind} label="Tour" src={sources === 'multiple' ? [{ src: '/__missing__.ogg', type: 'audio/ogg' }, { src: audio, type: 'audio/wav' }] : audio}
		tracks={tracks ? list : undefined} poster={poster ? pic(1) : undefined} data-testid="mp" {...rest}
	/>
</div>
