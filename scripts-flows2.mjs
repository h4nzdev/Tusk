import puppeteer from 'puppeteer-core'
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const BASE = 'http://localhost:5173/'
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.setViewport({ width: 1440, height: 900 })
page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0,500)))
page.on('console', m => { if (m.type()==='error') console.log('CONSOLE', m.text().slice(0,400)) })
async function h1(){ return page.$eval('h1',e=>e.textContent.trim()).catch(()=>'(none)') }
async function clickText(txt, exact=true){
  return page.evaluate((t,ex)=>{
    const b=[...document.querySelectorAll('button')].find(x=> ex ? x.textContent.trim()===t : x.textContent.includes(t))
    if(b){ b.click(); return true } return false
  }, txt, exact)
}
await page.goto(BASE,{waitUntil:'networkidle0'})
await page.evaluate(()=>{ localStorage.clear(); localStorage.setItem('tusk-theme','light') })
await page.reload({waitUntil:'networkidle0'})
await page.waitForSelector('#auth-name')
await page.type('#auth-name','Test Developer'); await page.type('#auth-email','test@example.com'); await page.type('#auth-password','testpass123')
await page.click('.auth-form__submit'); await new Promise(r=>setTimeout(r,1000))
console.log('1 register h1:', await h1())
await page.screenshot({path:'shots-f-empty.png'})

// Projects create
await page.goto(BASE+'#/projects',{waitUntil:'networkidle0'}); await new Promise(r=>setTimeout(r,600))
console.log('2 empty projects has No projects yet:', await page.evaluate(()=>document.body.innerText.includes('No projects yet')))
await clickText('New project', false); await new Promise(r=>setTimeout(r,600))
await page.type('#project-name','My First Project'); await page.type('#project-client','Acme Client'); await page.type('#project-desc','Test project'); await page.type('#project-repo','test/my-repo')
await page.evaluate(()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.type==='submit' && x.textContent.trim()==='Create project'); b?.click() })
await new Promise(r=>setTimeout(r,1300))
console.log('3 after project h1:', await h1(), 'url:', page.url())
console.log('3 storage projects:', await page.evaluate(()=>JSON.parse(localStorage.getItem('tusk-workspace:test@example.com')||'{}').projects?.length))
await page.screenshot({path:'shots-f-project.png'})

// Create task - click Task button in header
await page.evaluate(()=>{ const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Task'); b?.click() })
await new Promise(r=>setTimeout(r,700))
console.log('4 task dialog title field:', !!(await page.$('#task-title')))
await page.screenshot({path:'shots-f-task-dialog.png'})
await page.type('#task-title','First test task')
await page.type('#task-desc','Do the first thing.') .catch(async()=>{ await page.evaluate(()=>{ const t=document.querySelector('textarea'); }) })
await page.evaluate(()=>{ 
  const btns=[...document.querySelectorAll('button')].filter(x=>/Create task|Save task|Create/.test(x.textContent))
  const b=btns[btns.length-1]; b?.click(); return btns.map(x=>x.textContent.trim())
})
await new Promise(r=>setTimeout(r,1200))
console.log('5 after task body has First:', await page.evaluate(()=>document.body.innerText.includes('First test task')))
await page.screenshot({path:'shots-f-after-task.png'})

// Tasks page
await page.goto(BASE+'#/tasks',{waitUntil:'networkidle0'}); await new Promise(r=>setTimeout(r,800))
console.log('6 tasks list has First:', await page.evaluate(()=>document.body.innerText.includes('First test task')))
await page.screenshot({path:'shots-f-tasks.png'})

// Overview
await page.goto(BASE+'#/overview',{waitUntil:'networkidle0'}); await new Promise(r=>setTimeout(r,800))
console.log('7 overview h1:', await h1(), 'has project:', await page.evaluate(()=>document.body.innerText.includes('My First Project')), 'has task:', await page.evaluate(()=>document.body.innerText.includes('First test task')))
// overflow
for(const r of ['#/overview','#/projects','#/tasks','#/updates','#/assistant','#/github','#/sharing','#/settings']){
  await page.goto(BASE+r,{waitUntil:'networkidle0'}); await new Promise(r=>setTimeout(r,500))
  const o=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)
  console.log(r,'overflow',o,'h1',(await h1()).slice(0,50))
}
await page.screenshot({path:'shots-f-overview.png'})

await browser.close(); console.log('DONE')
