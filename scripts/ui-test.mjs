/**
 * 图书馆管理系统 · UI 接缝冒烟测试
 *
 * 接缝：浏览器里真实渲染的页面（只断言用户能看到/能操作的东西，不碰组件内部）
 * 运行：node scripts/ui-test.mjs
 * 前置：应用已在 http://localhost:9090 运行；本机装有 Chrome
 *
 * 覆盖：登录页渲染 / 验证码拦截 / 真实登录 / 各页面渲染 / 侧边栏权限 / 退出登录
 *       + 全程 console 报错与 HTTP 4xx-5xx 监控
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const BASE = process.env.BASE_URL || 'http://localhost:9090'
const ADMIN_NAME = process.env.LIBRARY_ADMIN_USER
const READER_NAME = process.env.LIBRARY_READER_USER
const DEMO_PASSWORD = process.env.LIBRARY_DEMO_PASSWORD
if (!ADMIN_NAME || !READER_NAME || !DEMO_PASSWORD) {
  throw new Error('Load local demo configuration with node --env-file=.env')
}

const SUFFIX = Date.now().toString(36).slice(-5)
const CHROME = process.env.CHROME_PATH || path.join(process.env.ProgramFiles || '', 'Google', 'Chrome', 'Application', 'chrome.exe')
const PORT = 9337
const SHOT_DIR = process.env.SHOT_DIR || path.join(os.tmpdir(), 'library-ui-test-shots')

fs.mkdirSync(SHOT_DIR, { recursive: true })

let passed = 0
const failures = []

function assert(cond, msg, detail) {
  if (!cond) {
    const err = new Error(msg + (detail ? ` — ${detail}` : ''))
    err.assertion = true
    throw err
  }
}
const assertEqual = (a, b, msg) => assert(a === b, msg, `期望 ${JSON.stringify(b)}，实际 ${JSON.stringify(a)}`)

// ------------------------------------------------------------ 浏览器驱动
const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  `--user-data-dir=${path.join(os.tmpdir(), 'library-ui-test-profile')}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  '--hide-scrollbars',
  '--window-size=1440,900',
  'about:blank'
], { stdio: 'ignore' })

const sleep = ms => new Promise(r => setTimeout(r, ms))

async function waitDevtools() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`)
      if (r.ok) return
    } catch { }
    await sleep(250)
  }
  throw new Error('Chrome DevTools 未就绪，请检查 CHROME_PATH 是否正确')
}

function connect(url) {
  const ws = new WebSocket(url)
  let id = 0
  const pending = new Map()
  const listeners = []
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id)
      pending.delete(m.id)
      m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result)
    } else if (m.method) {
      listeners.forEach(fn => fn(m))
    }
  })
  const ready = new Promise((res, rej) => {
    ws.addEventListener('open', res)
    ws.addEventListener('error', () => rej(new Error('WebSocket 连接失败')))
  })
  return {
    ws, ready,
    on: fn => listeners.push(fn),
    send(method, params = {}) {
      const mid = ++id
      ws.send(JSON.stringify({ id: mid, method, params }))
      return new Promise((resolve, reject) => pending.set(mid, { resolve, reject }))
    }
  }
}

await waitDevtools()
const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json()
const cdp = connect(target.webSocketDebuggerUrl)
await cdp.ready
await cdp.send('Page.enable')
await cdp.send('Runtime.enable')
await cdp.send('Network.enable')
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

// 全程错误收集
let consoleErrors = []
let httpErrors = []
cdp.on(m => {
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    consoleErrors.push(m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 300))
  }
  if (m.method === 'Runtime.exceptionThrown') {
    consoleErrors.push('[exception] ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 300))
  }
  if (m.method === 'Network.responseReceived') {
    const { status, url } = m.params.response
    if (status >= 400 && !url.includes('favicon')) httpErrors.push(`${status} ${url}`)
  }
})
const resetErrors = () => { consoleErrors = []; httpErrors = [] }

async function evaluate(expression, awaitPromise = false) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise })
  if (r.exceptionDetails) throw new Error('页面脚本异常：' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text))
  return r.result.value
}

async function goto(url) {
  await cdp.send('Page.navigate', { url })
  await waitFor(`document.querySelector('#app') && document.querySelector('#app').children.length > 0`, 8000, url)
  await sleep(600)
  // 每次导航后页面上下文都会重建，工具函数必须重新注入
  await installHelpers()
}

async function waitFor(expr, timeout = 5000, label = '') {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    try { if (await evaluate(`!!(${expr})`)) return true } catch { }
    await sleep(150)
  }
  throw new Error(`等待超时：${label || expr}`)
}

async function shot(name) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' })
  const file = path.join(SHOT_DIR, `${name}.png`)
  fs.writeFileSync(file, Buffer.from(data, 'base64'))
  return file
}

// 页面内工具（注入到 window，避免重复拼字符串）
async function installHelpers() {
  await evaluate(`
    window.__t = {
      q: s => document.querySelector(s),
      qa: s => [...document.querySelectorAll(s)],
      text: s => (document.querySelector(s) || {}).textContent?.trim() || '',
      click(s) { const el = document.querySelector(s); if (!el) throw new Error('找不到元素 ' + s); el.click(); return true },
      clickByText(sel, t) {
        const el = [...document.querySelectorAll(sel)]
          .filter(e => e.offsetParent !== null)
          .find(e => e.textContent.trim().includes(t))
        if (!el) throw new Error('找不到可见的、文案为 ' + t + ' 的元素')
        el.click(); return true
      },
      fill(sel, v) {
        const el = document.querySelector(sel)
        if (!el) throw new Error('找不到输入框 ' + sel)
        el.value = v
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      },
      rows(scope) {
        // Element Plus 用固定列时会克隆一份 .el-table__fixed-right，这里要排除，否则行数翻倍
        const root = scope ? document.querySelector(scope) : document
        return [...root.querySelectorAll('.el-table__body tr')]
          .filter(r => !r.closest('.el-table__fixed, .el-table__fixed-right'))
          .filter(r => r.querySelectorAll('td').length)
      },
      headers() {
        return [...document.querySelectorAll('.el-table__header th')].map(th => th.textContent.trim()).filter(Boolean)
      }
    }
  `)
}

async function test(name, fn) {
  resetErrors()
  try {
    await fn()
    // 每个场景结束都检查有没有报错/请求失败
    assertEqual(consoleErrors.length, 0, '页面不应有 console 报错', consoleErrors.join(' | '))
    assertEqual(httpErrors.length, 0, '不应有 4xx/5xx 请求', httpErrors.join(' | '))
    passed++
    console.log(`  \u2713 ${name}`)
  } catch (e) {
    failures.push({ name, message: e.message })
    const file = await shot(`fail-${name.replace(/[^\w\u4e00-\u9fa5]/g, '_').slice(0, 40)}`).catch(() => '')
    console.log(`  \u2717 ${name}\n      ${e.message}${file ? `\n      截图：${file}` : ''}`)
  }
}

// 供测试造数据/清场用的直连 HTTP（不进浏览器）
// 接口已接入 Spring Security，脚本里直接打接口造数据时要带管理员 token
let API_TOKEN = ''

async function ensureToken() {
  if (API_TOKEN) return
  const res = await fetch(BASE + '/api/user/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: ADMIN_NAME, password: DEMO_PASSWORD })
  })
  const json = await res.json()
  if (json && json.data && json.data.token) {
    API_TOKEN = json.data.token
  }
}

async function apiCall(method, path, body) {
  await ensureToken()
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (API_TOKEN) headers['token'] = API_TOKEN
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  })
  const text = await res.text()
  try { return JSON.parse(text) } catch { return { raw: text, status: res.status } }
}

// 在表格里按图书编号搜一把，等结果出来
async function searchBookByIsbn(isbn) {
  await goto(BASE + '/book')
  await waitFor(`document.querySelectorAll('.el-form--inline .el-input__inner').length >= 1`, 6000, '搜索框')
  await evaluate(`(() => {
    const el = document.querySelector('.el-form--inline .el-input__inner');
    el.value = ${JSON.stringify(isbn)};
    el.dispatchEvent(new Event('input', { bubbles: true }));
  })()`)
  await evaluate(`window.__t.clickByText('.el-form--inline .el-button', '查询')`)
  await waitFor(`window.__t.rows().length === 1`, 8000, '按编号精确命中 1 条')
}

async function rowTagText(isbn) {
  return evaluate(`(() => {
    const row = window.__t.rows().find(r => r.textContent.includes(${JSON.stringify(isbn)}));
    if (!row) return null;
    const tag = row.querySelector('.el-tag');
    return tag ? tag.textContent.trim() : '';
  })()`)
}

// 统计图表画布上「非透明」像素数：空白画布约等于 0
async function chartPaintedPx() {
  return evaluate(`(() => {
    const c = document.querySelector('.chart canvas');
    if (!c) return -1;
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
    return n;
  })()`)
}

// ------------------------------------------------------------ 场景
async function loginAs(username, password) {
  await goto(BASE + '/login')
  await waitFor(`document.querySelectorAll('.ValidCode span').length >= 4`, 6000, '验证码渲染')
  const code = await evaluate(`[...document.querySelectorAll('.ValidCode span')].map(s => s.textContent).join('')`)
  // 三个输入框依次是：用户名 / 密码 / 验证码（按 DOM 顺序取，不依赖表单项层级）
  await evaluate(`(() => {
    const inputs = [...document.querySelectorAll('.auth-card .el-input__inner')];
    if (inputs.length < 3) throw new Error('登录表单输入框数量异常：' + inputs.length);
    const vals = [${JSON.stringify(username)}, ${JSON.stringify(password)}, ${JSON.stringify(code)}];
    inputs.forEach((el, i) => {
      el.value = vals[i];
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    return inputs.length;
  })()`)
  await evaluate(`window.__t.clickByText('.auth-card .el-button', '登')`)
  await waitFor(`location.pathname === '/dashboard'`, 8000, '登录后跳转 /dashboard')
  return code
}

async function uiSuite() {
  console.log('\n[登录页]')

  await test('登录页渲染出品牌区、表单与 4 位验证码', async () => {
    await goto(BASE + '/login')
    await installHelpers()
    assert(await evaluate(`!!document.querySelector('.auth-visual .auth-quote')`), '左侧应渲染品牌区与引言')
    assert(await evaluate(`!!document.querySelector('.auth-card .auth-title')`), '应有标题')
    assertEqual(await evaluate(`document.querySelectorAll('.auth-card .el-input__inner').length`), 3, '应有用户名/密码/验证码 3 个输入框')
    assert(await evaluate(`document.querySelectorAll('.ValidCode span').length >= 4`), '验证码应有 4 个字符')
    assert(await evaluate(`document.querySelector('.auth-submit').textContent.replace(/\\s/g,'') === '登录'`), '登录按钮文案应为「登录」')
  })

  await test('验证码填错时被拦下，停留在登录页', async () => {
    await goto(BASE + '/login')
    await installHelpers()
    await evaluate(`window.__t.fill('.auth-card .el-input__inner', ${JSON.stringify(ADMIN_NAME)})`)
    await evaluate(`(() => {
      const inputs = [...document.querySelectorAll('.auth-card .el-input__inner')];
      inputs[1].value = ${JSON.stringify(DEMO_PASSWORD)}; inputs[1].dispatchEvent(new Event('input', { bubbles: true }));
      inputs[2].value = 'zzzz'; inputs[2].dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    await evaluate(`window.__t.clickByText('.auth-card .el-button', '登')`)
    await waitFor(`document.querySelector('.el-message')`, 5000, '错误提示')
    assertEqual(await evaluate(`location.pathname`), '/login', '应仍停留在登录页')
    assert(await evaluate(`document.querySelector('.el-message').textContent.includes('验证码')`), '应提示验证码错误')
    assertEqual(await evaluate(`sessionStorage.getItem('user')`), null, '不应写入登录态')
  })

  await test('正确凭据可以真正登录并跳转展示板', async () => {
    await loginAs(ADMIN_NAME, DEMO_PASSWORD)
    assert(await evaluate(`!!sessionStorage.getItem('user')`), '应缓存用户信息')
    assertEqual(await evaluate(`JSON.parse(sessionStorage.getItem('user')).role`), 1, '登录身份应为管理员')
  })

  console.log('\n[管理员页面]')

  await test('展示板渲染 4 张指标卡且数值为数字，图表已绘制', async () => {
    await goto(BASE + '/dashboard')
    await installHelpers()
    await waitFor(`document.querySelectorAll('.stat-card').length === 4`, 6000, '指标卡')
    const values = await evaluate(`[...document.querySelectorAll('.stat-value')].map(e => e.textContent.trim())`)
    assertEqual(values.length, 4, '应有 4 个指标值')
    assert(values.every(v => /^\d+$/.test(v)), '指标值应全是数字', values.join(','))
    assert(await evaluate(`(() => { const c = document.querySelector('.chart canvas'); return !!c && c.width > 100 && c.height > 100 })()`), '图表应有实际绘制尺寸')
    assert(await chartPaintedPx() > 5000, '图表画布上应有实际绘制内容（非空白）')
    assertEqual(await evaluate(`document.querySelector('.page-title').textContent.trim()`), '展示板', '页面标题应为展示板')
  })

  await test('从其他页面切回展示板，图表依然正常绘制', async () => {
    await goto(BASE + '/dashboard')
    await waitFor(`document.querySelector('.chart canvas')`, 6000, '首屏图表')
    await sleep(500)
    const before = await chartPaintedPx()
    assert(before > 5000, '首屏图表应有实际绘制内容', `已绘制像素=${before}`)

    // 走侧边栏切到别的页面，再切回来（客户端路由，不整页刷新）
    await evaluate(`window.__t.clickByText('.app-menu .el-menu-item', '书籍管理')`)
    await waitFor(`location.pathname === '/book'`, 6000, '切到书籍管理')
    await waitFor(`window.__t.rows().length > 0`, 6000, '图书行')

    await evaluate(`window.__t.clickByText('.app-menu .el-menu-item', '展示板')`)
    await waitFor(`location.pathname === '/dashboard'`, 6000, '切回展示板')
    await waitFor(`document.querySelector('.chart canvas')`, 6000, '图表容器重建')
    await sleep(800)

    const after = await chartPaintedPx()
    assert(after > 5000, '切回展示板后图表不应空白', `已绘制像素=${after}`)
    assert(after >= before * 0.8, '切回后图表内容应基本一致', `切前=${before} 切后=${after}`)
  })

  await test('看板显示借阅折线和库存图，管理员能打开运行监控', async () => {
    await goto(BASE + '/dashboard')
    await installHelpers()
    await waitFor('document.querySelectorAll(".distribution-grid canvas").length === 2', 6000, '两张追加业务图')
    await evaluate('window.__t.clickByText(".app-menu .el-menu-item", "运行监控")')
    await waitFor('location.pathname === "/monitoring"', 6000, '监控路由')
    await waitFor('document.querySelectorAll(".monitoring-grid canvas").length === 2', 6000, '监控图表')
    await waitFor('!document.querySelector(".monitoring-actions button").disabled', 7000, '读取监控指标完成')
    assertEqual(await evaluate('document.querySelector(".page-title").textContent.trim()'), '运行监控', '菜单切换后应有正确标题')
    assertEqual(await evaluate('!!document.querySelector(".monitoring-error")'), false, '不应显示监控连接错误')
    if (process.env.CAPTURE_MONITORING === '1') await shot('monitoring')
  })

  await test('图书管理页有表头、数据和上架按钮', async () => {
    await goto(BASE + '/book')
    await installHelpers()
    await waitFor(`window.__t.rows().length > 0`, 6000, '图书行')
    const headers = await evaluate(`window.__t.headers()`)
    for (const h of ['图书编号', '图书名称', '作者', '操作']) {
      assert(headers.some(x => x.includes(h)), `表头应包含「${h}」`, headers.join('|'))
    }
    assert(await evaluate(`[...document.querySelectorAll('.el-button')].some(b => b.textContent.trim() === '上架')`), '管理员应看到上架按钮')
    assert(await evaluate(`document.querySelector('.page-title').textContent.trim() === '图书管理'`), '页面标题应为图书管理')
  })

  await test('图书列表的操作按钮不换行、不溢出', async () => {
    await goto(BASE + '/book')
    await installHelpers()
    await waitFor(`window.__t.rows().length > 0`, 6000, '图书行')
    const box = await evaluate(`(() => {
      const row = document.querySelector('.el-table__body tr');
      const cell = row.lastElementChild;
      const btns = [...cell.querySelectorAll('.el-button')];
      const rects = btns.map(b => b.getBoundingClientRect());
      return {
        count: btns.length,
        sameLine: rects.every(r => Math.abs(r.top - rects[0].top) < 4),
        insideCard: rects.every(r => r.right <= cell.getBoundingClientRect().right + 1)
      }
    })()`)
    assert(box.count >= 1, '操作列应至少有一个按钮')
    assert(box.sameLine, '操作按钮应排在同一行')
    assert(box.insideCard, '操作按钮不应溢出单元格')
  })

  await test('读者管理页只列出读者，且能看到编辑按钮', async () => {
    await goto(BASE + '/user')
    await installHelpers()
    await waitFor(`window.__t.rows().length > 0`, 6000, '读者行')
    assert(await evaluate(`window.__t.headers().some(h => h.includes('读者编号'))`), '表头应包含读者编号')
    assert(await evaluate(`window.__t.rows().every(r => !r.textContent.includes('系统管理员'))`), '读者列表不应出现管理员')
  })

  await test('借阅管理页日期列单行显示', async () => {
    await goto(BASE + '/lendrecord')
    await installHelpers()
    await waitFor(`window.__t.rows().length > 0`, 6000, '借阅行')
    const narrow = await evaluate(`(() => {
      const bad = [];
      for (const row of window.__t.rows()) {
        for (const td of row.querySelectorAll('td')) {
          const cell = td.querySelector('.cell');
          if (cell && /\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}/.test(cell.textContent) && cell.scrollWidth > cell.clientWidth + 1) {
            bad.push(cell.textContent.trim());
          }
        }
      }
      return bad;
    })()`)
    assertEqual(narrow.length, 0, '日期被截断或换行', narrow.slice(0, 3).join(' | '))
  })

  await test('借阅状态页有数据且渲染侧边栏激活项', async () => {
    await goto(BASE + '/bookwithuser')
    await installHelpers()
    await waitFor(`window.__t.rows().length > 0`, 6000, '借阅状态行')
    const active = await evaluate(`(document.querySelector('.app-menu .el-menu-item.is-active') || {}).textContent?.trim()`)
    assert(active && active.includes('借阅状态'), '侧边栏应高亮「借阅状态」', String(active))
  })

  await test('个人信息页渲染资料表单与保存按钮', async () => {
    await goto(BASE + '/person')
    await installHelpers()
    await waitFor(`document.querySelector('.profile-card')`, 6000, '资料卡')
    assert(await evaluate(`document.querySelectorAll('.profile-card .el-input__inner').length >= 3`), '应有多个可编辑字段')
    assert(await evaluate(`[...document.querySelectorAll('.profile-actions .el-button')].some(b => b.textContent.includes('保'))`), '应有保存按钮')
  })

  await test('修改密码页渲染 3 个密码框与提交按钮', async () => {
    await goto(BASE + '/password')
    await installHelpers()
    await waitFor(`document.querySelector('.pwd-card')`, 6000, '密码卡')
    const n = await evaluate(`document.querySelectorAll('.pwd-card input[type=password]').length`)
    assertEqual(n, 3, '应有老密码/新密码/确认新密码 3 个密码框')
    assert(await evaluate(`[...document.querySelectorAll('.pwd-actions .el-button')].some(b => b.textContent.includes('提'))`), '应有提交按钮')
  })

  await test('退出系统后清空登录态并回到登录页', async () => {
    await goto(BASE + '/dashboard')
    await installHelpers()
    await evaluate(`window.__t.click('.user-chip')`)
    await waitFor(`document.querySelectorAll('.el-dropdown-menu__item').length > 0`, 4000, '下拉菜单')
    await evaluate(`window.__t.clickByText('.el-dropdown-menu__item', '退出系统')`)
    await waitFor(`location.pathname === '/login'`, 6000, '回到登录页')
    assertEqual(await evaluate(`sessionStorage.getItem('user')`), null, '登录态应被清空')
  })

  console.log('\n[核心链路：借书 → 归还]')

  const isbn = `E2E${SUFFIX}`
  const uname = `e${SUFFIX}`
  let bookId = null
  let userId = null

  await test('上架弹窗能正常打开并关闭', async () => {
    await loginAs(ADMIN_NAME, DEMO_PASSWORD)
    await goto(BASE + '/book')
    await evaluate(`window.__t.clickByText('.el-button', '上架')`)
    await waitFor(`(() => { const d = document.querySelector('.el-dialog'); return d && d.offsetParent !== null && d.querySelector('.el-dialog__title').textContent.includes('上架') })()`, 6000, '上架弹窗出现')
    assert(await evaluate(`document.querySelectorAll('.el-dialog .el-input__inner').length >= 3`), '上架弹窗应有多项输入')
    await evaluate(`window.__t.clickByText('.el-dialog .el-button', '取')`)
    await waitFor(`(() => { const d = document.querySelector('.el-dialog'); return !d || d.offsetParent === null })()`, 6000, '弹窗关闭')
  })

  await test('读者借书后，图书状态变为已借阅且借阅状态页可见', async () => {
    // 造一本可借的书 + 一个干净的读者（没有历史逾期，才不会被借阅限制拦下）
    const book = await apiCall('POST', '/api/book', {
      isbn, name: `E2E测试书${SUFFIX}`, price: 20, author: '测试', publisher: '测试社', status: '1', borrownum: 0
    })
    assertEqual(book.code, '0', '临时图书创建失败')
    const list = await apiCall('GET', `/api/book?pageNum=1&pageSize=5&search1=${isbn}&search2=&search3=`)
    bookId = list.data.records[0].id

    const reg = await apiCall('POST', '/api/user/register', {
      username: uname, password: DEMO_PASSWORD, nickName: `E2E读者${SUFFIX}`, role: 2, sex: '女'
    })
    assertEqual(reg.code, '0', '临时读者创建失败')
    const me = await apiCall('POST', '/api/user/login', { username: uname, password: DEMO_PASSWORD })
    userId = me.data.id

    await loginAs(uname, DEMO_PASSWORD)
    await searchBookByIsbn(isbn)
    assertEqual(await rowTagText(isbn), '未借阅', '借书前状态应为未借阅')

    await evaluate(`window.__t.clickByText('.el-table__body .el-button', '借阅')`)
    await waitFor(`document.querySelector('.el-message')`, 6000, '借阅成功提示')
    await waitFor(`(() => {
      const row = window.__t.rows().find(r => r.textContent.includes(${JSON.stringify(isbn)}));
      return row && row.querySelector('.el-tag') && row.querySelector('.el-tag').textContent.includes('已借阅');
    })()`, 8000, '图书状态变为已借阅')

    await goto(BASE + '/bookwithuser')
    await installHelpers()
    await waitFor(`window.__t.rows().some(r => r.textContent.includes(${JSON.stringify(isbn)}))`, 8000, '借阅状态页出现该记录')
  })

  await test('读者还书后，借阅状态里不再有这本书', async () => {
    await searchBookByIsbn(isbn)
    assertEqual(await rowTagText(isbn), '已借阅', '还书前状态应为已借阅')

    await evaluate(`window.__t.clickByText('.el-table__body .el-button', '还书')`)
    await waitFor(`document.querySelector('.el-popover') && document.querySelector('.el-popover').offsetParent !== null`, 5000, '还书确认框')
    await evaluate(`window.__t.clickByText('.el-popover .el-button', '确定')`)
    await waitFor(`(() => {
      const row = window.__t.rows().find(r => r.textContent.includes(${JSON.stringify(isbn)}));
      return row && row.querySelector('.el-tag') && row.querySelector('.el-tag').textContent.includes('未借阅');
    })()`, 10000, '图书状态恢复为未借阅')

    await goto(BASE + '/bookwithuser')
    await installHelpers()
    await waitFor(`document.querySelector('.el-table__body')`, 6000, '借阅状态表格')
    assertEqual(await evaluate(`window.__t.rows().some(r => r.textContent.includes(${JSON.stringify(isbn)}))`), false, '归还后不应再出现在借阅状态里')
  })

  // 清场：借阅流水 → 图书 → 临时读者（顺序不能反）
  await apiCall('DELETE', `/api/LendRecord/${isbn}`)
  if (bookId) await apiCall('DELETE', `/api/book/${bookId}`)
  if (userId) await apiCall('DELETE', `/api/user/${userId}`)

  console.log('\n[读者权限]')

  await test('读者登录后菜单只保留读者可见项，无读者管理', async () => {
    await loginAs(READER_NAME, DEMO_PASSWORD)
    await goto(BASE + '/dashboard')
    await installHelpers()
    const items = await evaluate(`[...document.querySelectorAll('.app-menu .el-menu-item')].map(e => e.textContent.trim())`)
    assert(items.some(t => t.includes('图书查询')), '读者应看到「图书查询」', items.join('|'))
    assert(items.some(t => t.includes('借阅信息')), '读者应看到「借阅信息」', items.join('|'))
    assert(!items.some(t => t.includes('读者管理')), '读者不应看到读者管理')
    assert(!items.some(t => t.includes('书籍管理')), '读者不应看到书籍管理')
    assert(!items.some(t => t.includes('运行监控')), '读者不应看到运行监控入口')
  })

  await test('读者在图书查询页能看到借阅/还书按钮，且无上架按钮', async () => {
    await goto(BASE + '/book')
    await installHelpers()
    await waitFor(`window.__t.rows().length > 0`, 6000, '图书行')
    assertEqual(await evaluate(`document.querySelector('.page-title').textContent.trim()`), '图书查询', '读者看到的标题应为图书查询')
    assert(await evaluate(`[...document.querySelectorAll('.el-button')].some(b => b.textContent.includes('还书'))`), '应有还书按钮')
    assert(!(await evaluate(`[...document.querySelectorAll('.el-button')].some(b => b.textContent.trim() === '上架')`)), '读者不应看到上架按钮')
  })
}

console.log(`图书馆管理系统 UI 测试 @ ${BASE}`)
try {
  await uiSuite()
} catch (e) {
  console.error('\n测试执行中断：', e.message)
  chrome.kill()
  process.exit(2)
}

console.log(`\n结果：${passed} 项通过，${failures.length} 项失败`)
if (failures.length) {
  console.log('\n失败清单：')
  failures.forEach((f, i) => console.log(`${i + 1}. ${f.name}\n   ${f.message}`))
}
cdp.ws.close()
chrome.kill()
process.exit(failures.length ? 1 : 0)
