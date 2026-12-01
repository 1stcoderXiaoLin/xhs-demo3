const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function makeSyntheticMagentaSheetDataUrl() {
  const py = `
import base64, io
from PIL import Image, ImageDraw
img = Image.new('RGB', (160, 160), (255, 0, 255))
d = ImageDraw.Draw(img)
d.rectangle([20, 20, 60, 60], fill=(247, 241, 229))
d.rectangle([100, 20, 140, 60], fill=(217, 166, 115))
buf = io.BytesIO()
img.save(buf, format='PNG')
print('data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode('ascii'))
`;
  const res = spawnSync('python', ['-c', py], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  return res.stdout.trim();
}

test('asset studio API end-to-end: registry, art-bible, update, reprocess, import & delete', async () => {
  const { createStudioServer } = await import('../scripts/asset-studio-server.mjs');
  const server = createStudioServer({ rootDir: ROOT });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const rawTestFile = path.join(ROOT, 'artifacts', 'v5', 'raw', '_tmp_test_sheet.png');

  try {
    // 1. GET /api/registry
    const regRes = await fetch(baseUrl + '/api/registry');
    assert.equal(regRes.status, 200);
    const regData = await regRes.json();
    assert.equal(regData.summary.total, regData.registry.assets.length);
    assert.ok(regData.summary.total >= 21);
    assert.equal(regData.registry.categories.length, 8);
    assert.ok(regData.summary.approvedBytes > 100000);

    // 2. GET /api/art-bible
    const bibleRes = await fetch(baseUrl + '/api/art-bible');
    assert.equal(bibleRes.status, 200);
    const bibleData = await bibleRes.json();
    assert.ok(bibleData.markdown.includes('#FF00FF'));

    // 3. POST /api/assets/update + revert
    const origNotes = regData.registry.assets.find(a => a.id === 'cream_bed').qaNotes;
    const updRes = await fetch(baseUrl + '/api/assets/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'cream_bed', patch: { qaNotes: 'studio-test-note' } })
    });
    assert.equal(updRes.status, 200);
    const updData = await updRes.json();
    assert.equal(updData.registry.assets.find(a => a.id === 'cream_bed').qaNotes, 'studio-test-note');

    await fetch(baseUrl + '/api/assets/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'cream_bed', patch: { qaNotes: origNotes } })
    });

    // 4. POST /api/assets/reprocess single item
    const repRes = await fetch(baseUrl + '/api/assets/reprocess', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: ['matcha_latte'], processing: { maxSide: 124, webpQuality: 84, despillPreset: 'default' } })
    });
    assert.equal(repRes.status, 200);
    const repData = await repRes.json();
    assert.equal(repData.ok, true);

    // 5. POST /api/assets/import synthetic 2x2 sheet -> pending_qa -> delete cleanup
    const dataUrl = makeSyntheticMagentaSheetDataUrl();
    const impRes = await fetch(baseUrl + '/api/assets/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: '_tmp_test_sheet.png',
        imageDataUrl: dataUrl,
        kind: 'sheet',
        cols: 2,
        rows: 2,
        items: [
          { cellIndex: 0, id: '_tmp_cream_box', name: '测试奶油块', category: 'tabletop_prop', w: 1, d: 1 },
          { cellIndex: 1, id: '_tmp_oak_box', name: '测试橡木块', category: 'tabletop_prop', w: 1, d: 1 }
        ]
      })
    });
    assert.equal(impRes.status, 200);
    const impData = await impRes.json();
    assert.deepEqual(impData.importedIds, ['_tmp_cream_box', '_tmp_oak_box']);
    const importedItem = impData.registry.assets.find(a => a.id === '_tmp_cream_box');
    assert.equal(importedItem.status, 'pending_qa');
    assert.equal(importedItem.enabledInBuild, false);
    assert.ok(importedItem.output.bytes > 0);
    assert.ok(fs.existsSync(path.join(ROOT, 'dist', 'assets', 'v5', 'items', '_tmp_cream_box.webp')));

    // Verify unapproved item did NOT leak into v5-catalog-items.js
    const catalogItemsSrc = fs.readFileSync(path.join(ROOT, 'dist', 'assets', 'v5-catalog-items.js'), 'utf8');
    assert.equal(catalogItemsSrc.includes('_tmp_cream_box'), false);

    // Cleanup imported test assets
    for (const tid of ['_tmp_cream_box', '_tmp_oak_box']) {
      const delRes = await fetch(baseUrl + '/api/assets/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: tid })
      });
      assert.equal(delRes.status, 200);
    }
    assert.equal(fs.existsSync(path.join(ROOT, 'dist', 'assets', 'v5', 'items', '_tmp_cream_box.webp')), false);
  } finally {
    if (fs.existsSync(rawTestFile)) fs.unlinkSync(rawTestFile);
    server.close();
  }
});
