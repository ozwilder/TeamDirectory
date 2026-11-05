#!/bin/bash
set -eu

fail() { printf '%s\n' "$*" >&2; exit 1; }

launcher="${BASH_SOURCE[0]}"
links=0
while [[ -L "$launcher" ]]; do
  links=$((links + 1))
  [[ "$links" -le 40 ]] || fail "The Teamspace shortcut contains a circular link."
  folder="$(cd -P -- "$(dirname -- "$launcher")" && pwd)"
  launcher="$(readlink "$launcher")"
  [[ "$launcher" = /* ]] || launcher="$folder/$launcher"
done
cd -P -- "$(dirname -- "$launcher")"
[[ -f server.js ]] || fail "Keep this launcher in the Teamspace project. Use Install Desktop Launcher.command to create a desktop shortcut."

export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin"
port="${PORT:-4317}"
[[ "$port" =~ ^[0-9]{1,5}$ ]] || fail "PORT must be a number from 1 to 65535."
port=$((10#$port))
[[ "$port" -ge 1 && "$port" -le 65535 ]] || fail "PORT must be a number from 1 to 65535."
export PORT="$port"
url="http://127.0.0.1:$port"

ready() {
  curl --fail --silent --max-time 1 "$url/" | grep -q '<meta name="directory-token"'
}

if ready; then
  printf 'Teamspace is already running. Opening %s\n' "$url"
  exec open "$url"
fi

command -v node >/dev/null 2>&1 || fail "Node.js 22 or newer is required. Install Node.js, then try again."
node -e 'if (Number(process.versions.node.split(".")[0]) < 22) process.exit(1)' \
  || fail "Teamspace requires Node.js 22 or newer."

(
  for ((attempt = 0; attempt < 50; attempt++)); do
    if ready; then
      open "$url" || printf 'Open %s in your browser.\n' "$url" >&2
      exit
    fi
    sleep 0.2
  done
  printf 'The admin page did not become ready. Check the server error in this terminal.\n' >&2
) &

printf 'Starting Teamspace. Keep this terminal open; press Ctrl+C to stop the server.\n'
exec node server.js
