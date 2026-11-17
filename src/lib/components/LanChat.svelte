<script lang="ts">
 import { tick } from 'svelte';
 import type { LanRoom } from '#lib/services/lan-room.svelte.js';
 import PixelText from './PixelText.svelte';
 let {room,onfocus=()=>{}}:{room:LanRoom;onfocus?:()=>void}=$props();let text=$state(''),atBottom=$state(true);let log:HTMLDivElement;
 $effect(()=>{room.chats.length;if(atBottom&&log)void tick().then(()=>{if(log)log.scrollTop=log.scrollHeight;});});
 function send(event:SubmitEvent){event.preventDefault();room.sendChat(text);text='';}
</script>
<div class="chat"><div class="messages" bind:this={log} onscroll={()=>atBottom=log.scrollHeight-log.scrollTop-log.clientHeight<24} role="log" aria-label="방 채팅">{#each room.chats as message}<p><b>P{message.from+1}</b> {message.text}</p>{/each}</div><form onsubmit={send}><input aria-label="채팅 메시지" maxlength="1000" bind:value={text} onfocus={onfocus} onkeydown={event=>event.stopPropagation()} placeholder="채팅" /><button type="submit" disabled={!text.trim()||!room.connected}><PixelText text="보내기" /></button></form></div>
<style>
 .chat { width:100%;min-width:0; }.messages { max-height:120px;overflow:auto;font-size:16px;color:#cfb4d4;overflow-wrap:anywhere; }.messages p { margin:5px 0; }.messages b { color:#ffe66d; }form { display:flex;gap:8px; }input { min-width:0;flex:1;background:#191329;border:1px solid #93729d;padding:10px;color:#fff3cf;font:inherit; }button { border:1px solid #93729d;background:#49334f;padding:8px 14px;font-size:16px; }
</style>
