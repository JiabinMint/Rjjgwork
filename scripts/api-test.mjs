/**
 * 图书馆管理系统 · API 接缝黑盒测试
 *
 * 接缝：HTTP /api/** （公开接口，不依赖内部实现，只通过请求/响应断言行为）
 * 运行：node scripts/api-test.mjs
 * 前置：应用已在 http://localhost:9090 运行，数据库已导入
 *
 * 数据卫生：本脚本只创建带唯一后缀的临时数据，跑完自行删除，不碰既有记录。
 */

const BASE = process.env.BASE_URL || 'http://localhost:9090'
const ADMIN_NAME = process.env.LIBRARY_ADMIN_USER
const READER_NAME = process.env.LIBRARY_READER_USER
const DEMO_PASSWORD = process.env.LIBRARY_DEMO_PASSWORD
if (!ADMIN_NAME || !READER_NAME || !DEMO_PASSWORD) {
  throw new Error('Load local demo configuration with node --env-file=.env')
}

const SUFFIX = Date.now().toString(36).slice(-5)

// 管理员 token：接入 Spring Security 后，除登录/注册外的接口都要带
let TOKEN = ''
let SEED_READER_TOKEN = ''

let passed = 0
const failures = []

function assert(cond, msg, detail) {
  if (!cond) {
    const err = new Error(msg + (detail ? ` — ${detail}` : ''))
    err.assertion = true
    throw err
  }
}

function assertEqual(actual, expected, msg) {
  assert(actual === expected, msg, `期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`)
}

async function api(method, path, body, raw) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  // 接口已接入 Spring Security，除登录/注册外都需要带上管理员 token
  if (TOKEN) headers['token'] = TOKEN
  const res = await fetch(BASE + path, {
    method,
    headers: Object.keys(headers).length ? headers : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined
  })
  if (raw) return res
  const text = await res.text()
  try {
    return { status: res.status, json: JSON.parse(text) }
  } catch {
    return { status: res.status, json: null, text }
  }
}

const get = (p) => api('GET', p)
const post = (p, b) => api('POST', p, b)
const put = (p, b) => api('PUT', p, b)
const del = (p) => api('DELETE', p)

async function test(name, fn) {
  try {
    await fn()
    passed++
    console.log(`  \u2713 ${name}`)
  } catch (e) {
    failures.push({ name, message: e.message })
    console.log(`  \u2717 ${name}\n      ${e.message}`)
  }
}

