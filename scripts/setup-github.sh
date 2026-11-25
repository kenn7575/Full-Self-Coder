#!/usr/bin/env bash
# One-time (and idempotent) GitHub bootstrap for the self-coding pipeline.
# Needs `gh` authenticated as the repo owner. Safe to re-run.
#
#   REPO       owner/name, default kenn7575/Full-Self-Coder
#   BOT_LOGIN  optional, the GitHub App's bot login as <slug>[bot];
#              sets the AUTOMATION_BOT_LOGIN repo variable when given
#   APP_ID     optional, the GitHub App's numeric id; sets the APP_ID repo
#              variable when given (a variable, not a secret)
set -euo pipefail

REPO="${REPO:-kenn7575/Full-Self-Coder}"

echo "==> Labels"
make_label() {
  gh label create "$1" --repo "$REPO" --force --color "$2" --description "$3"
}
make_label "trigger:daily-feature" "1d76db" "PR or issue started by the daily feature run"
make_label "trigger:fix" "d93f0b" "PR started by the fix-issue run"
make_label "trigger:refactor" "5319e7" "PR started by the weekly refactor run"
make_label "source:sentry" "362d59" "Issue raised from a Sentry error"
make_label "source:review" "0e8a16" "Issue raised by a PR review"
make_label "source:ci" "fbca04" "Issue raised from a CI failure"
make_label "source:deploy" "b60205" "Issue raised from a failed production deploy"
make_label "source:manual" "c5def5" "Issue raised by a human"
make_label "auto-fix" "0052cc" "Agent should fix this issue"
make_label "needs-human" "e11d21" "Blocked on a human decision; never auto-merged"
make_label "infra-request" "ff9f1c" "Agent needs a service or secret it cannot provision"

echo "==> Repository settings"
gh api -X PATCH "repos/$REPO" \
  -F allow_auto_merge=true \
  -F allow_squash_merge=true \
  -F allow_merge_commit=false \
  -F allow_rebase_merge=false \
  -F delete_branch_on_merge=true >/dev/null

# github-actions[bot] approves agent PRs; the App cannot approve its own PR.
gh api -X PUT "repos/$REPO/actions/permissions/workflow" \
  -f default_workflow_permissions=read \
  -F can_approve_pull_request_reviews=true >/dev/null

# One approval is required: github-actions[bot] gives it in the act job, so
# no App token (agent or publish) can merge on its own. Stale approvals are
# dismissed on push, and the last push must be approved by someone else.
# enforce_admins stays false so the owner can still merge their own PRs.
echo "==> Branch protection on main ('checks' status + 1 approving review)"
gh api -X PUT "repos/$REPO/branches/main/protection" --input - >/dev/null <<'JSON'
{
  "required_status_checks": { "strict": false, "contexts": ["checks"] },
  "enforce_admins": false,
  "required_pull_request_reviews": {
    "required_approving_review_count": 1,
    "dismiss_stale_reviews": true,
    "require_last_push_approval": true,
    "require_code_owner_reviews": false
  },
  "restrictions": null
}
JSON

echo "==> Repository variables (set only when unset; existing values are kept)"
set_default_var() {
  if gh variable get "$1" --repo "$REPO" >/dev/null 2>&1; then
    echo "$1 already set, leaving it alone"
  else
    gh variable set "$1" --repo "$REPO" --body "$2"
  fi
}
# Safe by default: agents stay off until you enable them (see the end).
set_default_var AGENTS_ENABLED false
set_default_var AGENT_DAILY_RUN_CAP 15
set_default_var CLAUDE_MODEL claude-opus-5-5
if [ -n "${BOT_LOGIN:-}" ]; then
  gh variable set AUTOMATION_BOT_LOGIN --repo "$REPO" --body "$BOT_LOGIN"
else
  echo "NOTE: BOT_LOGIN not given. Set the App's bot login (<slug>[bot]) yourself:"
  echo "      gh variable set AUTOMATION_BOT_LOGIN --repo $REPO --body '<slug>[bot]'"
fi
if [ -n "${APP_ID:-}" ]; then
  gh variable set APP_ID --repo "$REPO" --body "$APP_ID"
else
  echo "NOTE: APP_ID not given. Set the App's numeric id as a variable yourself:"
  echo "      gh variable set APP_ID --repo $REPO --body '<app id>'"
fi

cat <<EOF

==> Done. Secrets still to add (values are never set by this script):
  gh secret set APP_PRIVATE_KEY --repo $REPO < app-private-key.pem
  gh secret set CLAUDE_CODE_OAUTH_TOKEN --repo $REPO
  gh secret set SENTRY_MCP_TOKEN --repo $REPO
  gh secret set FIREBASE_DEPLOY_SERVICE_ACCOUNT --repo $REPO < deploy-sa.json
  gh secret set FIREBASE_PROJECT_ID --repo $REPO
Then follow docs/setup/pipeline.md for the rest.

APP_ID is a repository variable, not a secret (see above).

This script never enables agents; a fresh repo has AGENTS_ENABLED=false.
Once the secrets, APP_ID and AUTOMATION_BOT_LOGIN are in place, enable them with:
  gh variable set AGENTS_ENABLED --repo $REPO --body true
EOF
