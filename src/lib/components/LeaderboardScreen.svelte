<script lang="ts">
 import { tr, localeTag } from '#lib/services/i18n.js';
 import PixelText from './PixelText.svelte';
 import BlockBadge from './BlockBadge.svelte';
 import { onMount } from 'svelte';
 import type { App } from '#lib/services/app.svelte.js';
 import { createLeaderboard } from '#lib/services/leaderboard.svelte.js';
 import type { LeaderboardScope, RecordMode } from '#lib/services/leaderboard.js';
 let { app }:{app:App}=$props();
 const board=createLeaderboard();
 const modes:{id:RecordMode;name:string}[]=[{id:'single',name:tr("싱글")},{id:'versus',name:tr("대전")},{id:'coop',name:tr("협동")}];
 const scopes:{id:LeaderboardScope;name:string}[]=[{id:'global',name:tr("전체")},{id:'friends',name:tr("친구")},{id:'around-user',name:tr("내 주변")}];
 onMount(()=>{void board.load();});
</script>
<section class="leaderboard-screen">
 <div class="screen-heading"><div><h1><PixelText text={tr("기록")} /></h1></div><button class="secondary" onclick={()=>app.open('home')}><PixelText text={tr("돌아가기 ")} /><kbd><PixelText text="Esc" /></kbd></button></div>
 <nav class="ranking-tabs mode-tabs" aria-label={tr("기록 모드")}>{#each modes as mode}<button class:selected={board.mode===mode.id} aria-pressed={board.mode===mode.id} onclick={()=>board.load(board.scope,mode.id)}><PixelText text={mode.name} /></button>{/each}</nav>
 <div class="leaderboard-heading"><div><h2><PixelText text={board.provider==='steam'?tr("Steam 리더보드"):tr("이 기기 기록")} /></h2></div><button class="secondary" disabled={board.loading} onclick={()=>board.load(board.scope)}><PixelText text={tr("새로고침")} /></button></div>
 {#if board.provider==='steam'}<nav class="ranking-tabs" aria-label={tr("리더보드 범위")}>{#each scopes as scope}<button class:selected={board.scope===scope.id} aria-pressed={board.scope===scope.id} onclick={()=>board.load(scope.id)}><PixelText text={scope.name} /></button>{/each}</nav>{/if}
 <div class="ranking-list" aria-busy={board.loading}>
  {#if board.loading}<div class="ranking-empty" role="status"><PixelText text={tr("불러오는 중…")} /></div>{:else if board.error}<div class="ranking-empty" role="alert"><PixelText text={tr(board.error)} /></div>{:else if !board.entries.length}<div class="ranking-empty"><span aria-hidden="true"><PixelText text="✦" /></span><h2><PixelText text={tr("기록 없음")} /></h2>{#if board.mode==='single'}<button class="start-button" onclick={()=>app.start('single')}><PixelText text={tr("싱글플레이")} /></button>{/if}</div>{:else}
   <table><thead><tr><th scope="col"><PixelText text={tr("순위")} /></th><th scope="col"><PixelText text={board.provider==='steam'?tr("플레이어"):tr("플레이")} /></th><th scope="col"><PixelText text={tr("점수")} /></th><th scope="col"><PixelText text={tr("최악의 블록")} /></th><th class="record-extra" scope="col"><PixelText text={tr("제거 줄")} /></th><th class="record-extra" scope="col"><PixelText text={tr("최고 콤보")} /></th></tr></thead><tbody>{#each board.entries as entry}<tr class:my-score={entry.isSelf}><td><span class="rank-medal" class:podium={entry.rank<=3}><PixelText text={entry.rank===1?'✦':String(entry.rank)} /></span></td><td><PixelText text={board.provider!=='steam'?tr(entry.name):entry.name} />{#if entry.recordedAt}<small><PixelText text={new Date(entry.recordedAt).toLocaleDateString(localeTag())} /></small>{/if}</td><td class="ranking-score"><PixelText text={entry.score.toLocaleString()} /></td><td>{#if entry.block}<BlockBadge shape={entry.block} />{:else}<span class="no-block"><PixelText text="—" /></span>{/if}</td><td class="record-extra"><PixelText text={tr("{0}줄",[entry.lines])} /></td><td class="record-extra"><PixelText text={tr("{0}줄",[entry.combo])} /></td></tr>{/each}</tbody></table>
  {/if}
 </div>
</section>
