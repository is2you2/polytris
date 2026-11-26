<script lang="ts">
 import { tr } from '#lib/services/i18n.js';
 import { onMount } from 'svelte';
 import PixelText from './PixelText.svelte';
 type IceServer={stun:string;turn:string;username:string;credential:string};
 let externalAddress=$state('');
 let servers=$state<IceServer[]>([]),status=$state(''),busy=$state(false),loaded=$state(false);
 async function load(){
  try { const response=await fetch('/api/rtc-settings');if(!response.ok)throw Error(tr("서버 PC에서 설정해주세요"));const value=await response.json();externalAddress=value.externalAddress??'';servers=value.iceServers.map((server:RTCIceServer)=>{const urls=Array.isArray(server.urls)?server.urls:[server.urls];return {stun:urls.filter(url=>/^stuns?:/i.test(url)).join('\n'),turn:urls.filter(url=>/^turns?:/i.test(url)).join('\n'),username:server.username??'',credential:typeof server.credential==='string'?server.credential:''};});if(!servers.length)servers=[{stun:'',turn:'',username:'',credential:''}];loaded=true; }
  catch(error){status=error instanceof Error?error.message:tr("서버에 연결하지 못했습니다");}
 }
 async function save(){busy=true;status='';try{
  for(const server of servers){if(server.stun.split(/\s+/).filter(Boolean).some(url=>!/^stuns?:/i.test(url))||server.turn.split(/\s+/).filter(Boolean).some(url=>!/^turns?:/i.test(url)))throw Error(tr("STUN에는 stun:, TURN에는 turn: 주소를 입력해주세요"));}
  const response=await fetch('/api/rtc-settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({externalAddress:externalAddress.trim(),iceServers:servers.map(server=>({urls:[...server.stun.split(/\s+/),...server.turn.split(/\s+/)].filter(Boolean),username:server.username,credential:server.credential})).filter(server=>server.urls.length)})});
  if(!response.ok){const value=await response.json();throw Error(value.message??tr("저장하지 못했습니다"));}status=tr("저장됨 · 즉시 적용");
 }catch(error){status=error instanceof Error?error.message:tr("저장하지 못했습니다");}finally{busy=false;}}
 onMount(()=>{void load();});
</script>
<div class="rtc-settings">
 <h2><PixelText text="WebRTC" /></h2>
 <label>{tr("외부 접속 주소")}<input type="url" placeholder="https://play.example.com:8100" bind:value={externalAddress} disabled={!loaded||busy} /></label>
 {#each servers as server,i}
 <fieldset><legend>ICE {i+1}</legend>
 <label>STUN<textarea rows="2" placeholder="stun:example.com:3478" bind:value={server.stun}></textarea></label>
 <label>TURN<textarea rows="2" placeholder="turn:example.com:3478?transport=udp" bind:value={server.turn}></textarea></label>
 <label>{tr("사용자 이름")}<input autocomplete="off" bind:value={server.username} /></label>
 <label>{tr("Credential")}<input type="password" autocomplete="new-password" bind:value={server.credential} /></label>
 <button class="secondary" onclick={()=>servers.splice(i,1)}>{tr("삭제")}</button>
 </fieldset>
 {/each}
 <div class="actions"><button class="secondary" disabled={!loaded||servers.length>=8||busy} onclick={()=>servers.push({stun:'',turn:'',username:'',credential:''})}>{tr("서버 추가")}</button><button disabled={!loaded||busy} onclick={save}>{tr("저장")}</button></div>
 <p role="status">{tr(status)}</p>
</div>
<style>
 .rtc-settings{max-height:100%;overflow:auto;padding:0.5rem;min-width:0}fieldset{border:2px solid var(--border, #626180);margin:1rem 0;padding:1rem;display:grid;gap:0.75rem}label{display:grid;gap:0.3rem;font-size:1rem}input,textarea{width:100%;box-sizing:border-box;font:inherit;color:inherit;background:#18172c;border:2px solid #626180;padding:0.6rem;min-width:0}.actions{display:flex;gap:1rem;flex-wrap:wrap}p{font-size:1rem}
</style>
