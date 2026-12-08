<script lang="ts">
 import { focusGame } from '#lib/services/focus.js';
 import { tr } from '#lib/services/i18n.js';
 import { menuKey,editingMenuTarget,confirmMenu } from '#lib/services/menu-keyboard.js';
 import { onMount } from 'svelte';
 import type { Mode } from '#lib/services/app.svelte.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import { activePadControls,padTokens,keyLabel } from '#lib/services/control-bindings.js';
 import PixelText from './PixelText.svelte';
 let {mode,settings,oncomplete}:{mode:Mode;settings:Settings;oncomplete:()=>void}=$props();
 let step=$state(0),panel:HTMLElement,nextButton:HTMLButtonElement;
 const titles={single:'SINGLE',versus:'VS',coop:'CO-OP'};
 const introductions=$derived({
  single:{title:settings.legacy?tr("레거시 모드"):tr("느긋하게, 엉뚱하게"),lines:[tr("가로줄을 채워 블록을 지우세요."),settings.legacy?tr("레벨이 오르면 블록이 더 빨리 내려옵니다."):tr("속도 대신 블록의 칸 수가 늘어납니다."),settings.legacy?tr("일반 블록은 4칸으로 유지됩니다."):tr("기본은 4칸. 레벨이 오르면 최대 12칸까지!")]},
  versus:{title:tr("이 블록, 너 가져!"),lines:[tr("각자의 보드에서 마지막까지 살아남으세요."),tr("콤보가 끊기면 모은 줄 수로 커다란 공격 블록을 보냅니다."),tr("공격할 때 내 경험치의 절반도 함께 넘깁니다.")]},
  coop:{title:tr("한 보드, 여러 손"),lines:[tr("모두가 같은 보드에서 각자의 블록을 움직입니다."),tr("움직이는 블록끼리도 부딪힙니다. 길을 나눠 쓰세요!"),tr("누군가의 블록이 막히면 함께 위험해집니다.")]}
 });
 const tips={single:[tr("줄을 연속으로 지우면 콤보가 이어집니다."),tr("어려운 블록은 보관했다가 나중에 꺼내세요."),tr("끝나면 이번 판의 최악의 블록을 골라 기록하세요.")],versus:[tr("모든 플레이어는 같은 시드로 기본 블록을 받습니다."),tr("공격 블록이 2개 쌓이면 3초 뒤 강제 착지!"),tr("컴퓨터·키보드·패드·원격 참가자를 섞어 대전할 수 있습니다.")],coop:[tr("서로의 블록 위치를 보며 차례와 공간을 맞춰보세요."),tr("패드나 QR 초대로 친구의 컨트롤러를 연결하세요."),tr("줄을 지우고, 길을 열고, 함께 오래 버텨보세요.")]};
 const keys=$derived(settings.keyboards[settings.players[0].keyboard??0]);
 function next(){if(step<2)step++;else oncomplete();}
 onMount(()=>{
  const previous=document.activeElement;focusGame(nextButton);
  function key(event:KeyboardEvent){
   event.stopImmediatePropagation();
   const action=menuKey(event,editingMenuTarget(event.target));
   if(action){event.preventDefault();if(!event.repeat){if(action==='back')oncomplete();else confirmMenu(panel);}return;}
   else if(event.key==='ArrowRight'){event.preventDefault();if(!event.repeat)next();}
   else if(event.key==='ArrowLeft'){event.preventDefault();step=Math.max(0,step-1);}
   else if(event.key==='Tab'){
    const buttons=[...panel.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')],index=buttons.indexOf(document.activeElement as HTMLButtonElement);
    event.preventDefault();focusGame(buttons[(index+(event.shiftKey?-1:1)+buttons.length)%buttons.length]);
   }
  }
  window.addEventListener('keydown',key,true);window.addEventListener('keyup',block,true);
  function block(event:KeyboardEvent){event.stopImmediatePropagation();}
  let frame=0,previousPads=new Set<string>(),initialized=false;
  function poll(){
   const current=new Set<string>();let pads:readonly (Gamepad|null)[]=[];try{pads=navigator.getGamepads?.()??[];}catch{/* Keyboard and touch remain available. */}
   const primary=settings.players[0];for(const pad of pads)if(pad?.connected&&(primary.gamepad===null||primary.gamepad===-1||primary.gamepad===pad.index))for(const id of activePadControls(primary.bindings,padTokens(pad)))current.add(`${pad.index}:${id}`);
   if(settings.inputSuspended){previousPads=current;initialized=false;frame=requestAnimationFrame(poll);return;}
   if(initialized)for(const token of current)if(!previousPads.has(token)){const id=token.split(':')[1];if(id==='left'||id==='up')step=Math.max(0,step-1);else if(id==='b')oncomplete();else if(id==='right'||id==='down'||id==='a'||id==='start')next();break;}
   previousPads=current;initialized=true;frame=requestAnimationFrame(poll);
  }
  frame=requestAnimationFrame(poll);
  return ()=>{cancelAnimationFrame(frame);window.removeEventListener('keydown',key,true);window.removeEventListener('keyup',block,true);if(previous instanceof HTMLElement&&previous.isConnected)focusGame(previous);};
 });
</script>
<div class="tutorial-backdrop">
 <div class="tutorial" bind:this={panel} role="dialog" tabindex="-1" aria-modal="true" aria-labelledby="tutorial-title" aria-describedby="tutorial-body">
  <header><span><PixelText text={titles[mode]} /></span><span>{step+1} / 3</span></header>
  <h1 id="tutorial-title">{step===0?introductions[mode].title:step===1?tr("내 컨트롤러"):tr("파티를 즐기는 법")}</h1>
  <div id="tutorial-body" class="body" aria-live="polite">
  {#if step===1}<dl>
   <div><dt>{tr("이동")}</dt><dd>{keyLabel(keys.left)} / {keyLabel(keys.right)}</dd></div>
   <div><dt>{tr("양방향 회전")}</dt><dd>{keyLabel(keys.up)} / {keyLabel(keys.down)}</dd></div>
   <div><dt>{tr("빠른 착지 · A")}</dt><dd>{keyLabel(keys.a)}</dd></div>
   <div><dt>{tr("한 칸 내리기 · B")}</dt><dd>{keyLabel(keys.b)}</dd></div>
   <div><dt>{tr("보관 · C")}</dt><dd>{keyLabel(keys.c)}</dd></div>
   <div><dt>{tr("일시정지 · START")}</dt><dd>{keyLabel(keys.start)}</dd></div>
  </dl><p class="hint">{tr("터치 패드와 게임패드도 같은 동작을 합니다. 키 배치는 옵션에서 바꿀 수 있습니다.")}</p>
  {:else}{#each step===0?introductions[mode].lines:tips[mode] as line}<p>{line}</p>{/each}{/if}
  </div>
  <footer><button class="skip" onclick={oncomplete}>{tr("안내 닫기")}</button><button class="back" disabled={step===0} onclick={()=>step--}>{tr("이전")}</button><button class="next" bind:this={nextButton} onclick={next}>{step===2?tr("시작하기"):tr("다음")}</button></footer>
 </div>
</div>
<style>
 .tutorial-backdrop{position:absolute;inset:0;z-index:50;display:grid;place-items:center;background:#100d1cf5;padding:20px;box-sizing:border-box}.tutorial{width:min(720px,100%);max-height:100%;overflow:auto;box-sizing:border-box;background:#21182f;border:2px solid #93729d;box-shadow:6px 6px 0 #100d1c;padding:28px;display:flex;flex-direction:column;gap:20px}header{display:flex;justify-content:space-between;color:#ffe66d;font-size:24px}header>span:last-child{color:#bca6c7;font-size:18px}h1{margin:0;color:#fff3cf;font-size:32px;line-height:1.3}.body{min-height:220px;font-size:23px;line-height:1.65;color:#e1cee6}.body p{margin:0 0 16px}.body .hint{font-size:18px;color:#bca6c7;line-height:1.5;margin:16px 0 0}dl{margin:0;display:grid;gap:8px}dl>div{display:flex;justify-content:space-between;gap:16px;border-bottom:1px solid #49334f}dt{font-size:20px}dd{margin:0;color:#ffe66d;text-align:right}footer{display:flex;gap:12px;align-items:center}button{font:inherit;font-size:21px;padding:10px 18px;border:2px solid #775c80;background:#30213f;color:#fff3cf}.skip{margin-right:auto;font-size:17px;background:transparent;border-color:transparent;color:#bca6c7}.next{background:#ff85b8;color:#26152c;border-color:#ff85b8}button:disabled{opacity:.35}button:focus-visible{outline:2px solid #ffe66d;outline-offset:3px}@media(max-width:500px){.tutorial-backdrop{padding:12px}.tutorial{padding:20px;gap:16px}h1{font-size:27px}.body{font-size:20px;min-height:240px}dt{font-size:17px}dd{font-size:20px}footer{gap:6px}button{padding:10px 12px;font-size:19px}.skip{font-size:15px;padding:8px 4px}}@media(max-height:550px){.tutorial{padding:16px;gap:12px}.body{min-height:0;font-size:19px}.body p{margin-bottom:10px}h1{font-size:26px}dl{gap:2px}.body .hint{margin-top:8px;font-size:16px}}
</style>
