import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {apply,applyAll,same,inverse,validateCatalog} from '../src/catalog/engine.js';
import {buildCatalogCourses,diagnoseCatalogState} from '../src/catalog/courses.js';

test('every catalog model has three reachable shape-specific lessons that replay into their target',async()=>{
  const registry=JSON.parse(await readFile(new URL('../src/catalog/registry.json',import.meta.url),'utf8'));
  for(const row of registry){
    const model=JSON.parse(await readFile(new URL('../public/models/'+row.id+'.json',import.meta.url),'utf8'));
    const courses=buildCatalogCourses(model,row);
    assert.equal(courses.length,3,row.id);
    for(const course of courses){
      assert.ok(!same(course.start,course.target),row.id+' '+course.title);
      let frame=course.start;
      for(const [index,move] of course.moves.entries()){
        const next=apply(model,frame,move);
        const label=row.id+' '+course.title+' #'+(index+1);
        assert.equal(validateCatalog(model,next),null,label);
        assert.deepEqual(next,applyAll(model,course.start,course.moves.slice(0,index+1)),label);
        assert.deepEqual(apply(model,next,inverse([move])[0]),frame,label);
        frame=next;
      }
      assert.deepEqual(frame,course.target,row.id);
      const diagnostic=diagnoseCatalogState(model,course.start);
      assert.ok(diagnostic.course>=0&&diagnostic.course<courses.length);
      assert.ok(course.recognize.length&&course.method.length&&course.check.length);
    }
    assert.equal(diagnoseCatalogState(model,model.solved).course,0);
  }
});
