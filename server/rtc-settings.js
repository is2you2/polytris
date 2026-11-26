import { readFileSync } from 'node:fs';
import { mkdir, writeFile, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
import { ProtocolError } from './rooms.js';

export function validateIceSettings(value) {
 if (!value || !Array.isArray(value.iceServers) || value.iceServers.length > 16) throw new ProtocolError('INVALID_ICE_SETTINGS', 'ICE 서버는 최대 16개까지 지정할 수 있습니다.');
 let externalAddress='';
 if(value.externalAddress!==undefined&&value.externalAddress!==''){
  try{const url=new URL(value.externalAddress);if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.search||url.hash||url.pathname!=='/'||value.externalAddress.length>2048)throw Error();externalAddress=url.origin;}
  catch{throw new ProtocolError('INVALID_ICE_SETTINGS','외부 주소는 http:// 또는 https://로 시작하는 서버 주소를 입력해주세요.');}
 }
 return { ...(externalAddress?{externalAddress}:{}),iceServers: value.iceServers.map(server => {
  const urls = typeof server?.urls === 'string' ? [server.urls] : server?.urls;
  if (!Array.isArray(urls) || !urls.length || urls.length > 16 || urls.some(url => typeof url !== 'string' || url.length > 1024 || !/^(stun|stuns|turn|turns):[^\s]+$/i.test(url))) throw new ProtocolError('INVALID_ICE_SETTINGS', 'STUN/TURN URL을 확인해주세요.');
  if ((server.username !== undefined && (typeof server.username !== 'string' || server.username.length > 1024)) || (server.credential !== undefined && (typeof server.credential !== 'string' || server.credential.length > 1024))) throw new ProtocolError('INVALID_ICE_SETTINGS', '인증 정보를 확인해주세요.');
  return { urls, ...(server.username ? { username: server.username } : {}), ...(server.credential ? { credential: server.credential } : {}) };
 }) };
}
export function createRtcSettings(path) {
 let value = { iceServers: [] };
 if (path) { try { value = validateIceSettings(JSON.parse(readFileSync(path, 'utf8'))); } catch(error) { if(error.code !== 'ENOENT') throw error; } }
 let saving = Promise.resolve();
 return {
  get: () => structuredClone(value),
  set(input) {
   const next = validateIceSettings(input);
   const operation = saving.catch(()=>{}).then(async()=>{
    if(path) { await mkdir(dirname(path), {recursive:true}); await writeFile(`${path}.tmp`, JSON.stringify(next,null,2), {mode:0o600}); await rename(`${path}.tmp`,path); }
    value = next;
    return structuredClone(value);
   });
   saving=operation;return operation;
  }
 };
}
