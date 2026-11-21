import test from 'node:test';import assert from 'node:assert/strict';
import { mkdtemp,rm,readFile } from 'node:fs/promises';import { tmpdir } from 'node:os';import { join } from 'node:path';
import { createDesktopStorage } from '../electron/storage.mjs';
test('desktop game saves survive server origin changes and reject arbitrary storage keys',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'polytris-saves-'));t.after(()=>rm(directory,{recursive:true,force:true}));
 const first=createDesktopStorage(directory);assert.equal(first.getItem('polytris-settings'),null);
 for(const [key,value] of [['polytris-language','ja'],['polytris-settings','{"soundVolume":0.75}'],['polytris-solo-records-v1','[]'],['polytris-tutorials-v1','{"single":true}']])assert.equal(first.setItem(key,value),true);
 assert.equal(first.setItem('../../bad','value'),false);assert.equal(first.setItem('polytris-language',null),false);
 first.flush();const second=createDesktopStorage(directory);assert.equal(second.getItem('polytris-language'),'ja');assert.equal(second.getItem('polytris-settings'),'{"soundVolume":0.75}');assert.equal(second.getItem('polytris-tutorials-v1'),'{"single":true}');
 assert.deepEqual(JSON.parse(await readFile(join(directory,'game-storage.json'),'utf8'))['polytris-solo-records-v1'],'[]');
 second.setItem('polytris-language','ko');await new Promise(resolve=>setTimeout(resolve,300));assert.equal(createDesktopStorage(directory).getItem('polytris-language'),'ko');
});
