#!/usr/bin/env node
/**
 * 图书馆管理系统 · 限流压测脚本
 *
 * 用途：按指定 QPS 匀速打请求，统计每秒「放行 / 被限流」的数量，
 *       用来验证 Sentinel 的阈值到底是不是在生效，边界值下行为如何。
 *
 * 前置：应用已启动，且本机能读到演示账号（用 --env-file=.env 传入）
 *
 * 用法：
 *   node --env-file=.env scripts/load-test.mjs                      # 默认 21 QPS × 5 秒
 *   node --env-file=.env scripts/load-test.mjs --qps 15 --seconds 3 # 阈值以下对照
 *   node --env-file=.env scripts/load-test.mjs --qps 21 --seconds 8
 *   node --env-file=.env scripts/load-test.mjs --burst 30           # 一秒内集中打 30 个
 *   node --env-file=.env scripts/load-test.mjs --endpoint login --qps 12
 *
 * 参数：
 *   --base      服务地址，默认 http://localhost:8081
 *   --qps       每秒请求数，默认 21
 *   --seconds   持续秒数，默认 5
 *   --burst     一次性并发发出 N 个请求（优先于 --qps）
 *   --endpoint  book（图书列表，资源 book:list）| login（登录，资源 user:login）
 *   --timeout   单请求超时毫秒，默认 5000
 */

const args = process.argv.slice(2)
function opt(name, fallback) {
  const i = args.indexOf('--' + name)
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback
}

const BASE = opt('base', 'http://localhost:8081')
const QPS = Number(opt('qps', 21))
const SECONDS = Number(opt('seconds', 5))
const BURST = args.includes('--burst') ? Number(opt('burst', 30)) : 0
const ENDPOINT = opt('endpoint', 'book')
const TIMEOUT = Number(opt('timeout', 5000))

const ADMIN = process.env.LIBRARY_ADMIN_USER
const PASSWORD = process.env.LIBRARY_DEMO_PASSWORD
if (!ADMIN || !PASSWORD) {
  console.error('缺少演示账号：请用 node --env-file=.env scripts/load-test.mjs 运行')
  process.exit(1)
}

const sleep = ms => new Promise(r => setTimeout(r, ms))
const pct = (arr, p) => {
  if (!arr.length) return 0
  const s = [...arr].sort((a, b) => a - b)
  return s[Math.min(s.length - 1, Math.floor(s.length * p))]
}

async function withTimeout(promise, ms) {
  let timer
  const guard = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), ms) })
  try { return await Promise.race([promise, guard]) } finally { clearTimeout(timer) }
}

// ---------------------------------------------------------------- 登录拿 token
const loginRes = await fetch(BASE + '/api/user/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username: ADMIN, password: PASSWORD })
})
const loginJson = await loginRes.json()
const TOKEN = loginJson?.data?.token
if (!TOKEN) {
  console.error('登录失败，无法压测：', JSON.stringify(loginJson).slice(0, 200))
  process.exit(1)
}

// ---------------------------------------------------------------- 读取 Nacos 上的阈值（仅用于展示，失败不影响压测）
async function readThreshold() {
  try {
    const key = ENDPOINT === 'login' ? 'library.sentinel.login-qps' : 'library.sentinel.book-qps'
    const r = await fetch('http://localhost:8848/nacos/v2/cs/config?dataId=library-system.properties&group=DEFAULT_GROUP')
    const j = await r.json()
    const line = String(j.data || '').split('\n').find(l => l.startsWith(key + '='))
    return line ? line.split('=')[1].trim() : '(未读到)'
  } catch {
    return '(Nacos 不可达)'
  }
}
const threshold = await readThreshold()

// ---------------------------------------------------------------- 请求定义
const bookUrl = `${BASE}/api/book?pageNum=1&pageSize=3&search1=&search2=&search3=`

function makeRequest() {
  if (ENDPOINT === 'login') {
    return fetch(BASE + '/api/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: ADMIN, password: PASSWORD })
    })
  }
  return fetch(bookUrl, { headers: { token: TOKEN } })
}

const stats = []
async function fire(bucket) {
  const started = Date.now()
  let http = 0, code = '', msg = ''
  try {
    const res = await withTimeout(makeRequest(), TIMEOUT)
    http = res.status
    const body = await res.json().catch(() => ({}))
    code = String(body.code ?? '')
    msg = body.msg || ''
  } catch (e) {
    http = -1
    code = 'ERR'
    msg = e.message
  }
  stats.push({ bucket, http, code, msg, ms: Date.now() - started })
}

// 预热：让缓存与连接池进入稳定状态，避免第一个请求把均值拉高
await fire(-1)

const label = ENDPOINT === 'login' ? 'user:login（登录）' : 'book:list（图书列表）'
console.log(`目标：${BASE}  资源：${label}`)
console.log(`Nacos 当前阈值：${threshold} QPS`)
console.log(BURST ? `模式：单次突发 ${BURST} 个请求\n` : `模式：匀速 ${QPS} QPS × ${SECONDS} 秒\n`)

const t0 = Date.now()
const pending = []

if (BURST) {
  for (let i = 0; i < BURST; i++) pending.push(fire(0))
  await Promise.all(pending)
} else {
  const interval = 1000 / QPS
  const total = Math.round(QPS * SECONDS)
  for (let i = 0; i < total; i++) {
    const due = t0 + i * interval
    const wait = due - Date.now()
    if (wait > 0) await sleep(wait)
    pending.push(fire(Math.floor((Date.now() - t0) / 1000)))
  }
  await Promise.all(pending)
}

// ---------------------------------------------------------------- 输出
const body = stats.filter(s => s.bucket >= 0)
const buckets = [...new Set(body.map(s => s.bucket))].sort((a, b) => a - b)

console.log('秒   发出   放行   限流   异常   平均耗时')
for (const b of buckets) {
  const rows = body.filter(s => s.bucket === b)
  const pass = rows.filter(r => r.code === '0').length
  const blocked = rows.filter(r => r.code === '429').length
  const err = rows.filter(r => r.code !== '0' && r.code !== '429').length
  const avg = Math.round(rows.reduce((n, r) => n + r.ms, 0) / rows.length)
  console.log(
    String(b + 1).padEnd(5) +
    String(rows.length).padEnd(7) +
    String(pass).padEnd(7) +
    String(blocked).padEnd(7) +
    String(err).padEnd(7) +
    avg + 'ms'
  )
}

const pass = body.filter(r => r.code === '0').length
const blocked = body.filter(r => r.code === '429').length
const err = body.filter(r => r.code !== '0' && r.code !== '429').length
const httpStat = {}
for (const r of body) httpStat[r.http] = (httpStat[r.http] || 0) + 1

console.log('\n合计：' + body.length + ' 个请求  ' +
  `放行 ${pass}  限流 ${blocked}  异常 ${err}`)
console.log('HTTP 状态分布：' + Object.entries(httpStat).map(([k, v]) => `${k}×${v}`).join('  '))
console.log(`延迟：p50 ${pct(body.map(r => r.ms), 0.5)}ms  p95 ${pct(body.map(r => r.ms), 0.95)}ms  max ${Math.max(...body.map(r => r.ms))}ms`)

const sample = body.find(r => r.code === '429')
if (sample) {
  console.log(`\n被限流的样例响应：HTTP ${sample.http}  body = {"code":"429","msg":"${sample.msg}"}`)
  console.log('注意：HTTP 状态仍是 200，拦截信息在响应体的 code 字段里（blockHandler 正常返回，不是抛异常）')
}
