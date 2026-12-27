#!/bin/bash
# Launch the linked checkout in a dedicated web profile. No edits to the desktop profile.
set -euo pipefail
umask 077
studio=$(cd "$(dirname "$0")/.." && pwd -P)
mode=live
case "${1:-}" in
  --demo) mode=demo; shift ;;
esac
if [ "$#" -gt 0 ]; then
  echo "Usage: bash scripts/preview-dsh.sh [--demo]" >&2
  exit 2
fi
desktop="/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"
cli=${DSH_CLI:-}
if [ -z "$cli" ]; then
  if [ -x "$desktop" ]; then cli=$desktop; else cli=$(command -v dsh || true); fi
fi
if [ ! -x "$cli" ]; then
  echo 'Set DSH_CLI to the absolute path of the DeepSeek Harness 0.4.0-rc.1 executable.' >&2
  exit 1
fi
base=${DSH_PREVIEW_DIR:-"$HOME/.dsh-studio-preview"}
mkdir -p "$base/0.4.0-rc.1/$mode"
root=$(cd "$base/0.4.0-rc.1/$mode" && pwd -P)
export HOME="$root/home" USERPROFILE="$root/home"
export DSH_HOME="$root/harness" DSH_AGENTS_HOME="$root/home/.agents"
export DSH_TELEMETRY_DISABLED=1
export DSH_QALENS_DATA_DIR="$root/phone"
mkdir -p "$HOME" "$DSH_HOME" "$root/workspace" "$DSH_QALENS_DATA_DIR"
version=$("$cli" --version)
if [ "$version" != "0.4.0-rc.1" ]; then
  echo "Expected 0.4.0-rc.1, found $version at $cli. Set DSH_CLI to the matching executable." >&2
  exit 1
fi
cd "$root/workspace"
# Create the shipped web profile before linking plugins. A new empty custom
# profile has none of the session, conversation, or workspace services.
"$cli" web --dump-config >/dev/null
"$cli" plugin --profile web add "link:$studio"
overlay="$root/preview.yml"
node -e 'console.log("- id: workspace-controller\n  config:\n    documentsDirectory: " + JSON.stringify(process.cwd()))' >"$overlay"
if [ "$mode" = demo ]; then
  if [ ! -d "$DSH_HOME/profiles/web/node_modules/@deepseek-ai/dsh-llm-mock" ]; then
    "$cli" plugin --profile web add @deepseek-ai/dsh-llm-mock@0.4.0-rc.1
  fi
  cat >>"$overlay" <<'YAML'
- insert:
    - id: qa-local-mock
      name: "@deepseek-ai/dsh-llm-mock"
      config:
        reply: "Local preview received your request. The mock model makes no code changes."
- id: agent-default-model
  config:
    provider: mock
    model: mock
YAML
  echo 'Demo mode. Select Mock model and send a first message to display the Design Studio tab.'
fi
echo "Studio on DSH $version. Preview files are in $root"
echo 'Press Control+C to stop. Keep the local sign-in URL private.'
if [ "${DSH_PREVIEW_NO_OPEN:-0}" = 1 ]; then set -- --no-open; fi
exec "$cli" web --patch "$overlay" --host 127.0.0.1 --port 0 "$@"
