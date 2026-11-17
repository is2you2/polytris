declare module 'qrcode-svg' {
 export default class QRCode {
  constructor(options:{content:string;width?:number;height?:number;padding?:number;color?:string;background?:string;ecl?:'L'|'M'|'Q'|'H';xmlDeclaration?:boolean;container?:string});
  svg():string;
 }
}
