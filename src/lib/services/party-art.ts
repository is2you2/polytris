import type { Rect } from './canvas-layout.ts';
import { seededRandom, mixSeed } from './game-random.ts';
export const partyColors=['#ff9fc4','#ffe2a4','#9ce8d1','#bda6ff','#95dcff','#ffb699'];
export function partyBackdrop(ctx:CanvasRenderingContext2D,width:number,height:number,time=0,reduced=false){
 const gradient=ctx.createRadialGradient(width*.72,height*.25,0,width*.72,height*.25,Math.max(width,height));gradient.addColorStop(0,'#493052');gradient.addColorStop(.6,'#251c36');gradient.addColorStop(1,'#171323');ctx.fillStyle=gradient;ctx.fillRect(0,0,width,height);
 ctx.save();
 // Slow, low-contrast venue lights; the opaque playfield stays readable.
 for(let i=0;i<3;i++){
  const x=width*(.16+i*.34),sway=reduced?0:Math.sin(time/9000+i)*width*.05;
  const light=ctx.createLinearGradient(x,0,x+sway,height);light.addColorStop(0,`${partyColors[i]}10`);light.addColorStop(1,`${partyColors[i]}00`);ctx.fillStyle=light;ctx.beginPath();ctx.moveTo(x-12,0);ctx.lineTo(x+sway-width*.22,height);ctx.lineTo(x+sway+width*.22,height);ctx.lineTo(x+12,0);ctx.fill();
 }
 const random=seededRandom(7156);
 for(let i=0;i<34;i++){
  const x=random()*width,y=random()*height,size=2+random()*3;
  ctx.globalAlpha=.12;ctx.fillStyle=partyColors[i%partyColors.length];ctx.save();ctx.translate(x,y+(reduced?0:Math.sin(time/4000+i)*5));ctx.rotate(i*.63);ctx.fillRect(-size/2,-size/2,size,size*.5);ctx.restore();
 }
 ctx.globalAlpha=.55;ctx.strokeStyle='#dcb4cf50';ctx.beginPath();ctx.moveTo(0,2);ctx.quadraticCurveTo(width/2,23,width,2);ctx.stroke();
 const count=Math.ceil(width/55);
 for(let i=0;i<count;i++){const x=(i+.5)*width/count,y=2+10*Math.sin(x/width*Math.PI);ctx.fillStyle=partyColors[i%partyColors.length];ctx.beginPath();ctx.moveTo(x-7,y);ctx.lineTo(x+7,y);ctx.lineTo(x+2,y+12);ctx.closePath();ctx.fill();}
 ctx.restore();
}
function star(ctx:CanvasRenderingContext2D,size:number){
 ctx.beginPath();for(let point=0;point<8;point++){const angle=point*Math.PI/4,radius=point%2?size*.28:size;const x=Math.cos(angle)*radius,y=Math.sin(angle)*radius;if(!point)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.closePath();ctx.fill();
}
export function partyBurst(ctx:CanvasRenderingContext2D,board:Rect,seed:number,age:number,intensity=1,ending=false){
 const duration=ending?2400:1600;if(age<0||age>duration)return;
 const random=seededRandom(mixSeed(seed,ending?901:613));
 const count=Math.min(140,56+intensity*20),t=age/1000;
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
  ctx.fillStyle=partyColors[i%partyColors.length];ctx.save();ctx.translate(x,y);ctx.rotate(spin*t+i);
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
