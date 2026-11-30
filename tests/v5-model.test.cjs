const test = require('node:test');
const assert = require('node:assert/strict');

require('../dist/assets/v5-catalog.js');
const Model = require('../dist/assets/v5-model.js');
// v5-model attaches to globalThis.IsoHome.Model
const IsoModel = globalThis.IsoHome.Model;

test('default state starts cozy with 3 themed boxes and valid dimensions', () => {
  const st = IsoModel.createDefaultState();
  assert.equal(st.version, 5);
  const boxes = st.items.filter(i => i.catalogId === 'cardboard_box');
  assert.equal(boxes.length, 3);
  const totalBoxItems = boxes.reduce((sum, b) => sum + b.boxItems.length, 0);
  assert.equal(totalBoxItems, 12);
  assert.ok(IsoModel.findItemByUid(st, 'f_bed'));
  assert.ok(IsoModel.findItemByUid(st, 'f_cat'));
});

test('3D surface placement: coffee_table hosts matcha_latte & strawberry_cake side by side and blocks overlap', () => {
  const st = IsoModel.createDefaultState();
  // f_table is at x:8, y:6, w:3, d:4, z:0.03 -> table_top is z:0.75
  const p1 = IsoModel.findBestPlacement(st, 'matcha_latte', 9.0, 7.5, 0, null);
  assert.equal(p1.ok, true);
  assert.equal(p1.supportUid, 'f_table');
  assert.ok(p1.z > 0.6);

  st.items.push({
    uid: 'p_latte',
    catalogId: 'matcha_latte',
    x: p1.x,
    y: p1.y,
    z: p1.z,
    rot: 0,
    supportUid: p1.supportUid
  });

  // Second item placed on another sub-cell of the same coffee_table succeeds
  const p2 = IsoModel.findBestPlacement(st, 'strawberry_cake', 10.2, 8.5, 0, null);
  assert.equal(p2.ok, true);
  assert.equal(p2.supportUid, 'f_table');
  assert.ok(p2.x !== p1.x || p2.y !== p1.y);

  st.items.push({
    uid: 'p_cake',
    catalogId: 'strawberry_cake',
    x: p2.x,
    y: p2.y,
    z: p2.z,
    rot: 0,
    supportUid: p2.supportUid
  });

  // Moving the parent coffee_table carries both child props along
  const beforeLatteX = st.items.find(i => i.uid === 'p_latte').x;
  const moveTable = IsoModel.findBestPlacement(st, 'coffee_table', 10.5, 9.5, 0, 'f_table');
  assert.equal(moveTable.ok, true);
  const dx = moveTable.x - IsoModel.findItemByUid(st, 'f_table').x;
  IsoModel.applyPlacement(st, 'f_table', moveTable);
  assert.equal(st.items.find(i => i.uid === 'p_latte').x, beforeLatteX + dx);
});

test('windowsill hosts succulent_pot and triggers moment_window', () => {
  const st = IsoModel.createDefaultState();
  const p = IsoModel.findBestPlacement(st, 'succulent_pot', 0.4, 7.5, 0, null);
  assert.equal(p.ok, true);
  assert.equal(p.supportUid, 'room_windowsill');
  assert.equal(p.z, 1.24);

  st.items.push({
    uid: 'p_succ',
    catalogId: 'succulent_pot',
    x: p.x,
    y: p.y,
    z: p.z,
    rot: 0,
    supportUid: p.supportUid
  });

  const unlocked = IsoModel.evaluateMoments(st);
  assert.equal(unlocked.some(m => m.id === 'moment_window'), true);
});

test('unpackNextItem empties box_cozy and removes finished box, packItemToBag & placeFromBag roundtrip', () => {
  const st = IsoModel.createDefaultState();
  const r1 = IsoModel.unpackNextItem(st, 'box_cozy');
  assert.equal(r1.ok, true);
  assert.equal(r1.boxCompleted, false);
  const r2 = IsoModel.unpackNextItem(st, 'box_cozy');
  assert.equal(r2.ok, true);
  const r3 = IsoModel.unpackNextItem(st, 'box_cozy');
  assert.equal(r3.ok, true);
  assert.equal(r3.boxCompleted, true);
  assert.equal(IsoModel.findItemByUid(st, 'box_cozy'), null);
  assert.ok(st.completedBoxes.includes('box_cozy'));

  const beforeCount = st.items.length;
  assert.equal(IsoModel.packItemToBag(st, r1.item.uid), true);
  assert.equal(st.items.length, beforeCount - 1);
  assert.equal(st.bag.length, 1);

  const placedBack = IsoModel.placeFromBag(st, 0);
  assert.ok(placedBack);
  assert.equal(st.bag.length, 0);
  assert.equal(st.items.length, beforeCount);
});

test('validateState handles corrupted input safely', () => {
  const clean = IsoModel.validateState({ version: 4, items: [] });
  assert.equal(clean.version, 5);
  assert.equal(clean.items.length > 5, true);

  const partial = IsoModel.validateState({
    version: 5,
    roomName: '  晚霞小屋  ',
    mood: 'rain',
    wallTheme: 'sage_mist',
    floorTheme: 'unknown_floor',
    items: [{ uid: 'x1', catalogId: 'orange_cat', x: 5, y: 5, z: 0, rot: 0 }]
  });
  assert.equal(partial.roomName, '晚霞小屋');
  assert.equal(partial.mood, 'rain');
  assert.equal(partial.wallTheme, 'sage_mist');
  assert.equal(partial.floorTheme, 'honey_herringbone');
});
