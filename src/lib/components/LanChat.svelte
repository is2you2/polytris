<script lang="ts">
 import { tr } from '#lib/services/i18n.js';
 import { tick } from 'svelte';
 import type { LanRoom } from '#lib/services/lan-room.svelte.js';
 import PixelText from './PixelText.svelte';
 let {room,onfocus=()=>{}}:{room:LanRoom;onfocus?:()=>void}=$props();let text=$state(''),atBottom=$state(true);let log:HTMLDivElement;
 const colors=['#7ce4f4','#ff9dc9','#ffe66d','#a0f5bc'];
 $effect(()=>{room.chats;if(atBottom&&log)void tick().then(()=>{if(log)log.scrollTop=log.scrollHeight;});});
 function send(event:SubmitEvent){event.preventDefault();room.sendChat(text);text='';}
 function time(timestamp:string){return new Date(timestamp).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',hour12:false});}
</script>
<div class="chat">
 <div class="chat-heading"><span>{tr("PARTY CHAT")}</span><span class="chat-count">{room.chats.length.toString().padStart(2,'0')}</span></div>
 <div class="messages" bind:this={log} onscroll={()=>atBottom=log.scrollHeight-log.scrollTop-log.clientHeight<24} role="log" aria-label={tr("방 채팅")}>
  {#if !room.chats.length}<div class="empty"><span aria-hidden="true">✦</span><span>{tr("첫 한마디를 남겨보세요")}</span></div>{/if}
  {#each room.chats as message}
   <div class="message" class:mine={message.from===room.playerId} style:--player={colors[message.from%4]}>
    <span class="avatar" aria-hidden="true">P{message.from+1}</span>
    <div class="message-body"><div class="meta"><b>P{message.from+1}</b><time datetime={message.timestamp}>{time(message.timestamp)}</time></div><p>{message.text}</p></div>
   </div>
  {/each}
 </div>
 <form onsubmit={send}><input aria-label={tr("채팅 메시지")} maxlength="1000" bind:value={text} onfocus={onfocus} onkeydown={event=>event.stopPropagation()} placeholder={tr("채팅")} /><button type="submit" disabled={!text.trim()}><PixelText text={tr("보내기")} /></button></form>
</div>
<style>
 .chat{width:100%;min-width:0;min-height:0;overflow:hidden;display:flex;flex-direction:column;background:#171224;border:2px solid #594361;box-shadow:4px 4px 0 #100d1c;padding:12px;box-sizing:border-box}.chat-heading{flex-shrink:0;display:flex;justify-content:space-between;color:#ffe66d;font-size:14px;letter-spacing:2px;padding-bottom:8px;border-bottom:1px solid #49334f}.chat-count{color:#a88dad}.messages{height:150px;min-height:0;flex:1 1 150px;overflow:auto;overscroll-behavior:contain;padding:10px 4px;overflow-wrap:anywhere}.empty{min-height:100%;display:flex;align-items:center;justify-content:center;gap:12px;color:#a88dad;font-size:17px}.empty>span:first-child{color:#ffe66d;font-size:28px}.message{display:flex;align-items:flex-start;gap:10px;margin:0 0 12px}.avatar{flex-shrink:0;display:grid;place-items:center;width:34px;height:34px;background:#30213f;color:var(--player);border:2px solid var(--player);font-weight:bold;font-size:16px}.message-body{max-width:85%;min-width:0}.meta{display:flex;gap:12px;align-items:center;font-size:13px;margin-bottom:4px}.meta b{color:var(--player)}time{color:#9f89ae;font-variant-numeric:tabular-nums}.message p{margin:0;background:#30213f;border-left:3px solid var(--player);padding:8px 12px;color:#fff0d4;font-size:18px;line-height:1.4;white-space:pre-wrap}.mine{flex-direction:row-reverse}.mine .meta{justify-content:flex-end}.mine p{background:#3b2b48}form{flex-shrink:0;display:flex;gap:8px;padding-top:8px;border-top:1px solid #49334f}input{min-width:0;flex:1;background:#100d1c;border:1px solid #93729d;padding:10px;color:#fff3cf;font:inherit}button{border:1px solid #93729d;background:#49334f;padding:8px 14px;font-size:18px}button:disabled{opacity:.4}
</style>
