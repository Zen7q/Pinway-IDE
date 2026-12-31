// Discovery may fill in USB metadata on a later scan without a physical unplug.
export function sameSerialDevice(a, b) {
  if (!a?.address || !b || a.address !== b.address) return false;
  const left = String(a.key || '').split('|'), right = String(b.key || '').split('|');
  if (left.length !== 4 || right.length !== 4) return false;
  const normalize = value => value.toLowerCase().replace(/^0x/, '');
  return [1, 2].every(i => normalize(left[i]) === normalize(right[i]))
    && (!left[3] || !right[3] || left[3] === right[3]);
}

export function serialControls(task, selected, monitored) {
  const available = !task || task === 'build';
  return { send: !!monitored && available, toggle: !!monitored && available || !task && !!selected };
}