// ---------------------------------------------------------------- 认证
async function authSuite() {
  console.log('\n[认证]')

  await test('管理员账号可登录，返回 role=1 与 token', async () => {
    const { status, json } = await post('/api/user/login', { username: ADMIN_NAME, password: DEMO_PASSWORD })
    assertEqual(status, 200, 'HTTP 状态应为 200')
    assertEqual(json.code, '0', '业务码应为 0')
    assertEqual(json.data.role, 1, '角色应为管理员')
    assert(typeof json.data.token === 'string' && json.data.token.length > 20, '应返回 JWT token')
  })

  await test('读者账号可登录，返回 role=2', async () => {
    const { json } = await post('/api/user/login', { username: READER_NAME, password: DEMO_PASSWORD })
    assertEqual(json.code, '0', '业务码应为 0')
    assertEqual(json.data.role, 2, '角色应为读者')
    SEED_READER_TOKEN = json.data.token
  })

  await test('密码错误时拒绝登录且不返回用户信息', async () => {
    const { json } = await post('/api/user/login', { username: ADMIN_NAME, password: DEMO_PASSWORD + '-invalid' })
    assertEqual(json.code, '-1', '业务码应为 -1')
    assert(!json.data, '不应返回用户数据')
  })

  await test('不存在的用户提示用户名或密码错误', async () => {
    const { json } = await post('/api/user/login', { username: 'no-such-user-xyz', password: DEMO_PASSWORD })
    assertEqual(json.code, '-1', '业务码应为 -1')
    assertEqual(json.msg, '用户名或密码错误', '应给出统一提示（不泄露用户是否存在）')
  })

  // 注册 → 登录 → 清理
  const newUser = { username: `t${SUFFIX}`, password: DEMO_PASSWORD, nickName: `测试读者${SUFFIX}`, role: 2, sex: '男' }
  let newUserId = null

  await test('新用户注册成功，并可立即用该账号登录', async () => {
    const reg = await post('/api/user/register', newUser)
    assertEqual(reg.json.code, '0', '注册应成功')
    const login = await post('/api/user/login', { username: newUser.username, password: newUser.password })
    assertEqual(login.json.code, '0', '新账号应能登录')
    assertEqual(login.json.data.role, 2, '新账号应为读者')
    newUserId = login.json.data.id
  })

  await test('重复用户名注册被拒绝', async () => {
    const dup = await post('/api/user/register', newUser)
    assertEqual(dup.json.code, '-1', '重复注册应失败')
    assertEqual(dup.json.msg, '用户名已重复', '应提示用户名已重复')
  })

  await test('修改密码后旧密码失效、新密码可用', async () => {
    const changed = await put(`/api/user/password?id=${newUserId}&password2=${encodeURIComponent(DEMO_PASSWORD + "new")}`)
    assertEqual(changed.json.code, '0', '改密接口应成功')
    const oldLogin = await post('/api/user/login', { username: newUser.username, password: DEMO_PASSWORD })
    assertEqual(oldLogin.json.code, '-1', '旧密码应已失效')
    const newLogin = await post('/api/user/login', { username: newUser.username, password: DEMO_PASSWORD + "new" })
    assertEqual(newLogin.json.code, '0', '新密码应可登录')
  })

  await test('读者列表只返回普通用户（role=2）', async () => {
    const { json } = await get('/api/user?pageNum=1&pageSize=50&search=')
    assert(json.code === '0', '业务码应为 0')
    const recs = json.data.records
    assert(Array.isArray(recs) && recs.length >= 1, '读者列表不应为空')
    assert(recs.every(r => r.role === 2), '列表里不应出现管理员')
  })

  await test('按姓名检索读者只返回匹配项', async () => {
    const { json } = await get(`/api/user/usersearch?pageNum=1&pageSize=20&search1=&search2=${encodeURIComponent('测试读者' + SUFFIX)}&search3=&search4=`)
    assert(json.code === '0', '业务码应为 0')
    assert(json.data.records.length === 1, '应精确命中 1 条', `实际 ${json.data.records.length}`)
    assertEqual(json.data.records[0].username, newUser.username, '命中的应是刚注册的读者')
  })

  await test('保存个人信息后能读回新值', async () => {
    const before = await get(`/api/user/usersearch?pageNum=1&pageSize=20&search1=&search2=${encodeURIComponent('测试读者' + SUFFIX)}&search3=&search4=`)
    const me = before.json.data.records[0]
    const saved = await put('/api/user', { ...me, nickName: `改名${SUFFIX}` })
    assertEqual(saved.json.code, '0', '保存应成功')
    const after = await get(`/api/user/usersearch?pageNum=1&pageSize=20&search1=&search2=${encodeURIComponent('改名' + SUFFIX)}&search3=&search4=`)
    assertEqual(after.json.data.records.length, 1, '应按新姓名检索到该用户')
  })

  // 清理临时读者
  await del(`/api/user/${newUserId}`)

  await test('读者身份删除图书被拒绝（403）', async () => {
    const r = await post('/api/user/login', { username: READER_NAME, password: DEMO_PASSWORD })
    assertEqual(r.json.code, '0', '读者应能登录')
    const readerToken = r.json.data.token
    const res = await fetch(BASE + '/api/book/999999', {
      method: 'DELETE',
      headers: { token: readerToken }
    })
    assertEqual(res.status, 403, '读者不应有删除图书的权限')
    const body = await res.json()
    assertEqual(body.code, '403', '响应体应为统一结构')
  })

  await test('伪造 token 被拒绝（401）', async () => {
    const res = await fetch(BASE + '/api/book?pageNum=1&pageSize=1&search1=&search2=&search3=', {
      headers: { token: 'eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiIxIn0.forged-signature' }
    })
    assertEqual(res.status, 401, '签名不正确的 token 应被拒绝')
  })
}

