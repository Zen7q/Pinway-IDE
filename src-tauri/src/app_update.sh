#!/bin/sh
# All paths arrive as arguments, never interpolated into shell source.
pid=$1
target=$2
stage=$3
log=$4
image=$5
exec >>"$log" 2>&1
printf 'Applying Pinway update\n'
count=0
while kill -0 "$pid" 2>/dev/null; do
  count=$((count+1))
  if [ "$count" -ge 120 ]; then
    printf 'Application did not exit; original installation retained.\n'
    rm -rf "$stage"
    exit 1
  fi
  sleep 1
done
if ! mv "$target" "$stage/previous.app"; then
  printf 'Cannot move original application; installation retained.\n'
  rm -rf "$stage"
  exit 1
fi
if ! mv "$stage/new.app" "$target"; then
  if ! mv "$stage/previous.app" "$target"; then
    printf 'Restore failed; preserved previous application in %s\n' "$stage"
    exit 1
  fi
  /usr/bin/open -n "$target"
  printf 'Replacement failed; restored previous application.\n'
  rm -rf "$stage"
  exit 1
fi
if ! /usr/bin/open -n "$target"; then
  mv "$target" "$stage/failed.app"
  if ! mv "$stage/previous.app" "$target"; then
    printf 'Restore failed; preserved previous application in %s\n' "$stage"
    exit 1
  fi
  /usr/bin/open -n "$target"
  printf 'Launch failed; restored previous application.\n'
  rm -rf "$stage"
  exit 1
fi
printf 'Update installed and application launched.\n'
rm -rf "$stage"

if [ -n "$image" ]; then rm -f "$image"; fi
