#!/usr/bin/env node
import fs from 'fs';
import path from 'path';

const getFiles = (dir, fileList = []) => {
  const files = fs.readdirSync(dir);
  files.forEach(file => {
    const name = path.join(dir, file);
    if (fs.statSync(name).isDirectory()) {
      if (file !== 'node_modules' && !file.startsWith('.')) {
        getFiles(name, fileList);
      }
    } else {
      if (file === 'package.json') {
        fileList.push(name);
      }
    }
  });
  return fileList;
};

const allFiles = getFiles(process.cwd());

const dependencies = [];

allFiles.forEach(file => {
  const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));
  const depTypes = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];
  
  depTypes.forEach(type => {
    if (pkg[type]) {
      Object.entries(pkg[type]).forEach(([name, version]) => {
        dependencies.push({
          package: name,
          version: version,
          type: type,
          file: path.relative(process.cwd(), file),
          pkgName: pkg.name
        });
      });
    }
  });
});

console.log(JSON.stringify(dependencies, null, 2));
