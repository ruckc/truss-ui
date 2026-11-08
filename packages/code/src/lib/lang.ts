/** Language ids are Monaco's. Extensions and a few well-known file names map to them. */
const EXT: Record<string, string> = {
	ts: 'typescript', tsx: 'typescript', mts: 'typescript', cts: 'typescript',
	js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
	json: 'json', jsonc: 'json', json5: 'json', webmanifest: 'json',
	yaml: 'yaml', yml: 'yaml',
	md: 'markdown', markdown: 'markdown', mdx: 'markdown',
	html: 'html', htm: 'html', svelte: 'html', vue: 'html',
	css: 'css', scss: 'scss', less: 'less',
	sql: 'sql', pgsql: 'pgsql', psql: 'pgsql', mysql: 'mysql',
	py: 'python', pyw: 'python',
	rs: 'rust', go: 'go', java: 'java', kt: 'kotlin', swift: 'swift', rb: 'ruby', php: 'php', lua: 'lua',
	c: 'c', h: 'c', cc: 'cpp', cpp: 'cpp', cxx: 'cpp', hpp: 'cpp', hh: 'cpp', cs: 'csharp',
	sh: 'shell', bash: 'shell', zsh: 'shell', ps1: 'powershell',
	xml: 'xml', svg: 'xml', xsl: 'xml',
	toml: 'ini', ini: 'ini', conf: 'ini', cfg: 'ini', properties: 'ini',
	graphql: 'graphql', gql: 'graphql', proto: 'protobuf', tf: 'hcl', hcl: 'hcl',
	dockerfile: 'dockerfile', bat: 'bat', cmd: 'bat', r: 'r', scala: 'scala', dart: 'dart', ex: 'elixir', exs: 'elixir',
	txt: 'plaintext', log: 'plaintext', text: 'plaintext'
};
const NAMES: Record<string, string> = {
	dockerfile: 'dockerfile', makefile: 'makefile', gemfile: 'ruby', rakefile: 'ruby', '.bashrc': 'shell', '.zshrc': 'shell', '.env': 'ini',
	'.gitignore': 'plaintext', '.editorconfig': 'ini', '.babelrc': 'json', '.eslintrc': 'json'
};

/** The Monaco language id for a file path, or `undefined` when the extension is unknown. */
export function detectLanguage(path?: string): string | undefined {
	if (!path) return undefined;
	const base = path.replace(/^.*[\\/]/, '').toLowerCase();
	if (NAMES[base]) return NAMES[base];
	const dot = base.lastIndexOf('.');
	return dot < 0 ? undefined : EXT[base.slice(dot + 1)];
}

/** The language a component uses: an explicit one wins, then the path's, else plain text. */
export const resolveLanguage = (language?: string, path?: string): string => language || detectLanguage(path) || 'plaintext';

/** The SQL flavours `CodeEditor` and `CodeBlock` can tokenize for `language="sql"`. */
export type SqlDialect = 'standard' | 'postgres' | 'mysql' | 'sqlite' | 'mssql';

/** The Monarch language that is registered for SQLite (Monaco's `sql` plus the SQLite keywords; see `monaco.ts`). */
export const SQLITE_ID = 'truss-sqlite';

/** Monaco ships `sql` (Transact-SQL flavoured, so it also serves `mssql`), `pgsql` and `mysql`. */
const DIALECT_ID: Record<SqlDialect, string> = { standard: 'sql', postgres: 'pgsql', mysql: 'mysql', sqlite: SQLITE_ID, mssql: 'sql' };

/** The language id a model needs: SQL with a `dialect` becomes that dialect's tokenizer; every other language, and SQL without a dialect, is unchanged. */
export const modelLanguage = (language: string, dialect?: SqlDialect): string => (language === 'sql' && dialect ? DIALECT_ID[dialect] : language);

/** Keywords SQLite has that Monaco's generic SQL list lacks. */
export const SQLITE_KEYWORDS = [
	'ABORT', 'ANALYZE', 'ATTACH', 'AUTOINCREMENT', 'CONFLICT', 'DATABASE', 'DETACH', 'FAIL', 'GLOB', 'IGNORE', 'INDEXED', 'ISNULL', 'NOTNULL',
	'PRAGMA', 'QUERY', 'PLAN', 'REGEXP', 'REINDEX', 'RENAME', 'REPLACE', 'ROWID', 'STRICT', 'TEMP', 'TEMPORARY', 'VACUUM', 'VIRTUAL', 'WITHOUT'
];
