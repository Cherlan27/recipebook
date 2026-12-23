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
SLOW_FILE=.check-proxy-slow.tmp
SLOW_RESULT=.check-proxy-slow-result.tmp
COOKIE_FILE=.check-proxy-cookie.tmp
PHOTO_FILE=.check-proxy-photo.tmp
PHOTO_RECIPE_NR=101
SLOW_PID=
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
  [ -z "$SLOW_PID" ] || kill "$SLOW_PID" 2>/dev/null || true
  docker compose -p "$PROJECT" -f docker-compose.yml -f docker-compose.check.yml \
    --env-file "$ENV_FILE" down --volumes --remove-orphans >/dev/null 2>&1 || true
  rm -rf data-check "$ENV_FILE" "$BODY_FILE" "$EMPTY_ENV_FILE" \
    "$SLOW_FILE" "$SLOW_RESULT" "$COOKIE_FILE" "$PHOTO_FILE"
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

# An upload without a session that sends one byte every 2 seconds and never
# finishes. openssl s_client passes each byte on at once (curl would buffer its
# input). The proxy has to close the connection after about 30 seconds, and
# /health has to answer meanwhile.
check_slow_upload() {
  local start=$SECONDS elapsed health upload
  rm -f "$SLOW_FILE"
  {
    printf 'POST /api/recipes HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: 1000\r\n\r\n'
    # 50 seconds of bytes: longer than the upper bound, so only the proxy can
    # end the connection in time.
    for _ in $(seq 1 25); do
      sleep 2
      printf 'a' || break
    done
  } 2>/dev/null | {
    timeout 50 openssl s_client -quiet -connect 127.0.0.1:18443 -servername localhost >/dev/null 2>&1
    echo "$SECONDS" > "$SLOW_FILE"
  } &
  upload=$!
  sleep 10
  [ ! -s "$SLOW_FILE" ] || return 1
  health=$(curl -sk -m 5 -o /dev/null -w "%{http_code}" "$HTTPS/health") || return 1
  wait "$upload"
  elapsed=$(($(cat "$SLOW_FILE") - start))
  echo "slow upload: the connection ended after ${elapsed}s, /health answered $health meanwhile"
  [ "$health" = 200 ] && [ "$elapsed" -ge 25 ] && [ "$elapsed" -le 40 ]
}

# --- The photo checks of issue #4 --------------------------------------------------------

login_cookie() {
  # Logs in as the check user and keeps the session cookie in a file.
  rm -f "$COOKIE_FILE"
  local code
  code=$(curl -sk -o /dev/null -w "%{http_code}" -c "$COOKIE_FILE" -X POST "$HTTPS/api/auth/login" \
    -H "content-type: application/json" \
    -d "{\"username\": \"$CHECK_USER\", \"password\": \"$CHECK_PASSWORD\"}") || return 1
  [ "$code" = 200 ]
}

make_photo() { # $1: WIDTHxHEIGHT, $2: the file on the host
  # The image is made with Pillow in the app container, so the host needs no
  # tooling and the bytes are the real thing a phone would send.
  local width="${1%x*}" height="${1#*x}"
  compose exec -T recipebook python -c "
from PIL import Image
image = Image.new('RGB', ($width, $height), (200, 30, 30))
image.paste((30, 30, 200), (0, 0, $width // 2, $height // 2))
image.save('/tmp/check-photo.jpg', format='JPEG')
" >/dev/null || return 1
  compose cp recipebook:/tmp/check-photo.jpg "$2" >/dev/null || return 1
}

photo_recipe_id() { # answers the id of the check recipe, created once
  # Creates the recipe (a 409 means an earlier check created it) and looks the
  # id up by its number; 101 is PHOTO_RECIPE_NR.
  local code body id
  code=$(curl -sk -o /dev/null -w "%{http_code}" -b "$COOKIE_FILE" -X POST "$HTTPS/api/recipes" \
    -H "content-type: application/json" -d "{\"nr\": $PHOTO_RECIPE_NR, \"name\": \"Check soup\"}") || return 1
  case "$code" in
    201 | 409) ;;
    *) return 1 ;;
  esac
  body=$(curl -sk -b "$COOKIE_FILE" "$HTTPS/api/recipes?q=Check%20soup") || return 1
  id=$(printf '%s' "$body" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);const hit=r.items.find(x=>x.nr===101);process.stdout.write(hit?String(hit.id):"")})') || return 1
  [ -n "$id" ] && printf '%s' "$id"
}

check_photo_through_proxy() {
  # Scenario "Photo through the proxy" (recipe-photo design D9): a photo of a
  # normal size passes the proxy, is stored by the app and is served back.
  login_cookie || return 1
  local id
  id=$(photo_recipe_id) || return 1
  make_photo 400x300 "$PHOTO_FILE" || return 1
  local code served
  code=$(curl -sk -o /dev/null -w "%{http_code}" -b "$COOKIE_FILE" -X PUT "$HTTPS/api/recipes/$id/photo" \
    -H "content-type: image/jpeg" --data-binary "@$PHOTO_FILE") || return 1
  [ "$code" = 200 ] || return 1
  served=$(curl -sk -o /dev/null -w "%{http_code} %{content_type}" -b "$COOKIE_FILE" "$HTTPS/api/recipes/$id/photo") || return 1
  [ "$served" = "200 image/jpeg" ]
}

