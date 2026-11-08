<script lang="ts">
	const code = `await dialogs.alert('Saved.');
const ok = await dialogs.confirm('Delete the file?', { intent: 'danger', okLabel: 'Delete' });
const name = await dialogs.prompt('Your name?', { label: 'Name', validate: (v) => (v ? null : 'Required') });

// several fields at once: resolves the values, or null on Cancel / Escape
const v = await dialogs.form({
  title: 'Create token',
  description: 'Tokens can be revoked at any time.',
  fields: [
    { name: 'label', type: 'text', label: 'Label', required: true },
    { name: 'scopes', type: 'multiselect', label: 'Scopes', options: scopeOptions },
    { name: 'expires', type: 'duration', label: 'Expires after', default: 86400 }
  ],
  onsubmit: (v) => api.createToken(v) // async keeps the dialog open and busy; errors show inline
});`;
</script>

<h2>Recipe: alert, confirm, prompt and form</h2>
<p>
	Mount <code>&lt;DialogHost /&gt;</code> once; requests queue and show one at a time. <code>dialogs.form()</code> takes the same options as
	<code>&lt;FormDialog&gt;</code> (see its recipe) and resolves the typed values or <code>null</code>.
</p>
<pre><code>{code}</code></pre>
