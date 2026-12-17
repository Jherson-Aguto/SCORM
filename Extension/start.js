chrome.action.onClicked.addListener(async tab=>{
 const url=chrome.runtime.getURL('report.html')+'?tab='+tab.id
 const existing=(await chrome.tabs.query({})).find(t=>t.url===url)
 if(existing) return chrome.windows.update(existing.windowId,{focused:true})
 await chrome.windows.create({url,type:'popup',width:485,height:720})
})
