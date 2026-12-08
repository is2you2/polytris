<script lang="ts">
 import type {App} from '#lib/services/app.svelte.js';
 import {tr} from '#lib/services/i18n.js';
 import PixelText from './PixelText.svelte';
 let {app}:{app:App}=$props();
</script>

<section class="credits-screen">
 <header class="screen-heading">
  <h1><PixelText text={tr('제작자')} /></h1>
  <button class="secondary" data-menu-back onclick={()=>app.open('home')}><PixelText text={tr('돌아가기 ')} /><kbd>Esc</kbd></button>
 </header>
 <div class="credits-list">
  <div class="credit">
   <h2><PixelText text={tr('제작자')} /></h2>
   <a href="https://is2you2.github.io" target="_blank" rel="noopener noreferrer"><strong><PixelText text="그림또따" /></strong><span>is2you2.github.io ↗</span></a>
  </div>
  <div class="credit">
   <h2><PixelText text={tr('도움주신 분들')} /></h2>
   <a href="https://www.artstation.com/asjffdlasfj" target="_blank" rel="noopener noreferrer"><strong><PixelText text="이동진" /></strong><span>ArtStation ↗</span></a>
  </div>
 </div>
</section>

<style>
 .credits-screen{width:min(900px,100%);height:100%;margin:auto;display:flex;flex-direction:column;min-height:0}
 .credits-list{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;gap:clamp(24px,7vh,64px);padding:12px 4px 32px;overflow:auto}
 .credit{text-align:center}
 h2{font-size:20px;color:#c5a9c9;margin:0 0 16px}
 a{display:inline-flex;flex-direction:column;gap:14px;padding:12px 20px;color:#fff0d4;text-decoration:none;border:2px solid transparent}
 strong{font-size:clamp(30px,5vw,46px)}
 span{font-size:20px;color:#a0f5bc;overflow-wrap:anywhere}
 a:hover,a:focus-visible{border-color:#ffe66d;background:#30213f;outline:none}
 @media(max-height:480px){.credits-list{flex-direction:row;align-items:center;gap:24px;padding:4px}h2{margin-bottom:8px;font-size:18px}a{gap:8px;padding:8px}strong{font-size:28px}span{font-size:16px}}
</style>
