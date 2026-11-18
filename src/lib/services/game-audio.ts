import type { SoundCue } from './game-sounds.ts';
type Tone={frequency:number;end?:number;at?:number;duration:number;volume:number;wave?:OscillatorType|'noise'};
/** Short envelopes avoid clicks while square/triangle waves keep the arcade timbre. */
export function soundTones(cue:SoundCue):Tone[]{
 const melody=(notes:number[],step:number,volume=.13):Tone[]=>notes.map((frequency,i)=>({frequency,at:i*step,duration:step*.85,volume,wave:'square'}));
 switch(cue.kind){
  case 'move':return [{frequency:180,end:120,duration:.025,volume:.06,wave:'square'}];
  case 'rotate':return [{frequency:430,end:700,duration:.055,volume:.09,wave:'triangle'}];
  case 'hold':return melody([520,330],.055,.1);
  case 'land':return [{frequency:120,end:42,duration:.13,volume:.2,wave:'triangle'},{frequency:1,duration:.065,volume:.08,wave:'noise'}];
  case 'clear':return melody([523,659,784,1047,1319,1568].slice(0,Math.min(6,Math.max(2,(cue.value??1)+1))),.055);
  case 'combo':{const base=440*2**(Math.min(12,Math.max(0,(cue.value??1)-1))/12);return melody([base,base*1.25,base*1.5,base*2],.065,.11).map(t=>({...t,at:(t.at??0)+.16}));}
  case 'attack':return melody([220,165,220,110],.07,.14);
  case 'pause':return melody([440,330],.07,.09);
  case 'resume':return melody([330,440],.07,.09);
  case 'start':return melody([262,330,392,523],.075);
  case 'win':return melody([523,659,784,1047,784,1047],.12,.14);
  case 'lose':return melody([392,330,262,196,131],.14,.11);
  case 'draw':return melody([330,392,330],.13,.11);
 }
}
export type GameAudio=ReturnType<typeof createGameAudio>;
/** Preserve normal levels and gently saturate rare overlapping peaks below full scale. */
export function audioPeakCurve(){
 const curve=new Float32Array(4097);
 for(let i=0;i<curve.length;i++){
  const x=i*2/(curve.length-1)-1,a=Math.abs(x);
  curve[i]=Math.sign(x)*(a<=.8?a:.8+.15*(1-Math.exp(-(a-.8)/.05)));
 }
 return curve;
}
/** One shared context; each player has a separate mix and optional WebRTC output. */
export function createGameAudio(){
 let context:AudioContext|undefined,master:GainNode|undefined,volume=1,disposed=false;
 const channels=new Map<number,{gain:GainNode;output:WaveShaperNode;monitored:boolean;stream?:MediaStreamAudioDestinationNode;clock?:ConstantSourceNode;voices:Set<AudioScheduledSourceNode>;lastMove:number}>();
 function ensure(){
  if(disposed||typeof window==='undefined'||!window.AudioContext)return;
  if(!context){context=new AudioContext();master=context.createGain();master.gain.value=volume;const output=context.createWaveShaper();output.curve=audioPeakCurve();master.connect(output);output.connect(context.destination);}
  return context;
 }
 function mix(player:number){
  const ctx=ensure();if(!ctx)return;
  let channel=channels.get(player);
  if(!channel){
   const gain=ctx.createGain(),output=ctx.createWaveShaper();
   gain.gain.value=2.6; // +12 dB relative to the original 0.65 player mix.
   output.curve=audioPeakCurve();gain.connect(output);
   if(player===0)output.connect(master!);
   channel={gain,output,monitored:player===0,voices:new Set(),lastMove:-Infinity};channels.set(player,channel);
  }
  return channel;
 }
 function stop(player:number){const channel=channels.get(player);if(!channel)return;for(const voice of channel.voices){try{voice.stop();}catch{/* Already ended. */}voice.disconnect();}channel.voices.clear();}
 return {
  unlock(){const ctx=ensure();if(ctx?.state==='suspended')void ctx.resume().catch(()=>{});},
  setVolume(value:number){volume=Number.isFinite(value)?Math.max(0,Math.min(1,value)):0;if(master&&context)master.gain.setTargetAtTime(volume,context.currentTime,.015);},
  player(player:number){return {
   play(cue:SoundCue){
    // Unlock only from a user gesture, never from an automatic game event.
    if(!context||context.state!=='running'||disposed)return;
    const channel=mix(player);if(!channel)return;
    if(cue.kind==='start'||cue.kind==='pause')stop(player);
    const now=context.currentTime;
    if(cue.kind==='move'&&now-channel.lastMove<.04)return;
    if(cue.kind==='move')channel.lastMove=now;
    for(const tone of soundTones(cue)){
     if(channel.voices.size>=32)break;
     const at=now+(tone.at??0),gain=context.createGain();gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(tone.volume,at+.004);gain.gain.exponentialRampToValueAtTime(.0001,at+tone.duration);gain.connect(channel.gain);
     let source:AudioScheduledSourceNode;
     if(tone.wave==='noise'){
      const buffer=context.createBuffer(1,Math.ceil(context.sampleRate*tone.duration),context.sampleRate),data=buffer.getChannelData(0);let seed=0x123456;
      for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;data[i]=(seed>>>0)/2147483648-1;}
      const noise=context.createBufferSource();noise.buffer=buffer;source=noise;
     }else{const oscillator=context.createOscillator();oscillator.type=tone.wave??'square';oscillator.frequency.setValueAtTime(tone.frequency,at);if(tone.end)oscillator.frequency.exponentialRampToValueAtTime(tone.end,at+tone.duration);source=oscillator;}
     source.connect(gain);channel.voices.add(source);source.onended=()=>{source.disconnect();gain.disconnect();channel.voices.delete(source);};source.start(at);source.stop(at+tone.duration+.01);
    }
   },
   monitor(enabled:boolean){const channel=mix(player);if(!channel||channel.monitored===enabled)return;if(enabled)channel.output.connect(master!);else channel.output.disconnect(master!);channel.monitored=enabled;},
   capture(){
    const channel=mix(player);if(!channel||!context)return null;
    if(!channel.stream){
     channel.stream=context.createMediaStreamDestination();channel.output.connect(channel.stream);
     // Keep the capture clock alive between sparse effects. Without an active
     // source, a silent graph can stop feeding RTP and grow receive-side delay.
     channel.clock=context.createConstantSource();channel.clock.offset.value=0;
     channel.clock.connect(channel.stream);channel.clock.start();
    }
    return channel.stream.stream;
   },
   stop(){stop(player);}
  };},
  dispose(){disposed=true;for(const [id,channel] of channels){stop(id);channel.clock?.stop();channel.clock?.disconnect();channel.gain.disconnect();channel.output.disconnect();channel.stream?.stream.getTracks().forEach(track=>track.stop());}channels.clear();if(context)void context.close().catch(()=>{});}
 };
}
