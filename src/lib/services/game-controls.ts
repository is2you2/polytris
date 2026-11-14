import type { Action } from './game-rules.js';

export const keyActions: Readonly<Record<string, Action>> = {
 ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'rotate', ArrowDown: 'rotateBack',
 KeyZ: 'drop', KeyX: 'down', KeyC: 'hold'
};
export const directionControls: { action: Action; label: string; text: string; position: string }[] = [
 { action: 'rotate', label: '시계 방향 회전', text: '↻', position: 'up' },
 { action: 'left', label: '왼쪽', text: '◀', position: 'left' },
 { action: 'right', label: '오른쪽', text: '▶', position: 'right' },
 { action: 'rotateBack', label: '반시계 방향 회전', text: '↺', position: 'down' }
];
export const actionControls: { action: Action; button: string; key: string; label: string }[] = [
 { action: 'drop', button: 'A', key: 'Z', label: '빠르게 놓기' },
 { action: 'down', button: 'B', key: 'X', label: '한 칸 내리기' },
 { action: 'hold', button: 'C', key: 'C', label: '보관 / 교환' }
];
// Standard Gamepad API: bottom=A, right=B, left=X (our logical C).
export const gamepadActions: { id: string; button: number; action: Action }[] = [
 { id: 'left', button: 14, action: 'left' },
 { id: 'right', button: 15, action: 'right' },
 { id: 'up', button: 12, action: 'rotate' },
 { id: 'down', button: 13, action: 'rotateBack' },
 { id: 'a', button: 0, action: 'drop' },
 { id: 'b', button: 1, action: 'down' },
 { id: 'c', button: 2, action: 'hold' }
];
