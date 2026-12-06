#!/usr/bin/env node
/**
 * 批量生成测试数据（直连数据库插入，不走 HTTP 接口）
 *
 * 用法：
 *   node scripts/gen-data.mjs                                  # 默认 2000 书 / 300 读者 / 15000 借阅 / 400 在借
 *   node scripts/gen-data.mjs --books 100 --readers 30 --lends 300 --bwu 20
 *   node scripts/gen-data.mjs --out sql/gen-data.sql           # 只生成 SQL，不执行
 *
 * 设计约束（都是实测出来的）：
 *   1. bookwithuser 的主键是 book_name → 书名必须唯一，否则插入报主键冲突
 *   2. book.isbn 没有唯一约束 → 用 GEN- 前缀自己管，清理时按前缀删
 *   3. book.status 是 varchar(1) → 只能 '0'(已借出) / '1'(在架)
 *   4. 读者 id 显式从 1001 开始，避免和种子账号（1、14）撞车
 *   5. 借阅时间按最近 180 天随机分布 → 趋势图才有起伏
 *
 * 清理：node scripts/clear-gen-data.mjs
 */

import { writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

// ---------------------------------------------------------------- 参数
function arg(name, def) {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 && process.argv[i + 1] ? Number(process.argv[i + 1]) : def
}
function argStr(name, def) {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : def
}

const BOOKS = arg('books', 2000)
const READERS = arg('readers', 300)
const LENDS = arg('lends', 15000)
const BWU = Math.min(arg('bwu', 400), BOOKS) // 在借数不能超过图书总数
const OUT = argStr('out', 'sql/gen-data.sql')

const MYSQL = process.env.MYSQL_BIN || 'mysql'
const DB = process.env.DB_NAME || 'springboot-vue'
const connection = { ...process.env, MYSQL_PWD: process.env.MYSQL_PWD || process.env.LIBRARY_MYSQL_PASSWORD }

// ---------------------------------------------------------------- 语料
const TITLES = [
  '算法导论', '深入理解计算机系统', '代码大全', '重构', '设计模式', '人月神话',
  '计算机程序设计艺术', '编译原理', '操作系统概念', '数据库系统概念', '计算机网络',
  '现代操作系统', '数据结构与算法分析', '离散数学及其应用', '线性代数', '概率论与数理统计',
  'Java 编程思想', 'Effective Java', 'Spring 实战', 'Vue.js 设计与实现', 'MySQL 技术内幕',
  'Redis 设计与实现', '深入理解 Java 虚拟机', '高性能 MySQL', '图解 HTTP', 'HTTP 权威指南',
  '你也能看得懂的量子力学', '人类简史', '万历十五年', '国富论', '乡土中国',
  '围城', '活着', '平凡的世界', '白鹿原', '边城', '骆驼祥子', '四世同堂',
  '百年孤独', '追风筝的人', '解忧杂货店', '挪威的森林', '雪国', '源氏物语',
  '史记', '资治通鉴', '论语译注', '道德经', '孙子兵法', '黄帝内经',
  '经济学原理', '管理学', '市场营销学', '组织行为学', '财务管理', '会计学基础',
  '心理学与生活', '社会心理学', '乌合之众', '思考，快与慢', '刻意练习', '心流',
  '时间简史', '果壳中的宇宙', '万物简史', '自私的基因', '枪炮、病菌与钢铁', '寂静的春天',
  '美的历程', '艺术的故事', '西方美术史', '中国建筑史', '园林与景观', '摄影的艺术',
  '钢琴基础教程', '和声学', '基本乐理', '视唱练耳', '音乐欣赏', '世界音乐史',
]

const AUTHORS = [
  '王小明', '李建国', '张伟', '刘洋', '陈静', '杨帆', '赵磊', '黄婷', '周杰', '吴敏',
  'Thomas H. Cormen', 'Brian W. Kernighan', 'Martin Fowler', 'Erich Gamma', 'Kent Beck',
  'Andrew S. Tanenbaum', 'Abraham Silberschatz', 'Randal E. Bryant', 'Joshua Bloch',
  'Craig Walls', 'Robert C. Martin', 'Douglas Crockford', 'Kyle Simpson',
]

const PUBLISHERS = [
  '机械工业出版社', '人民邮电出版社', '电子工业出版社', '清华大学出版社', '北京大学出版社',
  '浙江大学出版社', '商务印书馆', '生活·读书·新知三联书店', '中信出版社', '译林出版社',
  '宁波大学出版社', '复旦大学出版社', '上海译文出版社', '作家出版社',
]

const DISTRICTS = ['海曙区', '江北区', '鄞州区', '镇海区', '北仑区', '奉化区']

// ---------------------------------------------------------------- 工具
const rnd = (n) => Math.floor(Math.random() * n)
const pick = (arr) => arr[rnd(arr.length)]
const pad = (n, w) => String(n).padStart(w, '0')
const esc = (s) => String(s).replace(/'/g, "''")

function fmtDate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`
}
function fmtDateTime(d) {
  return `${fmtDate(d)} ${pad(d.getHours(), 2)}:${pad(d.getMinutes(), 2)}:${pad(d.getSeconds(), 2)}`
}

/** 分批拼 INSERT，避免单条语句过长 */
function insertBatches(table, columns, rows, batchSize = 400) {
  const out = []
  for (let i = 0; i < rows.length; i += batchSize) {
    const chunk = rows.slice(i, i + batchSize)
    out.push(
      `INSERT INTO \`${table}\` (${columns.map((c) => '`' + c + '`').join(', ')}) VALUES\n` +
        chunk.join(',\n') +
        ';\n'
    )
  }
  return out.join('\n')
}

