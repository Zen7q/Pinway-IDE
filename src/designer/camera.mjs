// Batch trackpad events into one camera update per display frame. The callback
// reads the current camera, so a queued frame never restores an obsolete pose.
export function createCameraRenderer(render, schedule = requestAnimationFrame, cancel = cancelAnimationFrame) {
  let frame = null;
  return {
    request() {
      if (frame !== null) return;
      frame = schedule(() => { frame = null; render(); });
    },
    flush() {
      if (frame !== null) cancel(frame);
      frame = null;
      render();
    },
  };
}
