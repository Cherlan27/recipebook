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
# The test photos of the photo checks, made once and used again (review R1).
BIG_DIR=.check-proxy-big.tmp
PHOTO_MID="$BIG_DIR/mid.jpg"
PHOTO_BIG_JPEG="$BIG_DIR/big.jpg"
PHOTO_BIG_PNG="$BIG_DIR/big.png"
PHOTO_BIG_WEBP="$BIG_DIR/big.webp"
CODE1_FILE=.check-proxy-code1.tmp
CODE2_FILE=.check-proxy-code2.tmp
CODE3_FILE=.check-proxy-code3.tmp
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
  rm -rf data-check "$BIG_DIR" "$ENV_FILE" "$BODY_FILE" "$EMPTY_ENV_FILE" \
    "$SLOW_FILE" "$SLOW_RESULT" "$COOKIE_FILE" "$PHOTO_FILE" \
    "$CODE1_FILE" "$CODE2_FILE" "$CODE3_FILE"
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

build_test_photos() {
  # Makes the test photos of the photo checks once (review R1): every image
  # carries noise, and the bytes are the real thing a phone would send. The
  # images are made in a throwaway container from the app image and without
  # the memory limit of the deployment: a 64-megapixel image needs far more
  # memory to be built than the 512 MB of the app container, and the check
  # has to measure the app itself, not the image making.
  [ -f "$PHOTO_MID" ] && [ -f "$PHOTO_BIG_JPEG" ] && [ -f "$PHOTO_BIG_PNG" ] && [ -f "$PHOTO_BIG_WEBP" ] && return 0
  local image
  image=$(compose images -q recipebook | head -1) || return 1
  mkdir -p "$BIG_DIR" || return 1
  # MSYS_NO_PATHCONV keeps Git Bash from turning the mount path into one of
  # its own; on Linux the variable has no effect.
  MSYS_NO_PATHCONV=1 docker run --rm --user "$(id -u):$(id -g)" -i \
    -v "$(pwd)/$BIG_DIR:/work" "$image" python - >/dev/null <<'PY' || return 1
import os

from PIL import Image


def noise(width, height, block, mode="RGB"):
    bw, bh = width // block, height // block
    image = Image.frombytes(mode, (bw, bh), os.urandom(bw * bh * len(mode)))
    return image.resize((width, height), Image.Resampling.NEAREST)


# The photo of the proxy check: clearly above 1 MB (review R1).
noise(3000, 2250, 8).save("/work/mid.jpg", format="JPEG", quality=88)
# The three largest photos, sent at the same time (review R1): a progressive
# JPEG of exactly 64 million pixels, a transparent PNG and a WebP, each of
# 16 million pixels.
noise(8000, 8000, 8).save("/work/big.jpg", format="JPEG", quality=85, progressive=True)
noise(4000, 4000, 8, "RGBA").save("/work/big.png", format="PNG")
noise(4000, 4000, 8).save("/work/big.webp", format="WEBP", quality=85)
PY
}

photo_recipe_id() { # $1: the number, $2: the name; answers the id, created once
  # Creates the recipe (a 409 means an earlier check created it) and looks the
  # id up by its number.
  local nr="$1" name="$2" query code body id
  query="${name// /%20}"
  code=$(curl -sk -o /dev/null -w "%{http_code}" -b "$COOKIE_FILE" -X POST "$HTTPS/api/recipes" \
    -H "content-type: application/json" -d "{\"nr\": $nr, \"name\": \"$name\"}") || return 1
  case "$code" in
    201 | 409) ;;
    *) return 1 ;;
  esac
  body=$(curl -sk -b "$COOKIE_FILE" "$HTTPS/api/recipes?q=$query") || return 1
  id=$(printf '%s' "$body" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const r=JSON.parse(s);const hit=r.items.find(x=>x.nr===$nr);process.stdout.write(hit?String(hit.id):'')})") || return 1
  [ -n "$id" ] && printf '%s' "$id"
}

