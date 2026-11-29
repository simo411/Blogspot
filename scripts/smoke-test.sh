#!/usr/bin/env bash
# End-to-end check of a running stack, through the web container like a browser would.
#   make smoke        # compose  (http://localhost:8080, Mailpit on :8025)
#   make k8s-smoke    # kind     (http://localhost:30080, Mailpit port-forwarded)
# MAILPIT_URL is where the verification emails can be read (Mailpit's API).
set -euo pipefail

BASE="${1:-http://localhost:8080}"
MAIL="${MAILPIT_URL:-http://localhost:8025}"
TIMEOUT="${SMOKE_TIMEOUT:-180}"
RUN="$(date +%s)$RANDOM"
JSON='Content-Type: application/json'
# The API checks that the email's domain can receive mail, so use a real one.
# Nothing is really delivered: the stack's SMTP server is Mailpit.
DOMAIN="${SMOKE_EMAIL_DOMAIN:-gmail.com}"

json() { python3 -c "import sys,json; print(json.load(sys.stdin)$1)"; }
pass() { printf '  \033[32m✓\033[0m %s\n' "$1"; }
fail() { printf '  \033[31m✗\033[0m %s\n' "$1"; exit 1; }
expect_code() { # expect_code <want> <description> <curl args...>
  local want=$1 desc=$2; shift 2
  local got; got=$(curl -s -o /dev/null -w '%{http_code}' "$@")
  [[ "$got" == "$want" ]] && pass "$desc ($got)" || fail "$desc: expected $want, got $got"
}

echo "Waiting for $BASE to be ready (max ${TIMEOUT}s)..."
deadline=$((SECONDS + TIMEOUT))
until curl -sf "$BASE/api/blogs" >/dev/null 2>&1; do
  (( SECONDS > deadline )) && fail "stack not ready after ${TIMEOUT}s"
  sleep 3
done
curl -sf "$MAIL/api/v1/info" >/dev/null || fail "Mailpit API not reachable at $MAIL"

echo "Smoke testing $BASE"
expect_code 200 "web serves the React app"           "$BASE/"
expect_code 200 "SPA deep link falls back to index"   "$BASE/blogs/1"
expect_code 200 "API docs reachable through proxy"    "$BASE/api/docs"

A="alice$RUN"; B="bob$RUN"
AVAIL=$(curl -sf -X POST "$BASE/api/auth/check-email" -H "$JSON" -d "{\"email\":\"$A@$DOMAIN\"}" | json "['available']")
[[ "$AVAIL" == "True" ]] && pass "new email is available" || fail "check-email said $AVAIL"
AVAIL=$(curl -sf -X POST "$BASE/api/auth/check-email" -H "$JSON" -d '{"email":"someone@no-such-domain.invalid"}' | json "['available']")
[[ "$AVAIL" == "False" ]] && pass "undeliverable email rejected" || fail "check-email accepted a bad domain"

for u in "$A" "$B"; do
  expect_code 201 "register $u" -X POST "$BASE/api/auth/register" -H "$JSON" \
    -d "{\"name\":\"$u\",\"username\":\"$u\",\"email\":\"$u@$DOMAIN\",\"password\":\"password123\"}"
done
expect_code 403 "unverified user cannot log in" -X POST "$BASE/api/auth/login" -H "$JSON" \
  -d "{\"username\":\"$A\",\"password\":\"password123\"}"

# Read the verification link out of the email, like the user would.
token_from_inbox() {
  local to=$1 id="" i
  for i in $(seq 1 20); do
    id=$(curl -sf -G "$MAIL/api/v1/search" --data-urlencode "query=to:$to" \
      | python3 -c "import sys,json; m=json.load(sys.stdin)['messages']; print(m[0]['ID'] if m else '')")
    [[ -n "$id" ]] && break
    sleep 1
  done
  [[ -n "$id" ]] || fail "no verification email for $to"
  curl -sf "$MAIL/api/v1/message/$id" \
    | python3 -c "import sys,json,re; print(re.search(r'verify-email\?token=([\w.-]+)', json.load(sys.stdin)['Text']).group(1))"
}
verify() { curl -sf -X POST "$BASE/api/auth/verify-email" -H "$JSON" -d "{\"token\":\"$1\"}" | json "['access_token']"; }

TOKEN_A=$(token_from_inbox "$A@$DOMAIN"); pass "verification email delivered to Mailpit"
TA=$(verify "$TOKEN_A"); pass "verification link logs the user in"
expect_code 400 "verification link works only once" -X POST "$BASE/api/auth/verify-email" -H "$JSON" \
  -d "{\"token\":\"$TOKEN_A\"}"
TB=$(verify "$(token_from_inbox "$B@$DOMAIN")")

expect_code 401 "wrong password rejected" -X POST "$BASE/api/auth/login" -H "$JSON" \
  -d "{\"username\":\"$A\",\"password\":\"wrong-password\"}"
expect_code 200 "verified user can log in with email" -X POST "$BASE/api/auth/login" -H "$JSON" \
  -d "{\"username\":\"$A@$DOMAIN\",\"password\":\"password123\"}"

# Profile: bio + a ~1.5 MB photo (bigger than nginx's old 1 MB body limit).
expect_code 200 "update bio" -X PATCH "$BASE/api/users/me" -H "$JSON" -H "Authorization: Bearer $TA" \
  -d '{"bio":"Smoke testing since 2026."}'
PNG=$(mktemp)
python3 - "$PNG" <<'PY'
import os, struct, sys, zlib
w = h = 700
raw = b"".join(b"\x00" + os.urandom(w * 3) for _ in range(h))  # noise: barely compresses
chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) \
    + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")
open(sys.argv[1], "wb").write(png)
PY
PHOTO_URL=$(curl -sf -X PUT "$BASE/api/users/me/photo" -H "Authorization: Bearer $TA" \
  -H "Content-Type: image/png" --data-binary "@$PNG" | json "['photo_url']")
rm -f "$PNG"
[[ "$PHOTO_URL" == /api/users/*/photo* ]] && pass "upload photo" || fail "photo_url was $PHOTO_URL"
TYPE=$(curl -sf -o /dev/null -w '%{content_type}' "$BASE$PHOTO_URL")
[[ "$TYPE" == "image/jpeg" ]] && pass "photo served as JPEG" || fail "photo content type $TYPE"

expect_code 401 "create blog without token rejected" -X POST "$BASE/api/blogs" -H "$JSON" -d '{"title":"x","body":"y"}'
ID=$(curl -sf -X POST "$BASE/api/blogs" -H "$JSON" -H "Authorization: Bearer $TA" \
  -d "{\"title\":\"Smoke $RUN\",\"body\":\"hello\"}" | json "['id']")
pass "create blog (id $ID)"

AUTHOR=$(curl -sf "$BASE/api/blogs/$ID" | json "['author']['username']")
[[ "$AUTHOR" == "$A" ]] && pass "author taken from token" || fail "author was $AUTHOR"
BIO=$(curl -sf "$BASE/api/blogs/$ID" | json "['author']['bio']")
[[ "$BIO" == "Smoke testing since 2026." ]] && pass "author bio shown on blog" || fail "author bio was $BIO"

expect_code 403 "other user cannot delete" -X DELETE "$BASE/api/blogs/$ID" -H "Authorization: Bearer $TB"
expect_code 204 "author can delete"        -X DELETE "$BASE/api/blogs/$ID" -H "Authorization: Bearer $TA"
expect_code 404 "deleted blog is gone"     "$BASE/api/blogs/$ID"

echo "All smoke tests passed."
