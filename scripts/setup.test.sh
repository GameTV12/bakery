#!/usr/bin/env bash
#
# Tests for scripts/setup.sh, in plain bash with no dependencies.
#
# The seam is the wizard as a whole: each test builds a sandbox repo in a
# temp directory (its path contains a space), puts stub `vercel` and `wslview`
# commands first on PATH, runs the wizard with scripted stdin from a different
# working directory, then looks at .env.local, the exit code, the output and
# the calls the stubs recorded.
#
# Run: bash scripts/setup.test.sh

set -u

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# The keys later tickets rely on, in wizard order.
EXPECTED_KEYS="PRODUCTION_URL
BETTER_AUTH_SECRET
CRON_SECRET
AI_GATEWAY_API_KEY
DATABASE_URL
NEXT_PUBLIC_TURNSTILE_SITE_KEY
TURNSTILE_SECRET_KEY
STRIPE_SECRET_KEY
STRIPE_WEBHOOK_SECRET
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
DEEPGRAM_API_KEY"

# ── harness ──────────────────────────────────────────────────────────────────

SB=""        # sandbox root of the current test
REPO=""      # the sandbox repo
STUBS=""
CALLS=""     # file where the stubs record their calls
OUT=""       # wizard output of the last run
RC=0         # wizard exit code of the last run
SANDBOXES=()

# new_sandbox creates a sandbox repo with the wizard and a stubs directory.
new_sandbox() {
  SB=$(mktemp -d "${TMPDIR:-/tmp}/wizard test.XXXXXX")
  SANDBOXES+=("$SB")
  REPO="$SB/my repo"
  STUBS="$SB/stubs"
  CALLS="$SB/calls.log"
  OUT="$SB/output.txt"
  mkdir -p "$REPO/scripts" "$STUBS" "$SB/elsewhere"
  : > "$CALLS"
  cp "$REPO_ROOT/scripts/setup.sh" "$REPO/scripts/setup.sh"
  [[ -f "$REPO_ROOT/.env.example" ]] && cp "$REPO_ROOT/.env.example" "$REPO/.env.example"
  cp "$REPO_ROOT/.gitignore" "$REPO/.gitignore"

  # vercel: logs its arguments, like the real CLI 59.19 where it matters.
  #  - whoami succeeds only while the "logged in" flag file exists.
  #  - login creates the flag.
  #  - project add only logs.
  #  - link writes .vercel/project.json with projectName taken from --project
  #    (default bakery8) and appends .vercel and .env* to .gitignore even when
  #    they are already there; it exits 1 while the "link-fails" flag exists.
  cat > "$STUBS/vercel" <<STUB
#!/usr/bin/env bash
echo "vercel \$*" >> "$CALLS"
case "\$1" in
  whoami) [[ -f "$SB/logged-in" ]] ;;
  login)  : > "$SB/logged-in" ;;
  link)
    if [[ -f "$SB/link-fails" ]]; then echo "Error: could not link the project" >&2; exit 1; fi
    name=bakery8; prev=""
    for a in "\$@"; do [[ "\$prev" == --project ]] && name="\$a"; prev="\$a"; done
    mkdir -p .vercel
    printf '{"projectId":"prj_1","orgId":"team_1","projectName":"%s"}\n' "\$name" > .vercel/project.json
    printf '.vercel\n.env*\n' >> .gitignore ;;
esac
STUB
  # wslview: logs the URL so no real browser ever opens.
  cat > "$STUBS/wslview" <<STUB
#!/usr/bin/env bash
echo "wslview \$*" >> "$CALLS"
STUB
  chmod +x "$STUBS/vercel" "$STUBS/wslview"
}

cleanup() {
  local d
  for d in "${SANDBOXES[@]:-}"; do [[ -n "$d" ]] && rm -rf "$d"; done
}
trap cleanup EXIT

signed_in() { : > "$SB/logged-in"; }
linked()    { mkdir -p "$REPO/.vercel"; printf '{"projectName":"bakery8"}\n' > "$REPO/.vercel/project.json"; }

# answers FILE TEXT: a finite stdin file of 200 identical lines.
answers() {
  local i
  for ((i = 0; i < 200; i++)); do printf '%s\n' "$2"; done > "$1"
}

