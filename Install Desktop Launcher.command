#!/bin/bash
set -eu

folder="$(cd -P -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
launcher="$folder/Start Teamspace.command"
desktop="$HOME/Desktop"
shortcut="$desktop/Teamspace.command"

[[ -f "$folder/server.js" && -x "$launcher" ]] || {
  printf 'Run this installer from the Teamspace project folder, with Start Teamspace.command marked executable.\n' >&2
  exit 1
}
[[ -d "$desktop" ]] || {
  printf 'Your Desktop folder was not found: %s\n' "$desktop" >&2
  exit 1
}
if [[ -L "$shortcut" && "$(readlink "$shortcut")" = "$launcher" ]]; then
  printf 'The Teamspace desktop launcher is already installed.\n'
elif [[ -e "$shortcut" || -L "$shortcut" ]]; then
  printf 'A different file already exists at %s. Move it before installing this shortcut; it was not changed.\n' "$shortcut" >&2
  exit 1
else
  ln -s "$launcher" "$shortcut"
  printf 'Created %s. Double-click it to start Teamspace and open the admin page.\n' "$shortcut"
fi
