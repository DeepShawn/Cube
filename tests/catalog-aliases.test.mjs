import assert from 'node:assert/strict';
import {test} from 'node:test';
import styles from '../src/catalog/style-aliases.json' with {type:'json'};
import collection from '../src/catalog/collection.json' with {type:'json'};
import {models,references,matchesModel,byId,normalizeName} from '../src/catalog/library.js';

test('every confirmed physical variant retains its article or its original photos and opens the intended practice model',()=>{
  const source=new Map(collection.map(item=>[item.name,item]));
  const linked=new Set();
  for(const group of styles){
    const model=byId.get(group.id);
    assert.ok(model,group.id);
    for(const name of group.specimens){
      const item=source.get(name);
      assert.ok(item,name);
      assert.equal(item.article,group.article,name);
      assert.ok(!linked.has(name),name);
      linked.add(name);
      const entry=references.find(ref=>ref.photos.some(url=>url.endsWith('/'+item.photos[0])));
      assert.equal(entry?.id,group.id,name);
      for(const photo of item.photos)assert.ok(entry.photos.some(url=>url.endsWith('/'+photo)),photo);
      assert.ok(matchesModel(model,name),name);
    }
    for(const alias of group.aliases)assert.ok(matchesModel(model,alias),alias);
  }
});
test('source headings preserve separate specimens despite matching punctuation-free searches',()=>{
  for(const pair of [['Tomas Ball','Tomasball'],['Ballcube Keychain','Ball Cube Keychain']]){
    assert.equal(normalizeName(pair[0]),normalizeName(pair[1]));
    const entries=pair.map(name=>references.find(row=>row.name===name));
    assert.ok(entries.every(row=>row.photos.length));
    assert.notDeepEqual(entries[0].photos,entries[1].photos);
  }
  const names=references.filter(row=>row.name==='Gear Octahedron');
  assert.equal(names.length,2);
  assert.equal(new Set(names.map(row=>row.source)).size,2);
  const square1=references.find(row=>row.name==='Square-1');
  assert.equal(square1.id,'sq1');
  for(const ref of references.filter(row=>row.name==='3×3×4'))assert.ok(ref.photos.length);
});
test('variants with different gears, move restrictions, or markings never inherit an unrelated practice action',()=>{
  for(const name of ['Gear Cube','Gear Mastermorphix','Gear Ball','Gear Minx I','Gearcube Extreme','Gear Octahedron',
    'Gear Mixup Cube','Gear Pyraminx','Pocket Cube','Super Square-1','3x3x3 Half-face Colouring','3x3x3 Mirror Blocks',
    '3x3x3 Dinosaurs','4x4x4 with springs','Pillow Dino 2-Color','V-Cube 7 Illusion','Holey Megaminx']){
    const rows=references.filter(row=>row.name===name);
    assert.ok(rows.length,name);
    const correct={'3x3x3 Mirror Blocks':'mirror','3x3x3 Dinosaurs':'picture','4x4x4 with springs':'pg-4x4x4'}[name];
    for(const row of rows)assert.equal(row.id,correct,name);
  }
  assert.deepEqual(models.filter(m=>matchesModel(m,'gear cube')).map(m=>m.id),[]);
  assert.deepEqual(models.filter(m=>matchesModel(m,"Meffert's Gear Shift")).map(m=>m.id),['gearshift']);
  assert.deepEqual(models.filter(m=>matchesModel(m,'DaYan GuHong')).map(m=>m.id),['333']);
  assert.deepEqual(models.filter(m=>matchesModel(m,'MoYu AoSu')).map(m=>m.id),['pg-4x4x4']);
});
