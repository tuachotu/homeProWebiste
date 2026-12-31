const { chromium } = require('playwright-core'),
  assert = require('node:assert/strict')
;(async () => {
  Object.assign(process.env, {
    VITE_FIREBASE_API_KEY: 'fixture',
    VITE_FIREBASE_PROJECT_ID: 'fixture',
    VITE_FIREBASE_APP_ID: 'fixture',
    VITE_FIREBASE_AUTH_DOMAIN: 'fixture.invalid',
  })
  const { createServer } = await import('vite')
  const server = await createServer({ envFile: false })
  const browser = await chromium.launch({
    headless: true,
    args: process.env.QA_SINGLE_PROCESS
      ? ['--single-process', '--no-zygote']
      : [],
  })
  const page = await browser.newPage({ viewport: { width: 1160, height: 820 } })
  page.setDefaultTimeout(4500)
  const id = (n) => '00000000-0000-4000-8000-00000000000' + n
  const owner = { id: id(1), name: 'Demo Homeowner', roleType: 'HO' }
  let expire = false,
    badLogin = false,
    refreshCount = 0
  let role = 'AD,HO',
    users = [],
    homes = [],
    items = [],
    blocked = false,
    photos = {},
    fail = false
  const enc = (x) => Buffer.from(JSON.stringify(x)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const token =
    enc({ alg: 'none' }) +
    '.' +
    enc({ sub: 'demo', iat: now, exp: now + 3600, auth_time: now }) +
    '.demo'
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', async (r) => {
    const req = r.request(),
      u = new URL(req.url()),
      p = u.pathname,
      m = req.method()
    if (u.origin === 'http://localhost:3000') return r.continue()
    const reply = (json, status = 200) =>
      r.fulfill({
        status,
        json,
        headers: { 'access-control-allow-origin': 'http://localhost:3000' },
      })
    if (u.hostname === 'securetoken.googleapis.com') {
      refreshCount++
      return reply({
        access_token: token,
        expires_in: '3600',
        refresh_token: 'fixture',
      })
    }
    if (badLogin && p.endsWith(':signInWithPassword'))
      return reply({ error: { message: 'INVALID_LOGIN_CREDENTIALS' } }, 400)
    if (p.endsWith(':signInWithPassword'))
      return reply({
        idToken: token,
        refreshToken: 'fixture',
        expiresIn: '3600',
        localId: 'demo',
      })
    if (p.endsWith(':lookup'))
      return reply({
        users: [
          {
            localId: 'demo',
            email: 'admin@example.invalid',
            emailVerified: true,
          },
        ],
      })
    if (u.port !== '2107') return r.abort()
    if (req.headers().authorization !== 'Bearer ' + token) errors.push('bearer')
    if (p === '/api/users/login') return reply({ ...owner, roleType: role })
    if (p === '/api/users') {
      if (expire) return reply({}, 401)
      if (fail) return reply({}, 500)
      if (m === 'GET') return reply(users)
      assert.deepEqual(req.postDataJSON(), { firebaseUid: 'fixture' })
      users.push(owner)
      return reply(owner, 201)
    }
    if (p.endsWith('/users/' + id(1))) return reply(owner)
    if (p === '/api/homes') {
      if (m === 'GET') return reply(homes)
      const b = req.postDataJSON()
      assert.equal(b.userId, id(1))
      assert.equal(b.metadata.type, 'House')
      homes.push({
        id: id(2),
        name: b.name,
        address: b.address,
        role: 'owner',
        stats: { total_items: 0, total_photos: 0, emergency_items: 0 },
      })
      return reply(homes[0], 201)
    }
    if (blocked) return reply({}, 403)
    if (p.endsWith('/items')) {
      if (m === 'GET') return reply(items)
      const b = req.postDataJSON()
      assert.equal(b.itemType, 'appliance')
      items.push({
        name: b.name,
        id: id(3),
        type: b.itemType,
        data: JSON.parse(b.data),
        is_emergency: b.isEmergency,
      })
      homes[0].stats.total_items = 1
      return reply(items[0], 201)
    }
    if (p === '/api/photos') {
      if (m === 'GET') return reply(photos[u.search] || [])
      assert.ok(req.postDataBuffer().includes('name="photo"'))
      photos[u.search] = [
        {
          url: 'http://localhost:3000/favicon.png',
          file_name: 'Demo photo',
          id: id(4),
        },
      ]
      return reply({}, 201)
    }
    if (m === 'DELETE') {
      if (p.includes('/items/')) items = []
      else homes = []
      return r.fulfill({
        status: 204,
        headers: { 'access-control-allow-origin': '*' },
      })
    }
    errors.push(p)
    return r.abort()
  })
  const txt = (t) => page.getByText(t, { exact: true }),
    see = async (t) => txt(t).first().waitFor(),
    click = (t) => txt(t).first().click(),
    fill = (n, v) => page.locator('[name="' + n + '"]').fill(v)
  const shot = async (name) => {
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    if (process.env.QA_SCREENSHOTS)
      await page.screenshot({
        path: process.env.QA_SCREENSHOTS + '/' + name + '.png',
        fullPage: true,
      })
  }
  async function login() {
    await fill('email', 'admin@example.invalid')
    await fill('password', 'fixture-only')
    await page.getByRole('button', { name: 'Sign in' }).click()
  }
  try {
    await server.listen()
    await page.goto('http://localhost:3000/')
    for (const label of ['Product', 'Team', 'Home']) {
      await click(label)
      await page.locator('nav').waitFor()
      assert.equal(
        new URL(page.url()).pathname,
        label === 'Home' ? '/' : '/' + label.toLowerCase(),
      )
    }
    await click('Admin')
    await page.getByRole('button', { name: 'Sign in' }).waitFor()
    await shot('login')
    badLogin = true
    await login()
    await see('Sign-in failed. Check your email, password and connection.')
    badLogin = false
    await login()
    await see('No homeowners on this page.')
    await click('Register homeowner')
    await fill('uid', 'fixture')
    await page.locator('form button').click()
    await see('No home registered.')
    await click('Register home')
    await fill('name', 'Garden House')
    await fill('address', '12 Example Lane')
    await fill('type', 'House')
    await shot('registration')
    await page.locator('form button').click()
    await see('No items on this page.')
    async function photo() {
      await page.locator('[type=file]').setInputFiles('public/favicon.png')
      await click('Upload photo')
      await page.getByAltText('Demo photo').waitFor()
    }
    await photo()
    await click('Add item')
    await fill('name', 'Water heater')
    await page.locator('select').selectOption('appliance')
    await fill('data', '{"model":"Demo 1"}')
    await page.locator('details form button').first().click()
    await see('Water heater')
    await see('Upload photo')
    await shot('home')
    await click('Water heater')
    await see('model')
    await photo()
    await page.setViewportSize({ width: 390, height: 844 })
    await shot('item')
    await click('Delete item')
    await click('Permanently delete item')
    await see('No items on this page.')
    blocked = true
    await page.reload()
    await see('Only a linked owner can manage inventory.')
    await see('Only a linked owner can view or upload photos.')
    await shot('restricted')
    await click('Homeowners')
    await see('Demo Homeowner')
    await shot('directory')
    blocked = false
    await click('Demo Homeowner')
    await click('Garden House')
    await click('Delete home')
    await click('Permanently delete home')
    await see('No home registered.')
    await click('Homeowners')
    await see('Demo Homeowner')
    fail = true
    await page.reload()
    await see('Server error. Refresh before trying again.')
    await click('Sign out')
    role = 'HO'
    await login()
    await see('This account does not have administrator access.')
    role = 'AD'
    expire = true
    fail = false
    await login()
    await see('Session expired. Sign in again.')
    assert.ok(refreshCount > 0)
    assert.deepEqual(errors, [])
    console.log('PASS')
  } finally {
    await browser.close()
    await server.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
