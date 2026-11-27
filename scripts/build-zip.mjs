import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const rootDir = resolve('.');
const distDir = join(rootDir, 'dist');
const zipOut = join(rootDir, 'sticker-room-v0.1.zip');

if (!existsSync(join(distDir, 'index.html'))) {
  console.error('Missing dist/index.html');
  process.exit(1);
}

if (existsSync(zipOut)) {
  rmSync(zipOut, { force: true });
}

function listFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === '.DS_Store' || name.startsWith('._')) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...listFiles(full));
    } else if (st.isFile()) {
      out.push(full);
    }
  }
  return out;
}

const files = listFiles(distDir);
const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$dist = '${distDir.replace(/'/g, "''")}'
$zipPath = '${zipOut.replace(/'/g, "''")}'
$zip = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  $items = Get-ChildItem -Path $dist -Recurse -File | Where-Object { $_.Name -ne '.DS_Store' -and -not $_.Name.StartsWith('._') }
  foreach ($f in $items) {
    $rel = $f.FullName.Substring($dist.Length + 1).Replace('\\', '/')
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
  }
} finally {
  $zip.Dispose()
}
`;

const res = spawnSync('powershell', ['-NoProfile', '-Command', psScript], { encoding: 'utf8' });
if (res.status !== 0) {
  console.error(res.stderr || res.stdout || 'Failed to build zip');
  process.exit(1);
}

const sizeBytes = statSync(zipOut).size;
console.log(`Built ${zipOut} (${sizeBytes} bytes) with ${files.length} files:`);
for (const f of files) {
  console.log(' - ' + relative(distDir, f).replace(/\\/g, '/'));
}
