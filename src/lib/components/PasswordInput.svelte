<script lang="ts">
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
		showLabel = 'Show password',
		capsLockText = 'Caps Lock is on',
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
		capsLockText?: string;
		hint?: string;
	} = $props();

	let caps = $state(false);
	const measured = $derived(strength ? (typeof strength === 'function' ? strength : passwordStrength)(value) : undefined);
	const track = (e: KeyboardEvent) => { if (capsLockHint) caps = e.getModifierState('CapsLock'); };
</script>

<Input
	autocomplete="current-password"
	{...rest}
	bind:value
	type={visible ? 'text' : 'password'}
	hint={caps ? capsLockText : hint}
	onkeydown={(e) => { onkeydown?.(e); track(e); }}
	onkeyup={(e) => { onkeyup?.(e); track(e); }}
	onblur={(e) => { onblur?.(e); caps = false; }}
>
	{#snippet right()}
		<Button variant="minimal" intent="neutral" size="sm" icon={visible ? 'eye-off' : 'eye'} aria-label={showLabel} pressed={visible} toggle onpressedchange={(p) => (visible = p)} disabled={rest.disabled} />
	{/snippet}
</Input>
{#if capsLockHint}<span class="tr-visually-hidden" role="status">{caps ? capsLockText : ''}</span>{/if}
{#if measured}
	<div class="meter"><ProgressBar role="meter" size="sm" intent={measured.score >= 3 ? 'success' : measured.score === 2 ? 'warning' : 'danger'} label="Password strength: {measured.label}" value={value ? (measured.score + 1) * 20 : 0} valueText={measured.label} /></div>
{/if}

<style>
	.meter { margin-top: 6px; }
</style>
