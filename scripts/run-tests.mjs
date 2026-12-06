/**
 * 一键回归：先跑 API 接缝，再跑 UI 接缝
 * 用法：node scripts/run-tests.mjs
 * 退出码：0 全绿；1 有失败
 */
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

function run(name, script) {
  return new Promise(resolve => {
    console.log(`\n${'='.repeat(56)}\n${name}\n${'='.repeat(56)}`)
    const p = spawn(process.execPath, [path.join(here, script)], { stdio: 'inherit' })
    p.on('exit', code => resolve(code === 0))
  })
}

const apiOk = await run('API 接缝测试', 'api-test.mjs')
const uiOk = await run('UI 接缝测试', 'ui-test.mjs')

console.log(`\n${'='.repeat(56)}`)
console.log(apiOk && uiOk ? '全部通过 ✓' : `存在失败 — API: ${apiOk ? '通过' : '失败'}，UI: ${uiOk ? '通过' : '失败'}`)
process.exit(apiOk && uiOk ? 0 : 1)
