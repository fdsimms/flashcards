#!/bin/sh
# Brings this server up to date with the repository's main branch, when anything under server/
# changed: pulls, rebuilds what changed and restarts it (a few seconds without sync). Run by the
# franki-update timer (install-auto-update.sh); safe to run by hand too. Logs go to the journal:
# journalctl -u franki-update
set -eu
cd "$(dirname "$0")"
repo=$(git rev-parse --show-toplevel)

# One run at a time: a run by hand while the timer's is building would have two `compose up`s fight
# over the same containers. The second leaves; the lock goes when this script ends.
if command -v flock >/dev/null 2>&1; then
  exec 9>"$(git -C "$repo" rev-parse --absolute-git-dir)/franki-update.lock"
  flock -n 9 || { echo "Another update is running."; exit 0; }
fi

# .env holds every password and key, so only its owner may read it. Nothing but `docker compose` does, as
# whoever runs it: root here, and whoever set the server up by hand. At every run, since a .env made
# again (cp .env.example .env) is open again.
if [ -f .env ]; then
  chmod 600 .env || echo "Couldn't make .env readable by its owner only."
fi

# Read & Listen's server, if it has stopped answering /health (its compose healthcheck): Docker
# only marks it unhealthy, and nothing else would restart it.
reader=$(docker compose ps -q reader 2>/dev/null || true)
if [ -n "$reader" ] && [ "$(docker inspect -f '{{.State.Health.Status}}' "$reader" 2>/dev/null || true)" = unhealthy ]; then
  echo "Restarting Read & Listen: it stopped answering."
  docker compose restart reader || echo "Couldn't restart it."
fi

# Waits for every service to be up: running, answering its healthcheck if it has one, and not started
# again for half a minute, since one that dies as it starts is "running" each time Docker brings it
# back. Gives up after five minutes, saying which weren't (sooner in tests/updateServer.test.ts).
wait_until_up() {
  services=$(docker compose config --services)
  before= steady=0 looks=0
  while [ "$steady" -lt 6 ]; do
    if [ "$looks" -ge "${FRANKI_UPDATE_LOOKS:-60}" ]; then
      echo "Not up:${waiting:- a service that keeps restarting}. \`docker compose logs\` says why. Checking again at the next update."
      return 1
    fi
    looks=$((looks + 1))
    sleep 5
    # A line a container: its service, when it started, and how it is.
    states=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.service"}} {{.State.StartedAt}} {{.State.Status}}{{if .State.Health}} {{.State.Health.Status}}{{end}}' $(docker compose ps -aq 2>/dev/null) 2>/dev/null) || true
    waiting=
    for service in $services; do
      state=$(printf '%s\n' "$states" | sed -n "s/^$service [^ ]* //p")
      case "$state" in
        running | "running healthy") ;;
        *) waiting="$waiting $service (${state:-missing})" ;;
      esac
    done
    if [ -z "$waiting" ] && [ "$states" = "$before" ]; then steady=$((steady + 1)); else steady=0; fi
    before=$states
  done
}

# With a time limit, here and on the build below: the timer's unit has none, and a fetch or build
# that hangs would otherwise keep it running forever, with no later run and nothing in the journal.
timeout 300 git -C "$repo" fetch --quiet origin main
target=$(git -C "$repo" rev-parse origin/main)

# The commit last deployed, written only once everything below has worked and the services are up, so
# a failed build (which stops this script) is tried again at the next run rather than passed over
# because HEAD has already moved. Kept in the repository's .git folder: outside the tree and the
# images' build context. No record (the first run) means deploy.
record="$(git -C "$repo" rev-parse --absolute-git-dir)/franki-deployed"
# The commit last built and started, until its services are up.
started_record="$(git -C "$repo" rev-parse --absolute-git-dir)/franki-started"
deployed=$(cat "$record" 2>/dev/null || true)
if [ -n "$deployed" ] && ! git -C "$repo" cat-file -e "$deployed^{commit}" 2>/dev/null; then
  deployed=
fi
if [ -n "$deployed" ] && git -C "$repo" diff --quiet "$deployed" "$target" -- server/; then
  exit 0
fi

finish() {
  echo "$target" > "$record.tmp" && mv "$record.tmp" "$record"
  rm -f "$started_record"
  # The images the rebuild replaced, which otherwise fill the disk a few hundred MB at a time: this
  # project's only, not every unused image on the server. Only once the new ones are up, so the ones
  # that worked are still there to go back to by hand.
  project=$(docker compose config | sed -n 's/^name: //p')
  docker image prune -f --filter "label=com.docker.compose.project=$project" >/dev/null
  echo "Updated."
}

# Built and started by an earlier run, but not up then, and nothing newer to build: only start what
# isn't running (which also takes a setting since corrected in .env) and look again.
started=$(cat "$started_record" 2>/dev/null || true)
if [ -n "$started" ] && git -C "$repo" diff --quiet "$started" "$target" -- server/ 2>/dev/null; then
  said=$(timeout 600 docker compose up -d --remove-orphans 2>&1) || { echo "$said"; exit 1; }
  wait_until_up || exit 1
  finish
  exit 0
fi

echo "Updating to $(git -C "$repo" log -1 --format='%h %s' "$target")"
# Caddy reads its Caddyfile only when it starts, and `up` doesn't restart it for a changed file, so
# a new route (say, /reader) would otherwise wait for the next reboot. With no record of what's
# running, it's recreated to be sure.
if [ -n "$deployed" ]; then
  caddyfile_changed=$(git -C "$repo" diff --quiet "$deployed" "$target" -- server/Caddyfile || echo yes)
else
  caddyfile_changed=yes
fi
# Fast-forward only: if the copy here was edited by hand, stop rather than merge over it. A no-op
# when an earlier run already merged and then failed to build.
git -C "$repo" merge --ff-only --quiet "$target"
timeout 3600 docker compose up -d --build --remove-orphans
if [ -n "$caddyfile_changed" ]; then
  # Recreated, not reloaded: git writes the file anew, and the container's mount still shows the old one.
  docker compose up -d --force-recreate caddy
fi
echo "$target" > "$started_record"
wait_until_up || exit 1
finish
