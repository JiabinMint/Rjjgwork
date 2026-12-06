import { randomBytes } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'

const file = new URL('../.env', import.meta.url)
if (existsSync(file)) {
  console.log('已保留现有 .env。')
} else {
  const hex = bytes => randomBytes(bytes).toString('hex')
  const configuration = {
    LIBRARY_MYSQL_PASSWORD: hex(24),
    LIBRARY_REDIS_PASSWORD: hex(24),
    LIBRARY_ADMIN_USER: 'admin_' + hex(3),
    LIBRARY_READER_USER: 'reader_' + hex(3),
    LIBRARY_DEMO_PASSWORD: hex(8)
  }
  const contents = Object.entries(configuration).map(([key, value]) => key + '=' + value).join('\n')
  writeFileSync(file, contents + '\n', { flag: 'wx', mode: 0o600 })
  console.log('已生成本地 .env。可在文件中查看本次初始化的演示账号。')
}
