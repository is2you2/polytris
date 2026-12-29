/** Ember Remote Play API v1. No account state or WebSocket URL leaks into the game. */
export type ModuleEvent={type:string;config?:{keys:Record<string,string>;pads:Record<string,number>;axes:Record<string,number>;padIndex:number};peerId?:string;from?:string;playerNumber?:number;data?:any;rtcConfiguration?:RTCConfiguration;reason?:string;open?:boolean;text?:string;name?:string};
export type RemoteDisplayPolicy={mode:'fixed'|'adaptive';scaling?:'integer'|'fit';pixelated?:boolean};
export type RemoteDescriptor={version:1;id:string;title:string;controls:{id:string;label:string;binding?:string}[];layout?:'buttons'|'classic'|'dual-stick';chat?:boolean;inputSettings?:boolean;display?:RemoteDisplayPolicy};
import {connectEmberModule as connectSDK} from './remote-play-sdk.js';
export type EmberAPI={request(method:string,params?:unknown):Promise<any>;onEvent(fn:(event:ModuleEvent)=>void):()=>void;send(to:string,data:unknown):boolean;dispose():void;chat:{open():Promise<any>;publish(message:any):Promise<any>};input:{get():Promise<any>;open():Promise<any>};qr:{svg(content:string,options?:unknown):Promise<string>}};
export const connectEmberModule=connectSDK as (timeoutMs?:number)=>Promise<EmberAPI>;
