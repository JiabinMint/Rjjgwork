#!/usr/bin/env node
/**
 * 清理 gen-data.mjs 生成的全部测试数据
 *
 * 用法：node scripts/clear-gen-data.mjs
 *
 * 只删带 GEN- / gen_user_ 前缀的行，种子数据（原有图书及本地演示账号）不受影响。
 */

import { execFileSync } from 'node:child_process'

const MYSQL = process.env.MYSQL_BIN || 'mysql'
const DB = process.env.DB_NAME || 'springboot-vue'
const connection = { ...process.env, MYSQL_PWD: process.env.MYSQL_PWD || process.env.LIBRARY_MYSQL_PASSWORD }

const SQL = `
SET NAMES utf8mb4;
SELECT '清理前' AS stage,
  (SELECT COUNT(*) FROM book) books, (SELECT COUNT(*) FROM user) users,
  (SELECT COUNT(*) FROM lend_record) lends, (SELECT COUNT(*) FROM bookwithuser) bwu;

DELETE FROM lend_record   WHERE isbn LIKE 'GEN-%';
DELETE FROM bookwithuser  WHERE isbn LIKE 'GEN-%';
DELETE FROM book          WHERE isbn LIKE 'GEN-%';
DELETE FROM user          WHERE username LIKE 'gen\\_user\\_%';

SELECT '清理后' AS stage,
  (SELECT COUNT(*) FROM book) books, (SELECT COUNT(*) FROM user) users,
  (SELECT COUNT(*) FROM lend_record) lends, (SELECT COUNT(*) FROM bookwithuser) bwu;
`

try {
  const out = execFileSync(MYSQL, ['-uroot', '--default-character-set=utf8mb4', '-t', DB], {
    input: SQL,
    encoding: 'utf8',
    env: connection,
    stdio: ['pipe', 'pipe', 'pipe']
  })
  console.log(out)
} catch (e) {
  console.error('清理失败：', e.stderr || e.message)
  process.exit(1)
}
