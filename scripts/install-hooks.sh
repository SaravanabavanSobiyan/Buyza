#!/usr/bin/env bash
set -euo pipefail

git config core.hooksPath .githooks
chmod +x .githooks/pre-commit
echo "Git hooks installed: staged changes will be checked for secrets."
