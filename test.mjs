import {chromium} from './source/node_modules/playwright-core/index.mjs'
import path from 'node:path'
import assert from 'node:assert/strict'
const ext=path.resolve('Extension')
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',headless:false,args:['--disable-extensions-except='+ext,'--load-extension='+ext],viewport:{width:1350,height:850}})
try{
const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker')
const p=ctx.pages()[0]
let done=false
await ctx.route('https://elms.sti.edu/**',route=>{
 const u=new URL(route.request().url()),sid=u.searchParams.get('section_id')
 const body=sid?'<div class="hasLeftColumn"><h2>Demo activity '+sid+'</h2><form class="tableForm"><table><tr><th>Student</th><th>Start</th><th>Finish</th><th></th><th>Status</th></tr>'+['Other, Student','Sample, Teacher'].map(n=>'<tr><td><a>'+n+'</a></td><td>Today</td><td>Today</td><td></td><td>'+(sid==='22'&&!done?'-':'completed')+'</td></tr>').join('')+'</table></form></div>':'<a href="/teacher_class/show/100">Sample course</a>'+[21,22].map(i=>'<a href="/teacher_lesson/show/100?lesson_id=11&section_id='+i+'"><i class="package"></i>Lesson '+i+'</a>').join('')
 return route.fulfill({contentType:'text/html',body})
})
await p.goto('https://elms.sti.edu/teacher_lessons/list/100')
ctx.on('page',p=>p.on('pageerror',e=>console.error(e)))
await p.evaluate(()=>document.title='Fixture-SCORM-Only');await p.bringToFront();await p.waitForTimeout(1200);(await import('node:child_process')).execFileSync('xdotool',['search','--maxdepth','2','--onlyvisible','--name','^Fixture-SCORM-Only','windowactivate','--sync','key','alt+shift+y'])
await p.waitForTimeout(700)
console.log(worker.url(),ctx.pages().map(p=>p.url()))
const r=ctx.pages()[1]
if(!r)throw Error('shortcut')
await r.waitForTimeout(700)
console.log(await r.locator('body').innerText())
await r.fill('#name','Sample, Teacher',{timeout:2500})
await r.check('#all');await r.click('#start')
await r.waitForSelector('#save',{timeout:15000})
console.log(await r.locator('body').innerText())
assert.match(await r.innerText('#heading'),/1 screenshots/)
done=true
await r.click('#retry')
await r.waitForSelector('#save',{timeout:15000})
assert.match(await r.innerText('#heading'),/2 screenshots/)
const dl=r.waitForEvent('download',{timeout:6000})
await r.click('#save')
await (await dl).saveAs('/tmp/scorm-fixture.zip')
}finally{await ctx.close()}
