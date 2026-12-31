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
  const server = await createServer({
    envFile: false,
    cacheDir: 'node_modules/.vite-qa',
    server: { port: 3011 },
  })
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
  const second = { ...owner, id: id(6), name: 'Taylor Reed' }
  let dashboardRequests = 0,
    denyOwnerHomes = false,
    paginated = false,
    asAdmin = true,
    emergencyQueries = 0,
    expire = false,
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
    if (u.origin === 'http://localhost:3011') return r.continue()
    const reply = (json, status = 200) =>
      r.fulfill({
        status,
        json,
        headers: { 'access-control-allow-origin': 'http://localhost:3011' },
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
    if (p === '/api/users/login')
      return reply({ ...owner, id: asAdmin ? id(9) : owner.id, roleType: role })
    if (p === '/api/users') {
      if (expire) return reply({}, 401)
      if (fail) return reply({}, 500)
      if (m === 'GET') {
        if (!asAdmin) errors.push('homeowner accessed directory')
        if (paginated && u.searchParams.get('limit') === '100') {
          if (u.searchParams.get('page') === '1')
            return reply([
              owner,
              ...Array.from({ length: 99 }, (_, i) => ({
                ...owner,
                id: 'fixture-' + i,
              })),
            ])
          return reply([second])
        }
        return reply(users)
      }
      assert.deepEqual(req.postDataJSON(), { firebaseUid: 'fixture' })
      users.push(owner)
      return reply(owner, 201)
    }
    if (p.endsWith('/users/' + second.id)) return reply(second)
    if (p.endsWith('/users/' + id(1))) return reply(owner)
    if (p === '/api/homes') {
      if (m === 'GET') {
        const target = u.searchParams.get('userId')
        if (target === id(9)) dashboardRequests++
        if (target?.startsWith('fixture-')) return reply([])
        if (target === second.id)
          return reply([
            homes[0],
            {
              ...homes[0],
              id: id(5),
              name: 'Oak Cottage',
              address: '4 Oak Lane',
            },
          ])
        if (target === owner.id && denyOwnerHomes) return reply({}, 403)
        if (asAdmin && target === owner.id && homes.length)
          return reply([
            ...homes,
            {
              ...homes[0],
              id: id(7),
              name: 'Lake House',
              address: '7 Lake Road',
            },
          ])
        if (!asAdmin && target !== owner.id) errors.push('wrong owner')
        if (!asAdmin && homes.length)
          return reply([
            ...homes,
            {
              ...homes[0],
              id: id(8),
              role: 'assigned',
              name: 'Other assignment',
            },
          ])
        return reply(target === id(9) ? [] : homes)
      }
      const b = req.postDataJSON()
      assert.equal(b.userId, asAdmin ? id(1) : undefined)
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
      if (m === 'GET') {
        if (u.searchParams.get('emergency') === 'true') {
          emergencyQueries++
          return reply(items.filter((i) => i.is_emergency))
        }
        return reply(items)
      }
      const b = req.postDataJSON()
      if (b.itemType === 'appliance')
        assert.deepEqual(JSON.parse(b.data), { model: 'Demo 1' })
      if (b.itemType === 'sensor')
        assert.deepEqual(JSON.parse(b.data), {
          description: 'Upstairs hallway',
        })
      items.push({
        name: b.name,
        id: id(3 + items.length),
        type: b.itemType,
        data: JSON.parse(b.data || '{}'),
        is_emergency: b.isEmergency,
      })
      homes[0].stats.total_items = items.length
      homes[0].stats.emergency_items = items.filter(
        (i) => i.is_emergency,
      ).length
      return reply(items[0], 201)
    }
    if (p === '/api/photos') {
      if (m === 'GET') return reply(photos[u.search] || [])
      assert.ok(req.postDataBuffer().includes('name="photo"'))
      if (u.searchParams.has('homeId')) homes[0].stats.total_photos = 1
      else
        items.find(
          (i) => i.id === u.searchParams.get('homeItemId'),
        ).photo_count = 1
      photos[u.search] = [
        {
          url: 'http://localhost:3011/favicon.png',
          file_name: 'Demo photo',
          id: id(4),
        },
      ]
      return reply({}, 201)
    }
    if (m === 'DELETE') {
      if (p.includes('/items/')) {
        items = items.filter((i) => !p.endsWith('/' + i.id))
        homes[0].stats.total_items = items.length
        homes[0].stats.emergency_items = items.filter(
          (i) => i.is_emergency,
        ).length
      } else homes = []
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
    await page.evaluate(() => window.scrollTo(0, 0))
    if (process.env.QA_SCREENSHOTS)
      await page.screenshot({
        path: process.env.QA_SCREENSHOTS + '/' + name + '.png',
        fullPage: true,
      })
  }
  async function login() {
    await page.locator('select[name=role]').selectOption(asAdmin ? 'AD' : 'HO')
    await fill('email', 'admin@example.invalid')
    await fill('password', 'fixture-only')
    await page.getByRole('button', { name: 'Sign in' }).click()
  }
  try {
    await server.listen()
    await page.goto('http://localhost:3011/')
    await see('Join Waitlist')
    assert.equal(
      await page.locator('.join-waitlist').getAttribute('href'),
      'https://tally.so/r/n9kdjE',
    )
    assert.equal(await page.getByText(/About|First sign-in/).count(), 0)
    const brand = page.locator('.landing-brand'),
      form = page.locator('.login')
    assert.ok((await brand.boundingBox()).x < (await form.boundingBox()).x)
    await page.setViewportSize({ width: 390, height: 844 })
    const mobileBrand = await brand.boundingBox()
    assert.ok(
      mobileBrand.y + mobileBrand.height <= (await form.boundingBox()).y,
    )
    await shot('mobile-login')
    await page.setViewportSize({ width: 1160, height: 820 })
    await shot('login')
    assert.equal(await page.locator('select').inputValue(), 'HO')
    assert.ok(await page.locator('option[value=EX]').isDisabled())
    for (const label of ['Product', 'Team']) {
      await click(label)
      await page.waitForURL('**/' + label.toLowerCase())
    }
    await page.locator('.brand-return').click()
    await see('Join Waitlist')
    await page.goto('http://localhost:3011/admin')
    await page.waitForURL('http://localhost:3011/')
    badLogin = true
    await login()
    await see('Sign-in failed. Check your email, password and connection.')
    badLogin = false
    role = 'HO'
    await login()
    await see('This account does not have Admin access.')
    role = 'AD, HO'
    await login()
    await see('No homes found.')
    await click('Homeowners')
    await see('No homeowners on this page.')
    const beforeProfile = dashboardRequests
    await click('Register homeowner')
    await fill('uid', 'fixture')
    await page.locator('form button').click()
    async function register() {
      await see('No home registered.')
      await click('Register home')
      await fill('name', 'Garden House')
      await fill('address', '12 Example Lane')
      await fill('type', 'House')
      await page.locator('form button').click()
    }
    await register()
    await see('Home registered for this homeowner.')
    await see('Garden House')
    await see('Lake House')
    await shot('homeowner-homes')
    const profileURL = 'http://localhost:3011/admin/owners/' + owner.id
    await click('Lake House')
    await page.waitForURL(profileURL + '/' + id(7))
    await see('Property information')
    await page.reload()
    await see('Lake House')
    await click('← Demo Homeowner')
    await click('Garden House')
    await page.waitForURL(profileURL + '/' + id(2))
    await see('Property information')
    assert.equal(dashboardRequests, beforeProfile)
    await click('Emergency Items (0)')
    await see('No items are marked for emergencies.')
    await click('Photos')
    async function photo() {
      await page.locator('[type=file]').setInputFiles('public/favicon.png')
      await click('Upload photo')
      await page.getByAltText('Demo photo').waitFor()
    }
    await photo()
    await click('Inventory')
    await see('No items on this page.')
    async function add(name, type, field, value, emergency = false) {
      await click('Add item')
      await fill('name', name)
      await page.locator('select[name=type]').selectOption(type)
      await fill('attr-' + field, value)
      if (emergency) await page.locator('[name=emergency]').check()
      if (type === 'utility_control') await shot('item-form')
      await page.locator('form button').click()
      await see(name)
    }
    await add('Water heater', 'appliance', 'model', 'Demo 1')
    await add(
      'Main water shutoff',
      'utility_control',
      'location',
      'Garage, left wall',
      true,
    )
    await click('Emergency Items (1)')
    await see('Garage, left wall')
    assert.equal(await txt('Water heater').count(), 0)
    assert.ok(emergencyQueries >= 2)
    await shot('admin-emergency')
    await click('Main water shutoff')
    await see('Location')
    await photo()
    await page.reload()
    await see('Garage, left wall')
    await page.getByAltText('Demo photo').waitFor()
    blocked = true
    await click('Inventory')
    await see('You do not have permission to manage this inventory.')
    await click('Photos')
    await see('You do not have permission to access these photos.')
    blocked = false
    denyOwnerHomes = true
    await page.reload()
    await see('You do not have permission for this action.')
    denyOwnerHomes = false
    await page.goto(profileURL + '/' + id(8))
    await see('Home not found or no longer available.')
    assert.equal(dashboardRequests, beforeProfile)
    paginated = true
    await click('All Homes')
    await see('Oak Cottage')
    await see('Lake House')
    assert.equal(await txt('Garden House').count(), 1)
    await see('Demo Homeowner, Taylor Reed →')
    assert.equal(dashboardRequests, 0)
    await shot('admin-homes')
    await click('Oak Cottage')
    await page.waitForURL(
      'http://localhost:3011/admin/owners/' + second.id + '/' + id(5),
    )
    await page.reload()
    await see('Property information')
    await see('Oak Cottage')
    paginated = false
    users.push(second)
    denyOwnerHomes = true
    await click('All Homes')
    await see('Some homes could not be loaded. The list may be incomplete.')
    await see('Oak Cottage')
    denyOwnerHomes = false
    users.pop()
    await click('Sign out')
    asAdmin = false
    role = 'HO'
    await login()
    await see('View home →')
    assert.equal(await txt('Homeowners').count(), 0)
    assert.equal(await txt('Other assignment').count(), 0)
    await page.goto('http://localhost:3011/homes/' + id(8))
    await see('Home not found or no longer available.')
    await page.goto('http://localhost:3011/admin/owners')
    await page.waitForURL('**/homes')
    await see('View home →')
    await page.setViewportSize({ width: 390, height: 740 })
    await page.locator('.cover').waitFor()
    await shot('my-homes')
    await click('View home →')
    await see('Property information')
    await shot('home')
    await click('Inventory')
    await add('Hall sensor', 'sensor', 'description', 'Upstairs hallway')
    await click('Hall sensor')
    await see('Upstairs hallway')
    await click('Inventory')
    await click('Add item')
    await page.locator('select[name=type]').selectOption('appliance')
    await page.evaluate(() => {
      document.documentElement.style.scrollBehavior = 'auto'
      window.scrollTo(0, document.body.scrollHeight)
    })
    assert.ok(await page.evaluate(() => scrollY > 0))
    const box = await page.locator('.emergency').boundingBox()
    assert.ok(box.y >= 0 && box.y < 150 && box.width > 320)
    await click('Emergency Items (1)')
    await see('Garage, left wall')
    await page.locator('.item img').waitFor()
    await shot('emergency-mobile')
    await click('Main water shutoff')
    await page.getByAltText('Demo photo').waitFor()
    await click('Delete item')
    await click('Permanently delete item')
    await see('No items are marked for emergencies.')
    await click('Emergency Items (0)')
    await see('No items are marked for emergencies.')
    await click('Inventory')
    await see('Water heater')
    await click('Support')
    await see('Support requests')
    blocked = true
    await click('Inventory')
    await see('You do not have permission to manage this inventory.')
    await click('Photos')
    await see('You do not have permission to access these photos.')
    blocked = false
    await click('Overview')
    await click('Delete home')
    await click('Permanently delete home')
    await register()
    await see('Property information')
    await click('Sign out')
    role = 'AD'
    await login()
    await see('This account does not have Home Owner access.')
    asAdmin = true
    await login()
    await see('Garden House')
    assert.equal(dashboardRequests, 0)
    fail = true
    await click('Homeowners')
    await see('Server error. Refresh before trying again.')
    expire = true
    fail = false
    await page.reload()
    await see('Session expired. Sign in again.')
    assert.ok(refreshCount > 0)
    assert.deepEqual(errors, [])
    console.log('PASS')
  } catch (e) {
    console.log((await page.locator('body').innerText()).slice(0, 380))
    throw e
  } finally {
    await browser.close()
    await server.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
