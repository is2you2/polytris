export type MenuAction='confirm'|'back';
type MenuKey=Pick<KeyboardEvent,'key'|'code'|'ctrlKey'|'altKey'|'metaKey'|'isComposing'>;
export function editingMenuTarget(target:EventTarget|null){
 return typeof Element!=='undefined'&&target instanceof Element&&Boolean(target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]'));
}
/** Letter shortcuts are menu-only; never reinterpret text entry or IME composition. */
export function menuKey(event:MenuKey,editing=false):MenuAction|null{
 if(event.isComposing||event.ctrlKey||event.altKey||event.metaKey)return null;
 if(event.key==='Escape')return 'back';
 if(editing)return null;
 if(event.key==='Enter'||event.code==='KeyZ'||event.key.toLowerCase()==='z')return 'confirm';
 if(event.code==='KeyX'||event.key.toLowerCase()==='x')return 'back';
 return null;
}
/** Prefer the focused menu button. A primary selector supplies the unfocused default. */
export function confirmMenu(container:HTMLElement|null,primary?:string){
 if(!container)return;
 const focused=document.activeElement?.closest('button,a[href]');
 const button=focused&&container.contains(focused)?focused:container.querySelector<HTMLButtonElement>(primary??'button:not(:disabled)');
 if(button instanceof HTMLAnchorElement||button instanceof HTMLButtonElement&&!button.disabled)button.click();
}
