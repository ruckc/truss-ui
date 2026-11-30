#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const findPackageJsons = (dir, fileList = []) => {
  const files = fs.readdirSync(dir);
  files.forEach(file => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      if (!file.startsWith('.') && file !== 'node_modules') {
        findPackageJsons(filePath, fileList);
      }
    } else if (file === 'package.json') {
      fileList.push(filePath);
    }
  });
  return fileList;
};

const packageJsons = findPackageJsons('.');

packageJsons.forEach(pkgPath => {
  console.log(`Checking ${pkgPath}`);
  try {
    const dir = path.dirname(pkgPath);
    execSync(`npm outdated --prefix ${dir}`, { stdio: 'inherit' });
  } catch (e) {
    // npm outdated returns exit code 1 if there are outdated dependencies
  }
});
