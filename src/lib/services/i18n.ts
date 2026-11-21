import { clientStorage } from './client-storage.ts';
import { writable } from 'svelte/store';
import ko from '../locales/ko.json' with {type:'json'};
import en from '../locales/en.json' with {type:'json'};
import ja from '../locales/ja.json' with {type:'json'};
import zh from '../locales/zh.json' with {type:'json'};
export type Locale='ko'|'en'|'ja'|'zh';
export const localeOptions:{id:Locale;name:string;tag:string}[]=[{id:'ko',name:'한국어',tag:'ko'},{id:'en',name:'English',tag:'en'},{id:'ja',name:'日本語',tag:'ja'},{id:'zh',name:'简体中文',tag:'zh-Hans'}];
export const packs:Record<Locale,Record<string,string>>={ko,en,ja,zh};
export const LANGUAGE_STORAGE_KEY='polytris-language';
export const language=writable<Locale>('en');
let current:Locale='en';language.subscribe(value=>{current=value;});
export function isLocale(value:unknown):value is Locale{return typeof value==='string'&&Object.hasOwn(packs,value);}
export function detectLanguage(languages:readonly string[]):Locale{
 for(const tag of languages){const base=tag.toLowerCase().replaceAll('_','-').split('-')[0];if(isLocale(base))return base;}
 return 'en';
}
function storage(){return clientStorage();}
export function setLanguage(value:Locale,persist=true){
 if(!isLocale(value))return;
 language.set(value);
 if(typeof document!=='undefined'&&document.documentElement)document.documentElement.lang=localeOptions.find(option=>option.id===value)!.tag;
 if(persist)try{storage()?.setItem(LANGUAGE_STORAGE_KEY,value);}catch{/* Keep the selection for this session. */}
}
export function initializeLanguage(languages:readonly string[]=typeof navigator==='undefined'?[]:navigator.languages?.length?navigator.languages:[navigator.language]){
 let saved:unknown;try{saved=storage()?.getItem(LANGUAGE_STORAGE_KEY);}catch{/* System language remains available. */}
 const selected=isLocale(saved)?saved:detectLanguage(languages);setLanguage(selected,false);return selected;
}
export function getLanguage(){return current;}
/** Synchronous per-canvas scope; never changes the UI store or saved preference. */
export function withLanguage<T>(locale:Locale,render:()=>T):T{const previous=current;current=locale;try{return render();}finally{current=previous;}}
export function localeTag(){return localeOptions.find(option=>option.id===current)!.tag;}
const patterns=Object.keys(ko).filter(key=>/\{\d+\}/.test(key)).map(key=>{
 const slots:number[]=[];let last=0,source='';for(const match of key.matchAll(/\{(\d+)\}/g)){source+=key.slice(last,match.index).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(.*?)';slots.push(Number(match[1]));last=match.index+match[0].length;}source+=key.slice(last).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');return {key,slots,regex:new RegExp('^'+source+'$'),weight:key.replace(/\{\d+\}/g,'').length};
}).sort((a,b)=>b.weight-a.weight);
/** Translate UI keys only. Parameters, names and chat messages are never translated implicitly. */
export function tr(key:string,values?:readonly unknown[]):string{
 let source=key,args=values;
 if(!Object.hasOwn(packs.en,source)&&Object.hasOwn(packs.en,source.trim())){const trimmed=source.trim(),start=source.indexOf(trimmed);return source.slice(0,start)+tr(trimmed,values)+source.slice(start+trimmed.length);}
 if(!Object.hasOwn(packs.en,source)&&args===undefined)for(const pattern of patterns){const match=pattern.regex.exec(source);if(match){source=pattern.key;args=[];const collected:unknown[]=[];pattern.slots.forEach((slot,i)=>collected[slot]=match[i+1]);args=collected;break;}}
 const template=packs[current][source]??packs.en[source]??source;
 return args?template.replace(/\{(\d+)\}/g,(match,index)=>args![Number(index)]===undefined?match:String(args![Number(index)])):template;
}
