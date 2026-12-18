#!/usr/bin/env node
/**
 * Vercel Deploy Script for Medtime
 * Collects all source files, uploads them via Vercel File Upload API,
 * then creates a deployment referencing uploaded SHAs.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const VERCEL_TOKEN = process.env.VERCEL_TOKEN;
const TEAM_ID = process.env.VERCEL_TEAM_ID;
const PROJECT_NAME = process.env.VERCEL_PROJECT_NAME || 'medtime';

if (!VERCEL_TOKEN) {
  console.error('Error: VERCEL_TOKEN environment variable is required.');
  console.error('Usage: VERCEL_TOKEN=vcp_xxx VERCEL_TEAM_ID=team_xxx node deploy-vercel.js');
  process.exit(1);
}
if (!TEAM_ID) {
  console.error('Error: VERCEL_TEAM_ID environment variable is required.');
  process.exit(1);
}
const PROJECT_ROOT = process.cwd();

// Directories/files to skip anywhere
const SKIP = new Set([
  'node_modules', '.next', '.git', '.env.local', '.env',
  '.gitignore', 'tsconfig.tsbuildinfo', '.agents', '.gemini'
]);

// Directories/files to skip only at the project root
const ROOT_SKIP = new Set([
  'deploy-vercel.js', 'tests', 'scripts', 'supabase'
]);

function shouldSkip(name, base) {
  if (SKIP.has(name) || name.startsWith('.')) return true;
  if (!base && ROOT_SKIP.has(name)) return true;
  return false;
}

function collectFiles(dir, base = '') {
  const entries = [];
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    if (shouldSkip(item.name, base)) continue;
    const fullPath = path.join(dir, item.name);
    const relPath = base ? `${base}/${item.name}` : item.name;
    if (item.isDirectory()) {
      entries.push(...collectFiles(fullPath, relPath));
    } else if (item.isFile()) {
      entries.push({ fullPath, relPath });
    }
  }
  return entries;
}

async function uploadFile(content, sha, maxRetries = 3) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(`https://api.vercel.com/v2/files?teamId=${TEAM_ID}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${VERCEL_TOKEN}`,
          'Content-Type': 'application/octet-stream',
          'x-vercel-digest': sha,
          'Content-Length': String(content.length),
        },
        body: content,
      });

      if (res.status === 200 || res.status === 409) {
        return true;
      }

      const text = await res.text();
      console.error(`Upload attempt ${attempt} failed for sha ${sha}: ${res.status} ${text}`);
    } catch (err) {
      if (attempt === maxRetries) {
        console.error(`Upload error on attempt ${attempt} for sha ${sha}:`, err.message);
        return false;
      }
      await new Promise(r => setTimeout(r, 1000 * attempt));
    }
  }
  return false;
}

async function createDeployment(files) {
  const res = await fetch(`https://api.vercel.com/v13/deployments?teamId=${TEAM_ID}&skipAutoDetectionConfirmation=1&forceNew=1`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${VERCEL_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: PROJECT_NAME,
      project: PROJECT_NAME,
      target: 'production',
      files: files,
      projectSettings: {
        framework: 'nextjs',
        buildCommand: 'next build',
        installCommand: 'npm install',
        nodeVersion: '22.x',
      },
    }),
  });

  const data = await res.json();
  return data;
}

async function main() {
  console.log('=== Medtime Vercel Deployment ===');
  console.log(`Project root: ${PROJECT_ROOT}\n`);

  // Step 1: Collect files
  console.log('[1/4] Collecting source files...');
  const rawFiles = collectFiles(PROJECT_ROOT);
  console.log(`      Found ${rawFiles.length} files\n`);

  // Step 2: Read content and compute SHAs
  console.log('[2/4] Computing file checksums...');
  const fileEntries = [];
  for (const f of rawFiles) {
    const content = fs.readFileSync(f.fullPath);
    const sha = crypto.createHash('sha1').update(content).digest('hex');
    fileEntries.push({
      relPath: f.relPath,
      content,
      sha,
      size: content.length,
    });
  }
  console.log(`      Processed ${fileEntries.length} files\n`);

  // Step 3: Upload files
  console.log('[3/4] Uploading files to Vercel...');
  let uploadCount = 0;
  for (const entry of fileEntries) {
    const ok = await uploadFile(entry.content, entry.sha);
    if (ok) {
      uploadCount++;
    } else {
      console.error(`      FAILED: ${entry.relPath}`);
    }
  }
  console.log(`      Uploaded ${uploadCount}/${fileEntries.length} files\n`);

  // Step 4: Create deployment
  console.log('[4/4] Creating production deployment...');
  const deployFiles = fileEntries.map(e => ({
    file: e.relPath,
    sha: e.sha,
    size: e.size,
  }));

  const result = await createDeployment(deployFiles);

  if (result.error) {
    console.error('\nDeployment FAILED:', JSON.stringify(result.error, null, 2));
    process.exit(1);
  }

  console.log('\n========================================');
  console.log(' Deployment created successfully!');
  console.log('========================================');
  console.log(`  ID:      ${result.id}`);
  console.log(`  URL:     https://${result.url}`);
  console.log(`  Status:  ${result.readyState || result.status}`);
  console.log(`  Target:  ${result.target || 'production'}`);
  if (result.inspectorUrl) {
    console.log(`  Inspect: ${result.inspectorUrl}`);
  }
  console.log('========================================');
  console.log(`\nDEPLOYMENT_ID=${result.id}`);
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
