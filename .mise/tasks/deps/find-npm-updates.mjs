#!/usr/bin/env node
import fs from 'fs';
import { execSync } from 'child_process';
import { globSync } from 'glob';
import semver from 'semver';

const files = globSync('package.json packages/**/package.json');
const updates = [];

files.forEach(file => {
  const content = JSON.format = JSON.parse(fs.readFileSync(file, 'utf8'));
  const depTypes = ['dependencies', 'devDependencies', 'peerDependencies'];
  
  depTypes.forEach(type => {
    if (!content[type]) return;
    
    for (const [pkg, range] of Object.entries(content[type])) {
      try {
        const latest = execSync(`npm view ${pkg} version`, { encoding: 'utf8' }).trim();
        
        const minVer = semver.minVersion(range);
        if (!minVer) continue;
        
        const currentMajor = semver.major(minVer);
        const latestMajor = semver.major(latest);
        
        if (currentMajor === latestMajor && semver.gt(latest, minVer)) {
          updates.push({
            file,
            type,
            pkg,
            oldRange: range,
            newRange: `^${latest}`,
            oldVersion: minVer.version,
            newVersion: latest,
            reason: 'minor/patch update'
          });
        }
      } catch (e) {
        // skip
      }
    }
  });
});

console.log(JSON.stringify(updates, null, 2));
