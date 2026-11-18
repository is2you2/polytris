import test from 'node:test';import assert from 'node:assert/strict';
import {detectLanguage,initializeLanguage,setLanguage,getLanguage,withLanguage,tr,packs,LANGUAGE_STORAGE_KEY} from '../src/lib/services/i18n.ts';
test('system language matching covers regional variants, ordered preferences and English fallback',()=>{
 for(const [tags,expected]of [[['ko-KR'],'ko'],[['en-GB'],'en'],[['ja-JP'],'ja'],[['zh-CN'],'zh'],[['zh-TW'],'zh'],[['zh_Hant_TW'],'zh'],[['fr-FR','ja'],'ja'],[['fr-FR'],'en'],[[],'en']])assert.equal(detectLanguage(tags),expected);
});
test('manual language preference persists and overrides system detection; denied storage falls back safely',()=>{
 const previous=globalThis.localStorage,data=new Map();try{
  globalThis.localStorage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
  assert.equal(initializeLanguage(['ja-JP']),'ja');assert.equal(data.size,0);setLanguage('zh');assert.equal(data.get(LANGUAGE_STORAGE_KEY),'zh');assert.equal(initializeLanguage(['ko-KR']),'zh');
  data.set(LANGUAGE_STORAGE_KEY,'invalid');assert.equal(initializeLanguage(['de-DE']),'en');
  globalThis.localStorage={getItem(){throw Error('Denied');},setItem(){throw Error('Denied');}};assert.equal(initializeLanguage(['ko']),'ko');setLanguage('ja');assert.equal(getLanguage(),'ja');
 }finally{if(previous===undefined)delete globalThis.localStorage;else globalThis.localStorage=previous;setLanguage('en',false);}
});
test('all four packs have matching keys and interpolation placeholders',()=>{
 const keys=Object.keys(packs.en).sort();for(const pack of Object.values(packs)){
  assert.deepEqual(Object.keys(pack).sort(),keys);
  for(const key of keys){assert.ok(pack[key].length>0,key);assert.deepEqual((pack[key].match(/\{\d+\}/g)??[]).sort(),(key.match(/\{\d+\}/g)??[]).sort(),key);}
 }
});
test('per-player canvas translation restores the host locale, including failures; parameters are literal',()=>{
 setLanguage('en',false);assert.equal(tr('싱글플레이'),'SINGLE PLAYER');assert.equal(tr('돌아가기 '),'BACK ');
 assert.equal(withLanguage('ja',()=>tr('싱글플레이')),'シングルプレイ');assert.equal(getLanguage(),'en');
 assert.throws(()=>withLanguage('zh',()=>{throw Error('draw failed');}));assert.equal(getLanguage(),'en');
 assert.equal(tr('P{0} · 호스트 시작 대기',['기록']),'P기록 · Waiting for host');assert.equal(tr('42칸'),'42 cells');assert.equal(tr('unknown key'),'unknown key');
});

test('every literal UI translation key is present in the language packs',async()=>{
 const {readdir,readFile}=await import('node:fs/promises'),{parse}=await import('svelte/compiler');
 const root=new URL('../src/',import.meta.url),files=(await readdir(new URL('lib/components/',root))).filter(name=>name.endsWith('.svelte')).map(name=>new URL('lib/components/'+name,root));files.push(new URL('routes/+page.svelte',root));
 function visit(node,file){if(!node||typeof node!=='object')return;
  if(node.type==='CallExpression'&&node.callee?.name==='tr'&&node.arguments[0]?.type==='Literal'&&typeof node.arguments[0].value==='string'){const key=node.arguments[0].value;assert.ok(Object.hasOwn(packs.en,key)||Object.hasOwn(packs.en,key.trim()),`${file}: ${key}`);}
  for(const [key,value]of Object.entries(node))if(key!=='loc'){if(Array.isArray(value))value.forEach(child=>visit(child,file));else if(value&&typeof value==='object')visit(value,file);}
 }
 for(const file of files)visit(parse(await readFile(file,'utf8'),{modern:true}),file.pathname);
});
