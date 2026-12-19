#!/usr/bin/env bash
set -euo pipefail

# OpenCode inside a nono sandbox (Linux/Landlock), hardened launcher.
#
# Isolation layout:
#   - repo root               rw   (--allow-cwd)
#   - $SESSION_TMP            rw   (fresh per session, deleted on exit; never /tmp)
#   - $AGENT_CACHE            rw   (dedicated cache for agent + npm; NOT ~/.cache)
#   - $PLAYWRIGHT_BROWSERS_PATH    ro by default (install browsers outside the sandbox)
#   - $VOLTA_HOME             ro
#   Self-test: ./this-script --probe   (runs read-only checks instead of the agent)
# The profile (opencode-local) is STANDALONE: do not switch it back to extend
# nolabs-ai/opencode (that pack overrides TMPDIR and grants ~/.claude, ~/.codex, ~/.npm rw).
#
# One-time setup, OUTSIDE the sandbox:
#   cp opencode-sandbox.jsonc ~/.config/nono/profiles/opencode-local.jsonc
#   nono profile validate ~/.config/nono/profiles/opencode-local.jsonc

REPO_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
cd "$REPO_DIR"

# Refuse to sandbox $HOME, / or any ancestor of $HOME. nono (0.84.0) aborts on
# Linux when an allowed parent overlaps its credential deny rules (~/.ssh, ~/.aws, ...),
# so a launcher that lives in or is started from $HOME can never work, and a broad
# grant would defeat the point anyway.
HOME_PHYS="$(cd -- "$HOME" && pwd -P)"
if [[ "$REPO_DIR" == "/" || "$REPO_DIR" == "$HOME_PHYS" || "$HOME_PHYS" == "$REPO_DIR"/* ]]; then
    printf 'Refusing to share %s: it is $HOME or one of its parents.\nPut this launcher in the project repo root.\n' \
        "$REPO_DIR" >&2
    exit 1
fi

# PATH first, so Volta-managed tools are found by the check below.
export VOLTA_HOME="${VOLTA_HOME:-"$HOME/.volta"}"
export PATH="$VOLTA_HOME/bin:$PATH"

if [[ ! -d "$VOLTA_HOME" ]]; then
    printf 'Volta directory not found: %s\n' "$VOLTA_HOME" >&2
    exit 1
fi

for tool in nono opencode mktemp sha256sum find sort diff; do
    if ! command -v "$tool" >/dev/null 2>&1; then
        printf 'Required executable not found: %s\n' "$tool" >&2
        exit 1
    fi
done

PROFILE="${NONO_AGENT_PROFILE:-opencode-local}"

# --- Dedicated cache (replaces access to the shared ~/.cache) -----------------
# Tools honouring XDG_CACHE_HOME and npm land here instead of ~/.cache / ~/.npm.
AGENT_CACHE="${AGENT_CACHE:-"$HOME/.cache/nono-agents/toybox-tanks"}"
mkdir -p -- "$AGENT_CACHE/xdg" "$AGENT_CACHE/npm"
export XDG_CACHE_HOME="$AGENT_CACHE/xdg"
export npm_config_cache="$AGENT_CACHE/npm"

# --- Playwright: own directory, read-only unless you opt in --------------------
# Install browsers OUTSIDE the sandbox:
#   PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright" npx playwright install chromium
# For an in-sandbox install (needs network, makes the browsers tamperable):
#   PLAYWRIGHT_ACCESS=write ./<this script>
export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-"$HOME/.cache/toybox-tanks-playwright"}"
mkdir -p -- "$PLAYWRIGHT_BROWSERS_PATH"
case "${PLAYWRIGHT_ACCESS:-read}" in
    read)  PLAYWRIGHT_FLAG="--read" ;;
    write) PLAYWRIGHT_FLAG="--allow" ;;
    *) printf 'PLAYWRIGHT_ACCESS must be "read" or "write"\n' >&2; exit 1 ;;
esac
if [[ -z "$(ls -A -- "$PLAYWRIGHT_BROWSERS_PATH")" ]]; then
    printf 'Note: %s is empty; install Playwright browsers outside the sandbox (see script header).\n' \
        "$PLAYWRIGHT_BROWSERS_PATH" >&2
fi

# OpenCode state dirs granted by the profile. The official pack created them via
# a session hook; here nono needs them to exist before startup.
mkdir -p -- \
    "${XDG_CONFIG_HOME:-"$HOME/.config"}/opencode" \
    "${XDG_DATA_HOME:-"$HOME/.local/share"}/opencode" \
    "${XDG_DATA_HOME:-"$HOME/.local/share"}/opentui" \
    "${XDG_STATE_HOME:-"$HOME/.local/state"}/opencode"

# --- Detect changes to files that later run OUTSIDE the sandbox ----------------
# The repo is rw inside the sandbox. Git hooks/config and agent config dirs are
# executed or trusted later with your normal rights. Hashes are held in shell
# memory, so the agent cannot tamper with the baseline.
WATCH_PATHS=(.git/hooks .git/config .gitmodules .agents .codebuff .opencode opencode.json mcp.json .mcp.json)

snapshot() {
    local p existing=()
    for p in "${WATCH_PATHS[@]}"; do
        if [[ -e "$p" ]]; then existing+=("$p"); fi
    done
    if (( ${#existing[@]} == 0 )); then return 0; fi
    find "${existing[@]}" -type f ! -name '*.sample' -exec sha256sum -- {} + 2>/dev/null \
        | sort -k2 || true
}

report_repo_changes() {
    local after
    after="$(snapshot)"
    if [[ "$after" != "$BEFORE" ]]; then
        printf '\n!! Sensitive repo files changed during the session:\n' >&2
        diff <(printf '%s\n' "$BEFORE") <(printf '%s\n' "$after") >&2 || true
        printf '!! Review them before committing or running the agent unsandboxed.\n' >&2
    fi
}

BEFORE="$(snapshot)"

# Per-session temp dir: the agent never gets the shared /tmp.
# Created before sandbox startup so nono can grant the existing path.
SESSION_TMP="$(mktemp -d "${TMPDIR:-/tmp}/opencode-session.XXXXXXXX")"

cleanup() {
    local status=$?
    trap - EXIT
    report_repo_changes || true
    rm -rf -- "$SESSION_TMP" || \
        printf 'Warning: could not remove temporary directory: %s\n' \
            "$SESSION_TMP" >&2
    exit "$status"
}
trap cleanup EXIT

export TMPDIR="$SESSION_TMP"
export TMP="$SESSION_TMP"
export TEMP="$SESSION_TMP"
export BUN_TMPDIR="$SESSION_TMP"

printf 'Repository: %s\nProfile: %s\nTemporary directory: %s\nAgent cache: %s\n' \
    "$REPO_DIR" "$PROFILE" "$SESSION_TMP" "$AGENT_CACHE"

# --probe: run an isolation self-test inside the same sandbox instead of the agent.
if [[ "${1:-}" == "--probe" ]]; then
    shift
    read -r -d '' PROBE_SCRIPT <<'PROBE' || true
echo "--- ls ~/.cache            (expect: denied)";  ls ~/.cache 2>&1 | head -3
echo "--- ls /tmp                (expect: denied)";  ls /tmp 2>&1 | head -3
echo "--- write /tmp             (shared tmp; denied is better)"
if ( : > /tmp/.nono-probe ) 2>/dev/null; then echo "WRITABLE (remove /tmp/.nono-probe afterwards)"; else echo "denied"; fi
echo "--- ls ~/.claude ~/.codex ~/.npm  (expect: denied)"; ls ~/.claude ~/.codex ~/.npm 2>&1 | head -3
echo "--- TMPDIR=$TMPDIR"
echo "--- XDG_CACHE_HOME=$XDG_CACHE_HOME"
echo "--- agent cache writable?";  if touch "$XDG_CACHE_HOME/.probe" 2>/dev/null; then echo ok; else echo FAILED; fi
echo "--- playwright dir readable?"; ls "$PLAYWRIGHT_BROWSERS_PATH" 2>&1 | head -3
echo "--- repo writable?";          if touch .probe-write 2>/dev/null; then rm -f .probe-write; echo ok; else echo FAILED; fi
echo "--- env variable NAMES passed in:"; env | cut -d= -f1 | sort | tr '\n' ' '; echo
PROBE
    AGENT_CMD=(sh -c "$PROBE_SCRIPT")
else
    AGENT_CMD=(opencode --standalone "$@")
fi

# Do not use exec: the launcher must remain alive to perform cleanup.
nono run \
    --profile "$PROFILE" \
    --allow-cwd \
    --read "$VOLTA_HOME" \
    "$PLAYWRIGHT_FLAG" "$PLAYWRIGHT_BROWSERS_PATH" \
    --allow "$AGENT_CACHE" \
    --allow "$SESSION_TMP" \
    -- "${AGENT_CMD[@]}"