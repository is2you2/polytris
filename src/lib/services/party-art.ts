import type { Rect } from './canvas-layout.ts';
import { seededRandom, mixSeed } from './game-random.ts';
export const partyColors=['#ff9fc4','#ffe2a4','#9ce8d1','#bda6ff','#95dcff','#ffb699'];
export function partyBackdrop(ctx:CanvasRenderingContext2D,width:number,height:number,time=0,reduced=false){
 // Static color fields avoid spending video bandwidth on a constantly moving backdrop.
 ctx.fillStyle='#191329';ctx.fillRect(0,0,width,height);
 ctx.save();
 const tile=32;
 ctx.fillStyle='#241a35';
 for(let y=0;y<height;y+=tile)for(let x=0;x<width;x+=tile)if((x/tile+y/tile)%2===0)ctx.fillRect(x,y,tile,tile);
 ctx.fillStyle='#120f20';ctx.fillRect(0,height-24,width,24);
 for(let x=0;x<width;x+=16){ctx.fillStyle=partyColors[(x/16)%partyColors.length];ctx.fillRect(x,0,12,4);}
 for(let i=0;i<16;i++){
  const x=Math.round((i*137+27)%width),y=Math.round((i*83+41)%height);
  ctx.globalAlpha=.35;ctx.fillStyle=partyColors[i%partyColors.length];ctx.fillRect(x,y,4,4);
 }
 ctx.restore();
}

function star(ctx:CanvasRenderingContext2D,size:number){
 ctx.beginPath();for(let point=0;point<8;point++){const angle=point*Math.PI/4,radius=point%2?size*.28:size;const x=Math.cos(angle)*radius,y=Math.sin(angle)*radius;if(!point)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.closePath();ctx.fill();
}
export function partyBurst(ctx:CanvasRenderingContext2D,board:Rect,seed:number,age:number,intensity=1,ending=false){
 const duration=ending?2400:1600;if(age<0||age>duration)return;
 const random=seededRandom(mixSeed(seed,ending?901:613));
 const count=Math.min(72,24+intensity*12),t=age/1000;
 ctx.save();
 for(let i=0;i<count;i++){
  const side=i%2?1:-1;
  const originX=ending?board.x+board.width/2:board.x+board.width*(side<0?.05:.95);
  const originY=ending?board.y+board.height*.4:board.y+board.height*.88;
  const speed=(.25+random()*.75)*Math.min(300,board.width*.95);
  const vx=ending?(random()-.5)*board.width*1.7:-side*speed;
  const vy=-(.5+random()*.6)*Math.min(440,board.height*.75);
  const x=originX+vx*t,y=originY+vy*t+160*t*t;
  const size=2+random()*5,spin=(random()-.5)*10;
  ctx.globalAlpha=Math.min(1,age/70)*Math.min(1,(duration-age)/500)*.85;
  ctx.fillStyle=partyColors[i%partyColors.length];ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.rotate(Math.round((spin*t+i)/(Math.PI/2))*Math.PI/2);
  if(i%7===0)star(ctx,size);else if(i%5===0){ctx.beginPath();ctx.arc(0,0,size*.6,0,Math.PI*2);ctx.fill();}else ctx.fillRect(-size/2,-size/2,size,Math.max(1,size*.45*Math.cos(t*spin)));
  ctx.restore();
 }
 // Curled streamers rise with the confetti, then fall out of the scene.
 const ribbonRandom=seededRandom(mixSeed(seed,812));
 for(let i=0;i<8;i++){
  const side=i%2?1:-1,startX=board.x+(side<0?0:board.width),startY=board.y+board.height*(ending?.45:.9);
  const vx=-side*(25+ribbonRandom()*board.width*.45),vy=-(160+ribbonRandom()*190);
  ctx.strokeStyle=partyColors[i%partyColors.length];ctx.globalAlpha=Math.max(0,1-age/duration)*.7;ctx.lineWidth=2.5;ctx.beginPath();
  for(let segment=0;segment<18;segment++){const trail=Math.max(0,t-segment*.014),x=startX+vx*trail+Math.sin(segment*.65+t*3)*5,y=startY+vy*trail+150*trail*trail;if(!segment)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.stroke();
 }
 ctx.restore();
}
