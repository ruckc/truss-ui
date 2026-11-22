import json

with open('package.json', 'r') as f:
    pkg = json.load(f)

updates = {
    "@playwright/test": "1.65.1",
    "@semantic-release/changelog": "7.0.0",
    "@semantic-release/exec": "7.1.0",
    "@sveltejs/adapter-static": "4.0.1",
    "@sveltejs/kit": "3.4.0",
    "@sveltejs/package": "3.0.3",
    "@sveltejs/vite-plugin-svelte": "7.3.1",
    "@types/node": "26.6.6",
    "conventional-changelog-conventionalcommits": "10.4.1",
    "jsdom": "31.0.1",
    "monaco-editor": "0.57.0",
    "monocart-coverage-reports": "3.2.1",
    "semantic-release": "26.0.1",
    "svelte": "5.59.1",
    "svelte-check": "4.7.8",
    "typescript": "7.0.2",
    "vite": "8.3.8",
    "vitest": "5.1.1",
    "ol": "10.11.0"
}

# Check devDependencies
for dep, new_version in updates.items():
    if dep in pkg.get('devDependencies', {}):
        pkg['devDependencies'][dep] = f"^{new_version}"

# Check dependencies (if any)
for dep, new_version in updates.items():
    if dep in pkg.get('dependencies', {}):
        pkg['dependencies'][dep] = f"^{new_version}"

# We also need to check the other package.json files
import os

def update_subpackage(path):
    if not os.path.exists(path):
        return
    with open(path, 'r') as f:
        sub_pkg = json.load(f)
    
    changed = False
    for dep, new_version in updates.items():
        if dep in sub_pkg.get('devDependencies', {}):
            if sub_pkg['devDependencies'][dep] != f"^{new_version}":
                sub_pkg['devDependencies'][dep] = f"^{new_version}"
                changed = True
        if dep in sub_pkg.get('dependencies', {}):
            if sub_pkg['dependencies'][dep] != f"^{new_version}":
                sub_pkg['dependencies'][dep] = f"^{new_version}"
                changed = True
    
    if changed:
        with open(path, 'w') as f:
            json.dump(sub_pkg, f, indent=2)
        print(f"Updated {path}")

with open('package.json', 'w') as f:
    json.dump(pkg, f, indent=2)

for root, dirs, files in os.walk('.'):
    for file in files:
        if file == 'package.json' and root != '.':
            update_subpackage(os.path.join(root, file))

