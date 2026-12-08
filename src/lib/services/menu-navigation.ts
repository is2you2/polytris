import {focusGame} from './focus.ts';
import type {PadMenuAction} from './menu-gamepad.ts';
function targets(root:HTMLElement){return [...root.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),[tabindex="0"]')].filter(element=>element.getClientRects().length>0&&!element.closest('[hidden],[aria-hidden="true"]'));}
export function menuNavigate(root:HTMLElement,action:PadMenuAction,back:()=>void,primary?:string){
 if(action==='back'){back();return;}
 const focused=document.activeElement instanceof HTMLElement&&root.contains(document.activeElement)?document.activeElement:null;
 if((action==='left'||action==='right')&&(focused instanceof HTMLSelectElement||focused instanceof HTMLInputElement&&focused.type==='range')){
  const delta=action==='left'?-1:1;
  if(focused instanceof HTMLSelectElement){const options=[...focused.options].filter(option=>!option.disabled);const index=options.findIndex(option=>option.value===focused.value);focused.value=options[(index+delta+options.length)%options.length]?.value??focused.value;focused.dispatchEvent(new Event('change',{bubbles:true}));}
  else {if(delta>0)focused.stepUp();else focused.stepDown();focused.dispatchEvent(new Event('input',{bubbles:true}));}return;
 }
 const items=targets(root);
 if(action==='confirm'){
  const target=focused&&items.includes(focused)?focused:(primary?root.querySelector<HTMLElement>(primary):null)??items[0];
  if(target instanceof HTMLSelectElement)menuNavigate(root,'right',back,primary);else target?.click();return;
 }
 const current=items.indexOf(focused!),delta=action==='up'||action==='left'?-1:1,index=current<0?(delta>0?0:items.length-1):(current+delta+items.length)%items.length;
 if(items[index]){focusGame(items[index]);items[index].scrollIntoView({block:'nearest',inline:'nearest'});}
}