// ---------------------------------------------------------------- 图书
async function bookSuite() {
  console.log('\n[图书]')

  const isbn = `T${SUFFIX}`
  const book = { isbn, name: `测试图书${SUFFIX}`, price: 12.34, author: '测试作者', publisher: '测试出版社', status: '1', borrownum: 0 }
  let bookId = null

  await test('图书列表返回分页结构', async () => {
    const { json } = await get('/api/book?pageNum=1&pageSize=5&search1=&search2=&search3=')
    assertEqual(json.code, '0', '业务码应为 0')
    assert(Array.isArray(json.data.records), 'records 应为数组')
    assert(typeof json.data.total === 'number', 'total 应为数字')
    assert(json.data.records.length <= 5, '每页条数不应超过 pageSize')
  })

  await test('上架图书后可按编号检索到', async () => {
    const created = await post('/api/book', book)
    assertEqual(created.json.code, '0', '新增应成功')
    const { json } = await get(`/api/book?pageNum=1&pageSize=10&search1=${isbn}&search2=&search3=`)
    assertEqual(json.data.records.length, 1, '应检索到 1 条')
    bookId = json.data.records[0].id
    assertEqual(json.data.records[0].name, book.name, '书名应一致')
    assertEqual(Number(json.data.records[0].price), 12.34, '价格应一致')
  })

  await test('编辑图书后列表反映新值', async () => {
    const detailUrl = '/api/book/' + bookId
    assertEqual((await get(detailUrl)).json.data.name, book.name, '编辑前详情应返回原书名')
    assertEqual((await get(detailUrl)).json.data.name, book.name, '重复详情查询应一致')
    const updated = await put('/api/book', { id: bookId, name: `改名图书${SUFFIX}`, author: '新作者' })
    assertEqual(updated.json.code, '0', '编辑应成功')
    const { json } = await get(`/api/book?pageNum=1&pageSize=10&search1=${isbn}&search2=&search3=`)
    assertEqual(json.data.records[0].name, `改名图书${SUFFIX}`, '书名应已更新')
    assertEqual(json.data.records[0].author, '新作者', '作者应已更新')
    assertEqual((await get(detailUrl)).json.data.name, json.data.records[0].name, '详情缓存已失效')
  })

  await test('按书名模糊搜索能命中', async () => {
    const { json } = await get(`/api/book?pageNum=1&pageSize=10&search1=&search2=${encodeURIComponent('改名图书' + SUFFIX)}&search3=`)
    assert(json.data.records.length >= 1, '应至少命中 1 条')
  })

  await test('删除图书后列表中不再出现', async () => {
    const removed = await del(`/api/book/${bookId}`)
    assertEqual(removed.json.code, '0', '删除应成功')
    const { json } = await get(`/api/book?pageNum=1&pageSize=10&search1=${isbn}&search2=&search3=`)
    assertEqual(json.data.records.length, 0, '应已查不到')
    bookId = null
  })

  await test('批量删除可一次移除多本图书', async () => {
    const marker = `批量${SUFFIX}`
    const created = []
    try {
      const a = await post('/api/book', { ...book, isbn: `A${SUFFIX}`, name: `${marker}A` })
      const b = await post('/api/book', { ...book, isbn: `B${SUFFIX}`, name: `${marker}B` })
      assertEqual(a.json.code, '0', 'A 新增成功')
      assertEqual(b.json.code, '0', 'B 新增成功')

      const byName = await get(`/api/book?pageNum=1&pageSize=10&search1=&search2=${encodeURIComponent(marker)}&search3=`)
      const ids = byName.json.data.records.map(r => r.id)
      created.push(...ids)
      assertEqual(ids.length, 2, '应新增 2 本')

      const removed = await post('/api/book/deleteBatch', ids)
      assertEqual(removed.json.code, '0', '批量删除应成功')

      const after = await get(`/api/book?pageNum=1&pageSize=10&search1=&search2=${encodeURIComponent(marker)}&search3=`)
      assertEqual(after.json.data.records.length, 0, '批量删除后应查不到')
    } finally {
      // 断言失败时也别把测试数据留在库里
      for (const id of created) await del(`/api/book/${id}`)
    }
  })
}

