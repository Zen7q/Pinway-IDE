import test from 'node:test';
import assert from 'node:assert/strict';
import {boardPlacementAngle,boardPreviewGeometry} from '../src/designer/board-presentation.mjs';
test('sideways XIAO C6 and S3 SuperMini previews rotate USB upward without clipping',()=>{
 for(const kind of ['board-seeed-xiao-esp32c6','board-esp32-s3-supermini']){
  assert.equal(boardPlacementAngle(kind),90);const p=boardPreviewGeometry(kind,80,60);assert.equal(p.width,60);assert.equal(p.height,80);assert.match(p.transform,/rotate\(90\)/);
 }
 assert.equal(boardPlacementAngle('board-esp32-devkit-v1'),180);assert.equal(boardPlacementAngle('board-seeed-xiao-esp32c3'),0);assert.equal(boardPlacementAngle('custom-photo'),0);
});