check_photo_body_too_large() {
  # Scenario "Photo body too large" (recipe-photo design D9): the proxy
  # rejects a photo body above its 16 MB limit before the app reads it; a
  # stranger needs no session to be turned away.
  head -c 17000000 /dev/zero | tr '\0' 'a' > "$PHOTO_FILE" || return 1
  local code
  code=$(curl -sk -o /dev/null -w "%{http_code}" -X PUT "$HTTPS/api/recipes/1/photo" \
    -H "content-type: image/jpeg" --data-binary "@$PHOTO_FILE") || return 1
  [ "$code" = 413 ]
}

check_largest_photos_in_container() {
  # Scenario "Largest photos in the container" (recipe-photo design D3): the
  # largest allowed photo, a JPEG of exactly 64 million pixels, passes the
  # proxy and the app stores it without the container restarting or being
  # OOM-killed; the 512 MB limit holds.
  login_cookie || return 1
  local id container restarts_before state_after
  id=$(photo_recipe_id) || return 1
  container=$(compose ps -q recipebook) || return 1
  restarts_before=$(docker inspect -f '{{.RestartCount}}' "$container") || return 1
  make_photo 8000x8000 "$PHOTO_FILE" || return 1
  local code
  code=$(curl -sk -o /dev/null -w "%{http_code}" -b "$COOKIE_FILE" -X PUT "$HTTPS/api/recipes/$id/photo" \
    -H "content-type: image/jpeg" --data-binary "@$PHOTO_FILE") || return 1
  [ "$code" = 200 ] || return 1
  local served
  served=$(curl -sk -o /dev/null -w "%{http_code}" -b "$COOKIE_FILE" "$HTTPS/api/recipes/$id/photo") || return 1
  [ "$served" = 200 ] || return 1
  state_after=$(docker inspect -f '{{.RestartCount}} {{.State.OOMKilled}}' "$container") || return 1
  [ "$state_after" = "$restarts_before false" ]
}

check_memory_limit() {
  local json container actual
  # The real docker-compose.yml ...
  json=$(docker compose -f docker-compose.yml --env-file "$ENV_FILE" config --format json 2>/dev/null) || return 1
  printf '%s' "$json" | node -e '
    const app = JSON.parse(require("fs").readFileSync(0, "utf8")).services.recipebook;
    process.exit(Number(app.mem_limit) === 512 * 1024 * 1024 && app.restart === "unless-stopped" ? 0 : 1);
  ' || return 1
  # ... and the running container.
  container=$(compose ps -q recipebook) || return 1
  actual=$(docker inspect -f '{{.HostConfig.Memory}} {{.HostConfig.RestartPolicy.Name}}' "$container") || return 1
  [ "$actual" = "536870912 unless-stopped" ]
}

# The override of the check replaces the subnet and FORWARDED_ALLOW_IPS, so the
# forged-header check says nothing about the real values (design D5).
check_trusted_address() {
  local json
  json=$(docker compose -f docker-compose.yml --env-file "$ENV_FILE" config --format json 2>/dev/null) || return 1
  printf '%s' "$json" | node -e '
    const { caddy, recipebook } = JSON.parse(require("fs").readFileSync(0, "utf8")).services;
    const address = caddy.networks.default.ipv4_address;
    process.exit(address && recipebook.environment.FORWARDED_ALLOW_IPS === address ? 0 : 1);
  '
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

# The slow upload takes 30 seconds, so it runs next to the other checks.
check_slow_upload > "$SLOW_RESULT" &
SLOW_PID=$!

for check in \
  "check_http_redirect|HTTP is redirected" \
  "check_https_app|Application over HTTPS" \
  "check_security_headers|Security headers arrive once each" \
  "check_development_origin|Development origin in the deployment" \
  "check_body_too_large|Body too large is rejected" \
  "check_port_bindings|Published port bindings of the deployment" \
  "check_trusted_address|The app trusts the address of Caddy" \
  "check_memory_limit|Memory limit of the application"
do
  name="${check#*|}"
  if "${check%%|*}"; then report 0 "$name"; else report 1 "$name"; fi
done

# The account for the cookie and the forged-header checks; the command asks the
# password twice without showing it, and reads it from the pipe without a tty.
printf '%s\n%s\n' "$CHECK_PASSWORD" "$CHECK_PASSWORD" \
  | compose exec -T recipebook python -m app.cli add-user "$CHECK_USER" >/dev/null 2>&1

# The slow upload has to be finished before the certificate check restarts the
# containers.
wait "$SLOW_PID"
status=$?
SLOW_PID=
cat "$SLOW_RESULT"
report "$status" "Body that arrives too slowly is ended"

# The photo logins happen before the forged-header check, which blocks the
# address for new logins with its 20 failed ones.
for check in \
  "check_secure_cookie|Login over HTTPS sets a Secure cookie" \
  "check_photo_through_proxy|Photo through the proxy" \
  "check_photo_body_too_large|Photo body too large is rejected" \
  "check_largest_photos_in_container|Largest photos in the container" \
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