// ---------------------------------------------------------------- 借阅 / 看板
async function lendSuite() {
  console.log('\n[借阅与看板]')

  await test('看板四项统计均为数字且图书数与列表总数一致', async () => {
    const { json } = await get('/api/dashboard')
    assertEqual(json.code, '0', '业务码应为 0')
    for (const k of ['lendRecordCount', 'visitCount', 'bookCount', 'userCount']) {
      assert(typeof json.data[k] === 'number', `${k} 应为数字`)
    }
    const books = await get('/api/book?pageNum=1&pageSize=1&search1=&search2=&search3=')
    assertEqual(json.data.bookCount, books.json.data.total, '图书数应与图书列表总数一致')
    const { lendTrend, inventory } = json.data
    assertEqual(lendTrend.length, 30, '趋势应含连续 30 天')
    for (let i = 0; i < lendTrend.length; i++) {
      assert(Number.isInteger(lendTrend[i].count) && lendTrend[i].count >= 0, '每日借阅数应为非负整数')
      if (i > 0) {
        assertEqual(Date.parse(lendTrend[i].date) - Date.parse(lendTrend[i - 1].date), 86400000, '日期应连续')
      }
    }
    assertEqual(Object.values(inventory).reduce((total, count) => total + count, 0), json.data.bookCount, '库存分类合计应等于馆藏总数')
  })

  await test('借阅流水列表返回分页结构', async () => {
    const { json } = await get('/api/LendRecord?pageNum=1&pageSize=10&search1=&search2=&search3=')
    assertEqual(json.code, '0', '业务码应为 0')
    assert(Array.isArray(json.data.records), 'records 应为数组')
    assert(json.data.total > 0, '示例数据应包含借阅记录')
  })

  await test('借阅状态列表返回在借记录', async () => {
    const { json } = await get('/api/bookwithuser?pageNum=1&pageSize=10&search1=&search2=&search3=')
    assertEqual(json.code, '0', '业务码应为 0')
    assert(Array.isArray(json.data.records), 'records 应为数组')
  })

  await test('借阅记录插入时补齐缺失时间，保留指定的历史时间', async () => {
    const isbn = 'FILL' + SUFFIX
    const historical = '2020-01-02 03:04:05'
    const fixture = { readerId: 14, isbn, bookname: '自动填充验证', status: '0' }
    try {
      assertEqual((await post('/api/LendRecord', { ...fixture, borrownum: 1 })).json.code, '0', '缺失时间的借阅应可保存')
      assertEqual((await post('/api/LendRecord', { ...fixture, borrownum: 2, lendTime: historical })).json.code, '0', '指定历史时间的借阅应可保存')
      const { json } = await get('/api/LendRecord?search1=' + isbn)
      assert(json.data.records.find(row => row.borrownum === 1).lendTime, '缺失的借阅时间应自动填充')
      assertEqual(json.data.records.find(row => row.borrownum === 2).lendTime, historical, '不得覆盖历史时间')
      const dashboard = await get('/api/dashboard')
      assertEqual(dashboard.json.code, '0', '借阅变更后看板可重新统计')
    } finally {
      await del('/api/LendRecord/' + isbn)
    }
  })

  await test('运行监控提供 Prometheus 序列，只有管理员可以读取', async () => {
    const { json } = await get('/api/monitoring')
    assertEqual(json.code, '0', '管理员可读取监控')
    assertEqual(json.data.rangeMinutes, 15, '最近十五分钟')
    assert(json.data.qps.length > 0, '应返回请求量序列')
    assert(Array.isArray(json.data.averageMs), '应返回耗时序列')
    const adminToken = TOKEN
    try {
      TOKEN = SEED_READER_TOKEN
      assertEqual((await get('/api/monitoring')).status, 403, '普通读者不得读取运行指标')
      assertEqual((await get('/api/monitoring/')).status, 403, '尾斜线路径也应受保护')
    } finally {
      TOKEN = adminToken
    }
  })

  await test('借阅冲突保持在架状态，且仅借阅本人可以归还', async () => {
    const adminToken = TOKEN
    const username = 'loan_' + SUFFIX
    const primaryIsbn = 'L1' + SUFFIX
    const secondaryIsbn = 'L2' + SUFFIX
    const name = '事务验证图书' + SUFFIX
    const books = new Map()
    let readerId
    let readerToken
    const readBook = async isbn => {
      const { json } = await get('/api/book?search1=' + isbn)
      return json.data.records[0]
    }

    try {
      const registration = await post('/api/user/register', { username, password: DEMO_PASSWORD, role: 2 })
      assertEqual(registration.json.code, '0', '临时读者注册')
      const login = await post('/api/user/login', { username, password: DEMO_PASSWORD })
      assertEqual(login.json.code, '0', '临时读者登录')
      readerId = login.json.data.id
      readerToken = login.json.data.token

      for (const isbn of [primaryIsbn, secondaryIsbn]) {
        const created = await post('/api/book', { isbn, name, status: '1', borrownum: 0 })
        assertEqual(created.json.code, '0', '上架测试书')
        books.set(isbn, (await readBook(isbn)).id)
      }

      const first = '/api/book/' + books.get(primaryIsbn)
      const second = '/api/book/' + books.get(secondaryIsbn)
      TOKEN = readerToken
      assertEqual((await put('/api/book', { id: books.get(primaryIsbn), name })).status, 403, '读者不能通用编辑图书')
      assertEqual((await post(first + '/lend')).json.code, '0', '读者借走第一本')
      assertEqual((await post('/api/bookwithuser/renew', { isbn: primaryIsbn })).json.code, '0', '本人可以续借一次')
      assertEqual((await post('/api/bookwithuser/renew', { isbn: primaryIsbn })).json.code, '400', '第二次续借被拒绝')
      assertEqual((await post(second + '/lend')).json.code, '409', '旧表拒绝第二条同名在借记录')
      assertEqual(String((await readBook(secondaryIsbn)).status), '1', '失败的借阅保留在架状态')

      TOKEN = SEED_READER_TOKEN
      assertEqual((await post(first + '/return')).json.code, '409', '其他读者不可归还')
      TOKEN = readerToken
      assertEqual((await post(first + '/return')).json.code, '0', '借阅人归还成功')
      assertEqual(String((await readBook(primaryIsbn)).status), '1', '归还后可借')
      assertEqual((await post(first + '/return')).json.code, '409', '重复归还被拒绝')

      TOKEN = adminToken
      const failedHistory = await get('/api/LendRecord?search1=' + secondaryIsbn)
      assertEqual(failedHistory.json.data.total, 0, '失败借阅没有留下流水')
      const history = await get('/api/LendRecord?search1=' + primaryIsbn)
      assertEqual(history.json.data.total, 1, '成功借还只产生一条流水')
      assertEqual(String(history.json.data.records[0].status), '1', '归还后流水已关闭')
    } finally {
      if (readerToken && books.size) {
        TOKEN = readerToken
        for (const id of books.values()) {
          await post('/api/book/' + id + '/return').catch(() => {})
        }
      }
      TOKEN = adminToken
      for (const [isbn, id] of books) {
        await del('/api/LendRecord/' + isbn)
        await del('/api/book/' + id)
      }
      if (readerId) await del('/api/user/' + readerId)
    }
  })
}