upload_photo() { # $1: the recipe id, $2: the file, $3: the content type, $4: the file for the status code
  curl -sk -o /dev/null -w "%{http_code}" -b "$COOKIE_FILE" -X PUT "$HTTPS/api/recipes/$1/photo" \
    -H "content-type: $3" --data-binary "@$2" > "$4"
}

check_photo_through_proxy() {
  # Scenario "Photo through the proxy" (recipe-photo design D9): a photo of a
  # normal size passes the proxy, is stored by the app and is served back.
  # The photo is clearly above 1 MB (review R1), so the check also fails
  # against a 1 MB proxy limit.
  login_cookie || return 1
  build_test_photos || return 1
  local id size code served
  id=$(photo_recipe_id 101 "Check soup") || return 1
  size=$(wc -c < "$PHOTO_MID") || return 1
  [ "$size" -gt 1000000 ] || return 1
  code=$(upload_photo "$id" "$PHOTO_MID" image/jpeg "$CODE1_FILE") || return 1
  [ "$(cat "$CODE1_FILE")" = 200 ] || return 1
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
  # three largest allowed photos -- a progressive JPEG of exactly 64 million
  # pixels and a transparent PNG and a WebP of 16 million pixels each, all
  # with noise (review R1) -- pass the proxy and the app stores them at the
  # same time without the container restarting or being OOM-killed; the
  # 512 MB limit holds. Every file stays within the 15 MB upload limit.
  login_cookie || return 1
  build_test_photos || return 1
  local id1 id2 id3 container restarts_before state_after size peak
  id1=$(photo_recipe_id 101 "Check soup") || return 1
  id2=$(photo_recipe_id 102 "Check photo two") || return 1
  id3=$(photo_recipe_id 103 "Check photo three") || return 1
  container=$(compose ps -q recipebook) || return 1
  restarts_before=$(docker inspect -f '{{.RestartCount}}' "$container") || return 1
  for file in "$PHOTO_BIG_JPEG" "$PHOTO_BIG_PNG" "$PHOTO_BIG_WEBP"; do
    size=$(wc -c < "$file") || return 1
    [ "$size" -le 15728640 ] || return 1
  done
  # The three uploads go at the same time; each writes its status code.
  upload_photo "$id1" "$PHOTO_BIG_JPEG" image/jpeg "$CODE1_FILE" &
  local pid1=$!
  upload_photo "$id2" "$PHOTO_BIG_PNG" image/png "$CODE2_FILE" &
  local pid2=$!
  upload_photo "$id3" "$PHOTO_BIG_WEBP" image/webp "$CODE3_FILE" &
  local pid3=$!
  wait "$pid1" "$pid2" "$pid3" || return 1
  [ "$(cat "$CODE1_FILE")" = 200 ] && [ "$(cat "$CODE2_FILE")" = 200 ] && [ "$(cat "$CODE3_FILE")" = 200 ] || return 1
  local served
  for id in "$id1" "$id2" "$id3"; do
    served=$(curl -sk -o /dev/null -w "%{http_code}" -b "$COOKIE_FILE" "$HTTPS/api/recipes/$id/photo") || return 1
    [ "$served" = 200 ] || return 1
  done
  state_after=$(docker inspect -f '{{.RestartCount}} {{.State.OOMKilled}}' "$container") || return 1
  [ "$state_after" = "$restarts_before false" ] || return 1
  # The measured memory of the Linux container (review R1): the cgroup peak
  # of the app container since it started, in bytes.
  # The path goes through sh -c: Git Bash would turn it into a host path.
  peak=$(compose exec -T recipebook sh -c 'cat /sys/fs/cgroup/memory.peak' 2>/dev/null | tr -d '[:space:]') || true
  case "$peak" in
    '' | *[!0-9]*) echo "largest photos: the memory peak is not readable in the container" ;;
    *) echo "largest photos: the app container peaked at $((peak / 1048576)) MiB ($peak bytes)" ;;
  esac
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