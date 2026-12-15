import puppeteer from 'puppeteer-core'
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const BASE = 'http://localhost:5173/'
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.setViewport({ width: 1440, height: 900 })
page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0, 400)))
page.on('console', m => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 300)) })

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.evaluate(() => localStorage.clear())
await page.goto(BASE, { waitUntil: 'networkidle0' })
// light theme
await page.evaluate(() => localStorage.setItem('tusk-theme', 'light'))
await page.reload({ waitUntil: 'networkidle0' })

async function text(sel) {
  return page.$eval(sel, el => el.textContent?.trim().slice(0, 120)).catch(() => '(missing)')
}
async function waitSel(sel, ms = 8000) {
  await page.waitForSelector(sel, { timeout: ms })
}

console.log('auth title:', await text('.auth-card__title'))
await page.screenshot({ path: 'shots-auth.png' })

// Register
await page.type('#auth-name', 'Test Developer')
await page.type('#auth-email', 'test@example.com')
await page.type('#auth-password', 'testpass123')
await page.click('.auth-form__submit')
await new Promise(r => setTimeout(r, 1200))
console.log('after register h1:', await text('h1'))
console.log('projects stored:', await page.evaluate(() => JSON.parse(localStorage.getItem('tusk-workspace:test@example.com') || '{}').projects?.length))
await page.screenshot({ path: 'shots-empty-overview.png' })

// Go Projects -> create project
await page.goto(BASE + '#/projects', { waitUntil: 'networkidle0' })
await new Promise(r => setTimeout(r, 800))
const body1 = await page.evaluate(() => document.body.innerText.slice(0, 400))
console.log('projects page:', body1.replace(/\n+/g, ' | '))
await page.screenshot({ path: 'shots-empty-projects.png' })

// click New project button (header)
const clicked = await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.includes('New project'))
  if (b) { b.click(); return true }
  return false
})
console.log('new project click:', clicked)
await new Promise(r => setTimeout(r, 700))
await page.screenshot({ path: 'shots-create-project-modal.png' })

await page.type('#project-name', 'My First Project')
await page.type('#project-client', 'Acme Client')
await page.type('#project-desc', 'A test project for the fresh flow.')
await page.type('#project-repo', 'test/my-repo')
await page.evaluate(() => {
  const btns = [...document.querySelectorAll('button')]
  const b = btns.find(x => x.textContent.trim() === 'Create project')
  b?.click()
})
await new Promise(r => setTimeout(r, 1200))
console.log('after create project h1:', await text('h1'))
console.log('path:', page.url())

// Create task from project detail (Task button)
await new Promise(r => setTimeout(r, 600))
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Task' || x.textContent.includes('Add task'))
  b?.click()
})
await new Promise(r => setTimeout(r, 800))
await page.screenshot({ path: 'shots-task-dialog.png' })
const taskTitleSel = await page.$('#task-title')
console.log('task title field:', !!taskTitleSel)
if (taskTitleSel) {
  await page.type('#task-title', 'First test task')
  // submit via Create button inside modal
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')]
    const b = btns.find(x => /Create task|Save task/.test(x.textContent))
    b?.click()
  })
  await new Promise(r => setTimeout(r, 1200))
  console.log('task created? body has First:', await page.evaluate(() => document.body.innerText.includes('First test task')))
}

// Go to tasks list
await page.goto(BASE + '#/tasks', { waitUntil: 'networkidle0' })
await new Promise(r => setTimeout(r, 900))
console.log('tasks body has First:', await page.evaluate(() => document.body.innerText.includes('First test task')))
await page.screenshot({ path: 'shots-tasks-after.png' })

// Overview check
await page.goto(BASE + '#/overview', { waitUntil: 'networkidle0' })
await new Promise(r => setTimeout(r, 900))
console.log('overview h1:', await text('h1'), '| has My First Project:', await page.evaluate(() => document.body.innerText.includes('My First Project')))
await page.screenshot({ path: 'shots-overview-after.png' })

// overflow checks
for (const route of ['#/overview', '#/projects', '#/tasks']) {
  await page.goto(BASE + route, { waitUntil: 'networkidle0' })
  await new Promise(r => setTimeout(r, 600))
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  console.log(route, 'overflowX px:', overflow)
}

await browser.close()
console.log('DONE')