# run_setup STDIN_FILE runs the wizard from a different working directory.
run_setup() {
  RC=0
  ( cd "$SB/elsewhere" && PATH="$STUBS:$PATH" bash "$REPO/scripts/setup.sh" < "$1" > "$OUT" 2>&1 ) || RC=$?
}

env_file() { printf '%s' "$REPO/.env.local"; }

# env_value KEY: the value stored in the sandbox's .env.local, quotes removed.
env_value() {
  grep -E "^$1=" "$(env_file)" 2>/dev/null | tail -n1 | sed -e "s/^[^=]*=//" -e "s/^'//" -e "s/'\$//"
}

env_keys() { grep -oE '^[A-Z][A-Z0-9_]*' "$(env_file)" | sort; }

# write_full_env writes a complete .env.local; every value is "value-<KEY>"
# except PRODUCTION_URL.
write_full_env() {
  local k
  : > "$(env_file)"
  for k in $EXPECTED_KEYS; do
    if [[ "$k" == PRODUCTION_URL ]]; then printf "%s='%s'\n" "$k" "https://bakery8.vercel.app"
    else printf "%s='value-%s'\n" "$k" "$k"; fi
  done >> "$(env_file)"
}

# without_keys KEY...: removes those keys from .env.local.
without_keys() {
  local pattern
  pattern=$(IFS='|'; printf '%s' "$*")
  grep -vE "^($pattern)=" "$(env_file)" > "$SB/rest"
  cp "$SB/rest" "$(env_file)"
}

# configured_sandbox: signed in, linked, and a complete .env.local.
configured_sandbox() { new_sandbox; signed_in; linked; write_full_env; }

fail() { echo "    $*"; return 1; }

assert_eq() { [[ "$1" == "$2" ]] || fail "expected '$2' but got '$1' ($3)"; }
assert_match() { [[ "$1" =~ $2 ]] || fail "'$1' does not match $2 ($3)"; }
assert_calls_contain() { grep -qF -- "$1" "$CALLS" || fail "stub calls do not contain '$1'; calls: $(tr '\n' '|' < "$CALLS")"; }
assert_calls_lack() { ! grep -qF -- "$1" "$CALLS" || fail "stub calls contain '$1' but should not"; }
assert_out_contains() { grep -qF -- "$1" "$OUT" || fail "output does not contain '$1'"; }
assert_out_lacks() { ! grep -qF -- "$1" "$OUT" || fail "output contains '$1' but should not"; }

# first_line / last_line TEXT: line number of the first / last output line
# containing TEXT, or 0 when there is none.
first_line() { grep -nF -- "$1" "$OUT" | head -n1 | cut -d: -f1 | grep . || echo 0; }
last_line()  { grep -nF -- "$1" "$OUT" | tail -n1 | cut -d: -f1 | grep . || echo 0; }

# ── tests ────────────────────────────────────────────────────────────────────

test_fresh_run_generates_a_hex_secret_that_differs_between_sandboxes() {
  local a_auth b_auth
  new_sandbox; answers "$SB/in" ""
  run_setup "$SB/in"
  assert_eq "$RC" 0 "exit code" || return 1
  a_auth=$(env_value BETTER_AUTH_SECRET)
  assert_match "$a_auth" '^[0-9a-f]{64}$' "BETTER_AUTH_SECRET" || return 1
  new_sandbox; answers "$SB/in" ""
  run_setup "$SB/in"
  b_auth=$(env_value BETTER_AUTH_SECRET)
  [[ "$a_auth" != "$b_auth" ]] || fail "two fresh sandboxes got the same secret"
}

test_cron_secret_is_generated_like_the_auth_secret_and_the_wizard_says_to_set_it_in_vercel() {
  local a_cron b_cron
  new_sandbox; answers "$SB/in" ""
  run_setup "$SB/in"
  assert_eq "$RC" 0 "exit code" || return 1
  a_cron=$(env_value CRON_SECRET)
  assert_match "$a_cron" '^[0-9a-f]{64}$' "CRON_SECRET" || return 1
  [[ "$a_cron" != "$(env_value BETTER_AUTH_SECRET)" ]] || { fail "CRON_SECRET equals BETTER_AUTH_SECRET"; return 1; }
  assert_out_contains "CRON_SECRET" || return 1
  assert_out_contains "Set the same CRON_SECRET in Vercel" || return 1
  new_sandbox; answers "$SB/in" ""
  run_setup "$SB/in"
  b_cron=$(env_value CRON_SECRET)
  [[ "$a_cron" != "$b_cron" ]] || fail "two fresh sandboxes got the same CRON_SECRET"
}

