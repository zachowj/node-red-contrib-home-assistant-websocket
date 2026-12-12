#!/usr/bin/env bash
set -euo pipefail

RETRIES=${1:-3}
COUNT=0
EXIT_CODE=0

echo "Running vitest with up to ${RETRIES} attempts"
while [ $COUNT -lt $RETRIES ]; do
  COUNT=$((COUNT+1))
  echo "Attempt $COUNT of $RETRIES"
  # Console output plus JSON and JUnit reports (uploaded as CI artifacts) and coverage
  if pnpm exec vitest --run --coverage \
    --reporter=default \
    --reporter=json --outputFile.json=vitest-results.json \
    --reporter=junit --outputFile.junit=junit.xml; then
    echo "Tests passed on attempt $COUNT"
    EXIT_CODE=0
    break
  else
    EXIT_CODE=$?
    echo "Tests failed on attempt $COUNT (exit code $EXIT_CODE)"
    if [ $COUNT -ge $RETRIES ]; then
      echo "Tests failed after $RETRIES attempts"
      break
    fi
    echo "Retrying..."
  fi
done

exit $EXIT_CODE
