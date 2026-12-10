import test from 'node:test';
import assert from 'node:assert/strict';
import {createCameraRenderer} from '../src/designer/camera.mjs';

test('a trackpad burst paints the latest camera once per frame', () => {
  const frames = new Map(); let next = 0, scale = 1; const paints = [];
  const renderer = createCameraRenderer(() => paints.push(scale), fn => { frames.set(++next, fn); return next; }, id => frames.delete(id));
  for (let i = 0; i < 100; i++) { scale += .01; renderer.request(); }
  assert.equal(frames.size, 1);
  frames.values().next().value(); frames.clear();
  assert.deepEqual(paints, [scale]);
  renderer.request();
  assert.equal(frames.size, 1);
});

test('a content redraw consumes a pending camera frame without a second paint', () => {
  const frames = new Map(); let paints = 0;
  const renderer = createCameraRenderer(() => paints++, fn => { frames.set(1, fn); return 1; }, id => frames.delete(id));
  renderer.request(); renderer.flush();
  assert.equal(frames.size, 0);
  assert.equal(paints, 1);
  renderer.request();
  assert.equal(frames.size, 1);
});
