<script lang="ts">
 import { onMount, tick } from 'svelte';
 import type { App } from '#lib/services/app.svelte.js';
 import type { Settings } from '#lib/services/settings.svelte.js';
 import { createGame } from '#lib/services/game.svelte.js';
 import { difficulty, ghostY, HEIGHT, WIDTH, type Action } from '#lib/services/game-rules.js';
 import { keyActions, gamepadActions } from '#lib/services/game-controls.js';
 import GameController from './GameController.svelte';
 import PiecePreview from './PiecePreview.svelte';
 let { app, settings }: { app: App; settings: Settings } = $props();
 const game = createGame();
 const snapshot = $derived(game.state);
 const status = $derived(snapshot.status);
 let arena: HTMLElement;
 let dialog: HTMLDivElement | undefined = $state();
 $effect(() => {
  const current = status;
  tick().then(() => {
   if (current !== game.state.status) return;
   if (current === 'running') arena?.focus();
   else dialog?.querySelector<HTMLButtonElement>('button')?.focus();
  });
 });
 const progress = $derived(difficulty(snapshot.lines));
 const squares = $derived.by(() => {
  const cells = snapshot.board.flat().map(color => ({ color, ghost: false, active: false }));
  const ghost = ghostY(snapshot);
  for (const c of snapshot.active.cells) {
   const x = snapshot.active.x + c.x;
   if (settings.ghost && ghost + c.y >= 0 && !cells[(ghost + c.y) * WIDTH + x].color) cells[(ghost + c.y) * WIDTH + x] = { color: '', ghost: true, active: false };
   const y = snapshot.active.y + c.y;
   if (y >= 0 && y < HEIGHT) cells[y * WIDTH + x] = { color: snapshot.active.color, ghost: false, active: true };
  }
  return cells;
 });
 const held = new Map<string, { action: Action; next: number }>();
 const pointers = new Set<number>();
 let padWas = new Set<string>();
 let usingGamepad = $state(false);
 function release() { held.clear(); pointers.clear(); }
 function pause() { release(); game.togglePause(); }
 function restart() { release(); game.restart(); }
 function press(id: string, action: Action) {
  if (snapshot.status !== 'running' || held.has(id)) return;
  game.act(action);
  if (['left','right','down'].includes(action)) held.set(id, { action, next: performance.now() + (action === 'down' ? 45 : 160) });
 }
 function keydown(event: KeyboardEvent) {
  if (event.code === 'Escape' || (event.code === 'Enter' && snapshot.status === 'running')) {
   event.preventDefault();
   if (!event.repeat) pause();
   return;
  }
  if (snapshot.status !== 'running') {
   if (['ArrowDown', 'ArrowUp', 'Tab'].includes(event.code)) {
    const buttons = Array.from(dialog?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    if (buttons.length) {
     event.preventDefault();
     const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
     const direction = event.code === 'ArrowUp' || event.shiftKey ? -1 : 1;
     buttons[(Math.max(0, current) + direction + buttons.length) % buttons.length].focus();
    }
    return;
   }
   if (event.code === 'Enter' && !event.repeat && !(event.target instanceof HTMLButtonElement)) {
    event.preventDefault();
    if (snapshot.status === 'over') restart(); else pause();
   }
   return;
  }
  const action = keyActions[event.code];
  if (!action) return;
  event.preventDefault();
  if (!event.repeat) press(event.code, action);
 }
 function touch(event: PointerEvent, action: Action) {
  event.preventDefault();
  pointers.add(event.pointerId);
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  press(`touch-${event.pointerId}`, action);
 }
 function endTouch(event: PointerEvent) {
  held.delete(`touch-${event.pointerId}`);
  pointers.delete(event.pointerId);
 }
 function backgroundPause() { release(); game.pause(); }
 function gamepad() {
  let pad: Gamepad | undefined;
  try { pad = navigator.getGamepads?.().find((p): p is Gamepad => Boolean(p?.connected)); } catch { /* Keyboard and touch remain available if the API is restricted. */ }
  usingGamepad = Boolean(pad);
  const now = new Set<string>();
  if (pad) {
   const bindings: [string, boolean, Action | 'pause'][] = gamepadActions.map(binding => {
    const stick = binding.id === 'left' ? pad.axes[0] < -.5 : binding.id === 'right' ? pad.axes[0] > .5 : binding.id === 'up' ? pad.axes[1] < -.5 : binding.id === 'down' ? pad.axes[1] > .5 : false;
    return [binding.id, Boolean(pad.buttons[binding.button]?.pressed) || stick, binding.action];
   });
   bindings.push(['pause', Boolean(pad.buttons[9]?.pressed), 'pause']);
   for (const [id, pressed, action] of bindings) {
    if (!pressed) continue;
    now.add(id);
    if (!padWas.has(id)) {
     if (action === 'pause') pause();
     else if (snapshot.status !== 'running') {
      const buttons = Array.from(dialog?.querySelectorAll<HTMLButtonElement>('button') ?? []);
      if (id === 'a') (buttons.find(button => button === document.activeElement) ?? buttons[0])?.click();
      else if (id === 'b' && snapshot.status === 'paused') pause();
      else if (['up','down','left','right'].includes(id) && buttons.length) {
       const index = Math.max(0, buttons.indexOf(document.activeElement as HTMLButtonElement));
       buttons[(index + (id === 'up' || id === 'left' ? -1 : 1) + buttons.length) % buttons.length].focus();
      }
     } else press(`pad-${id}`, action);
    }
   }
  }
  for (const old of padWas) if (!now.has(old)) held.delete(`pad-${old}`);
  padWas = now;
 }
 onMount(() => {
  game.loadRecord();
  game.restart();
  let frame = 0;
  let last = performance.now();
  function loop(now: number) {
   const elapsed = Math.min(100, now - last);
   last = now;
   gamepad();
   if (snapshot.status === 'running') {
    for (const heldAction of held.values()) if (now >= heldAction.next) {
     game.act(heldAction.action);
     heldAction.next = now + (heldAction.action === 'down' ? 45 : 50);
    }
    game.tick(elapsed);
   } else held.clear();
   frame = requestAnimationFrame(loop);
  }
  frame = requestAnimationFrame(loop);
  return () => { cancelAnimationFrame(frame); release(); game.saveRecord(); };
 });
</script>

<svelte:window onkeydown={keydown} onkeyup={(event) => held.delete(event.code)} onblur={backgroundPause} />
<svelte:document onvisibilitychange={() => { if (document.hidden) backgroundPause(); }} />
<section class="single-game" bind:this={arena} tabindex="-1" aria-label="싱글 플레이">
 <div class="play-heading" inert={status !== 'running'}><div><span class="eyebrow">SOLO</span><h1>싱글 플레이</h1></div><button class="secondary" onclick={pause} disabled={snapshot.status === 'over'}>{snapshot.status === 'paused' ? '계속하기' : '일시정지'} <kbd>Enter</kbd></button></div>
 <div class="solo-layout">
  <aside class="solo-stats">
   <div class="panel"><p class="eyebrow">SCORE</p><strong class="stat">{snapshot.score.toLocaleString()}</strong><p>최고 {game.bestScore.toLocaleString()}</p></div>
   <div class="panel"><p class="eyebrow">LEVEL {String(progress.level).padStart(2, '0')}</p><strong class="stat">{snapshot.lines} <small>줄</small></strong><div class="level-track"><i style:width={`${(10 - progress.remaining) * 10}%`}></i></div><p>다음 난이도까지 {progress.remaining}줄<br />4~{progress.maxCells}칸 · 복잡한 블록 {Math.round(progress.complexChance * 100)}%</p></div>
   <div class="panel combo-panel"><p class="eyebrow">COMBO</p><strong class="stat accent">{snapshot.combo}<small> 연속</small></strong><p>최대 {snapshot.bestCombo} 콤보</p></div>
  </aside>
  <div class="solo-board-zone">
   <div class="solo-board" role="img" aria-label={`게임 보드, 점수 ${snapshot.score}, 제거한 줄 ${snapshot.lines}`}>
    {#each squares as cell}<div class="cell {cell.color}" class:ghost={cell.ghost} class:active-piece={cell.active}></div>{/each}
   </div>
   {#if snapshot.status !== 'running'}
    <div class="game-overlay"><div class="pause-menu" bind:this={dialog} role="dialog" aria-modal="true" aria-label={snapshot.status === 'over' ? '게임 오버' : '일시정지'}>
     <p class="eyebrow">{snapshot.status === 'over' ? 'GAME OVER' : 'PAUSED'}</p><h2>{snapshot.status === 'over' ? '다시, 한 칸 너머로' : '잠시 쉬어가기'}</h2>
     {#if snapshot.status === 'over'}<p class="result-score">{snapshot.score.toLocaleString()}<small>점</small></p><p class="result-detail">{snapshot.lines}줄 제거 · 최대 {snapshot.bestCombo} 콤보</p>{:else}<p class="result-detail">준비되면 이어서 플레이하세요.</p><button class="start-button" onclick={pause}>계속하기 <span>↵</span></button>{/if}
     <button class:primary-retry={snapshot.status === 'over'} class="secondary" onclick={restart}>다시 시작</button><button class="options-button" onclick={() => app.open('home')}>메인 메뉴</button>
    </div></div>
   {/if}
  </div>
  <aside class="solo-next"><div class="panel hold-panel" class:hold-unavailable={snapshot.holdUsed} aria-label="보관 블록"><p class="eyebrow">HOLD <kbd>C</kbd></p>{#if snapshot.held}<PiecePreview shape={snapshot.held} />{:else}<div class="hold-empty" aria-hidden="true">＋</div>{/if}<p class="hold-status">{snapshot.holdUsed ? '블록을 놓으면 사용 가능' : snapshot.held ? '교환 가능' : '한 블록을 보관하세요'}</p></div><div class="panel"><p class="eyebrow">NEXT</p>{#each snapshot.next as shape, i}<div class="queue-item" class:queue-first={i === 0}><PiecePreview {shape} /><span>{shape.cells.length}칸</span></div>{/each}</div>
   <div class="combo-help"><strong>{snapshot.combo > 1 ? `${snapshot.combo} COMBO!` : '줄을 연속으로 지워보세요'}</strong><p>한 블록도 쉬지 않고 줄을 지우면 콤보! 싱글에서는 기록과 보너스 점수를 얻습니다.</p></div>
  </aside>
 </div>
 <GameController disabled={status !== 'running'} holdUsed={snapshot.holdUsed} onpress={touch} onrelease={endTouch} onaction={(action) => game.act(action)} onpause={pause} />
 <div class="solo-controls"><span><kbd>← →</kbd> 이동</span><span><kbd>↑ ↓</kbd> 양방향 회전</span><span><kbd>Z</kbd> 빠르게 놓기</span><span><kbd>X</kbd> 한 칸 내리기</span><span><kbd>C</kbd> 보관</span>{#if usingGamepad}<span class="accent">패드 연결 · A 놓기 / B 내리기 / X 보관</span>{/if}</div>
 <span class="sr-only" role="status">{snapshot.status === 'over' ? `게임 오버. 점수 ${snapshot.score}. ${snapshot.lines}줄 제거.` : snapshot.status === 'paused' ? '일시정지' : `플레이 중. ${snapshot.lines}줄, ${snapshot.combo}콤보`}</span>
</section>