// ---------------------------------------------------------------- 前端路由与静态资源
async function frontSuite() {
  console.log('\n[前端路由与静态资源]')

  await test('根路径返回应用外壳', async () => {
    const res = await fetch(BASE + '/')
    assertEqual(res.status, 200, 'HTTP 200')
    const html = await res.text()
    assert(html.includes('<div id="app">'), '应包含挂载点 <div id="app">')
  })

  await test('直接访问前端路由不会 404（刷新可用）', async () => {
    for (const route of ['/login', '/register', '/dashboard', '/book', '/user', '/person', '/password', '/lendrecord', '/bookwithuser']) {
      const res = await fetch(BASE + route)
      assertEqual(res.status, 200, `${route} 应返回 200`)
    }
  })

  await test('未知路径仍然返回 404，未被兜底吞掉', async () => {
    const res = await fetch(BASE + '/no-such-page-' + SUFFIX)
    assertEqual(res.status, 404, '未知路径应为 404')
  })

  await test('未知 API 返回 404，未被前端兜底吞掉', async () => {
    // 带上 token：登录态下未知 API 仍应是 404，而不是被 SpaController 兜成首页
    const { status } = await api('GET', '/api/no-such-api')
    assertEqual(status, 404, '未知 API 应为 404')
  })

  await test('未登录访问业务接口返回 401', async () => {
    // 裸请求、不带 token，验证 Spring Security 确实拦住了
    const res = await fetch(BASE + '/api/book?pageNum=1&pageSize=1&search1=&search2=&search3=')
    assertEqual(res.status, 401, '未带 token 应返回 401')
    const body = await res.json()
    assertEqual(body.code, '401', '响应体应使用统一的 Result 结构')
  })

  await test('index.html 引用的 js/css 全部可访问', async () => {
    const html = await (await fetch(BASE + '/')).text()
    const assets = [...html.matchAll(/(?:href|src)="(\/[^"]+\.(?:js|css))"/g)].map(m => m[1])
    assert(assets.length >= 2, '应至少引用 2 个静态资源')
    const bad = []
    for (const a of assets) {
      const r = await fetch(BASE + a)
      if (r.status !== 200) bad.push(`${a} -> ${r.status}`)
    }
    assertEqual(bad.length, 0, '存在无法访问的静态资源：' + bad.join(', '))
  })
}

// ---------------------------------------------------------------- 执行
console.log(`图书馆管理系统 API 测试 @ ${BASE}`)

// 先登录拿管理员 token：接入 Spring Security 后，除登录/注册外的接口都要带
const bootLogin = await api('POST', '/api/user/login', { username: ADMIN_NAME, password: DEMO_PASSWORD })
if (bootLogin.json && bootLogin.json.code === '0' && bootLogin.json.data && bootLogin.json.data.token) {
  TOKEN = bootLogin.json.data.token
  console.log('已获取管理员 token')
} else {
  console.error('获取管理员 token 失败：', JSON.stringify(bootLogin).slice(0, 200))
  process.exit(2)
}

try {
  await authSuite()
  await bookSuite()
  await lendSuite()
  await frontSuite()
} catch (e) {
  console.error('\n测试执行中断：', e.message)
  process.exit(2)
}

console.log(`\n结果：${passed} 项通过，${failures.length} 项失败`)
if (failures.length) {
  console.log('\n失败清单：')
  failures.forEach((f, i) => console.log(`${i + 1}. ${f.name}\n   ${f.message}`))
  process.exit(1)
}
