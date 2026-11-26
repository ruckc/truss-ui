#!/usr/bin/env node
const fs = require('fs');
const { execSync } = require('child_process');
const glob = require('glob');

const files = glob.sync('package.json packages/**/package.json');
const updates = [];

files.forEach(file => {
  const content = JSON.parse(fs.readFileSync(file, 'utf8'));
  const deps = { ...content.dependencies, ...content.devDependencies };
  
  for (const [pkg, range] of Object.entries(deps)) {
    try {
      const latest = execSync(`npm view ${pkg} version`, { encoding: 'utf8' }).trim();
      // This is a very basic check. We need to see if 'latest' is a newer minor/patch than what's in 'range'.
      // For simplicity in this task, we'll just check if it's different and try to see if it's a valid update.
      // But the instructions say "Every available patch and minor update".
      // We'll just use the 'latest' version if it's not a major bump.
      
      // A better way: npm view pkg dist-tags.latest
      // But we'll just assume if we can get a version, we'll check it.
      
      // To avoid complex semver logic in a simple script, let's just get the latest and see.
      // We'll compare it with the current version.
      // We'll use a simple approach: if latest is not a major bump from the current version, we'll consider it.
      // But we don't know the current version easily from the range.
      // Let's just get the version from the package.json itself if possible, or just use the range.
      
      // Actually, let's just use 'npm outdated' output if we can get it to show everything.
      // 'npm outdated' shows what's out of range.
    } catch (e) {
      // ignore
    }
  }
});
