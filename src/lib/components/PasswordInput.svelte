<script module lang="ts">
	export type PasswordInputLabels = {
		/** Accessible name of the show/hide button (when no `showLabel` is given). */
		show: string;
		/** The Caps Lock warning (when no `capsLockText` is given). */
		capsLock: string;
		/** Accessible name of the strength meter, from the strength label. */
		strength: (label: string) => string;
		/** The word for a strength score, from 0 (too weak) to 4 (strong), used by the built-in estimate. */
		level: (score: 0 | 1 | 2 | 3 | 4) => string;
	};
	import { defaultStrengthLevel } from '../password.js';
	const DEFAULTS: PasswordInputLabels = { show: 'Show password', capsLock: 'Caps Lock is on', strength: (l) => `Password strength: ${l}`, level: defaultStrengthLevel };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import type { ComponentProps } from 'svelte';
	import Input from './Input.svelte';
	import Button from './Button.svelte';
	import ProgressBar from './ProgressBar.svelte';
	import { passwordStrength, type PasswordStrength } from '../password.js';

	type InputProps = ComponentProps<typeof Input>;

	let {
		value = $bindable(''),
		visible = $bindable(false),
		strength = false,
		capsLockHint = true,
		showLabel,
		capsLockText,
		labels,
		hint,
		onkeydown,
		onkeyup,
		onblur,
		...rest
	}: Omit<InputProps, 'value' | 'type' | 'right' | 'icon' | 'hint'> & {
		/** The password. Bindable. */
		value?: string;
		/** Whether the text is shown in the clear. Bindable. */
		visible?: boolean;
		/** Show a strength meter under the field. `true` uses the built-in estimate (`passwordStrength`); a function supplies your own score (0 to 4) and label. */
		strength?: boolean | ((password: string) => PasswordStrength);
		/** Warn while Caps Lock is on and the field has focus (announced politely, and shown as the hint). */
		capsLockHint?: boolean;
		/** Accessible name of the show/hide toggle, which is a pressed-state toggle button. */
		showLabel?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<PasswordInputLabels>;
		capsLockText?: string;
		hint?: string;
	} = $props();
	const L = useLabels('PasswordInput', DEFAULTS, () => labels);

	let caps = $state(false);
	const measured = $derived(strength ? (typeof strength === 'function' ? strength : (v: string) => passwordStrength(v, L.level))(value) : undefined);
	const track = (e: KeyboardEvent) => { if (capsLockHint) caps = e.getModifierState('CapsLock'); };
</script>

<Input
	autocomplete="current-password"
	{...rest}
	bind:value
	type={visible ? 'text' : 'password'}
	hint={caps ? (capsLockText ?? L.capsLock) : hint}
	onkeydown={(e) => { onkeydown?.(e); track(e); }}
	onkeyup={(e) => { onkeyup?.(e); track(e); }}
	onblur={(e) => { onblur?.(e); caps = false; }}
>
	{#snippet right()}
		<Button variant="minimal" intent="neutral" size="sm" icon={visible ? 'eye-off' : 'eye'} aria-label={showLabel ?? L.show} pressed={visible} toggle onpressedchange={(p) => (visible = p)} disabled={rest.disabled} />
	{/snippet}
</Input>
{#if capsLockHint}<span class="tr-visually-hidden" role="status">{caps ? (capsLockText ?? L.capsLock) : ''}</span>{/if}
{#if measured}
	<div class="meter"><ProgressBar role="meter" size="sm" intent={measured.score >= 3 ? 'success' : measured.score === 2 ? 'warning' : 'danger'} label={L.strength(measured.label)} value={value ? (measured.score + 1) * 20 : 0} valueText={measured.label} /></div>
{/if}

<style>
	.meter { margin-top: 6px; }
</style>
