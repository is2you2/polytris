import type {RemoteDescriptor} from './ember-module.ts';
/** Static metadata is published before any game or signaling room is created. */
export const polytrisDescriptor:RemoteDescriptor={version:1,id:'polytris',title:'POLYTRIS',inputSettings:true,chat:true,layout:'buttons',controls:[{id:'up',label:'Rotate clockwise'},{id:'down',label:'Rotate counterclockwise'},{id:'left',label:'Move left'},{id:'right',label:'Move right'},{id:'a',label:'Hard drop'},{id:'b',label:'Soft drop'},{id:'x',label:'Hold',binding:'c'},{id:'start',label:'Pause / confirm'}]};
