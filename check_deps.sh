#!/usr/bin/env bash

check_npm_pkg() {
  local pkg=$1
  local current=$2
  
  # Remove ^ or ~ from current version
  current_clean=$(echo $current | sed 's/[^0-9.]*//g')
  
  local latest=$(curl -s "https://registry.npmjs.org/$pkg" | grep -o '"latest":"[^"]*"' | cut -d'"' -f4)
  
  if [ -z "$latest" ]; then
    echo "Could not find latest version for $pkg"
    return
  fi

  if [ "$current_clean" != "$latest" ]; then
    # Check if it's a major update
    current_major=$(echo $current_clean | cut -d. -f1)
    latest_major=$(echo $latest | cut -d. -f1)
    
    if [ "$current_major" = "$latest_major" ]; then
      echo "UPDATE: $pkg $current_clean -> $latest (minor/patch)"
    else
      echo "MAJOR_SKIP: $pkg $current_clean -> $latest"
    fi
  else
    echo "OK: $pkg $current_clean"
  fi
}

echo "Checking root devDependencies..."

# List of packages to check from package.json
packages=("@playwright/test" "@semantic-release/changelog" "@semantic-release/exec" "@semantic-release/git" "@sveltejs/adapter-static" "@sveltejs/kit" "@sveltejs/package" "@sveltejs/vite-plugin-svelte" "@types/node" "conventional-changelog-conventionalcommits" "jsdom" "monaco-editor" "monocart-coverage-reports" "semantic-release" "svelte" "svelte-check" "typescript" "vite" "vitest")

for pkg in "${packages[@]}"; do
  # Extract version from package.json
  ver=$(grep "\"$pkg\":" package.json | sed 's/.*: "\(.*\)".*/\1/' | sed 's/[^0-9.]*//g')
  if [ -n "$ver" ]; then
    check_npm_pkg "$pkg" "$ver"
  else
    # Try alternative grep if first one fails
    ver=$(grep "\"$pkg\"" package.json | sed 's/.*: "\(.*\)".*/\1/' | sed 's/[^0-9.]*//g')
    if [ -n "$ver" ]; then
      check_npm_pkg "$pkg" "$ver"
    else
      echo "Could not find version for $pkg in package.json"
    fi
  fi
done
