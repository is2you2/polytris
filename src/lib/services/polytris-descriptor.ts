import type {RemoteDescriptor} from './ember-module.ts';
/** Static metadata is published before any game or signaling room is created. */
export const polytrisDescriptor:RemoteDescriptor={version:1,id:'polytris',title:'POLYTRIS',inputSettings:true,chat:true,layout:'buttons',controls:[{id:'up',label:'↑'},{id:'down',label:'↓'},{id:'left',label:'←'},{id:'right',label:'→'},{id:'a',label:'A'},{id:'b',label:'B'},{id:'x',label:'C',binding:'c'},{id:'start',label:'START'}]};
