<script lang="ts">
 import { focusGame } from '#lib/services/focus.js';
 import { tr } from '#lib/services/i18n.js';
 import { onMount, tick } from 'svelte';
 import PixelText from './PixelText.svelte';
 import type { LanRoom } from '#lib/services/lan-room.svelte.js';
 let {room,active=true,onchange=()=>{}}:{room:LanRoom;active?:boolean;onchange?:(open:boolean)=>void}=$props();
 let opened=$state(false),text=$state(''),keyboardInset=$state(0);let field=$state<HTMLInputElement>();
 export async function open(){if(!active)return;opened=true;onchange(true);await tick();focusGame(field);}
 function close(){opened=false;onchange(false);}
 function send(event:SubmitEvent){event.preventDefault();if(text.trim()){room.sendChat(text);text='';}close();}
 $effect(()=>{if(!active&&opened)close();});
 onMount(()=>{
  const key=(event:KeyboardEvent)=>{
   if(!active||event.isComposing)return;
   const editable=event.target instanceof HTMLElement&&Boolean(event.target.closest('input,textarea,select,[contenteditable]'));
   if(event.code==='Escape'&&opened){event.preventDefault();event.stopImmediatePropagation();close();return;}
   if(event.code==='Enter'&&!editable&&!event.ctrlKey&&!event.altKey&&!event.metaKey){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)void open();}
  };
  const viewport=window.visualViewport,resize=()=>keyboardInset=Math.max(0,window.innerHeight-(viewport?.height??window.innerHeight)-(viewport?.offsetTop??0));
  viewport?.addEventListener('resize',resize);viewport?.addEventListener('scroll',resize);resize();
  window.addEventListener('keydown',key,true);return ()=>{window.removeEventListener('keydown',key,true);viewport?.removeEventListener('resize',resize);viewport?.removeEventListener('scroll',resize);};
 });
</script>
{#if active}<div class="game-chat" class:opened style:bottom={opened?`${keyboardInset+12}px`:undefined}>
 {#if opened}<form onsubmit={send} aria-label={tr("게임 채팅 입력")}><input bind:this={field} bind:value={text} maxlength="1000" aria-label={tr("게임 채팅 메시지")} placeholder={tr("채팅")} onkeydown={event=>event.stopPropagation()} /><button type="submit" disabled={!text.trim()}><PixelText text={tr("보내기")} /></button><button type="button" aria-label={tr("채팅 닫기")} onclick={close}>×</button></form>
 {:else}<button class="chat-open" onclick={open}><PixelText text={tr("채팅 · Enter")} /></button>{/if}
</div>{/if}
<style>
 .game-chat { position:absolute;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:6;max-width:calc(100% - 24px);pointer-events:none; }button,form { pointer-events:auto; }button { border:1px solid #93729d88;color:#ffe2a4;background:#30213fcc;padding:8px 14px;font-size:16px; }.chat-open { opacity:.65; }form { display:flex;gap:6px;width:min(600px,calc(100vw - 24px));background:#191329e8;padding:8px;border:1px solid #93729d; }input { flex:1;min-width:0;background:#30213f;color:#fff3cf;border:1px solid #93729d;padding:10px;font:18px 'Courier New','Malgun Gothic',monospace; }
 @media(pointer:coarse) { .chat-open { display:none; } }
</style>