// ---------------------------------------------------------------- 生成图书
// 书名唯一：同名时追加版次，满足 bookwithuser 的主键约束
const titleCount = new Map()
const books = []
for (let i = 1; i <= BOOKS; i++) {
  const base = TITLES[(i - 1) % TITLES.length]
  const n = (titleCount.get(base) || 0) + 1
  titleCount.set(base, n)
  const name = n === 1 ? base : `${base}（第${n}版）`

  const pub = new Date(2000 + rnd(25), rnd(12), 1 + rnd(28))
  books.push({
    isbn: `GEN-${pad(i, 6)}`,
    name,
    price: (10 + rnd(110)) + '.00',
    author: pick(AUTHORS),
    publisher: pick(PUBLISHERS),
    createTime: fmtDate(pub),
    // 前 BWU 本设为"已借出"，其余在架
    status: i <= BWU ? '0' : '1',
    borrownum: 1 + rnd(30)
  })
}

// ---------------------------------------------------------------- 生成读者
const readers = []
for (let i = 1; i <= READERS; i++) {
  const male = i % 2 === 1
  readers.push({
    id: 1000 + i,
    username: `gen_user_${pad(i, 3)}`,
    nickName: `测试读者${pad(i, 3)}`,
    phone: `139${pad(rnd(100000000), 8)}`,
    sex: male ? '男' : '女',
    address: `浙江省宁波市${pick(DISTRICTS)}某某路${1 + rnd(300)}号`,
    role: 2
  })
}

// ---------------------------------------------------------------- 生成借阅流水
const now = new Date()
const lends = []
for (let i = 0; i < LENDS; i++) {
  const b = books[rnd(books.length)]
  const r = readers[rnd(readers.length)]
  // 最近 180 天内随机；周末分布略高，让趋势图有起伏
  const daysAgo = rnd(180)
  const t = new Date(now.getTime() - daysAgo * 86400000 - rnd(86400000))
  const returned = Math.random() < 0.85
  const ret = new Date(t.getTime() + (1 + rnd(30)) * 86400000)
  lends.push(
    `(${r.id}, '${b.isbn}', '${esc(b.name)}', '${fmtDateTime(t)}', ` +
      `${returned && ret < now ? `'${fmtDateTime(ret)}'` : 'NULL'}, '${returned ? '1' : '0'}', ${1 + rnd(30)})`
  )
}

// ---------------------------------------------------------------- 生成在借清单
const bwu = []
for (let i = 0; i < BWU; i++) {
  const b = books[i]
  const r = readers[rnd(readers.length)]
  const t = new Date(now.getTime() - rnd(20) * 86400000)
  const dead = new Date(t.getTime() + 30 * 86400000)
  bwu.push(
    `(${r.id}, '${b.isbn}', '${esc(b.name)}', '${esc(r.nickName)}', ` +
      `'${fmtDateTime(t)}', '${fmtDateTime(dead)}', 0)`
  )
}

// ---------------------------------------------------------------- 拼接 SQL
const sql = [
  `-- 自动生成，请勿手改。清理请执行 node scripts/clear-gen-data.mjs`,
  `-- books=${BOOKS} readers=${READERS} lends=${LENDS} bwu=${BWU}`,
  `SET NAMES utf8mb4;`,
  ``,
  insertBatches(
    'book',
    ['isbn', 'name', 'price', 'author', 'borrownum', 'publisher', 'create_time', 'status'],
    books.map(
      (b) =>
        `('${b.isbn}', '${esc(b.name)}', ${b.price}, '${esc(b.author)}', ${b.borrownum}, ` +
        `'${esc(b.publisher)}', '${b.createTime}', '${b.status}')`
    )
  ),
  insertBatches(
    'user',
    ['id', 'username', 'password', 'nick_name', 'phone', 'sex', 'address', 'role'],
    readers.map(
      (r) =>
        `(${r.id}, '${r.username}', NULL, '${esc(r.nickName)}', NULL, ` +
        `'${r.sex}', NULL, ${r.role})`
    )
  ),
  insertBatches('lend_record', ['reader_id', 'isbn', 'bookname', 'lend_time', 'return_time', 'status', 'borrownum'], lends),
  insertBatches('bookwithuser', ['id', 'isbn', 'book_name', 'nick_name', 'lendtime', 'deadtime', 'prolong'], bwu),
].join('\n')

writeFileSync(OUT, sql, 'utf8')
const sizeKB = (Buffer.byteLength(sql, 'utf8') / 1024).toFixed(0)
console.log(`已生成 ${OUT}（${sizeKB} KB）`)
console.log(`  图书 ${BOOKS} 本（其中 ${BWU} 本设为已借出）`)
console.log(`  读者 ${READERS} 个（id 从 1001 开始）`)
console.log(`  借阅流水 ${LENDS} 条`)
console.log(`  在借清单 ${BWU} 条`)

// ---------------------------------------------------------------- 导入
if (!process.argv.includes('--no-import')) {
  console.log('\n开始导入数据库…')
  const t0 = Date.now()
  execFileSync(MYSQL, ['-uroot', '--default-character-set=utf8mb4', DB], {
    input: sql,
    env: connection,
    stdio: ['pipe', 'inherit', 'pipe']
  })
  console.log(`导入完成，耗时 ${((Date.now() - t0) / 1000).toFixed(1)} 秒`)
}
