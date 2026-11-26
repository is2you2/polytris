<script lang="ts">
 import { tr } from '#lib/services/i18n.js';
 import QRCode from 'qrcode-svg';
 import PixelText from './PixelText.svelte';
 import type { LanRoom } from '#lib/services/lan-room.svelte.js';
 let {room}:{room:LanRoom}=$props();
 let selected=$state(''),copied=$state(false);
 const urls=$derived(room.room?.joinUrls??[]);
 $effect(()=>{if(!urls.includes(selected))selected=urls[0]??'';});
 const address=$derived(urls.includes(selected)?selected:urls[0]??(room.room&&room.network?`${room.network.local.clientOrigin}/?room=${room.room.roomId}`:''));
 const svg=$derived(address?new QRCode({content:address,width:208,height:208,padding:4,color:'#21182f',background:'#fff3cf',ecl:'M',xmlDeclaration:false,container:'svg-viewbox'}).svg():'');
 async function copy(){
  if(!address)return;copied=false;
  try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(address);copied=true;return;}}catch{/* LAN HTTP and denied clipboard permissions use the selection fallback. */}
  const input=document.createElement('textarea');input.value=address;input.style.position='fixed';input.style.opacity='0';document.body.append(input);input.select();
  try{copied=document.execCommand('copy');}catch{copied=false;}finally{input.remove();}
 }

</script>
<div class="invitation">
 {#if address}<button class="qr" aria-label={tr("초대 QR 코드와 주소 복사")} onclick={copy}>{@html svg}</button>
 <div class="addresses">
 {#if urls.length>1}<select aria-label={tr("초대 네트워크 주소")} bind:value={selected} onchange={()=>copied=false}>{#each urls as url}<option value={url}>{room.network?.addresses.some(nic=>new URL(url).origin===nic.clientOrigin)?new URL(url).host:`${tr('외부 접속 주소')} · ${new URL(url).host}`}</option>{/each}</select>{/if}
 <button class="address" onclick={copy}>{address}</button>
 <span class="copy-status" role="status"><PixelText text={copied?tr("복사됨"):urls.length?tr("QR / 주소 누르면 복사"):tr("이 기기에서만 접속 가능")} /></span>
 {#if room.network}<div class="interfaces">{#each room.network.addresses as nic}<span>{nic.interface} · {nic.address}</span>{/each}</div>{/if}
 </div>{/if}
</div>
<style>
 .invitation { width:100%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:24px;min-width:0; }.qr { background:#fff3cf;border:4px solid #ffe2a4;padding:0;flex-shrink:0;line-height:0; }.qr :global(svg) { display:block;width:clamp(128px,24vh,208px);height:auto; }.addresses { flex:1 1 0;width:0;display:flex;flex-direction:column;gap:12px;min-width:0;max-width:430px; }.address { width:100%;min-width:0;box-sizing:border-box;background:#30213f;border:2px solid #93729d;padding:14px;color:#ffe66d;font:700 18px 'Courier New',monospace;overflow-wrap:anywhere;text-align:left; }.copy-status { overflow-wrap:anywhere;font-size:16px;color:#c5a9c9; }.interfaces { max-height:64px;overflow:auto;overflow-wrap:anywhere;display:flex;flex-direction:column;gap:4px;font:14px monospace;color:#bca6c7; }select { width:100%;min-width:0;box-sizing:border-box;text-overflow:ellipsis;padding:8px;background:#30213f;color:#ffe2a4;font:inherit;max-width:100%; }
 @media(max-width:650px) { .invitation { gap:12px;flex-direction:column; }.qr :global(svg) { width:140px; }.address { font-size:15px;padding:10px; }.addresses { flex:initial;gap:8px;width:100%; }.interfaces { max-height:44px;overflow:auto; } }
 @media(max-height:500px) and (orientation:landscape) { .invitation { flex-direction:row; }.qr :global(svg) { width:120px; }.interfaces { display:none; } }
</style>