test_rerun_adds_only_cron_secret_when_the_rest_is_set() {
  configured_sandbox; without_keys CRON_SECRET
  answers "$SB/in" ""
  run_setup "$SB/in"
  assert_eq "$RC" 0 "exit code" || return 1
  assert_match "$(env_value CRON_SECRET)" '^[0-9a-f]{64}$' "CRON_SECRET" || return 1
  assert_eq "$(env_value BETTER_AUTH_SECRET)" "value-BETTER_AUTH_SECRET" "BETTER_AUTH_SECRET changed" || return 1
}

test_signed_out_and_unlinked_runs_vercel_login_and_link() {
  new_sandbox; answers "$SB/in" ""
  run_setup "$SB/in"
  assert_eq "$RC" 0 "exit code" || return 1
  assert_calls_contain "vercel whoami" || return 1
  assert_calls_contain "vercel login" || return 1
  assert_calls_contain "vercel link" || return 1
  [[ -f "$REPO/.vercel/project.json" ]] || fail "vercel link did not run in the repo root"
}

test_signed_in_and_linked_runs_neither_login_nor_link() {
  new_sandbox; signed_in; linked; answers "$SB/in" ""
  run_setup "$SB/in"
  assert_eq "$RC" 0 "exit code" || return 1
  assert_calls_lack "vercel login" || return 1
  assert_calls_lack "vercel link" || return 1
}

test_empty_production_url_answer_takes_the_default_from_the_project() {
  new_sandbox; answers "$SB/in" ""
  run_setup "$SB/in"
  assert_eq "$(env_value PRODUCTION_URL)" "https://bakery8.vercel.app" "PRODUCTION_URL"
}

test_full_run_writes_exactly_the_keys_of_env_example_none_empty() {
  local k
  new_sandbox; answers "$SB/in" "pasted-value"
  run_setup "$SB/in"
  assert_eq "$RC" 0 "exit code" || return 1
  assert_eq "$(env_keys)" "$(printf '%s\n' $EXPECTED_KEYS | sort)" ".env.local keys" || return 1
  for k in $EXPECTED_KEYS; do
    [[ -n "$(env_value "$k")" ]] || { fail "$k is empty"; return 1; }
  done
  assert_eq "$(env_value NEXT_PUBLIC_TURNSTILE_SITE_KEY)" "pasted-value" "visible value kept as typed" || return 1
  assert_out_contains "Stage 11/11" || return 1
}

test_env_example_has_the_same_keys_all_with_empty_values() {
  local f="$REPO_ROOT/.env.example"
  [[ -f "$f" ]] || { fail ".env.example is missing"; return 1; }
  assert_eq "$(grep -oE '^[A-Z][A-Z0-9_]*' "$f" | sort)" "$(printf '%s\n' $EXPECTED_KEYS | sort)" ".env.example keys" || return 1
  ! grep -E '^[A-Z][A-Z0-9_]*=.' "$f" >/dev/null || fail "a value in .env.example is not empty"
}

test_rerun_with_a_complete_env_asks_nothing_and_changes_nothing() {
  configured_sandbox
  cp "$(env_file)" "$SB/before"
  run_setup /dev/null
  assert_eq "$RC" 0 "exit code" || return 1
  cmp -s "$SB/before" "$(env_file)" || { fail ".env.local changed"; return 1; }
  assert_out_lacks "Paste" || return 1
  assert_out_lacks "wrote" || return 1
  assert_calls_lack "wslview" || return 1
  assert_calls_lack "vercel login" || return 1
  assert_calls_lack "vercel link" || return 1
}

