/** Device input and room membership are independent budgets. */
export const MAX_ROOM_PLAYERS=64;
export const RECOMMENDED_ROOM_PLAYERS=16;
export const ROOM_CAPACITIES=[4,8,16,32,64] as const;
export const TEAM_IDS=['A','B','C','D'] as const;
export type Team=typeof TEAM_IDS[number];
export const defaultTeam=(id:number):Team=>id%2===0?'A':'B';
export function playerTint(id:number){const colors=['#78b9ff','#ff85b8','#a0f5bc','#ffe66d','#b494ff','#ffab66','#68e0df','#ff5378'];return colors[id%colors.length];}
