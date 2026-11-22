import json
import urllib.request

packages = [
    "@playwright/test", "@semantic-release/changelog", "@semantic-release/exec",
    "@semantic-realease/git", "@sveltejs/adapter-static", "@sveltejs/kit",
    "@sveltejs/package", "@sveltejs/vite-plugin-svelte", "@types/node",
    "conventional-changelog-conventionalcommits", "jsdom", "monaco-editor",
    "monocart-coverage-reports", "semantic-release", "svelte", "svelte-check",
    "typescript", "vite", "vitest", "ol"
]

def get_latest(pkg):
    try:
        url = f"https://registry.npmjs.org/{pkg}/latest"
        with urllib.request.urlopen(url) as response:
            data = json.loads(response.read().decode())
            return data.get("version")
    except Exception as e:
        return None

print("package,latest")
for pkg in packages:
    latest = get_latest(pkg)
    if latest:
        print(f"{pkg},{latest}")
