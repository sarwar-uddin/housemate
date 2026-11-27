#!/usr/bin/env bash
# Runs a Supabase CLI command against production with the [remotes.production] overrides
# from supabase/production.toml (untracked) merged into the base config. Use it for
# `config diff` and `config push`; migrations (`db push`) don't need it.
#   pnpm supabase:prod config diff
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
prod="$root/supabase/production.toml"
[[ -f "$prod" ]] || { echo "missing $prod (copy supabase/production.example.toml)" >&2; exit 1; }
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/supabase"
cat "$root/supabase/config.toml" "$prod" > "$tmp/supabase/config.toml"
for d in .temp migrations; do [[ -e "$root/supabase/$d" ]] && ln -s "$root/supabase/$d" "$tmp/supabase/$d"; done
cd "$root"
exec pnpm exec supabase --workdir "$tmp" "$@"
