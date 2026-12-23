#!/usr/bin/env bash
# Checks the proxy behavior of the real deployment containers (`make check-proxy`,
# task 4.2 of the public-https change). Needs Docker. Runs under Git Bash on
# Windows and on Linux in CI. It touches only its own compose project
# (recipebook-check): it never stops, removes or prunes anything that is not
# from it.
set -u

cd "$(dirname "$0")/.." || exit 1

PROJECT=recipebook-check
ENV_FILE=.check-proxy.env
BODY_FILE=.check-proxy-body.tmp
EMPTY_ENV_FILE=.check-proxy-empty.env
HTTPS=https://localhost:18443
HTTP=http://localhost:18080
CADDY_IP=172.29.0.12
CHECK_USER=checkuser
CHECK_PASSWORD=check-proxy-password-1

FAILED=0

report() { # $1: 0 when the check passed; $2: the name of the check
  if [ "$1" -eq 0 ]; then
    echo "PASS $2"
  else
    echo "FAIL $2"
    FAILED=$((FAILED + 1))
  fi
}

cleanup() {
  docker compose -p "$PROJECT" -f docker-compose.yml -f docker-compose.check.yml \
    --env-file "$ENV_FILE" down --volumes --remove-orphans >/dev/null 2>&1 || true
  rm -rf data-check "$ENV_FILE" "$BODY_FILE" "$EMPTY_ENV_FILE"
}
trap cleanup EXIT

# The check deployment: the own domain, high ports on 127.0.0.1 and the
# current user's UID/GID, so the data directory stays writable.
{
  echo "RECIPEBOOK_DOMAIN=localhost"
  echo "RECIPEBOOK_UID=$(id -u)"
  echo "RECIPEBOOK_GID=$(id -g)"
} > "$ENV_FILE"

compose() {
  docker compose -p "$PROJECT" -f docker-compose.yml -f docker-compose.check.yml \
    --env-file "$ENV_FILE" "$@"
}

wait_ready() {
  local deadline=$((SECONDS + 90))
  while true; do
    if curl -sk -o /dev/null "$HTTPS/health" 2>/dev/null; then
      return 0
    fi
    if [ "$SECONDS" -ge "$deadline" ]; then
      compose logs --tail 50
      return 1
    fi
    sleep 1
  done
}

# --- The checks ------------------------------------------------------------------------

check_caddyfile() {
  # A throwaway container outside the compose network, so the check does not
  # take the fixed address of Caddy while a deployment runs.
  # MSYS_NO_PATHCONV keeps Git Bash from turning the mount paths into ones of
  # its own; on Linux the variable has no effect.
  MSYS_NO_PATHCONV=1 docker run --rm -e RECIPEBOOK_DOMAIN=localhost \
    -v "$(pwd)/Caddyfile:/etc/caddy/Caddyfile:ro" \
    caddy:2-alpine caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1
}

check_http_redirect() {
  local status location
  status=$(curl -s -o /dev/null -w "%{http_code}" "$HTTP/some/path") || return 1
  location=$(curl -s -o /dev/null -D - "$HTTP/some/path" | tr -d '\r' | grep -i '^location:' | awk '{print $2}')
  case "$status" in
    3*) ;;
    *) return 1 ;;
  esac
  case "$location" in
    https://localhost*/some/path) return 0 ;;
    *) return 1 ;;
  esac
}

check_https_app() {
  local root_code api_code
  root_code=$(curl -sk -o /dev/null -w "%{http_code}" "$HTTPS/") || return 1
  api_code=$(curl -sk -o /dev/null -w "%{http_code}" "$HTTPS/api/recipes") || return 1
  [ "$root_code" = 200 ] && [ "$api_code" = 401 ]
}

check_security_headers() {
  local headers name count
  headers=$(curl -sk -D - -o /dev/null "$HTTPS/health") || return 1
  # The four security headers and HSTS arrive exactly once each.
  for name in content-security-policy x-content-type-options x-frame-options referrer-policy strict-transport-security; do
    count=$(printf '%s\n' "$headers" | grep -ci "^${name}:")
    [ "$count" = 1 ] || return 1
  done
  printf '%s\n' "$headers" | grep -qi "^strict-transport-security:.*max-age=31536000"
}

check_development_origin() {
  local headers
  headers=$(curl -sk -D - -o /dev/null -H "Origin: http://localhost:5173" "$HTTPS/api/recipes") || return 1
  ! printf '%s\n' "$headers" | grep -qi '^access-control-allow-origin:'
}

check_body_too_large() {
  head -c 2000000 /dev/zero | tr '\0' 'a' > "$BODY_FILE" || return 1
  local code
  code=$(curl -sk -o /dev/null -w "%{http_code}" -X POST "$HTTPS/api/auth/login" \
    -H "content-type: application/json" --data-binary "@$BODY_FILE") || return 1
  [ "$code" = 413 ]
}

check_secure_cookie() {
  local headers
  headers=$(curl -sk -D - -o /dev/null -X POST "$HTTPS/api/auth/login" \
    -H "content-type: application/json" \
    -d "{\"username\": \"$CHECK_USER\", \"password\": \"$CHECK_PASSWORD\"}") || return 1
  printf '%s\n' "$headers" | tr -d '\r' | grep -i "^set-cookie: recipebook_session=" | grep -qi 'secure'
}

