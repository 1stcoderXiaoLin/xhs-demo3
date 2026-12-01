import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const rootDir = resolve('.');
const distDir = join(rootDir, 'dist');
// 小楼离线包只包含当前入口及其依赖；显式 --profile=all 可审查整个 dist 的归档。
const args = process.argv.slice(2);
const profile = (args.find(arg => arg.startsWith('--profile=')) || '--profile=v5').slice(10);
if (!['m1', 'v4', 'v5', 'all'].includes(profile)) throw new Error('未知打包配置：' + profile);
const archiveName = args.find(arg => !arg.startsWith('--')) || (profile === 'v5' ? 'iso-home-v5-demo.zip' : 'sticker-room-v4-riverside.zip');
if (!/^[\w-][\w.-]*\.zip$/.test(archiveName)) {
  console.error('请指定项目根目录下的 ZIP 文件名');
  process.exit(1);
}
const zipOut = join(rootDir, archiveName);

if (!existsSync(join(distDir, 'index.html'))) {
  console.error('Missing dist/index.html');
  process.exit(1);
}

if (existsSync(zipOut)) {
  rmSync(zipOut, { force: true });
}

// 收集 dist 下的普通文件作为离线包内容，跳过系统元数据与软链接。
function listFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === '__MACOSX' || entry.name === 'Thumbs.db') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFiles(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

// 清单同时用于 macOS/Linux 与 Windows，使两端归档包含相同的入口依赖。
const m1Entries = [
  'index.html', 'assets/hd2d.css', 'assets/audio.js',
  // 精绘软装在场景、反射与平面降级中共用同一套图集源文件。
  'assets/hd2d/orange-cat.webp', 'assets/hd2d/matcha-latte.webp', 'assets/hd2d/plaid-rug.webp', 'assets/hd2d/pendant.webp', 'assets/xhs-bridge.js',
  'assets/hd2d-exterior.js', 'assets/hd2d-model.js', 'assets/hd2d-textures.js', 'assets/hd2d-gl.js',
  'assets/hd2d-fallback.js', 'assets/hd2d-app.js', 'assets/hd2d/furniture-parts.webp',
  'assets/hd2d/bakery-front.webp', 'assets/hd2d/lace-chair.webp', 'assets/hd2d/tea-set.webp', 'assets/hd2d/flower-vase.webp', 'assets/hd2d/window-box.webp', 'assets/hd2d/porch-mailbox.webp', 'assets/stickers/croissant_basket.webp',
  'assets/stickers/sunset_lamp.webp', 'assets/stickers/monstera.webp', 'assets/stickers/oil_painting.webp'
];
// 当前入口的玩法、美术和多房渲染依赖必须同时入包，原始生图不进入离线包。
const v4Entries = ['v4-content','v4-art','v4-scene','v4-ui','pig-wash','window-wash','minigame'].map(name => 'assets/' + name + '.js');
v4Entries.push(...['vinyl_player','bear_lamp','pig_soap_dish'].map(name => 'assets/stickers/' + name + '.webp'));
v4Entries.push(...['cream-sofa','coffee-table','wood-bookshelf','clawfoot-tub','cat-tree','ragdoll-cat','strawberry-cake','arch-mirror','neon-dessert-sign'].map(name => 'assets/hd2d/' + name + '.webp'));
v4Entries.push(...['pano-day','pano-night','yard-ground','sakura-tree','sycamore-tree','wood-fence-flowers','errand-kiosk'].map(name => 'assets/scenery/riverside/' + name + '.webp'));
const registryPath = join(rootDir, 'data', 'v5-assets-registry.json');
const v5Registry = existsSync(registryPath) ? JSON.parse(readFileSync(registryPath, 'utf8')) : { assets: [] };
const v5Items = (v5Registry.assets || [])
  .filter(asset => asset.status === 'approved' && asset.enabledInBuild === true)
  .map(asset => asset.id);
const v5Entries = [
  'index.html',
  'assets/v5.css',
  'assets/xhs-bridge.js',
  'assets/v5-sprite-meta.js',
  'assets/v5-audio.js',
  'assets/v5-catalog-items.js',
  'assets/v5-catalog.js',
  'assets/v5-model.js',
  'assets/v5-iso-renderer.js',
  'assets/v5-closeup.js',
  'assets/v5-dailies.js',
  'assets/v5-app.js',
  ...v5Items.map(name => 'assets/v5/items/' + name + '.webp')
];
const files = profile === 'all'
  ? listFiles(distDir)
  : (profile === 'v5' ? v5Entries : m1Entries.concat(v4Entries)).map(entry => join(distDir, entry));
for (const file of files) {
  if (!existsSync(file) || !statSync(file).isFile()) throw new Error('缺少离线资源：' + file);
}
const entries = files.map(file => relative(distDir, file).split('\\').join('/')).sort();
const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$dist = '${distDir.replace(/'/g, "''")}'
$zipPath = '${zipOut.replace(/'/g, "''")}'
$zip = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  $entries = @(${entries.map(entry => "'" + entry.replace(/'/g, "''") + "'").join(',')})
  foreach ($entry in $entries) {
    $filePath = Join-Path $dist $entry
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $filePath, $entry, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
  }
} finally {
  $zip.Dispose()
}
`;

// 在 dist 中使用相对路径压缩，使 index.html 直接位于 ZIP 根目录。
const res = process.platform === 'win32'
  ? spawnSync('powershell', ['-NoProfile', '-Command', psScript], { encoding: 'utf8' })
  : spawnSync('zip', ['-q', '-X', zipOut, '-@'], { cwd: distDir, input: entries.join('\n') + '\n', encoding: 'utf8' });
if (res.status !== 0) {
  console.error(res.stderr || res.stdout || res.error?.message || 'Failed to build zip');
  process.exit(1);
}

const sizeBytes = statSync(zipOut).size;
// 当前小楼交付包为玩法素材预留空间，总压缩字节数不得超过 1.2 MiB。
if (profile === 'm1' && sizeBytes > Math.floor(1.2 * 1024 * 1024)) throw new Error('小楼离线包超过 1.2 MiB 预算');
console.log(`Built ${zipOut} (${sizeBytes} bytes) with ${files.length} files:`);
for (const f of files) {
  console.log(' - ' + relative(distDir, f).replace(/\\/g, '/'));
}
