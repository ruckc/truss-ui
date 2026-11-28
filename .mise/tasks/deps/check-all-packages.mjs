#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

function findPackageJsons(dir, fileList = []) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const filePath = path.join(dir, file);
    if (fs.statSync(filePath).isDirectory()) {
      if (file !== 'node_modules' && file !== '.git') {
        findPackageJsons(filePath, fileList);
      }
    } else if (file === 'package.json') {
      fileList.push(filePath);
    }
  }
  return fileList;
}

const packageJsons = findPackageJsons('.');

for (const pkg of packageJsons) {
  console.log(`--- Checking ${pkg} ---`);
  try {
    const dir = path.dirname(pkg);
    const output = execSync(`npm outdated --prefix ${dir}`, { encoding: 'utf8' });
    if (output.trim()) {
      console.log(output);
    } else {
      console.log('Up to date.');
    }
  } catch (err) {
    if (err.stdout) {
      console.log(err.stdout);
    } else {
      console.error(`Error checking ${pkg}: ${err.message}`);
    }
  }
}
