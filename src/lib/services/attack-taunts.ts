/** Presentation-only rotation: never draws from gameplay's seeded random stream. */
export const ATTACK_TAUNTS=[
 {text:'이거나 먹어라!',lines:['이거나','먹어라!'],short:'먹어!'},
 {text:'선물 받아라!',lines:['선물','받아라!'],short:'받아!'},
 {text:'이건 네 거야!',lines:['이건','네 거야!'],short:'네거!'},
 {text:'잘 받아봐!',lines:['잘','받아봐!'],short:'간다!'},
 {text:'감당해 봐!',lines:['감당해','봐!'],short:'선물!'},
 {text:'깜짝 선물!',lines:['깜짝','선물!'],short:'짠!'},
 {text:'생일 축하해!',lines:['생일','축하해!'],short:'생축!'}
] as const;
export function attackTaunt(id:number){return ATTACK_TAUNTS[(Math.max(1,Math.trunc(id))-1)%ATTACK_TAUNTS.length];}
