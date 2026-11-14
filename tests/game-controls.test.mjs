import test from 'node:test';
import assert from 'node:assert/strict';
import { keyActions, actionControls, directionControls, gamepadActions } from '../src/lib/services/game-controls.ts';

test('keyboard and controller A/B/C agree on drop, step and hold', () => {
 assert.deepEqual(keyActions, { ArrowLeft:'left', ArrowRight:'right', ArrowUp:'rotate', ArrowDown:'rotateBack', KeyZ:'drop', KeyX:'down', KeyC:'hold' });
 for(const control of actionControls) assert.equal(keyActions[`Key${control.key}`], control.action);
 assert.deepEqual(actionControls.map(c=>[c.button,c.action]), [['A','drop'],['B','down'],['C','hold']]);
 assert.deepEqual(directionControls.map(c=>c.action).sort(), ['left','right','rotate','rotateBack'].sort());
});
test('standard gamepad buttons and d-pad follow the same gameplay actions', () => {
 const actions=Object.fromEntries(gamepadActions.map(binding=>[binding.button,binding.action]));
 assert.deepEqual(actions, {0:'drop',1:'down',2:'hold',12:'rotate',13:'rotateBack',14:'left',15:'right'});
});
