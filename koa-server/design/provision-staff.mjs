import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import dotenv from 'dotenv'
import { staff } from '../../shared/feedback/staff.ts'

export function makeCredentials() {
  return staff.map(({ name, team, job, grade }) => ({
    username: name,
    team,
    job,
    grade,
    password: randomBytes(18).toString('base64url')
  }))
}

export async function provisionStaff(api, adminToken, accounts) {
  async function request(route, token, body) {
    const response = await fetch(api + route, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: 'Bearer ' + token })
      },
      body: body && JSON.stringify(body)
    })
    const result = await response.json()
    if (result.code !== 200) throw Error(route + ' · ' + result.message)
    return result.data
  }
  const departments = await request('/department/tree', adminToken)
  let created = 0
  for (const person of accounts) {
    const { username, password, team, job, grade } = person
    let department = departments.find((item) => item.name === team)
    if (!department) {
      department = await request('/department', adminToken, { name: team, level: 0 })
      departments.push(department)
    }
    const result = await request('/account?search=' + encodeURIComponent(username), adminToken)
    if (!result.items.some((a) => a.username === username)) {
      await request('/register', adminToken, {
        username,
        name: username,
        feedbackStaffId: staff.find(member => member.name === username).id,
        password,
        role: 'user',
        status: 'active',
        department: department._id,
        job,
        grade
      })
      created++
    }
    const login = await request('/login', null, { username, password })
    assert.ok(
      login.role === 'user' && login.department === department._id,
      username + ' 账号角色或部门不匹配'
    )
    const { viewer } = await request('/feedback/workspace', login.token)
    assert.deepEqual(viewer, { username, staffName: username, admin: false })
  }
  return created
}

async function local() {
  const config = dotenv.parse(await readFile(new URL('../.env.development', import.meta.url)))
  const api = 'http://127.0.0.1:' + Number(config.PORT)
  const response = await fetch(api + '/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: config.ADMIN_PASSWORD })
  })
  const login = await response.json()
  if (!login.data?.token) throw Error('本机管理员登录失败')
  const dir = path.join(process.env.LOCALAPPDATA || homedir(), 'CustomerFeedback')
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const file = path.join(dir, 'staff-accounts.json')
  // Save before registration so a partial run can resume with the same passwords.
  try {
    await writeFile(file, JSON.stringify(makeCredentials(), null, 2) + '\n', {
      flag: 'wx',
      mode: 0o600
    })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
  const accounts = JSON.parse(await readFile(file, 'utf8'))
  assert.deepEqual(
    accounts.map((p) => p.username),
    staff.map((s) => s.name)
  )
  const created = await provisionStaff(api, login.data.token, accounts)
  console.log('新增 ' + created + '，已验证 ' + accounts.length + ' 个员工账号。账号清单 ' + file)
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  local().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
