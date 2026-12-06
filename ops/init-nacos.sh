#!/bin/sh
set -eu

base=http://nacos:8848/nacos
attempt=0
until curl -fs --max-time 3 "$base/v1/console/health/readiness" >/dev/null; do
    attempt=$((attempt + 1))
    if [ "$attempt" -ge 60 ]; then
        echo "Nacos readiness check timed out" >&2
        exit 1
    fi
    sleep 2
done

config="$base/v2/cs/config"
status=$(curl -sS --max-time 10 --output /tmp/library-nacos-response --write-out '%{http_code}' --get "$config" \
    --data-urlencode dataId=library-system.properties \
    --data-urlencode group=DEFAULT_GROUP)
case "$status" in
    200)
        grep -Eq '"code"[[:space:]]*:[[:space:]]*0[[:space:]]*,' /tmp/library-nacos-response
        echo "Existing library-system.properties retained"
        exit 0
        ;;
    404)
        ;;
    *)
        echo "Nacos configuration lookup failed (HTTP $status)" >&2
        exit 1
        ;;
esac

result=$(curl -fsS --max-time 10 "$config" \
    --data-urlencode dataId=library-system.properties \
    --data-urlencode group=DEFAULT_GROUP \
    --data-urlencode 'content@/config/library-system.properties')
printf '%s\n' "$result" | grep -Eq '"code"[[:space:]]*:[[:space:]]*0[[:space:]]*,'
echo "Published library-system.properties"
