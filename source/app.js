import {Document, Packer, Paragraph, ImageRun, HeadingLevel} from 'docx'
import JSZip from 'jszip'
const el=id=>document.getElementById(id)
const home='https://elms.sti.edu'
const tabId=Number(new URL(location.href).searchParams.get('tab'))
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
let original,current,classes,selected,owner,stop=false,busy=false
function say(title,detail=''){el('heading').textContent=title;el('status').textContent=detail}
async function inject(func,...args){
 const [r]=await chrome.scripting.executeScript({target:{tabId},func,args})
 return r.result
}
async function init(){
 try{
 const info=await inject(()=>{
 if(location.origin!=='https://elms.sti.edu'||!location.pathname.startsWith('/teacher_lessons/list/'))return null
 const list=new Map()
 for(const a of document.links){
 const m=a.pathname.match(/^\/teacher_class\/show\/(\d+)\/?$/)
 const title=a.textContent.trim().replace(/\s+/g,' ')
 if(m&&title&&a.origin===location.origin&&title.length>(list.get(m[1])||'').length)list.set(m[1],title)
 }
 return {url:location.href,classes:[...list]}
 })
 if(!info?.classes.length)throw Error()
 current=original=info.url
 classes=info.classes.map(([id,title])=>{
 const line=document.createElement('label'),input=document.createElement('input')
 input.type='checkbox'
 line.append(input,title+' · '+id)
 el('list').append(line)
 input.onchange=count
 return {id,title,line,input}
 })
 el('setup').hidden=false
 say('Choose your classes','Only completed rows matching your full name will appear in the report.')
 count()
 }catch{say('Open Modules first','Sign in at elms.sti.edu and open a class’s Modules page. Click the extension there. If classes are missing, expand the class menu first.')}
}
function count(){
 const visible=classes.filter(c=>!c.line.hidden)
 el('all').checked=!!visible.length&&visible.every(c=>c.input.checked)
 const n=classes.filter(c=>c.input.checked).length
 el('start').textContent='Create report · '+n+' selected'
 el('start').disabled=!n
}
el('filter').oninput=()=>{
 for(const c of classes)c.line.hidden=!(c.title+' '+c.id).toLowerCase().includes(el('filter').value.trim().toLowerCase())
 count()
}
el('all').onchange=()=>{for(const c of classes)if(!c.line.hidden)c.input.checked=el('all').checked;count()}
async function check(url){
 const tab=await chrome.tabs.get(tabId)
 if(!tab.active||tab.url!==url||tab.pendingUrl&&tab.pendingUrl!==url)throw Error('Return to the original eLMS tab and keep it selected. If you changed pages, start again from Modules.')
 return tab
}
async function go(url,selector){
 await check(current)
 if(!url.startsWith(home+'/teacher_'))throw Error('Unexpected class link.')
 await chrome.tabs.update(tabId,{url})
 current=url
 for(let i=0;i<80;i++){
 await wait(300)
 const tab=await check(url)
 if(tab.status==='complete'&&await inject(s=>!!document.querySelector(s),selector))return
 }
 throw Error('Page did not load or no SCORM activities were found. Check Modules and sign-in.')
}
function activities(id){
 const found=new Map()
 for(const icon of document.querySelectorAll('i.package')){
 const a=icon.closest('a')||icon.parentElement.querySelector('a')
 const sid=a&&new URL(a.href).searchParams.get('section_id')
 if(!a||a.origin!==location.origin||a.pathname!=='/teacher_lesson/show/'+id||!/^\d+$/.test(sid))return null
 found.set(sid,{sid,name:a.innerText.trim()||'Activity '+sid,url:a.href.replace('/teacher_lesson/show/','/teacher_scorm_section/progress/')})
 }
 return [...found.values()]
}
async function prepare(owner){
 await document.fonts.ready
 const norm=s=>s.normalize('NFKC').toLowerCase().replace(/[,\s]+/g,' ').trim()
 const rows=[...document.querySelectorAll('form.tableForm tr')].filter(r=>[...r.querySelectorAll('td a,td')].some(t=>norm(t.innerText)===norm(owner)))
 if(rows.length!==1)return {error:rows.length?'Several rows match this name':'Name not found. Check spelling and middle initials.'}
 const r=rows[0],table=r.closest('table')
 const status=r.querySelectorAll('td')[4]?.innerText.trim().toLowerCase()
 if(status!=='completed')return {error:status==='-'?'No recorded progress':status?'Status: '+status:'Cannot read progress'}
 const box=r.closest('.hasLeftColumn')
 if(!box)return {error:'Progress layout changed'}
 for(const other of document.querySelectorAll('form.tableForm tr')){
 if(other!==r&&!(other===table.rows[0]&&/status/i.test(other.innerText)&&/student/i.test(other.innerText)))other.style.setProperty('display','none','important')
 }
 window.scrollTo(0,0)
 const b=box.getBoundingClientRect(),bottom=r.getBoundingClientRect().bottom
 const x=Math.max(0,b.left),y=Math.max(0,b.top)
 if(b.right>innerWidth+1||bottom>innerHeight||bottom-y<40||r.offsetHeight<10||b.width<400)return {error:'Maximize the eLMS window or zoom out, then retry.'}
 return {x,y,w:b.right-x,h:bottom-y,width:innerWidth,height:innerHeight}
}
async function capture(a){
 await go(a.url,'form.tableForm tr td')
 const rect=await inject(prepare,owner)
 if(rect.error)throw Error(rect.error)
 await wait(650)
 const tab=await check(a.url)
 const png=await chrome.tabs.captureVisibleTab(tab.windowId,{format:'png'})
 await check(a.url)
 const again=await inject(prepare,owner)
 if(JSON.stringify(again)!==JSON.stringify(rect))throw Error('Page moved. Retry this item.')
 const img=await createImageBitmap(await (await fetch(png)).blob())
 const sx=img.width/rect.width,sy=img.height/rect.height
 const canvas=document.createElement('canvas')
 canvas.width=Math.floor(rect.w*sx);canvas.height=Math.floor(rect.h*sy)
 canvas.getContext('2d').drawImage(img,-Math.round(rect.x*sx),-Math.round(rect.y*sy))
 img.close()
 const blob=await new Promise(resolve=>canvas.toBlob(resolve))
 return {bytes:new Uint8Array(await blob.arrayBuffer()),ratio:canvas.height/canvas.width}
}
function results(){
 return selected.flatMap(c=>c.items?.length?c.items.map(a=>({...a,c})):[{c,name:'Modules',error:c.error||'Not checked',url:home+'/teacher_lessons/list/'+c.id}])
}
async function run(){
 busy=true;stop=false
 for(const id of ['setup','save','reset','retry','details'])el(id).hidden=true
 el('bar').hidden=el('stop').hidden=false
 el('bar').max=selected.length;el('bar').value=0
 let warning=''
 try{
 for(const c of selected){
 if(stop)break
 const label=c.title+' · '+c.id
 say('Reading Modules',label)
 if(!c.items?.length){
 try{
 await go(home+'/teacher_lessons/list/'+c.id,'i.package')
 c.items=await inject(activities,c.id)
 if(!c.items?.length)c.error='Check the activity links on Modules.'
 }catch(e){c.error=e.message;await check(current)}
 }
 for(const [i,a] of (c.items||[]).entries()){
 if(stop)break
 if(a.image)continue
 say('Activity '+(i+1)+' of '+c.items.length,label+' — '+a.name)
 try{a.image=await capture(a);delete a.error}
 catch(e){a.error=e.message;await check(current)}
 }
 if(!stop)el('bar').value++
 }
 }catch(e){warning=e.message}
 try{await check(current);await chrome.tabs.update(tabId,{url:original});current=original}catch{warning='The eLMS tab changed. Save your results and restart from Modules.'}
 busy=false
 el('bar').hidden=el('stop').hidden=true
 const rows=results(),issues=rows.filter(a=>!a.image)
 say((stop||warning?'Paused · ':'')+(rows.length-issues.length)+' screenshots saved in this window',warning||issues.length+' items to review. Download your ZIP before closing.')
 el('save').hidden=el('reset').hidden=false
 el('retry').hidden=!issues.length||!!warning
 el('details').hidden=!issues.length
 el('issues').replaceChildren()
 for(const a of issues){
 const li=document.createElement('li')
 li.textContent=a.c.id+' · '+a.name+' — '+(a.error||'Not checked')
 el('issues').append(li)
 }
}
el('start').onclick=()=>{
 owner=el('name').value.trim()
 if(!owner){el('name').focus();return}
 selected=classes.filter(c=>c.input.checked).map(({id,title})=>({id,title}))
 run()
}
el('retry').onclick=run
el('stop').onclick=()=>{stop=true;say('Stopping…','Finishing the current step.')}
el('reset').onclick=()=>location.reload()
window.onbeforeunload=e=>{if(busy){e.preventDefault();e.returnValue=true}}
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
async function download(){
 const zip=new JSZip(),rows=results(),pending=rows.filter(a=>!a.image).length
 const title='SCORM '+(pending?'review':'compilation')+' — '+owner
 const children=[new Paragraph({text:title,heading:HeadingLevel.TITLE}),new Paragraph({text:(rows.length-pending)+' screenshots · '+pending+' to review'})]
 let html='<!doctype html><meta charset="utf-8"><title>SCORM checklist</title><style>body{font:16px/1.6 system-ui;max-width:850px;margin:5% auto;padding:15px;color:#183049}a{color:#006861}</style><h1>'+esc(title)+'</h1><p>'+pending+' to review</p>'
 for(const [i,c] of selected.entries()){
 const label=c.title+' · '+c.id
 children.push(new Paragraph({text:label,heading:HeadingLevel.HEADING_2,pageBreakBefore:i>0}))
 html+='<h2>'+esc(label)+'</h2>'
 for(const a of rows.filter(a=>a.c===c)){
 const status=a.image?'Completed':a.error||'Not checked'
 html+='<p><a target="_blank" rel="noreferrer" href="'+esc(a.url)+'">'+esc(a.name)+'</a> — '+esc(status)+'</p>'
 if(!a.image){children.push(new Paragraph({text:a.name+' — '+status}));continue}
 const {bytes,ratio}=a.image,width=Math.min(660,760/ratio)
 zip.file('Screenshots/'+c.id+'-'+a.sid+'.png',bytes)
 children.push(new Paragraph({children:[new ImageRun({data:bytes,type:'png',transformation:{width,height:Math.round(width*ratio)}})]}))
 }
 }
 zip.file('Checklist.html',html)
 const doc=new Document({creator:'SCORM Report Helper',sections:[{properties:{page:{margin:{top:720,bottom:720,left:720,right:720}}},children}]})
 zip.file(pending?'Review.docx':'Compilation.docx',await Packer.toBlob(doc))
 const link=document.createElement('a')
 link.download='SCORM-'+owner.replace(/[^\p{L}\p{N}]+/gu,'-')+'.zip'
 link.href=URL.createObjectURL(await zip.generateAsync({type:'blob'}))
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
el('save').onclick=async()=>{
 el('save').disabled=true
 try{await download()}catch(e){say('Download failed',e.message)}
 finally{el('save').disabled=false}
}
init()
