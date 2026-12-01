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

test('unpacking preserves the pending item until placement, then removes the finished box', () => {
  let st = IsoModel.createDefaultState();
  const initialCount = st.items.length;
  const pending = IsoModel.unpackNextItem(st, 'box_cozy');
  assert.equal(pending.catalogId, 'bear_lamp');
  assert.equal(st.items.length, initialCount);
  assert.equal(st.unpackedTotal, 0);
  assert.equal(IsoModel.unpackNextItem(st, 'box_tea'), null);
  assert.equal(IsoModel.placePendingUnpack(st, { ok: false }), null);

  st = IsoModel.validateState(JSON.parse(JSON.stringify(st)));
  assert.equal(IsoModel.getPendingUnpack(st).catalogId, 'bear_lamp');
  const r1 = IsoModel.placePendingUnpack(st, IsoModel.findAutoSpotForCatalog(st, 'bear_lamp'));
  assert.equal(r1.boxCompleted, false);
  assert.equal(r1.item.lit, true);
  assert.equal(IsoModel.getPendingUnpack(st), null);

  const second = IsoModel.unpackNextItem(st, 'box_cozy');
  assert.equal(second.catalogId, 'plush_pillow');
  const r2 = IsoModel.placePendingUnpack(st, IsoModel.findAutoSpotForCatalog(st, second.catalogId));
  assert.equal(r2.boxCompleted, false);

  const last = IsoModel.unpackNextItem(st, 'box_cozy');
  assert.equal(last.catalogId, 'woven_basket');
  assert.equal(IsoModel.placePendingUnpack(st, { ok: false }), null);
  assert.equal(IsoModel.findItemByUid(st, 'box_cozy').boxItems.length, 1);
  assert.equal(st.completedBoxes.includes('box_cozy'), false);
  const r3 = IsoModel.placePendingUnpack(st, IsoModel.findAutoSpotForCatalog(st, last.catalogId));
  assert.equal(r3.boxCompleted, true);
  assert.equal(IsoModel.findItemByUid(st, 'box_cozy'), null);
  assert.ok(st.completedBoxes.includes('box_cozy'));
  assert.equal(st.unpackedTotal, 3);
  assert.equal(IsoModel.placePendingUnpack(st, { ok: true }), null);

  const beforeCount = st.items.length;
  assert.equal(IsoModel.packItemToBag(st, r1.item.uid), true);
  assert.equal(st.items.length, beforeCount - 1);
  assert.equal(st.bag.length, 1);

  const placedBack = IsoModel.placeFromBag(st, 0);
  assert.ok(placedBack);
  assert.equal(st.bag.length, 0);
  assert.equal(st.items.length, beforeCount);
});

test('moving the rug leaves the table and its props in place', () => {
  const st = IsoModel.createDefaultState();
  const table = IsoModel.findItemByUid(st, 'f_table');
  const cup = { uid: 'cup', catalogId: 'matcha_latte', x: 9, y: 7, z: 0.67, rot: 0, supportUid: table.uid };
  st.items.push(cup);
  const destination = IsoModel.findBestPlacement(st, 'plaid_rug', 6, 12.5, 0, 'f_rug');
  assert.ok(IsoModel.applyPlacement(st, 'f_rug', destination));
  assert.deepEqual([table.x, table.y, table.z, table.supportUid], [8, 6, 0, 'room_floor']);
  assert.deepEqual([cup.x, cup.y, cup.z, cup.supportUid], [9, 7, 0.64, table.uid]);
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
  assert.equal(partial.pendingBoxUid, null);
  assert.equal(IsoModel.validateState({ ...partial, pendingBoxUid: 'x1' }).pendingBoxUid, null);
});

