#!/bin/sh
set -eu

for value in "$LIBRARY_ADMIN_USER" "$LIBRARY_READER_USER" "$LIBRARY_DEMO_PASSWORD"; do
    case "$value" in
        ''|*[!A-Za-z0-9_-]*) echo "Invalid local demo configuration" >&2; exit 1 ;;
    esac
done
if [ "$LIBRARY_ADMIN_USER" = "$LIBRARY_READER_USER" ]; then
    echo "Demo usernames must differ" >&2
    exit 1
fi

MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot "$MYSQL_DATABASE" <<SQL
INSERT INTO \`user\` (id, username, password, nick_name, role) VALUES
    (1, '$LIBRARY_ADMIN_USER', '$LIBRARY_DEMO_PASSWORD', '系统管理员', 1),
    (14, '$LIBRARY_READER_USER', '$LIBRARY_DEMO_PASSWORD', '演示读者', 2);
SQL