test_rerun_with_two_keys_removed_fills_in_only_those_two() {
  local k
  configured_sandbox
  # One key from a stage that is otherwise configured, one from the last stage.
  without_keys TURNSTILE_SECRET_KEY DEEPGRAM_API_KEY
  answers "$SB/in" "new-value"
  run_setup "$SB/in"
  assert_eq "$RC" 0 "exit code" || return 1
  assert_eq "$(env_value TURNSTILE_SECRET_KEY)" "new-value" "first removed key" || return 1
  assert_eq "$(env_value DEEPGRAM_API_KEY)" "new-value" "second removed key" || return 1
  for k in $EXPECTED_KEYS; do
    [[ "$k" == TURNSTILE_SECRET_KEY || "$k" == DEEPGRAM_API_KEY ]] && continue
    if [[ "$k" == PRODUCTION_URL ]]; then assert_eq "$(env_value "$k")" "https://bakery8.vercel.app" "$k" || return 1
    else assert_eq "$(env_value "$k")" "value-$k" "$k changed" || return 1; fi
  done
}

test_empty_answer_leaves_the_key_out_and_the_summary_lists_it() {
  configured_sandbox; without_keys DEEPGRAM_API_KEY
  answers "$SB/in" ""
  run_setup "$SB/in"
  assert_eq "$RC" 0 "exit code" || return 1
  ! grep -qE '^DEEPGRAM_API_KEY=' "$(env_file)" || { fail "an empty answer was written"; return 1; }
  assert_out_contains "still to do" || return 1
  (( $(last_line DEEPGRAM_API_KEY) > $(first_line "still to do") )) || fail "DEEPGRAM_API_KEY is not listed after 'still to do'"
}

test_output_ends_with_the_vercel_environment_variables_instructions() {
  new_sandbox; answers "$SB/in" "x"
  run_setup "$SB/in"
  assert_eq "$RC" 0 "exit code" || return 1
  assert_out_contains "Setup complete" || return 1
  (( $(last_line "Environment Variables") > $(first_line "Setup complete") )) || fail "Environment Variables instructions do not come after 'Setup complete'"
  (( $(last_line "VERCEL_OIDC_TOKEN") > $(first_line "Setup complete") )) || fail "the closing instructions do not say to skip VERCEL_OIDC_TOKEN"
}

test_pasted_values_are_trimmed_and_normalised() {
  new_sandbox; signed_in; linked; answers "$SB/in" $'  shop.example.com/ \r'
  run_setup "$SB/in"
  assert_eq "$(env_value PRODUCTION_URL)" "https://shop.example.com" "URL gets https:// and loses the slash" || return 1
  assert_eq "$(env_value DEEPGRAM_API_KEY)" "shop.example.com/" "whitespace and CR trimmed"
}

test_instructions_show_the_exact_urls_to_register_built_from_production_url() {
  configured_sandbox
  without_keys GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET STRIPE_WEBHOOK_SECRET
  answers "$SB/in" ""
  run_setup "$SB/in"
  assert_eq "$RC" 0 "exit code" || return 1
  assert_out_contains "https://bakery8.vercel.app/api/auth/callback/google" || return 1
  assert_out_contains "https://bakery8.vercel.app/api/stripe/webhook" || return 1
  assert_out_lacks "oauth2" || return 1
}

test_stripe_webhook_stage_asks_for_the_three_events_the_handler_reads() {
  new_sandbox; answers "$SB/in" ""
  run_setup "$SB/in"
  assert_eq "$RC" 0 "exit code" || return 1
  assert_out_contains "Select these 3 events" || return 1
  assert_out_contains "checkout.session.completed" || return 1
  assert_out_contains "checkout.session.async_payment_succeeded" || return 1
  assert_out_contains "refund.failed" || return 1
  assert_out_lacks "refund.updated" || return 1
  assert_out_lacks "publishable" || return 1
}

test_skipping_production_url_says_to_update_the_registered_urls_later() {
  local svc
  new_sandbox; signed_in; mkdir -p "$REPO/.vercel"; echo '{}' > "$REPO/.vercel/project.json"
  answers "$SB/in" ""
  run_setup "$SB/in"
  assert_eq "$RC" 0 "exit code" || return 1
  ! grep -qE '^PRODUCTION_URL=' "$(env_file)" || { fail "PRODUCTION_URL was written"; return 1; }
  assert_out_contains "still to do" || return 1
  sed -n "$(first_line "still to do"),\$p" "$OUT" > "$SB/summary"
  for svc in Turnstile Stripe Google; do
    grep -F "PRODUCTION_URL" "$SB/summary" | grep -qF "$svc" || { fail "the PRODUCTION_URL summary line does not mention $svc"; return 1; }
  done
}

