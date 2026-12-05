/** Embedded games must not steal focus before a click/key gesture. */
export function focusGame(element:HTMLElement|null|undefined){
 if(!element||!element.isConnected)return false;
 if(window.parent!==window&&!document.hasFocus()&&!navigator.userActivation?.isActive)return false;
 try{element.focus({preventScroll:true});return document.activeElement===element;}catch{return false;}
}