test('v5.1 migrates a waiting item and preserves independent rooms and storage', () => {
  const legacy = IsoModel.createDefaultState();
  legacy.roomName = '我的小屋';
  legacy.bag.push({ catalogId: 'book_stack' });
  legacy.customPhotos.example = 'data:image/jpeg;base64,AA==';
  IsoModel.unpackNextItem(legacy, 'box_desk');
  const house = IsoModel.validateHouse(legacy);
  assert.equal(house.roomName, '我的小屋');
  assert.equal(house.pendingItem.catalogId, 'sunset_lamp');
  assert.equal(IsoModel.getPendingUnpack(house).box.opened, true);
  assert.equal(house.customPhotos.example, legacy.customPhotos.example);
  house.stars = 45;
  assert.equal(IsoModel.unlockRoom(house, 'living'), true);
  house.activeRoom = 'living';
  house.mood = 'rain';
  assert.ok(IsoModel.placeFromBag(house, 0));
  assert.equal(IsoModel.unpackNextItem(house, 'box_desk'), null);
  const restored = IsoModel.validateHouse(JSON.parse(JSON.stringify(house)));
  assert.equal(restored.mood, 'rain');
  assert.equal(restored.rooms.bedroom.mood, 'afternoon');
  assert.equal(restored.pendingItem.room, 'bedroom');
  assert.ok(restored.items.some(item => item.catalogId === 'book_stack'));
});

test('orders wait at the porch when the active room hits its three-box limit or has no free floor', () => {
  const house = IsoModel.createHouse();
  house.stars = 60;
  const first = IsoModel.queueOrder(house, 'box_tea', ['matcha_latte'], 25);
  const second = IsoModel.queueOrder(house, 'box_tea', ['strawberry_cake'], 25);
  assert.equal(house.stars, 10);
  assert.equal(IsoModel.queueOrder(house, 'box_desk', ['sunset_lamp'], 30), null);
  assert.equal(IsoModel.receiveOrder(house, first.id).box.opened, false);
  assert.equal(IsoModel.receiveOrder(house, second.id).error, 'limit');
  assert.equal(house.porchQueue.length, 1);
  house.items = [];
  for (let x = 0; x < 16; x += 3) {
    for (let y = 0; y < 16; y += 4) {
      house.items.push({ uid: x + '_' + y, catalogId: 'coffee_table', x, y, z: 0, rot: 0, supportUid: 'room_floor' });
    }
  }
  assert.equal(IsoModel.receiveOrder(house, second.id).error, 'space');
  assert.equal(house.porchQueue[0].id, second.id);
});

test('comment snapshots omit personal photos and round-trip only unlocked rooms', () => {
  const own = IsoModel.createHouse();
  own.customPhotos.private = 'data:image/jpeg;base64,secret';
  own.notes.push({ room: 'bedroom', text: 'private', color: 'peach' });
  const snapshot = IsoModel.createVisit(own);
  assert.ok(Buffer.byteLength(snapshot) < 1800);
  assert.equal(snapshot.includes('private'), false);
  const visited = IsoModel.readVisit(snapshot);
  assert.equal(visited.rooms.living.unlocked, false);
  assert.equal(visited.items.some(item => item.catalogId === 'cardboard_box'), false);
  assert.equal(IsoModel.readVisit('x'.repeat(1800)), null);
});

test('placing the carried last item empties only its originating room after reload', () => {
  const house = IsoModel.createHouse();
  const source = house.items.find(item => item.boxItems);
  source.boxItems = ['matcha_latte'];
  assert.ok(IsoModel.unpackNextItem(house, source.uid));
  house.rooms.living.unlocked = true;
  house.activeRoom = 'living';
  const restored = IsoModel.validateHouse(JSON.parse(JSON.stringify(house)));
  const held = IsoModel.getPendingUnpack(restored);
  assert.equal(held.sourceRoom, 'bedroom');
  assert.equal(IsoModel.placePendingUnpack(restored, { ok: false }), null);
  const spot = IsoModel.findAutoSpotForCatalog(restored, 'matcha_latte');
  assert.equal(IsoModel.placePendingUnpack(restored, spot).sourceRoom, 'bedroom');
  assert.ok(restored.items.some(item => item.catalogId === 'matcha_latte'));
  assert.equal(restored.rooms.bedroom.items.some(item => item.uid === source.uid), false);
  assert.equal(restored.pendingItem, null);
});

test('the wide living-room sill shares its rendered endpoints and height', () => {
  const house = IsoModel.createHouse();
  house.activeRoom = 'living';
  const sill = IsoModel.getAllSurfaces(house).find(surface => surface.uid === 'room_windowsill');
  assert.deepEqual([sill.y, sill.y + sill.d, sill.z], [3, 12, 1.24]);
});