check_forged_header() {
  local i code log clients
  # 20 failed logins from this address, each with another username and another
  # forged X-Forwarded-For value.
  for i in $(seq 1 20); do
    code=$(curl -sk -o /dev/null -w "%{http_code}" -X POST "$HTTPS/api/auth/login" \
      -H "content-type: application/json" -H "X-Forwarded-For: 203.0.113.$i" \
      -d "{\"username\": \"user$i\", \"password\": \"wrong-password-1\"}") || return 1
    [ "$code" = 401 ] || return 1
  done
  # One more login follows: the address limit holds, the forged values did not
  # split it into 21 addresses.
  code=$(curl -sk -o /dev/null -w "%{http_code}" -X POST "$HTTPS/api/auth/login" \
    -H "content-type: application/json" \
    -d "{\"username\": \"$CHECK_USER\", \"password\": \"$CHECK_PASSWORD\"}") || return 1
  [ "$code" = 429 ] || return 1
  # The application sees the real client address and not the address of Caddy:
  # all login lines in the Uvicorn access log carry the same address.
  log=$(compose logs recipebook 2>/dev/null | tr -d '\r')
  printf '%s\n' "$log" | grep -q '203\.0\.113\.' && return 1
  clients=$(printf '%s\n' "$log" | grep 'POST /api/auth/login' \
    | grep -oE '([0-9]{1,3}\.){3}[0-9]{1,3}' | sort -u)
  [ "$(printf '%s\n' "$clients" | wc -l)" = 1 ] || return 1
  [ "$clients" != "$CADDY_IP" ]
}

check_name_missing() {
  : > "$EMPTY_ENV_FILE"
  local output code
  output=$(docker compose -p "$PROJECT" -f docker-compose.yml -f docker-compose.check.yml \
    --env-file "$EMPTY_ENV_FILE" up -d 2>&1)
  code=$?
  [ "$code" -ne 0 ] || return 1
  printf '%s' "$output" | grep -q "RECIPEBOOK_DOMAIN"
}

certificate_serial() {
  echo | openssl s_client -connect 127.0.0.1:18443 -servername localhost 2>/dev/null \
    | openssl x509 -noout -serial 2>/dev/null
}

check_certificate_survives() {
  local before after
  before=$(certificate_serial)
  [ -n "$before" ] || return 1
  # The named volume with the certificates stays; only the containers go.
  compose down >/dev/null 2>&1 || return 1
  compose up -d >/dev/null 2>&1 || return 1
  wait_ready >/dev/null 2>&1 || return 1
  after=$(certificate_serial)
  [ "$after" = "$before" ]
}

check_port_bindings() {
  # The real docker-compose.yml, not the ports of the check override.
  local json flat app_port target port_object
  json=$(docker compose -f docker-compose.yml --env-file "$ENV_FILE" config --format json 2>/dev/null) || return 1
  flat=$(printf '%s' "$json" | tr -d '[:space:]')
  # The application port is published on the loopback address only ...
  app_port=$(printf '%s' "$flat" | grep -oE '\{[^{}]*"target":8000[^{}]*\}' | head -1)
  case "$app_port" in
    *'"host_ip":"127.0.0.1"'*) ;;
    *) return 1 ;;
  esac
  # ... and the proxy ports are published on IPv4 only (ADR-16 D3): a bare
  # "80:80" publishes on the IPv6 address as well.
  for target in 80 443; do
    port_object=$(printf '%s' "$flat" | grep -oE "\{[^{}]*\"target\":$target[,}][^{}]*\}" | head -1)
    [ -n "$port_object" ] || return 1
    case "$port_object" in
      *'"host_ip":"0.0.0.0"'*) ;;
      *) return 1 ;;
    esac
  done
}

# --- The run ---------------------------------------------------------------------------

echo "Checking the Caddyfile ..."
if check_caddyfile; then report 0 "Caddyfile is valid"; else report 1 "Caddyfile is valid"; fi

echo "Building and starting the check deployment (first run takes a while) ..."
# A fresh data directory, so a failed earlier run cannot leave accounts or a
# used-up login limit behind.
rm -rf data-check
mkdir -p data-check
if compose build >/dev/null 2>&1 && compose up -d >/dev/null 2>&1 && wait_ready >/dev/null 2>&1; then
  report 0 "the check deployment starts"
else
  report 1 "the check deployment starts"
  exit 1
fi

for check in \
  "check_http_redirect|HTTP is redirected" \
  "check_https_app|Application over HTTPS" \
  "check_security_headers|Security headers arrive once each" \
  "check_development_origin|Development origin in the deployment" \
  "check_body_too_large|Body too large is rejected" \
  "check_port_bindings|Published port bindings of the deployment"
do
  name="${check#*|}"
  if "${check%%|*}"; then report 0 "$name"; else report 1 "$name"; fi
done

# The account for the cookie and the forged-header checks; the command asks the
# password twice without showing it, and reads it from the pipe without a tty.
printf '%s\n%s\n' "$CHECK_PASSWORD" "$CHECK_PASSWORD" \
  | compose exec -T recipebook python -m app.cli add-user "$CHECK_USER" >/dev/null 2>&1

for check in \
  "check_secure_cookie|Login over HTTPS sets a Secure cookie" \
  "check_forged_header|Forged address header through the proxy" \
  "check_name_missing|Name is missing stops the deployment" \
  "check_certificate_survives|Certificate survives a new container"
do
  name="${check#*|}"
  if "${check%%|*}"; then report 0 "$name"; else report 1 "$name"; fi
done

if [ "$FAILED" -gt 0 ]; then
  echo "$FAILED of the checks failed"
  exit 1
fi
echo "All checks passed"