test_google_is_two_stages_both_skipped_when_its_keys_are_set() {
  new_sandbox; answers "$SB/in" "x"
  run_setup "$SB/in"
  assert_out_contains "Google: project and consent screen" || return 1
  assert_out_contains "Google: OAuth client" || return 1
  configured_sandbox
  run_setup /dev/null
  assert_out_lacks "Paste" || return 1
  assert_out_contains "Google: project and consent screen: already configured" || return 1
  assert_out_contains "Google: OAuth client: already configured" || return 1
}

test_explorer_exe_exiting_1_does_not_print_a_false_browser_warning() {
  # On Git Bash for Windows explorer.exe exits 1 even when it opened the page.
  configured_sandbox; without_keys DEEPGRAM_API_KEY
  rm -f "$STUBS/wslview"
  printf '#!/usr/bin/env bash\necho "explorer.exe $*" >> "%s"\nexit 1\n' "$CALLS" > "$STUBS/explorer.exe"
  chmod +x "$STUBS/explorer.exe"
  answers "$SB/in" ""
  run_setup "$SB/in"
  assert_calls_contain "explorer.exe https://console.deepgram.com" || return 1
  assert_out_lacks "couldn't open a browser"
}

test_unlinked_repo_creates_and_links_the_project_without_questions_from_vercel() {
  new_sandbox; signed_in; answers "$SB/in" ""
  run_setup "$SB/in"
  assert_eq "$RC" 0 "exit code" || return 1
  assert_calls_contain "vercel project add bakery8" || return 1
  assert_calls_contain "vercel link --yes --project bakery8" || return 1
  assert_eq "$(env_value PRODUCTION_URL)" "https://bakery8.vercel.app" "PRODUCTION_URL" || return 1
  ! grep -q "^PROJECT" "$(env_file)" || fail "the project name was stored in .env.local"
}

test_linking_leaves_gitignore_exactly_as_it_was() {
  new_sandbox; signed_in; answers "$SB/in" ""
  cp "$REPO/.gitignore" "$SB/gitignore.before"
  run_setup "$SB/in"
  assert_eq "$RC" 0 "exit code" || return 1
  [[ -f "$REPO/.vercel/project.json" ]] || { fail "the stub link did not run"; return 1; }
  cmp -s "$SB/gitignore.before" "$REPO/.gitignore" || fail ".gitignore was changed by vercel link"
}

test_failed_link_keeps_its_warning_on_screen_and_the_wizard_goes_on() {
  new_sandbox; signed_in; : > "$SB/link-fails"; answers "$SB/in" ""
  run_setup "$SB/in"
  assert_eq "$RC" 0 "exit code" || return 1
  assert_out_contains "vercel link failed" || return 1
  assert_out_contains "The error is above. Press Enter to continue without it, or Ctrl-C to stop" || return 1
  assert_match "$(env_value BETTER_AUTH_SECRET)" '^[0-9a-f]{64}$' "later stages still ran" || return 1
  assert_out_contains "still to do" || return 1
  sed -n "$(first_line "still to do"),\$p" "$OUT" | grep -qF "vercel link" || fail "the failed link is not in the summary"
}

test_service_stages_say_which_ticket_needs_them() {
  new_sandbox; answers "$SB/in" ""
  run_setup "$SB/in"
  assert_out_contains "Needed from ticket 02. Not now? Press Enter at each prompt to skip; a re-run asks again." || return 1
  assert_out_contains "Needed from ticket 20." || return 1
}

test_repo_hygiene_env_files_ignored_and_shell_scripts_use_lf() {
  cd "$REPO_ROOT" || return 1
  git check-ignore -q .env.local || { fail ".env.local is not git-ignored"; return 1; }
  git check-ignore -q .vercel/project.json || { fail ".vercel/ is not git-ignored"; return 1; }
  ! git check-ignore -q .env.example || { fail ".env.example is git-ignored"; return 1; }
  git check-attr eol scripts/setup.sh | grep -q 'eol: lf' || fail "scripts/setup.sh is not eol=lf"
}

# ── runner ───────────────────────────────────────────────────────────────────

failed=0; total=0
for t in $(declare -F | awk '{print $3}' | grep '^test_'); do
  total=$((total + 1))
  if "$t"; then echo "ok - $t"; else echo "not ok - $t"; failed=$((failed + 1)); fi
done
echo "$((total - failed))/$total passed"
(( failed == 0 )) || exit 1
