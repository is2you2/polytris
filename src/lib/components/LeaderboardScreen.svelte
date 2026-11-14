<script lang="ts">
 import BlockBadge from './BlockBadge.svelte';
 import { onMount } from 'svelte';
 import type { App } from '#lib/services/app.svelte.js';
 import { createLeaderboard } from '#lib/services/leaderboard.svelte.js';
 import type { LeaderboardScope } from '#lib/services/leaderboard.js';
 let { app }:{app:App}=$props();
 const board=createLeaderboard();
 const scopes:{id:LeaderboardScope;name:string}[]=[{id:'global',name:'전체'},{id:'friends',name:'친구'},{id:'around-user',name:'내 주변'}];
 onMount(()=>{void board.load();});
</script>
<section class="leaderboard-screen">
 <div class="screen-heading"><div><p class="eyebrow">GOOD TIMES, GREAT SCORES</p><h1>파티 기록</h1></div><button class="secondary" onclick={()=>app.open('home')}>돌아가기 <kbd>Esc</kbd></button></div>
 <div class="leaderboard-heading"><div><h2>{board.provider==='steam'?'Steam 리더보드':'이 기기 기록'}</h2><p>{board.provider==='steam'?'같은 파티를 즐기는 사람들의 싱글 최고 점수예요.':'이 기기에서 끝까지 즐긴 싱글 플레이 기록이에요.'}</p></div><button class="secondary" disabled={board.loading} onclick={()=>board.load(board.scope)}>새로고침</button></div>
 {#if board.provider==='steam'}<nav class="ranking-tabs" aria-label="리더보드 범위">{#each scopes as scope}<button class:selected={board.scope===scope.id} aria-pressed={board.scope===scope.id} onclick={()=>board.load(scope.id)}>{scope.name}</button>{/each}</nav>{:else}<p class="local-record-note">Steam 순위는 Steam 버전에서 연결됩니다. 현재는 이 기기의 상위 10판을 표시해요.</p>{/if}
 <div class="ranking-list" aria-busy={board.loading}>
  {#if board.loading}<div class="ranking-empty" role="status">기록을 모으고 있어요…</div>{:else if board.error}<div class="ranking-empty" role="alert">{board.error}</div>{:else if !board.entries.length}<div class="ranking-empty"><span aria-hidden="true">✦</span><h2>첫 번째 파티의 주인공이 되어보세요.</h2><p>게임이 끝나면 황당한 블록을 고르고 기록을 남겨보세요.</p><button class="start-button" onclick={()=>app.start('single')}>한 판 시작하기 ↵</button></div>{:else}
   <table><thead><tr><th scope="col">순위</th><th scope="col">{board.provider==='steam'?'플레이어':'한 판의 추억'}</th><th scope="col">점수</th><th scope="col">오늘의 블록</th><th class="record-extra" scope="col">제거 줄</th><th class="record-extra" scope="col">최고 콤보</th></tr></thead><tbody>{#each board.entries as entry}<tr class:my-score={entry.isSelf}><td><span class="rank-medal" class:podium={entry.rank<=3}>{entry.rank===1?'✦':entry.rank}</span></td><td>{entry.name}{#if entry.recordedAt}<small>{new Date(entry.recordedAt).toLocaleDateString('ko-KR')}</small>{/if}</td><td class="ranking-score">{entry.score.toLocaleString()}</td><td>{#if entry.block}<BlockBadge shape={entry.block} />{:else}<span class="no-block">—</span>{/if}</td><td class="record-extra">{entry.lines}줄</td><td class="record-extra">{entry.combo}줄</td></tr>{/each}</tbody></table>
  {/if}
 </div>
</section>
