import puppeteer from 'puppeteer-core';
const exe='C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const shots=[
 ['overview','http://localhost:5173/#/overview',1440,950],
 ['overview-mobile','http://localhost:5173/#/overview',390,844],
 ['projects','http://localhost:5173/#/projects',1440,950],
 ['project-detail','http://localhost:5173/#/projects/northwind',1440,950],
 ['tasks-board','http://localhost:5173/#/tasks',1440,950],
 ['updates','http://localhost:5173/#/updates',1440,950],
 ['editor','http://localhost:5173/#/updates/new',1440,950],
 ['github','http://localhost:5173/#/github',1440,950],
 ['assistant','http://localhost:5173/#/assistant',1440,950],
 ['client','http://localhost:5173/#/client/northwind',1440,950],
 ['sharing','http://localhost:5173/#/sharing',1440,950],
 ['settings','http://localhost:5173/#/settings',1440,950],
];
const browser=await puppeteer.launch({executablePath:exe,headless:true,args:['--no-sandbox']});
for(const [name,url,w,h] of shots){
 const page=await browser.newPage(); await page.setViewport({width:w,height:h});
 page.on('console',m=>{if(m.type()==='error')console.log(name,'CONSOLE',m.text().slice(0,300))});
 page.on('pageerror',e=>console.log(name,'PAGEERROR',String(e).slice(0,500)));
 await page.goto(url,{waitUntil:'networkidle2',timeout:60000}).catch(e=>console.log(name,'goto',e.message));
 await new Promise(r=>setTimeout(r,1600));
 const info=await page.evaluate(()=>({title:document.title,h1:document.querySelector('h1')?.textContent||'',bodyLen:document.body.innerText.length,scrollW:document.documentElement.scrollWidth,clientW:document.documentElement.clientWidth,overflowY:document.documentElement.scrollWidth>document.documentElement.clientWidth+2}));
 console.log(name,JSON.stringify(info));
 await page.screenshot({path:`shots-${name}.png`,fullPage:false});
 await page.close();
}
await browser.close();
