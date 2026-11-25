#!/bin/bash

check_npm() {
  local pkg=$1
  local current=$2
  local latest=$(curl -s https://registry.npmjs.org/$pkg/latest | grep -oP '"version":\s*"\K[^"]+')
  if [ -n "$latest" ] && [ "$latest" != "$current" ]; then
    # Check if it's a major update
    local current_major=$(echo $current | grep -oP '\d+' | head -1)
    local latest_major=$(echo $latest | grep -oP '\d+' | head -1)
    if [ "$current_major" == "$latest_major" ]; then
      echo "UPDATE: $pkg $current -> $latest"
    else
      echo "MAJOR_SKIP: $pkg $current -> $latest"
    fi
  fi
}

echo "--- Root package.json ---"
# Extracting deps from package.json manually to avoid npm issues
# Using a simpler approach for the script

# Dependencies from root package.json
check_npm "@playwright/test" "1.65.0"
check_npm "@semantic-release/changelog" "7.0.0"
check_npm "@semantic-release/exec" "7.1.0"
check_npm "@semantic-release/git" "11.0.1"
check_npm "@sveltejs/adapter-static" "4.0.1"
check_npm "@sveltejs/kit" "3.0.0"
check_npm "@sveltejs/package" "3.0.0"
check_npm "@sveltejs/vite-plugin-svelte" "7.0.0"
check_npm "@types/node" "26.6.6"
check_npm "conventional-changelog-conventionalcommits" "8.0.0"
check_npm "jsdom" "31.0.0"
check_npm "monaco-editor" "0.57.0"
check_npm "monocart-coverage-reports" "3.2.0"
check_npm "semantic-release" "25.0.9"
check_npm "svelte" "5.57.2"
check_npm "svelte-check" "4.7.5"
check_npm "typescript" "6.0.0"
check_npm "vite" "8.0.12"
check_npm "vitest" "5.1.0"

echo "--- packages/chat/package.json ---"
check_npm "@ruckc/truss-markdown" "1.47.0"

echo "--- packages/code/package.json ---"
check_npm "monaco-editor" "0.57.0"

echo "--- packages/map/package.json ---"
check_npm "ol" "10.0.0"

