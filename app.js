(()=>{'use strict';
const STORE='deadline-rescue-v1';const DAY=86400000;const $=s=>document.querySelector(s);const $$=s=>[...document.querySelectorAll(s)];const uid=()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(36).slice(2);const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const localDay=d=>{let x=new Date(d);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};const dateAt=(s,t='23:59')=>new Date(`${s}T${t||'23:59'}:00`);const dateNice=s=>new Date(s+'T12:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});let today=localDay(new Date());
const sampleTasks=[{title:'Submit Python programming assignment',category:'Assignment',subject:'Python',due:1,priority:'High',notes:'Check the submission portal link from the CR.',url:'',source:'Class group'},{title:'Engineering drawing lab file',category:'Lab',subject:'Engineering Drawing',due:2,priority:'High',notes:'Bring completed sketches.',url:'',source:'Faculty update'},{title:'Physics surprise quiz revision',category:'Quiz',subject:'Physics',due:4,priority:'Medium',notes:'Revise waves and optics.',url:'',source:'Official group'},{title:'Hackathon registration',category:'Hackathon',subject:'Club',due:6,priority:'Medium',notes:'Register before the form closes.',url:'',source:'Club group'},{title:'Review previous semester notes',category:'Other',subject:'Maths',due:-2,priority:'Low',notes:'Demo completed task',url:'',source:'Personal',done:true}];
const initial=()=>({tasks:sampleTasks.map((t,i)=>({id:uid(),title:t.title,category:t.category,subject:t.subject,due:localDay(new Date(Date.now()+t.due*DAY)),time:'23:59',priority:t.priority,notes:t.notes,url:t.url,source:t.source,done:!!t.done,created:Date.now()-i*9000,alerted:false})),resources:[{id:uid(),title:'Python assignment template (sample)',category:'Notes',url:'',notes:'Add the real link from your class group.',created:Date.now()},{id:uid(),title:'Previous year physics papers (sample)',category:'Past papers',url:'',notes:'Paste the actual Drive link here.',created:Date.now()}]});
let page='dashboard',filter='all',month=new Date().getMonth(),year=new Date().getFullYear(),editing=null,captureResult=null,toastTimer=null,searchTimer=null,taskPage=1,resourcePage=1,modalReturnFocus=null;
const PAGE_SIZE=50;let taskView='list',panicMode=false,dragTaskId=null;let liveTaskIndex=new Map();
const UI_STORE='deadline-rescue-comfort-v1';
let comfort={ambient:'day',completionSound:false};
try{const prefs=JSON.parse(localStorage.getItem(UI_STORE)||'null');if(prefs&&['auto','day','evening','night'].includes(prefs.ambient))comfort={ambient:prefs.ambient,completionSound:prefs.completionSound===true}}catch(e){}
let storageWarning='',storageBlocked=false,unreadableBackup=null,needsInitialSave=false;
let data;
try{const raw=localStorage.getItem(STORE);if(raw===null){data=initial();needsInitialSave=true}else{try{const parsed=JSON.parse(raw);if(!validImport(parsed))throw Error('Invalid saved workspace');data=normalizeWorkspace(parsed)}catch(e){data={tasks:[],resources:[]};storageBlocked=true;unreadableBackup=raw;storageWarning='Saved data could not be read. The original is preserved. Download it before restoring a valid backup. New changes stay in this session.'}}}catch(e){data={tasks:[],resources:[]};storageWarning='Browser storage is unavailable. Changes stay in this session only. Export a backup before closing this page.'}

function makeSubtasks(text,previous=[]){const labels=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);if(labels.length>30)throw Error('Use at most 30 subtasks.');const used=new Set();return labels.map(title=>{if(title.length>100)throw Error('Subtask labels must be 100 characters or fewer.');const old=previous.find(x=>x.title===title&&!used.has(x.id));if(old)used.add(old.id);return {id:old?.id||uid(),title,done:old?.done||false}})}
function validPlanning(t){return validText(t.repeatSeries,50)&&validText(t.nextOccurrence,100)&&validReminderFields(t)&&(t.targetDate===undefined||t.targetDate===''||(isValidDate(t.targetDate)&&t.targetDate<=t.due))&&(t.completedAt===undefined||(typeof t.completedAt==='number'&&Number.isFinite(t.completedAt)&&t.completedAt>=0))&&(t.completedOnTime===undefined||typeof t.completedOnTime==='boolean')&&(t.subtasks===undefined||(Array.isArray(t.subtasks)&&t.subtasks.length<=30&&t.subtasks.every(x=>x&&validText(x.id,100,true)&&validText(x.title,100,true)&&typeof x.done==='boolean')&&new Set(t.subtasks.map(x=>x.id)).size===t.subtasks.length))}
function planningFields(t){return {...reminderFields(t),...(t.repeatSeries?{repeatSeries:t.repeatSeries}:{}),...(t.nextOccurrence?{nextOccurrence:t.nextOccurrence}:{}),targetDate:t.targetDate||'',subtasks:(t.subtasks||[]).map(x=>({id:x.id,title:x.title,done:x.done})),...(t.completedAt!==undefined?{completedAt:t.completedAt}:{}),...(t.completedOnTime!==undefined?{completedOnTime:t.completedOnTime}:{})}}
const controlPaths = {
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  edit: '<path d="m14 6 4 4M4 20l1-5L16 4a2 2 0 0 1 4 4L9 19l-5 1Z"/>',
  link: '<path d="m10 13 4-4m-5 7-2 2a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0m2-2 2-2a3 3 0 0 1 4 4l-4 4a3 3 0 0 1-4 0"/>'
};
function controlIcon(name) {
  return '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + controlPaths[name] + '</svg>';
}
const expandedActions = new Set();
function actionsDropdown(key, label, buttons) {
  return `<details class="task-tools actions-dropdown" data-actions-key="${esc(key)}" ${expandedActions.has(key)?'open':''}>
    <summary aria-label="${esc(label)}">More actions</summary>
    <div class="task-tool-items">${buttons}</div>
  </details>`;
}
document.addEventListener('toggle', event => {
  const details = event.target;
  if (!details.isConnected || !details.matches('details[data-actions-key]')) return;
  const key = details.dataset.actionsKey;
  if (details.open) expandedActions.add(key);
  else expandedActions.delete(key);
}, true);
function taskActions(t) {
  const id = esc(t.id), title = esc(t.title);
  return actionsDropdown('task:' + t.id, 'More actions for ' + t.title, `
    <button type="button" class="btn secondary tiny" data-calendar-task="${id}" aria-label="Add ${title} to calendar">Add to calendar</button>
    <button type="button" class="btn secondary tiny" data-share-task="${id}" aria-label="Share milestones for ${title}">Share milestones</button>
    ${t.url ? `<button type="button" class="btn secondary tiny" data-open-task="${id}">Open saved link</button>` : ''}
    <button type="button" class="btn danger tiny" data-del="${id}" aria-label="Delete ${title}">Delete deadline</button>
  `);
}
function planningHtml(t,readonly=false){const sub=t.subtasks||[],n=sub.filter(x=>x.done).length;return `${t.targetDate?`<p class="target-label">Personal target: ${esc(dateNice(t.targetDate))}${!t.done&&t.targetDate<today?' · Target passed':''} <span class="muted">(official: ${esc(dateNice(t.due))})</span></p>`:''}${sub.length?`<div class="milestone-progress"><label>${n}/${sub.length} milestones complete <progress max="${sub.length}" value="${n}" aria-label="Milestones for ${esc(t.title)}"></progress></label><div class="micro-list">${sub.map(x=>`<label><input type="checkbox" data-subtask="${esc(x.id)}" data-parent="${esc(t.id)}" ${x.done?'checked':''} ${readonly?'disabled':''}> ${esc(x.title)}</label>`).join('')}</div></div>`:''}${readonly?'':taskActions(t)}`}
function snapshotFor(t){const shared=planningFields(t);delete shared.reminderSent;delete shared.reminderMinutes;return {format:'deadline-rescue-accountability-v1',exportedAt:new Date().toISOString(),task:{id:t.id,title:t.title,due:t.due,time:t.time,done:t.done,...shared}}}
function readSnapshot(x){if(x?.format!=='deadline-rescue-accountability-v1'||!x.task)throw Error('Not a milestone snapshot.');const t=x.task;if(!validImport({tasks:[t],resources:[]}))throw Error('Invalid milestone snapshot.');return normalizeWorkspace({tasks:[t],resources:[]}).tasks[0]}
function openSnapshot(t){$('#toast').classList.add('hidden');modalReturnFocus=document.activeElement;$('#modalRoot').className='modalwrap';$('#modalRoot').innerHTML=`<section class="modal" id="snapshotDialog" role="dialog" aria-modal="true" aria-labelledby="snapshotTitle" tabindex="-1"><div class="modalheader"><h2 id="snapshotTitle">${esc(t.title)}</h2><button type="button" class="iconbtn" id="closeModal" aria-label="Close">${controlIcon('close')}</button></div><p>Read-only snapshot · ${t.done?'Completed':'In progress'}</p><p>Official deadline: ${esc(dueLabel(t))}</p>${planningHtml(t,true)}<p class="profile-help">This snapshot does not update automatically and does not change your workspace. Ask the owner for a fresh export.</p><button class="btn secondary" id="cancelModal">Close snapshot</button></section>`;$('#snapshotDialog').focus()}
function commandDefaults(text){const parsed=parseMessage(text),tag=(text.match(/(?:^|\s)#([\w-]+)/)||[])[1]||'',priority=(text.match(/(?:^|\s)!(high|medium|low)\b/i)||[])[1];const title=text.replace(/https?:\/\/\S+/gi,'').replace(/(?:^|\s)[#!][\w-]+/g,' ').replace(/\b(today|tomorrow)\b/gi,'').replace(/\b(?:at\s+)?\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi,'').replace(/\s+/g,' ').trim();return {...parsed,title:(title||parsed.title).slice(0,140),subject:tag.slice(0,80),priority:priority?priority[0].toUpperCase()+priority.slice(1).toLowerCase():'Medium',notes:'',source:'Quick add'}}
function openCommand(){$('#toast').classList.add('hidden');modalReturnFocus=document.activeElement;$('#modalRoot').className='modalwrap';$('#modalRoot').innerHTML=`<form class="modal" id="commandForm" role="dialog" aria-modal="true" aria-labelledby="commandTitle"><div class="modalheader"><h2 id="commandTitle">Quick add</h2><button type="button" class="iconbtn" id="closeModal" aria-label="Close">${controlIcon('close')}</button></div><label for="commandInput">Describe one deadline</label><input id="commandInput" class="field" required maxlength="500" placeholder="Submit DSA lab report tomorrow at 5pm #college !high"><p class="profile-help">Supports today, tomorrow, explicit dates, am/pm or 24-hour time, #subject and !high / !medium / !low. Review all fields before saving.</p><div class="modalfoot"><button type="button" class="btn secondary" id="cancelModal">Cancel</button><button class="btn primary">Review deadline</button></div></form>`;$('#commandInput').focus()}
function completionStats(tasks,now=Date.now()){const completed=tasks.filter(t=>t.done&&typeof t.completedAt==='number'),onTime=completed.filter(t=>t.completedOnTime===true).length,late=completed.filter(t=>t.completedOnTime===false).length,unknown=tasks.filter(t=>t.done&&(typeof t.completedAt!=='number'||typeof t.completedOnTime!=='boolean')).length,days=[];for(let i=6;i>=0;i--){const d=new Date(now);d.setDate(d.getDate()-i);const key=localDay(d);days.push({day:key,count:completed.filter(t=>localDay(t.completedAt)===key).length})}const set=new Set(completed.map(t=>localDay(t.completedAt)));let streak=0,d=new Date(now);if(!set.has(localDay(d)))d.setDate(d.getDate()-1);while(set.has(localDay(d))){streak++;d.setDate(d.getDate()-1)}return {onTime,late,unknown,streak,days,rate:onTime+late?Math.round(onTime*100/(onTime+late)):null}}
function renderCompletionAnalytics(){const a=completionStats(data.tasks);$('#completionAnalytics').innerHTML=`<h2>Completion habits</h2><div class="habit-stats"><p><b>${a.rate===null?'—':a.rate+'%'}</b> on time (${a.onTime} on time / ${a.late} late)</p><p><b>${a.streak}</b> day completion streak</p></div><div class="week-heatmap" aria-label="Completions over the last seven days">${a.days.map(d=>`<div class="heatday ${d.count?'has-completions':''}" title="${d.day}: ${d.count} completions"><span>${esc(new Date(d.day+'T12:00').toLocaleDateString('en-IN',{weekday:'short'}))}</span><b>${d.count}</b><small>${esc(d.day.slice(5))}</small></div>`).join('')}</div><p class="profile-help">${a.unknown} completed task(s) have no timing history and are excluded from the on-time rate. Completion timing is recorded from now on; editing a deadline later does not change its recorded result.</p>`}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.id==='quickAddBtn')openCommand();if(b.dataset.shareTask){const t=data.tasks.find(t=>t.id===b.dataset.shareTask);if(t)openShare(t)}});
document.addEventListener('change',e=>{const el=e.target;if(el.dataset.subtask){const t=data.tasks.find(t=>t.id===el.dataset.parent),sub=t?.subtasks?.find(x=>x.id===el.dataset.subtask);if(sub){sub.done=el.checked;const ok=save();render();toast(ok?'Milestone saved':'Session only. Export a backup.')}}if(el.id==='snapshotFile'&&el.files[0]){const file=el.files[0];el.value='';if(file.size>100000){toast('Snapshot is too large.');return}file.text().then(txt=>openSnapshot(readSnapshot(JSON.parse(txt)))).catch(()=>toast('Invalid milestone snapshot. Workspace unchanged.'))}if(el.id==='fDue'&&$('#fTarget'))$('#fTarget').max=el.value});
document.addEventListener('submit',e=>{if(e.target.id==='commandForm'){e.preventDefault();modalForm('task',null,commandDefaults($('#commandInput').value))}});
document.addEventListener('keydown',e=>{if((!document.body.dataset?.entry || document.body.dataset.entry==='ready')&&(e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openCommand()}});

function reminderLabel(minutes){return minutes%1440===0?(minutes/1440)+' day'+(minutes===1440?'':'s'):minutes%60===0?(minutes/60)+' hour'+(minutes===60?'':'s'):minutes+' minutes'}
function validReminderFields(t){return (t.reminderMinutes===undefined||(Array.isArray(t.reminderMinutes)&&t.reminderMinutes.length<=8&&t.reminderMinutes.every(n=>Number.isInteger(n)&&n>=1&&n<=43200)&&new Set(t.reminderMinutes).size===t.reminderMinutes.length))&&(t.reminderSent===undefined||(Array.isArray(t.reminderSent)&&t.reminderSent.length<=16&&t.reminderSent.every(k=>typeof k==='string'&&k.length<=64)))}
function reminderFields(t){return {...(t.reminderMinutes!==undefined?{reminderMinutes:[...t.reminderMinutes]}:{}),...(t.reminderSent!==undefined?{reminderSent:[...t.reminderSent]}:{})}}
function eligibleReminders(t,now=Date.now()){const remaining=dateAt(t.due,t.time)-now,key=t.due+'T'+(t.time||'23:59');if(t.done||remaining<0)return [];return (t.reminderMinutes||[60]).filter(m=>remaining<=m*60000&&!(t.reminderSent||[]).includes(key+'@'+m)&&!(m===60&&t.alertedFor===key))}
async function sendDesktopAlert(title,options){if(typeof navigator!=='undefined'&&navigator.serviceWorker){const registration=await navigator.serviceWorker.getRegistration();if(registration?.active&&registration.showNotification){await registration.showNotification(title,options);return}}new Notification(title,options)}
let audioContext=null,audioEnabled=false;
try{audioEnabled=localStorage.getItem('deadline-rescue-audio')==='true'}catch(e){}
function updateAlertStatus(){const el=$('#alertStatus');if(el){el.textContent=!('Notification'in window)?'Desktop alerts unavailable in this browser':Notification.permission==='granted'?'Desktop alerts allowed · page must stay open':Notification.permission==='denied'?'Desktop alerts blocked · change site permissions in your browser':'Desktop alerts not enabled'}const audio=$('#audioToggle');if(audio)audio.checked=audioEnabled}
async function unlockAudio(){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('Audio is unavailable in this browser.');if(!audioContext)audioContext=new Audio();await audioContext.resume()}
function playAlertTone(){if(!audioEnabled||!audioContext||audioContext.state!=='running')return;try{const oscillator=audioContext.createOscillator(),gain=audioContext.createGain(),now=audioContext.currentTime;oscillator.type='sine';oscillator.frequency.setValueAtTime(740,now);gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(.12,now+.02);gain.gain.exponentialRampToValueAtTime(.001,now+.45);oscillator.connect(gain);gain.connect(audioContext.destination);oscillator.start(now);oscillator.stop(now+.5)}catch(e){}}
function enableAlerts(){if(!('Notification'in window)){toast('Desktop alerts are unavailable. Use calendar export instead.');return}Notification.requestPermission().then(permission=>{updateAlertStatus();toast(permission==='granted'?'Alerts enabled. Choose reminder times when editing a deadline.':'Alerts not enabled. Calendar export is still available.');if(permission==='granted')noticeCheck()}).catch(()=>toast('Could not request notification permission.'))}
function icsEscape(value){return String(value??'').replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g,'')}
function foldIcs(line){let result='',chunk='',bytes=0;for(const ch of line){const size=new TextEncoder().encode(ch).length;if(bytes+size>75){result+=chunk+'\r\n';chunk=' ';bytes=1}chunk+=ch;bytes+=size}return result+chunk}
function utcStamp(date){return new Date(date).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z')}
function calendarText(t,now=Date.now()){if(!isValidDate(t.due)||!isValidTime(t.time||'23:59'))throw Error('Invalid deadline date.');const start=dateAt(t.due,t.time),description=['Official deadline: '+dueLabel(t),...(t.targetDate?['Personal target: '+t.targetDate]:[]),...(t.subtasks||[]).map(x=>(x.done?'[done] ':'[ ] ')+x.title)].join('\n');const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Deadline Rescue//Calendar Export//EN','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+encodeURIComponent(t.id)+'@deadline-rescue','DTSTAMP:'+utcStamp(now),'DTSTART:'+utcStamp(start),'DTEND:'+utcStamp(start.getTime()+15*60000),'SUMMARY:'+icsEscape(t.title),'DESCRIPTION:'+icsEscape(description)];for(const m of t.reminderMinutes||[60])lines.push('BEGIN:VALARM','TRIGGER:-PT'+m+'M','ACTION:DISPLAY','DESCRIPTION:'+icsEscape('Deadline: '+t.title),'END:VALARM');lines.push('END:VEVENT','END:VCALENDAR');return lines.map(foldIcs).join('\r\n')+'\r\n'}
function openShare(t){$('#toast').classList.add('hidden');modalReturnFocus=document.activeElement;$('#modalRoot').className='modalwrap';$('#modalRoot').innerHTML=`<section class="modal" id="shareDialog" role="dialog" aria-modal="true" aria-labelledby="shareTitle" tabindex="-1"><div class="modalheader"><h2 id="shareTitle">Share milestones</h2><button class="iconbtn" id="closeModal" aria-label="Close">${controlIcon('close')}</button></div><h3>${esc(t.title)}</h3><p>Export a read-only JSON snapshot with the deadline, target date and checklist progress. Your notes, saved links and notification settings stay private.</p><ol class="share-steps"><li>Download the snapshot below.</li><li>Send the file to your teammates.</li><li>They open this website, choose Settings & backup, then “Open milestone JSON”. No account needed.</li></ol><p class="profile-help">This is a copy, not a live feed. Export again when milestones change.</p><div class="modalfoot"><button class="btn secondary" id="cancelModal">Cancel</button><button class="btn primary" data-download-share="${esc(t.id)}">Download milestone JSON</button></div></section>`;$('#shareDialog').focus()}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.calendarTask){const t=data.tasks.find(t=>t.id===b.dataset.calendarTask);if(t){try{download('deadline-'+t.title.replace(/[^a-z0-9]+/gi,'-').slice(0,50)+'.ics',calendarText(t),'text/calendar;charset=utf-8');toast('Calendar file downloaded. Open it in your calendar app to add the deadline.')}catch(e){toast(e.message)}}}if(b.dataset.downloadShare){const t=data.tasks.find(t=>t.id===b.dataset.downloadShare);if(t){download('deadline-rescue-milestones.json',JSON.stringify(snapshotFor(t),null,2));toast('Milestone snapshot downloaded')}}if(b.id==='openSnapshotBtn')$('#snapshotFile').click();if(b.id==='importBackupBtn')$('#importFile').click();if(b.id==='testAudioBtn'){unlockAudio().then(()=>{const old=audioEnabled;audioEnabled=true;playAlertTone();audioEnabled=old;toast('Test sound played. Keep this session open for audio alerts.')}).catch(e=>toast(e.message))}});
document.addEventListener('change',e=>{if(e.target.id==='audioToggle'){const next=e.target.checked;if(!next){audioEnabled=false;try{localStorage.setItem('deadline-rescue-audio','false')}catch(e){}return}unlockAudio().then(()=>{audioEnabled=true;try{localStorage.setItem('deadline-rescue-audio','true')}catch(e){toast('Audio preference is saved for this session only.')}playAlertTone()}).catch(err=>{audioEnabled=false;e.target.checked=false;toast(err.message)})}});
document.addEventListener('pointerdown',()=>{if(audioEnabled&&!audioContext)unlockAudio().catch(()=>{})},{once:true});


function ambientPhase(hour){return hour>=6&&hour<17?'day':hour>=17&&hour<21?'evening':'night'}
function applyAmbient(now=new Date()){const phase=comfort.ambient==='auto'?ambientPhase(now.getHours()):comfort.ambient;document.body.setAttribute('data-ambient',phase);const select=$('#ambientMode');if(select)select.value=comfort.ambient;const status=$('#ambientStatus');if(status)status.textContent=(comfort.ambient==='auto'?'Automatic · ':'Manual · ')+({day:'Daylight',evening:'Warm evening',night:'Quiet night'})[phase]+'. Uses your device’s local time.';const sound=$('#completionSound');if(sound)sound.checked=comfort.completionSound;return phase}
function saveComfort(){try{localStorage.setItem(UI_STORE,JSON.stringify(comfort))}catch(e){toast('Comfort settings apply for this session only.')}}
function horizonState(t,now=Date.now()){const end=dateAt(t.due,t.time).getTime();if(!Number.isFinite(end))return {percent:0,label:'Timing unavailable'};const start=Number.isFinite(t.created)&&t.created>0&&t.created<end?t.created:end-7*DAY;const percent=t.done?100:Math.max(0,Math.min(100,Math.round((now-start)/(end-start)*100)));return {percent,label:t.done?'Completed':now>end?'Official deadline passed':percent+'% of the planning window elapsed'}}
function horizonHtml(t){const h=horizonState(t);return `<div class="time-horizon" data-horizon="${esc(t.id)}" role="progressbar" aria-label="Time pacing for ${esc(t.title)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${h.percent}" aria-valuetext="${esc(h.label)}" title="${esc(h.label)} · elapsed from creation to official deadline; older tasks without a start date use a 7-day window"><span class="horizon-fill" style="width:${h.percent}%"></span></div>`}
function updateHorizons(now=Date.now()){for(const el of $$('[data-horizon]')){const t=liveTaskIndex.get(el.dataset.horizon);if(!t)continue;const h=horizonState(t,now);el.setAttribute('aria-valuenow',String(h.percent));el.setAttribute('aria-valuetext',h.label);const fill=el.querySelector('.horizon-fill');if(fill)fill.style.width=h.percent+'%'}}
function motionAllowed(){return typeof window.matchMedia!=='function'||!window.matchMedia('(prefers-reduced-motion: reduce)').matches}
async function completionChime(){if(!comfort.completionSound)return;try{await unlockAudio();if(audioContext.state!=='running')return;const now=audioContext.currentTime;for(const [offset,hz] of [[0,523.25],[.07,659.25]]){const oscillator=audioContext.createOscillator(),gain=audioContext.createGain();oscillator.type='sine';oscillator.frequency.setValueAtTime(hz,now+offset);gain.gain.setValueAtTime(0,now+offset);gain.gain.linearRampToValueAtTime(.035,now+offset+.015);gain.gain.exponentialRampToValueAtTime(.001,now+offset+.24);oscillator.connect(gain);gain.connect(audioContext.destination);oscillator.start(now+offset);oscillator.stop(now+offset+.26)}}catch(e){/* Completion remains saved even if audio is unavailable. */}}
function completionFeedback(id){if(motionAllowed()){for(const el of $$('[data-urgency-task]'))if(el.dataset.urgencyTask===id){el.classList.add('completion-settle');setTimeout(()=>el.classList.remove('completion-settle'),500)}}completionChime()}
document.addEventListener('change',e=>{if(e.target.id==='ambientMode'&&['auto','day','evening','night'].includes(e.target.value)){comfort.ambient=e.target.value;saveComfort();applyAmbient()}if(e.target.id==='completionSound'){comfort.completionSound=e.target.checked;saveComfort();if(comfort.completionSound)completionChime()}});

function updateStorageStatus(){const el=$('#storageStatus');el.classList.toggle('warning',!!storageWarning);$('#storageMessage').textContent=storageWarning||'Saved in this browser. Keep a backup before switching devices or clearing site data.';$('#recoveryBackupBtn').classList.toggle('hidden',unreadableBackup===null)}
let saveCloudWorkspace = () => false;
function persistWorkspace(next,replaceOriginal=false){if(saveCloudWorkspace(next))return true;if(storageBlocked&&!replaceOriginal){updateStorageStatus();return false}try{localStorage.setItem(STORE,JSON.stringify(next));storageWarning='';if(replaceOriginal){storageBlocked=false;unreadableBackup=null}updateStorageStatus();return true}catch(e){storageWarning='Changes stay in this session only because this browser could not save them. Export a backup before closing this page.';updateStorageStatus();return false}}
function save(){return persistWorkspace(data)}
function toast(msg){const el=$('#toast');el.textContent=msg;el.classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.add('hidden'),3600)}
const PROFILE_STORE='deadline-rescue-profile-v1';
let profile={name:'Student',course:'',initials:''};
try{const stored=JSON.parse(localStorage.getItem(PROFILE_STORE)||'null');if(stored&&typeof stored.name==='string'&&stored.name.trim())profile={name:stored.name.trim().slice(0,80),course:typeof stored.course==='string'?stored.course.trim().slice(0,100):'',initials:typeof stored.initials==='string'?Array.from(stored.initials.trim()).slice(0,2).join(''):''}}catch(e){}
function profileInitials(name,custom=''){if(custom.trim())return Array.from(custom.trim()).slice(0,2).join('').toLocaleUpperCase();const words=name.trim().split(/\s+/).filter(Boolean);if(!words.length)return 'ST';return (words.length===1?Array.from(words[0]).slice(0,2).join(''):Array.from(words[0])[0]+Array.from(words[words.length-1])[0]).toLocaleUpperCase()}
function renderProfile(){const initials=profileInitials(profile.name,profile.initials);$('#profileButton').textContent=initials;$('#profileButton').setAttribute('aria-label','Open profile for '+profile.name);$('#profileButton').title=profile.name;$('#profileMenuAvatar').textContent=initials;$('#profileName').textContent=profile.name;$('#profileCourse').textContent=profile.course||'Personal workspace'}
function closeProfileMenu(restoreFocus=false){$('#profileMenu').classList.add('hidden');$('#profileButton').setAttribute('aria-expanded','false');if(restoreFocus)$('#profileButton').focus()}
function toggleProfileMenu(){const open=$('#profileMenu').classList.contains('hidden');closeProfileMenu();if(open){$('#profileMenu').classList.remove('hidden');$('#profileButton').setAttribute('aria-expanded','true');$('#editProfileBtn').focus()}}
function openProfileEditor(){$('#toast').classList.add('hidden');closeProfileMenu();editing=null;$('#modalRoot').className='modalwrap';$('#modalRoot').innerHTML=`<form class="modal profile-editor" id="profileEditorForm" role="dialog" aria-modal="true" aria-labelledby="profileEditorTitle"><div class="modalheader"><h2 id="profileEditorTitle">Your profile</h2><button type="button" class="iconbtn" id="closeProfileEditor" aria-label="Close profile">${controlIcon('close')}</button></div><div class="profile-preview"><div class="avatar" id="profilePreviewAvatar" aria-hidden="true">${esc(profileInitials(profile.name,profile.initials))}</div><p class="profile-help">Make this workspace feel like yours.</p></div><div class="formgroup"><label for="profileDisplayName">Your name *</label><input class="field" id="profileDisplayName" name="displayName" required maxlength="80" autocomplete="name" value="${esc(profile.name)}"></div><div class="formgroup"><label for="profileStudyInfo">Course or college (optional)</label><input class="field" id="profileStudyInfo" name="studyInfo" maxlength="100" value="${esc(profile.course)}" placeholder="e.g. B.Tech, first year"></div><div class="formgroup"><label for="profileInitialsInput">Avatar initials (optional)</label><input class="field" id="profileInitialsInput" name="initials" maxlength="4" value="${esc(profile.initials)}" placeholder="Leave blank to use your name" aria-describedby="profileInitialsHelp"><p class="profile-help" id="profileInitialsHelp">Up to two characters. Leave blank to create initials from your name.</p></div><p class="profile-help">Your profile is saved in this browser and does not sync across devices.</p><div class="modalfoot"><button type="button" class="btn secondary" id="cancelProfileEditor">Cancel</button><button type="submit" class="btn primary">Save profile</button></div></form>`;$('#profileDisplayName').focus();$('#profileDisplayName').select()}
function saveProfile(e){e.preventDefault();const name=$('#profileDisplayName').value.trim();if(!name){$('#profileDisplayName').setCustomValidity('Please enter your name.');$('#profileDisplayName').reportValidity();return}const next={name:name.slice(0,80),course:$('#profileStudyInfo').value.trim().slice(0,100),initials:Array.from($('#profileInitialsInput').value.trim()).slice(0,2).join('')};try{localStorage.setItem(PROFILE_STORE,JSON.stringify(next))}catch(e){toast('Your browser could not save this profile. Please enable site storage and try again.');return}profile=next;renderProfile();closeModal();toast('Profile saved')}
document.addEventListener('click',e=>{if(!$('#profileWrap').contains(e.target))closeProfileMenu()});
$('#profileWrap').addEventListener('focusout',()=>{setTimeout(()=>{if(!$('#profileWrap').contains(document.activeElement))closeProfileMenu()},0)});
document.addEventListener('input',e=>{if(e.target.id==='profileDisplayName')e.target.setCustomValidity('');if(['profileDisplayName','profileInitialsInput'].includes(e.target.id)&&$('#profilePreviewAvatar'))$('#profilePreviewAvatar').textContent=profileInitials($('#profileDisplayName').value,$('#profileInitialsInput').value)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#profileMenu').classList.contains('hidden')){e.preventDefault();closeProfileMenu(true)}const form=$('#profileEditorForm')||$('#editorForm')||$('#commandForm')||$('#snapshotDialog')||$('#shareDialog');if(form&&e.key==='Tab'){const elements=[...form.querySelectorAll('button,input,select,textarea,[href],[tabindex]')].filter(el=>!el.disabled&&el.tabIndex>=0);const first=elements[0],last=elements[elements.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}});
renderProfile();

function urgencyState(t,now=Date.now()){if(t.done)return {className:'',label:''};const ms=dateAt(t.due,t.time)-now;if(ms<0)return {className:'urgency-overdue',label:'Overdue'};if(ms<=6*3600000)return {className:'urgency-6',label:'Critical: due within 6 hours'};if(ms<=24*3600000)return {className:'urgency-24',label:'Due within 24 hours'};if(ms<=48*3600000)return {className:'urgency-48',label:'Due within 48 hours'};return {className:'urgency-calm',label:'More than 48 hours remaining'}}
function countdownText(t,now=Date.now()){const ms=dateAt(t.due,t.time)-now;if(t.done||ms<0||ms>24*3600000)return '';let total=Math.ceil(ms/1000);const days=Math.floor(total/86400),hours=Math.floor(total%86400/3600),minutes=Math.floor(total%3600/60),seconds=total%60;return [days,hours,minutes,seconds].map(n=>String(n).padStart(2,'0')).join(':')}
function quadrantFor(t,now=Date.now()){const urgent=typeof t.urgentOverride==='boolean'?t.urgentOverride:dateAt(t.due,t.time)-now<=48*3600000;const important=typeof t.important==='boolean'?t.important:t.priority==='High';return (urgent?'1':'0')+(important?'1':'0')}
function focusTasks(tasks,now=Date.now()){const day=localDay(new Date(now));return tasks.filter(t=>!t.done&&t.due===day).sort((a,b)=>dateAt(a.due,a.time)-dateAt(b.due,b.time)).slice(0,3)}
function syncSmartControls(){const matrix=taskView==='matrix'&&!panicMode;$('#matrixBoard').classList.toggle('hidden',!matrix);$('#allTasks').classList.toggle('hidden',matrix);$('#listViewBtn').setAttribute('aria-pressed',String(taskView==='list'));$('#matrixViewBtn').setAttribute('aria-pressed',String(taskView==='matrix'));$('#panicModeBtn').setAttribute('aria-pressed',String(panicMode));$('#panicModeBtn').textContent=panicMode?'Exit Panic mode':'Panic mode';$('#focusSummary').classList.toggle('hidden',!panicMode);document.body.classList.toggle('panic',panicMode)}
function togglePanic(){panicMode=!panicMode;taskPage=1;navigate('tasks');$('#panicModeBtn').focus()}
function renderPanic(){const tasks=focusTasks(data.tasks);$('#taskPagination').innerHTML='';$('#focusSummary').textContent=tasks.length?'Focus on these '+tasks.length+' unfinished task'+(tasks.length===1?'':'s')+' due today. Earlier deadlines come first, including overdue tasks from today. Other filters are paused.':'No unfinished deadlines due today. You can breathe. Exit Panic mode to see all your work.';$('#allTasks').innerHTML=tasks.length?tasks.map(taskHtml).join(''):'<div class="empty"><b>Nothing due today</b>Your other deadlines are waiting in the full view.</div>'}
const QUADRANTS=[['11','Urgent & important','Do first'],['01','Important, not urgent','Plan time'],['10','Urgent, not important','Keep it short'],['00','Neither urgent nor important','Reconsider or defer']];
function deadlineSort(a,b,order){
  return order==='new' ? b.created-a.created : (dateAt(a.due,a.time)-dateAt(b.due,b.time))*(order==='late'?-1:1);
}
function renderMatrix(){const search=$('#globalSearch').value.trim().toLowerCase(),category=$('#categoryFilter').value,now=Date.now();let tasks=data.tasks.filter(t=>[t.title,t.subject,t.notes,t.category,t.source,t.url].join(' ').toLowerCase().includes(search)&&(category==='all'||t.category===category));tasks=tasks.filter(t=>filter==='all'||(filter==='completed'&&t.done)||(filter==='overdue'&&!t.done&&dateAt(t.due,t.time)<now)||(filter==='upcoming'&&!t.done&&dateAt(t.due,t.time)>=now));const groups=new Map(QUADRANTS.map(([q])=>[q,[]]));for(const t of tasks)groups.get(quadrantFor(t,now)).push(t);$('#taskPagination').innerHTML='';$('#matrixBoard').innerHTML=QUADRANTS.map(([q,title,hint])=>{const sort=$('#sortOrder').value;const list=groups.get(q).sort((a,b)=>deadlineSort(a,b,sort));return `<section class="matrix-quadrant" data-quadrant="${q}" aria-label="${esc(title)}"><h2>${esc(title)} (${list.length})</h2><p class="quadrant-hint">${hint}</p>${list.slice(0,PAGE_SIZE).map(t=>`<article class="matrix-card" draggable="${!t.done}" data-matrix-task="${esc(t.id)}">${taskHtml(t)}<label class="matrix-placement">Move to<select class="select" data-matrix-placement="${esc(t.id)}" aria-label="Move ${esc(t.title)} to quadrant" ${t.done?'disabled':''}><option value="auto" ${typeof t.important!=='boolean'&&typeof t.urgentOverride!=='boolean'?'selected':''}>Automatic (date + priority)</option>${QUADRANTS.map(([key,label])=>`<option value="${key}" ${quadrantFor(t)===key&&(typeof t.important==='boolean'||typeof t.urgentOverride==='boolean')?'selected':''}>${esc(label)}</option>`).join('')}</select></label></article>`).join('')||'<p class="matrix-overflow">No tasks in this quadrant.</p>'}${list.length>PAGE_SIZE?'<p class="matrix-overflow">Showing the first 50. Use List to browse all tasks.</p>':''}</section>`}).join('')}
function moveTask(id,q){if(!['auto','11','01','10','00'].includes(q))return;const t=data.tasks.find(t=>t.id===id);if(!t||t.done)return;if(q==='auto'){delete t.important;delete t.urgentOverride}else{t.urgentOverride=q[0]==='1';t.important=q[1]==='1'}const persisted=save();render();toast(persisted?'Priority updated. Due date unchanged.':'Priority updated for this session only. Export a backup.')}
function updateLiveUrgency(){if(document.visibilityState==='hidden')return;const byId=liveTaskIndex,now=Date.now();for(const el of $$('[data-urgency-task]')){const t=byId.get(el.dataset.urgencyTask);if(!t)continue;const u=urgencyState(t,now);for(const name of ['urgency-calm','urgency-48','urgency-24','urgency-6','urgency-overdue'])el.classList.toggle(name,name===u.className)}for(const el of $$('[data-urgency-label]')){const t=byId.get(el.dataset.urgencyLabel);if(t){const label=urgencyState(t,now).label;if(el.textContent!==label)el.textContent=label}}for(const el of $$('[data-countdown]')){const t=byId.get(el.dataset.countdown);if(!t)continue;const text=countdownText(t,now);el.classList.toggle('hidden',!text);if(el.textContent!==text)el.textContent=text}}
document.addEventListener('dragstart',e=>{const card=e.target.closest('[data-matrix-task]');if(!card||card.getAttribute('draggable')!=='true')return;dragTaskId=card.dataset.matrixTask;e.dataTransfer.setData('text/plain',dragTaskId);e.dataTransfer.effectAllowed='move'});
document.addEventListener('dragover',e=>{const zone=e.target.closest('[data-quadrant]');if(!zone||!dragTaskId)return;e.preventDefault();e.dataTransfer.dropEffect='move';zone.classList.add('drop-ready')});
document.addEventListener('dragleave',e=>{const zone=e.target.closest('[data-quadrant]');if(zone&&!zone.contains(e.relatedTarget))zone.classList.remove('drop-ready')});
document.addEventListener('drop',e=>{const zone=e.target.closest('[data-quadrant]');if(zone&&dragTaskId){e.preventDefault();moveTask(dragTaskId,zone.dataset.quadrant)}dragTaskId=null;$$('.drop-ready').forEach(el=>el.classList.remove('drop-ready'))});
document.addEventListener('dragend',()=>{dragTaskId=null;$$('.drop-ready').forEach(el=>el.classList.remove('drop-ready'))});

function badge(t){if(t.done)return ['Completed','success'];let diff=dateAt(t.due,t.time)-Date.now();if(diff<0)return ['Overdue','urgent'];if(diff<=2*DAY)return ['Due soon','soon'];return [t.priority||'Normal','purple']}
function dueLabel(t){if(!t.due)return 'No date';let d=t.due===today?'Today':t.due===localDay(new Date(Date.now()+DAY))?'Tomorrow':dateNice(t.due);return `${d} · ${t.time||'23:59'}`}
function openUrl(u){try{const x=new URL(u);if(!['http:','https:'].includes(x.protocol))throw Error();window.open(x.href,'_blank','noopener,noreferrer')}catch(e){toast('Please save a valid http(s) link first.')}}
function taskHtml(t){const [b,cls]=badge(t);return `<div class="taskitem ${t.done?'is-complete':urgencyState(t).className}" data-urgency-task="${esc(t.id)}"><input type="checkbox" class="check" data-check="${esc(t.id)}" ${t.done?'checked':''} aria-label="Mark ${esc(t.title)} complete"><div class="taskbody"><div class="tasktitle ${t.done?'done':''}">${esc(t.title)}</div><div class="taskmeta"><span>${esc(t.subject||t.category)}</span><span class="dot"></span><span>◷ ${esc(dueLabel(t))}</span><span class="source-chip">${esc(t.source||'Manual')}</span></div>${!t.done?`<span class="urgency-label" data-urgency-label="${esc(t.id)}">${urgencyState(t).label}</span><time class="countdown ${countdownText(t)?'':'hidden'}" data-countdown="${esc(t.id)}" datetime="${esc(t.due+'T'+(t.time||'23:59'))}" aria-label="Time remaining, days hours minutes seconds">${countdownText(t)}</time>`:''}${planningHtml(t)}${t.notes?`<div style="font-size:11px;color:#a2a9b7;margin-top:7px">${esc(t.notes).slice(0,180)}</div>`:''}</div><span class="tag ${cls}">${esc(b)}</span><div class="item-actions"><button type="button" class="iconbtn" data-edit="${esc(t.id)}" aria-label="Edit ${esc(t.title)}" title="Edit">${controlIcon('edit')}</button></div>${horizonHtml(t)}</div>`}
function resourceHtml(resource) {
  const id = esc(resource.id), title = esc(resource.title);
  return `<div class="resourceitem">
    <div class="resourceicon" aria-hidden="true">${controlIcon('link')}</div>
    <div class="resourceinfo">
      <strong>${title}</strong>
      <small>${esc(resource.category)}${resource.notes?' · '+esc(resource.notes).slice(0,75):''}</small>
      ${actionsDropdown('resource:' + resource.id, 'More actions for ' + resource.title, `
        ${resource.url ? `<button type="button" class="btn secondary tiny" data-open-resource="${id}">Open link</button>` : ''}
        <button type="button" class="btn secondary tiny" data-edit-resource="${id}" aria-label="Edit resource ${title}">Edit resource</button>
        <button type="button" class="btn danger tiny" data-del-resource="${id}" aria-label="Delete resource ${title}">Delete resource</button>
      `)}
    </div>
  </div>`;
}
function renderPagination(id,total,current,kind){if(total<=PAGE_SIZE){$('#'+id).innerHTML='';return}const pages=Math.ceil(total/PAGE_SIZE);$('#'+id).innerHTML=`<button type="button" class="btn secondary" data-${kind}-page="${current-1}" ${current===1?'disabled':''}>Previous</button><span class="page-info" role="status">Showing ${(current-1)*PAGE_SIZE+1}-${Math.min(total,current*PAGE_SIZE)} of ${total} · Page ${current} of ${pages}</span><button type="button" class="btn secondary" data-${kind}-page="${current+1}" ${current===pages?'disabled':''}>Next</button>`}
function render(){document.body.setAttribute('data-page',page);applyAmbient();updateAlertStatus();liveTaskIndex=new Map(data.tasks.map(t=>[t.id,t]));updateStorageStatus();if(page==='dashboard')renderDashboard();else if(page==='tasks')renderTasks();else if(page==='resources')renderResources();else if(page==='insights')renderInsights();else if(page==='calendar')renderCalendar()}
function createWeeklyOccurrence(task, now = Date.now()) {
  if (!task.repeatSeries || task.nextOccurrence) return false;
  const next = dateAt(task.due, task.time);
  const target = task.targetDate && dateAt(task.targetDate, '12:00');
  do {
    next.setDate(next.getDate() + 7);
    if (target) target.setDate(target.getDate() + 7);
  } while (next.getTime() <= now);
  const due = localDay(next);
  if (!isValidDate(due)) return false;
  const id = task.repeatSeries + '-' + due;
  if (data.tasks.some(item => item.id === id)) {
    task.nextOccurrence = id;
    return false;
  }
  const {completedAt,completedOnTime,nextOccurrence,...copy} = task;
  task.nextOccurrence = id;
  data.tasks.push({
    ...copy, id, due, done:false, created:now, targetDate:target ? localDay(target) : '',
    alerted:false, alertedFor:'', reminderSent:[],
    subtasks:(task.subtasks || []).map(subtask=>({...subtask,done:false}))
  });
  return true;
}
function renderWeeklyPlan() {
  const root = $('#weeklyPlan');
  if (!root) return;
  const now = Date.now();
  const end = new Date(now);
  end.setDate(end.getDate() + 7);
  const due = data.tasks.filter(task => !task.done && dateAt(task.due,task.time).getTime() >= now && dateAt(task.due,task.time) < end)
    .sort((a,b) => dateAt(a.due,a.time) - dateAt(b.due,b.time));
  root.innerHTML = due.length ? '<ul class="weekly-list">' + due.slice(0,7).map(task =>
    '<li><button type="button" class="textlink" data-edit="' + esc(task.id) + '">' + esc(task.title) + '</button><time>' + esc(dueLabel(task)) + '</time></li>'
  ).join('') + '</ul>' + (due.length > 7 ? '<p>' + (due.length - 7) + ' more in Deadlines.</p>' : '')
    : '<p>No unfinished deadlines due in the next seven days.</p>';
}
function renderDashboard(){let now=Date.now(),active=data.tasks.filter(t=>!t.done),soon=active.filter(t=>{let d=dateAt(t.due,t.time)-now;return d>=0&&d<=2*DAY}),overdue=active.filter(t=>dateAt(t.due,t.time)<now),done=data.tasks.length-active.length,rate=data.tasks.length?Math.round(done*100/data.tasks.length):0;$('#stat-active').textContent=active.length;$('#stat-soon').textContent=soon.length;$('#stat-done').textContent=done;$('#stat-resources').textContent=data.resources.length;$('#dashProgressText').textContent=rate+'%';$('#dashProgressBar').style.width=rate+'%';let ordered=[...active].sort((a,b)=>dateAt(a.due,a.time)-dateAt(b.due,b.time));$('#dashboardTasks').innerHTML=ordered.length?ordered.slice(0,5).map(taskHtml).join(''):'<div class="empty"><b>You are all caught up!</b>Add a deadline to get started.</div>';$('#dashResources').innerHTML=data.resources.length?[...data.resources].sort((a,b)=>b.created-a.created).slice(0,4).map(resourceHtml).join(''):'<div class="empty">No saved links yet.</div>';}
function renderTasks(){syncSmartControls();if(panicMode){renderPanic();return}if(taskView==='matrix'){renderMatrix();return}let now=Date.now();const search=$('#globalSearch').value.toLowerCase().trim();let tasks=data.tasks.filter(t=>[t.title,t.subject,t.category,t.notes,t.source,t.url].join(' ').toLowerCase().includes(search));tasks=tasks.filter(t=>filter==='all'||(filter==='completed'&&t.done)||(filter==='overdue'&&!t.done&&dateAt(t.due,t.time)<now)||(filter==='upcoming'&&!t.done&&dateAt(t.due,t.time)>=now));if($('#categoryFilter').value!=='all')tasks=tasks.filter(t=>t.category===$('#categoryFilter').value);let sort=$('#sortOrder').value;tasks.sort((a,b)=>deadlineSort(a,b,sort));const count=tasks.length;taskPage=Math.min(Math.max(1,taskPage),Math.max(1,Math.ceil(count/PAGE_SIZE)));const visible=tasks.slice((taskPage-1)*PAGE_SIZE,taskPage*PAGE_SIZE);$('#allTasks').innerHTML=visible.length?visible.map(taskHtml).join(''):'<div class="empty"><b>No deadlines found</b>Try another filter or add a task.</div>';;renderPagination('taskPagination',count,taskPage,'task');}
function renderResources(){const search=$('#globalSearch').value.toLowerCase().trim();let rs=data.resources.filter(r=>[r.title,r.notes,r.category,r.url].join(' ').toLowerCase().includes(search));if($('#resourceCategoryFilter').value!=='all')rs=rs.filter(r=>r.category===$('#resourceCategoryFilter').value);rs.sort((a,b)=>b.created-a.created);const count=rs.length;resourcePage=Math.min(Math.max(1,resourcePage),Math.max(1,Math.ceil(count/PAGE_SIZE)));const visible=rs.slice((resourcePage-1)*PAGE_SIZE,resourcePage*PAGE_SIZE);$('#allResources').innerHTML=visible.length?visible.map(r=>`<div style="padding:0 18px">${resourceHtml(r)}</div>`).join(''):'<div class="empty">No resources found. Save a link from a class message.</div>';renderPagination('resourcePagination',count,resourcePage,'resource');}
function renderInsights(){renderWeeklyPlan();renderCompletionAnalytics();let now=Date.now(),active=data.tasks.filter(t=>!t.done),soon=active.filter(t=>{let d=dateAt(t.due,t.time)-now;return d>=0&&d<=2*DAY}),overdue=active.filter(t=>dateAt(t.due,t.time)<now),done=data.tasks.length-active.length,rate=data.tasks.length?Math.round(done*100/data.tasks.length):0;$('#i-total').textContent=data.tasks.length;$('#i-rate').textContent=rate+'%';$('#i-overdue').textContent=overdue.length;$('#i-week').textContent=active.filter(t=>{let d=dateAt(t.due,t.time)-now;return d>=0&&d<=7*DAY}).length;let cats=['Assignment','Quiz','Lab','Exam','Hackathon','Event','Other'],max=Math.max(1,...cats.map(c=>data.tasks.filter(t=>t.category===c).length));$('#categoryBars').innerHTML=cats.map(c=>{let n=data.tasks.filter(t=>t.category===c).length;return `<div class="barcol"><div style="font-weight:800;color:#59617d;margin-bottom:5px">${n}</div><div class="bar" style="height:${Math.max(4,Math.round(n/max*105))}px"></div>${esc(c)}</div>`}).join('');$('#workloadDetails').innerHTML=`<div class="insightbox"><b>${active.length}</b> active deadlines still need attention</div><div class="insightbox"><b style="color:#d95362">${overdue.length}</b> overdue deadline(s) to review</div><div class="insightbox"><b>${data.resources.length}</b> useful study resource(s) saved</div><div class="notice">Tip: prioritize overdue deadlines first, then work through the next 48 hours.</div>`;}
function renderCalendar(){const root=$('#calendarGrid');$('#calendarTitle').textContent=new Date(year,month,1).toLocaleString('en-IN',{month:'long',year:'numeric'});const first=(new Date(year,month,1).getDay()+6)%7,max=new Date(year,month+1,0).getDate(),byDay=new Map();for(const t of data.tasks){if(!byDay.has(t.due))byDay.set(t.due,[]);byDay.get(t.due).push(t)}let cells=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>`<div class="caldayname">${d}</div>`);for(let i=0;i<Math.ceil((first+max)/7)*7;i++){const d=new Date(year,month,i-first+1),key=localDay(d),events=byDay.get(key)||[];cells.push(`<div class="calday ${d.getMonth()===month?'':'faded'} ${key===today?'today':''}"><div class="calnum">${d.getDate()}</div>${events.slice(0,3).map(t=>`<button type="button" class="calentry ${t.done?'completed':urgencyState(t).className}" data-edit="${esc(t.id)}" aria-label="Edit ${esc(t.title)}, due ${esc(dueLabel(t))}">${esc(t.title)}</button>`).join('')}${events.length>3?`<small>+${events.length-3} more in deadline list</small>`:''}</div>`)}root.innerHTML=cells.join('')}
function navigate(next){page=next;document.body.setAttribute('data-page',page);$$('.nav').forEach(b=>b.classList.toggle('active',b.dataset.page===page));$$('.view').forEach(v=>v.classList.toggle('active',v.id==='view-'+page));$$('[data-go]').forEach(b=>b.classList.toggle('active',b.dataset.go===page));render();const heading=$('#view-'+page+' h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}window.scrollTo({top:0,behavior:'auto'})}
function modalForm(type,id=null,defaults={}){$('#toast').classList.add('hidden');modalReturnFocus=document.activeElement;let isTask=type==='task',obj=isTask?data.tasks.find(t=>t.id===id):data.resources.find(r=>r.id===id);obj={...defaults,...obj};editing={type,id};const taskFields=`<div class="formgroup wide"><label for="fTitle">Deadline title *</label><input id="fTitle" class="field" required maxlength="140" value="${esc(obj.title||'')}" placeholder="e.g. Submit Python assignment"></div><div class="formgroup"><label for="fCategory">Category</label><select class="select" id="fCategory">${['Assignment','Quiz','Lab','Exam','Hackathon','Event','Other'].map(x=>`<option ${obj.category===x?'selected':''}>${x}</option>`).join('')}</select></div><div class="formgroup"><label for="fSubject">Subject / course</label><input id="fSubject" class="field" maxlength="80" value="${esc(obj.subject||'')}" placeholder="Python / Mathematics"></div><div class="formgroup"><label for="fDue">Official deadline *</label><input id="fDue" type="date" class="field" required value="${esc(obj.due??today)}"></div><div class="formgroup"><label for="fTime">Due time</label><input id="fTime" type="time" class="field" value="${esc(obj.time||'23:59')}"></div><div class="formgroup"><label for="fRepeat">Repeat</label><select class="select" id="fRepeat"><option value="">Never</option><option value="weekly" ${obj.repeatSeries?'selected':''}>Weekly</option></select><small>Creates the next weekly deadline when you complete this one.</small></div><div class="formgroup"><label for="fTarget">Personal target date</label><input id="fTarget" type="date" class="field" value="${esc(obj.targetDate||'')}" max="${esc(obj.due||'')}"><small>Optional. Must be on or before the official deadline.</small></div><div class="formgroup wide"><label for="fSubtasks">Subtasks / milestones (one per line)</label><textarea id="fSubtasks" class="field" rows="4" maxlength="3000" placeholder="Research&#10;First draft&#10;Review">${esc((obj.subtasks||[]).map(x=>x.title).join('\n'))}</textarea><small>Up to 30 items. Unchanged labels keep their completion status.</small></div><div class="formgroup"><label for="fPriority">Priority</label><select id="fPriority" class="select">${['High','Medium','Low'].map(x=>`<option ${obj.priority===x?'selected':''}>${x}</option>`).join('')}</select></div><div class="formgroup"><label for="fSource">Source</label><input id="fSource" class="field" maxlength="80" value="${esc(obj.source||'Manual')}" placeholder="Official class group"></div><div class="formgroup wide"><label for="fUrl">Submission / registration URL (optional)</label><input id="fUrl" class="field" type="url" value="${esc(obj.url||'')}" placeholder="https://..."></div><fieldset class="formgroup wide reminder-picker"><legend>Remind me before the official deadline</legend><div class="reminder-options">${[10080,1440,120,60,30,10].map(m=>`<label><input type="checkbox" name="reminder" value="${m}" ${(obj.reminderMinutes||[60]).includes(m)?'checked':''}> ${esc(reminderLabel(m))}</label>`).join('')}</div><label for="fCustomReminder">Custom interval (minutes, optional)</label><input id="fCustomReminder" class="field" type="text" inputmode="numeric" placeholder="e.g. 180, 360 (minutes)" value="${esc((obj.reminderMinutes||[]).filter(m=>![10080,1440,120,60,30,10].includes(m)).join(', '))}"><small>Up to 30 days before. Uncheck all options for no reminders. Keep this page open; background tabs may be delayed.</small></fieldset><div class="formgroup wide"><label for="fNotes">Notes / copied announcement</label><textarea id="fNotes" class="field" maxlength="3000">${esc(obj.notes||'')}</textarea></div>`;
const resourceFields=`<div class="formgroup wide"><label for="fTitle">Resource name *</label><input class="field" id="fTitle" maxlength="140" required value="${esc(obj.title||'')}" placeholder="e.g. Physics previous year questions"></div><div class="formgroup"><label for="fCategory">Category</label><select class="select" id="fCategory">${['Notes','Submission link','Past papers','Event','Other'].map(x=>`<option ${obj.category===x?'selected':''}>${x}</option>`).join('')}</select></div><div class="formgroup"><label for="fUrl">URL (optional)</label><input class="field" id="fUrl" type="url" value="${esc(obj.url||'')}" placeholder="https://drive.google.com/..."></div><div class="formgroup wide"><label for="fNotes">Notes</label><textarea class="field" id="fNotes" maxlength="3000">${esc(obj.notes||'')}</textarea></div>`;
$('#modalRoot').className='modalwrap';$('#modalRoot').innerHTML=`<form class="modal" id="editorForm" role="dialog" aria-modal="true" aria-labelledby="editorTitle"><div class="modalheader"><h2 id="editorTitle">${id?'Edit':'Add'} ${isTask?'deadline':'resource'}</h2><button type="button" class="iconbtn" id="closeModal" aria-label="Close">${controlIcon('close')}</button></div><div class="formgrid">${isTask?taskFields:resourceFields}</div><div class="modalfoot"><button type="button" class="btn secondary" id="cancelModal">Cancel</button><button type="submit" class="btn primary">${id?'Save changes':'Save '+(isTask?'deadline':'resource')}</button></div></form>`;$('#fTitle').focus()}
function closeModal(){const wasProfile=!!$('#profileEditorForm');$('#modalRoot').className='hidden';$('#modalRoot').innerHTML='';editing=null;if(wasProfile)$('#profileButton').focus();else if(modalReturnFocus&&modalReturnFocus.isConnected)modalReturnFocus.focus()}
function validatedUrl(s){if(!s)return '';try{let u=new URL(s);if(!['https:','http:'].includes(u.protocol))throw Error();return u.href}catch(e){throw Error('URL must start with https:// or http://')}}
function saveForm(e){e.preventDefault();try{let obj={title:$('#fTitle').value.trim(),category:$('#fCategory').value,notes:$('#fNotes').value.trim(),url:validatedUrl($('#fUrl').value.trim())};if(!obj.title)throw Error('Please enter a title.');if(editing.type==='task'){Object.assign(obj,{subject:$('#fSubject').value.trim(),due:$('#fDue').value,time:$('#fTime').value||'23:59',priority:$('#fPriority').value,source:$('#fSource').value.trim()||'Manual'});if(!isValidDate(obj.due))throw Error('Please choose a valid due date.');if(!isValidTime(obj.time))throw Error('Please choose a valid due time.');obj.targetDate=$('#fTarget').value;if(obj.targetDate&&(!isValidDate(obj.targetDate)||obj.targetDate>obj.due))throw Error('Target date must be on or before the official deadline.');const oldTask=data.tasks.find(t=>t.id===editing.id);obj.repeatSeries=$('#fRepeat').value==='weekly'?(oldTask?.repeatSeries||uid()):'';obj.subtasks=makeSubtasks($('#fSubtasks').value,oldTask?.subtasks||[]);const custom=$('#fCustomReminder').value;obj.reminderMinutes=[...new Set([...$$('input[name=reminder]:checked').map(el=>Number(el.value)),...(custom?custom.split(',').map(x=>Number(x.trim())):[])])].sort((a,b)=>b-a);if(!validReminderFields(obj))throw Error('Choose a valid reminder interval.');obj.reminderSent=(oldTask&&oldTask.due===obj.due&&oldTask.time===obj.time)?(oldTask.reminderSent||[]):[]}let list=editing.type==='task'?data.tasks:data.resources;let old=list.find(x=>x.id===editing.id);if(old)Object.assign(old,obj,{alerted:false,alertedFor:''});else list.push({id:uid(),created:Date.now(),done:false,alerted:false,...obj});const persisted=save();closeModal();render();toast(persisted?'Saved successfully':'Saved for this session only. Export a backup before closing.')}catch(err){toast(err.message)}}
function parseMessage(text){const withoutUrls=text.replace(/https?:\/\/\S+/gi,' '),u=(text.match(/https?:\/\/[^\s<>"']+/i)||[])[0]||'',cleanUrl=u.replace(/[),.;!?]+$/,'');let d='',time='23:59',dateIssue='',recognizedTime=false;const now=new Date(),numeric=withoutUrls.match(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/),india=withoutUrls.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})\b/),named=withoutUrls.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:\s*,?\s*(\d{4}))?\b/i);let parts=null;if(numeric)parts=[+numeric[1],+numeric[2],+numeric[3]];else if(india)parts=[+india[3],+india[2],+india[1]];else if(named){const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];parts=[named[3]?+named[3]:now.getFullYear(),months.indexOf(named[2].toLowerCase().slice(0,3))+1,+named[1]];if(!named[3])dateIssue='Year not supplied; using '+parts[0]+'. Review before saving.'}else if(/\btomorrow\b/i.test(withoutUrls)){const tomorrow=new Date(now);tomorrow.setDate(tomorrow.getDate()+1);d=localDay(tomorrow)}else if(/\btoday\b/i.test(withoutUrls))d=localDay(now);if(parts){const candidate=parts[0]+'-'+String(parts[1]).padStart(2,'0')+'-'+String(parts[2]).padStart(2,'0');if(isValidDate(candidate))d=candidate;else dateIssue='The stated date is not a valid calendar date. Choose a date manually.'}if(!d&&!dateIssue)dateIssue='No supported date found. Choose a date manually.';const tm=withoutUrls.match(/\b(1[0-2]|0?[1-9])\s*:\s*([0-5]\d)\s*(am|pm)\b/i)||withoutUrls.match(/\b(1[0-2]|0?[1-9])\s*(am|pm)\b/i),t24=withoutUrls.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);if(tm){const ap=(tm[3]||tm[2]).toLowerCase(),h=Number(tm[1])%12+(ap==='pm'?12:0);time=String(h).padStart(2,'0')+':'+(tm[3]?tm[2]:'00');recognizedTime=true}else if(t24){time=String(+t24[1]).padStart(2,'0')+':'+t24[2];recognizedTime=true}const category=/\b(hackathon|registration|contest)\b/i.test(withoutUrls)?'Hackathon':/\bquiz\b/i.test(withoutUrls)?'Quiz':/\blab\b/i.test(withoutUrls)?'Lab':/\b(exam|test)\b/i.test(withoutUrls)?'Exam':/\b(club|event|workshop)\b/i.test(withoutUrls)?'Event':'Assignment';const title=withoutUrls.replace(/\s+/g,' ').trim().slice(0,95)||'Important class announcement';return {title,category,due:d,time,url:cleanUrl,source:'Pasted message',notes:text,priority:'Medium',subject:'',recognizedDate:!!d,recognizedTime,dateIssue}}
function handleCaptured(){const input=$('#captureText').value.trim();if(!input){toast('Paste a message first.');return}captureResult=parseMessage(input);$('#capturePreview').classList.remove('hidden');$('#captureSummary').innerHTML=`<b>Title:</b> ${esc(captureResult.title)}<br><b>Category:</b> ${esc(captureResult.category)}<br><b>Date:</b> ${captureResult.recognizedDate?dateNice(captureResult.due):'Choose manually; no date will be prefilled'}<br>${captureResult.dateIssue?`<b>Review:</b> ${esc(captureResult.dateIssue)}<br>`:''}<b>Time:</b> ${captureResult.recognizedTime?esc(captureResult.time):'Not found; defaults to 23:59. Review before saving.'}<br><b>Link:</b> ${captureResult.url?esc(captureResult.url):'None detected'}<br><small>One deadline per message. Check all details before saving.</small>`}
let reminderChecking=false;
async function noticeCheck(){if((document.body.dataset?.entry && document.body.dataset.entry!=='ready')||reminderChecking||!('Notification'in window)||Notification.permission!=='granted')return;reminderChecking=true;let changed=false;try{const now=Date.now();for(const t of data.tasks){const crossed=eligibleReminders(t,now);if(!crossed.length)continue;const nearest=Math.min(...crossed),key=t.due+'T'+(t.time||'23:59');try{await sendDesktopAlert('Deadline Rescue: '+t.title,{body:`Due ${dueLabel(t)} · ${reminderLabel(nearest)} reminder`,tag:'deadline-'+t.id+'-'+key,data:{taskId:t.id}});t.reminderSent=[...new Set([...(t.reminderSent||[]),...crossed.map(m=>key+'@'+m)])].slice(-16);t.alerted=true;if(crossed.includes(60))t.alertedFor=key;changed=true;playAlertTone()}catch(e){toast('Reminder could not be delivered. Check browser notification settings.')}}}finally{if(changed)save();reminderChecking=false}}
function isValidDate(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const [y,m,d]=s.split('-').map(Number);if(y<1000||y>9999||m<1||m>12||d<1||d>31)return false;const date=new Date(y,m-1,d);return date.getFullYear()===y&&date.getMonth()===m-1&&date.getDate()===d}
function isValidTime(s){return typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s)}
function validText(v,max,required=false){return v===undefined?!required:typeof v==='string'&&v.length<=max&&(!required||v.trim().length>0)}
function validBackupUrl(v){if(v===undefined||v==='')return true;if(!validText(v,2048))return false;try{return ['https:','http:'].includes(new URL(v).protocol)}catch(e){return false}}
function validImport(x){if(!x||typeof x!=='object'||!Array.isArray(x.tasks)||!Array.isArray(x.resources)||x.tasks.length>=10000||x.resources.length>=10000)return false;const tasks=['Assignment','Quiz','Lab','Exam','Hackathon','Event','Other'],resources=['Notes','Submission link','Past papers','Event','Other'];const common=t=>t&&typeof t==='object'&&validText(t.id,100,true)&&validText(t.title,140,true)&&validText(t.notes,3000)&&validBackupUrl(t.url)&&(t.created===undefined||typeof t.created==='number'&&Number.isFinite(t.created));if(!x.tasks.every(t=>common(t)&&isValidDate(t.due)&&(t.time===undefined||isValidTime(t.time))&&validText(t.subject,80)&&validText(t.source,80)&&(t.category===undefined||tasks.includes(t.category))&&(t.priority===undefined||['High','Medium','Low'].includes(t.priority))&&(t.done===undefined||typeof t.done==='boolean')&&(t.alerted===undefined||typeof t.alerted==='boolean')&&validText(t.alertedFor,30)&&validPlanning(t)&&(t.important===undefined||typeof t.important==='boolean')&&(t.urgentOverride===undefined||typeof t.urgentOverride==='boolean')))return false;if(!x.resources.every(r=>common(r)&&(r.category===undefined||resources.includes(r.category))))return false;return new Set(x.tasks.map(t=>t.id)).size===x.tasks.length&&new Set(x.resources.map(r=>r.id)).size===x.resources.length}
function normalizeWorkspace(x){const common=t=>({id:t.id,title:t.title.trim(),notes:t.notes||'',url:t.url||'',created:t.created??0});return {tasks:x.tasks.map(t=>({...common(t),due:t.due,...planningFields(t),time:t.time||'23:59',subject:t.subject||'',source:t.source||'Manual',category:t.category||'Other',priority:t.priority||'Medium',done:!!t.done,alerted:!!t.alerted,alertedFor:t.alertedFor||'',...(typeof t.important==='boolean'?{important:t.important}:{}),...(typeof t.urgentOverride==='boolean'?{urgentOverride:t.urgentOverride}:{})})),resources:x.resources.map(r=>({...common(r),category:r.category||'Other'}))}}
function download(name,text,type='application/json'){let blob=new Blob([text],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),500)}
document.addEventListener('click',e=>{let b=e.target.closest('button,[data-edit]');if(!b)return;if(b.id==='panicModeBtn'||b.hasAttribute('data-panic-start')){togglePanic();return}if(b.id==='listViewBtn'||b.id==='matrixViewBtn'){taskView=b.id==='matrixViewBtn'?'matrix':'list';taskPage=1;render();return}if(b.id==='profileButton'){toggleProfileMenu();return}if(b.id==='editProfileBtn'){openProfileEditor();return}if(b.id==='profileSettingsBtn'){closeProfileMenu();navigate('settings');const heading=$('#view-settings h1');heading.tabIndex=-1;heading.focus();return}if(b.id==='closeProfileEditor'||b.id==='cancelProfileEditor'){closeModal();return}if(b.dataset.taskPage){taskPage=Number(b.dataset.taskPage);renderTasks();return}if(b.dataset.resourcePage){resourcePage=Number(b.dataset.resourcePage);renderResources();return}if(b.id==='recoveryBackupBtn'&&unreadableBackup!==null){download('deadline-rescue-original-recovery.json',unreadableBackup);return}if(b.dataset.page){navigate(b.dataset.page);return}if(b.dataset.go){navigate(b.dataset.go);return}if(b.hasAttribute('data-add')){modalForm('task');return}if(b.dataset.edit){modalForm('task',b.dataset.edit);return}if(b.dataset.del){if(confirm('Delete this deadline?')){data.tasks=data.tasks.filter(t=>t.id!==b.dataset.del);const persisted=save();render();toast(persisted?'Deadline deleted':'Deleted for this session only. Export a backup to keep this change.')}return}if(b.dataset.openTask){let t=data.tasks.find(x=>x.id===b.dataset.openTask);if(t)openUrl(t.url);return}if(b.dataset.editResource){modalForm('resource',b.dataset.editResource);return}if(b.dataset.delResource){if(confirm('Delete this resource?')){data.resources=data.resources.filter(r=>r.id!==b.dataset.delResource);const persisted=save();render();toast(persisted?'Resource deleted':'Deleted for this session only. Export a backup to keep this change.')}return}if(b.dataset.openResource){let r=data.resources.find(x=>x.id===b.dataset.openResource);if(r)openUrl(r.url);return}if(b.id==='closeModal'||b.id==='cancelModal'){closeModal();return}if(b.id==='addResourceBtn'){modalForm('resource');return}if(b.id==='calendarPrev'){month--;if(month<0){month=11;year--}renderCalendar();return}if(b.id==='calendarNext'){month++;if(month>11){month=0;year++}renderCalendar();return}if(b.id==='calendarToday'){month=new Date().getMonth();year=new Date().getFullYear();renderCalendar();return}if(b.id==='analyzeBtn'){handleCaptured();return}if(b.id==='captureTaskBtn'&&captureResult){modalForm('task',null,captureResult);return}if(b.id==='captureResourceBtn'&&captureResult){modalForm('resource',null,{title:captureResult.title,category:captureResult.category==='Hackathon'?'Event':'Other',url:captureResult.url,notes:captureResult.notes});return}if(b.id==='requestAlerts'||b.id==='notifyBtn'){enableAlerts();return}if(b.id==='exportBtn'||b.id==='quickExportBackup'){download('deadline-rescue-backup-'+today+'.json',JSON.stringify(data,null,2));toast('Backup downloaded');return}if(b.id==='resetBtn'){if(confirm('Remove all deadlines and resources from this workspace? This cannot be undone.')){data={tasks:[],resources:[]};const persisted=persistWorkspace(data,true);render();toast(persisted?'Workspace cleared':'Cleared for this session only. Browser storage was not changed.')}return}});
document.addEventListener('change',e=>{let el=e.target;if(el.dataset.matrixPlacement){moveTask(el.dataset.matrixPlacement,el.value);return}if(el.matches('[data-check]')){let task=data.tasks.find(t=>t.id===el.dataset.check);if(task){let repeated=false;task.done=el.checked;if(task.done){task.completedAt=Date.now();task.completedOnTime=task.completedAt<=dateAt(task.due,task.time).getTime();repeated=createWeeklyOccurrence(task,task.completedAt)}else{delete task.completedAt;delete task.completedOnTime}const persisted=save();render();const restored=$$('[data-check]').find(x=>x.dataset.check===task.id);if(restored)restored.focus({preventScroll:true});if(task.done)completionFeedback(task.id);toast(persisted?(repeated?'Deadline complete. Next weekly deadline added.':task.done?'Deadline complete. Nicely done.':'Task marked incomplete'):'Changed for this session only. Export a backup to keep this change.')}}if(el.id==='statusFilter'){filter=['upcoming','overdue','completed'].includes(el.value)?el.value:'all';taskPage=1;render();return}if(['categoryFilter','sortOrder','resourceCategoryFilter'].includes(el.id)){taskPage=1;resourcePage=1;render()}if(el.id==='importFile'&&el.files[0]){let file=el.files[0];if(file.size>5e6){toast('Backup file is too large.');return}file.text().then(txt=>{let parsed=JSON.parse(txt);if(!validImport(parsed))throw Error('Invalid backup format');const next=normalizeWorkspace(parsed);if(confirm('Replace current workspace with imported backup? Export the current workspace first if you need to keep it.')){if(!persistWorkspace(next,true)){toast('Backup was not restored because this browser could not save it. Your current workspace is unchanged.');return}data=next;taskPage=1;resourcePage=1;render();toast('Backup restored')}}).catch(()=>toast('Backup rejected. Check dates, times, links, field lengths and duplicate IDs. Your current workspace is unchanged.'));el.value=''}});
document.addEventListener('submit',e=>{if(e.target.id==='editorForm')saveForm(e);if(e.target.id==='profileEditorForm')saveProfile(e)});$('#globalSearch').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{taskPage=1;resourcePage=1;if(!['tasks','resources'].includes(page))navigate('tasks');else render()},180)});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#modalRoot').classList.contains('hidden'))closeModal();if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)&&!document.activeElement.isContentEditable){e.preventDefault();$('#globalSearch').focus()}});$('#modalRoot').addEventListener('click',e=>{if(e.target.id==='modalRoot')closeModal()});document.addEventListener('deadline:navigate',e=>{if(['dashboard','tasks','calendar','capture','resources','insights','settings'].includes(e.detail))navigate(e.detail)});function refreshDay(){applyAmbient();updateHorizons();today=localDay(new Date());$('#todayPill').textContent=new Date().toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short'})}refreshDay();if(needsInitialSave)save();render();noticeCheck();if(typeof navigator!=='undefined'&&'serviceWorker' in navigator){navigator.serviceWorker.register('./sw.js').catch(()=>{/* Local persistence still works if offline caching is unavailable. */})}setInterval(updateLiveUrgency,1000);setInterval(noticeCheck,15000);function refreshWorkspace() {
  refreshDay();
  // Replacing a view while its controls are focused drops keyboard focus.
  if (document.visibilityState === 'visible' && !document.activeElement?.closest?.('.view')) render();
  noticeCheck();
}
setInterval(refreshWorkspace,60000);
document.addEventListener('visibilitychange',()=>{
  if (document.visibilityState==='visible') refreshWorkspace();
});
function mergeWorkspace(base, local, remote, preferLocal = false) {
  let conflicts = 0;
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const merge = key => {
    const indexed = [base, local, remote].map(workspace => new Map(workspace[key].map(row => [row.id, row])));
    const [before, draft, cloud] = indexed;
    const ids = new Set([...cloud.keys(), ...draft.keys(), ...before.keys()]);
    const result = [];
    for (const id of ids) {
      const original = before.get(id), edited = draft.get(id), saved = cloud.get(id);
      let chosen = saved;
      if (!equal(original, edited)) {
        if (equal(original, saved) || equal(edited, saved)) chosen = edited;
        else {
          conflicts++;
          if (preferLocal) chosen = edited;
        }
      }
      if (chosen) result.push(chosen);
    }
    return result;
  };
  const workspace = {tasks:merge('tasks'), resources:merge('resources')};
  return {workspace, conflicts};
}

function installAccountSync() {
  const button = $('#accountButton');
  const label = $('.profile-local-note');
  const syncLabel = $('#cloudSaveStatus');
  const resolveButton = $('#resolveSync');
  const reauthButton = $('#reauthSync');
  const deleteButton = $('#deleteAccount');
  const landing = $('#publicPreview');
  const empty = () => ({tasks:[], resources:[]});
  let base = empty(), draftKey, storedDraft, conflictCloud, durable = false;
  const screen = $('#entryScreen');
  const shell = $('#workspaceShell');
  const entryStatus = $('#entryStatus');
  function showPhase(phase) {
    document.body.dataset.entry = phase;
    shell.hidden = shell.inert = phase !== 'ready';
    screen.hidden = phase === 'ready';
    entryStatus.hidden = phase === 'sign-in';
    landing.hidden = phase !== 'sign-in';
  }
  function showLoading() {
    entryStatus.innerHTML = '<span class="entry-spinner" aria-hidden="true"></span><p>Loading your workspace…</p>';
    showPhase('loading');
  }
  let signedIn = false, revision = 0, pending = null, sending = false, paused = false;
  let guestWorkspace, guestStorageStatus, sessionKey;
  const status = message => {
    label.textContent = syncLabel.textContent = message;
  };
  function persistDraft() {
    try {
      if (localStorage.getItem(draftKey) !== storedDraft) {
        durable = false;
        return;
      }
      const content = pending ? JSON.stringify({base, workspace:pending}) : null;
      if (content === null) localStorage.removeItem(draftKey);
      else localStorage.setItem(draftKey, content);
      storedDraft = content;
      durable = true;
    } catch { durable = false; }
  }
  function acceptCloud(cloud, preferLocal = false) {
    const remote = cloud.workspace ? normalizeWorkspace(cloud.workspace) : empty();
    if (pending) {
      const merged = mergeWorkspace(base, pending, remote, preferLocal);
      if (merged.conflicts && !preferLocal) {
        paused = true;
        conflictCloud = cloud;
        resolveButton.hidden = false;
        status(merged.conflicts + ' item(s) changed on another device. Review before saving.');
        return;
      }
      pending = merged.workspace;
      data = structuredClone(pending);
      render();
    }
    base = remote;
    revision = cloud.revision;
    persistDraft();
  }
  const session = (path, method = 'GET', payload) => fetch(path, {
    method, cache:'no-store', credentials:'same-origin', signal:AbortSignal.timeout(12000),
    headers:{...(sessionKey ? {'X-Workspace-Session':sessionKey} : {}), ...(payload ? {'Content-Type':'application/json'} : {})},
    ...(payload ? {body: JSON.stringify(payload)} : {})
  });
  async function flush() {
    if (sending || paused || !pending) return;
    sending = true;
    const snapshot = pending;
    try {
      const response = await session('/api/workspace', 'PUT', {revision,workspace:snapshot});
      if (response.status === 409) {
        const fresh = await session('/api/workspace');
        if (fresh.status === 401) {
          paused = true;
          reauthButton.hidden = false;
          status('Sign in again to resume cloud saving.');
          return;
        }
        if (!fresh.ok) throw new Error('Could not refresh workspace');
        const cloud = await fresh.json();
        if (cloud.session !== sessionKey) {
          paused = true;
          reauthButton.hidden = false;
          status('Your session changed. Sign in to the original account to recover these edits.');
          return;
        }
        acceptCloud(cloud);
      } else if (response.status === 401) {
        paused = true;
        reauthButton.hidden = false;
        status('Your session expired. Sign in again to resume cloud saving.');
      } else if (!response.ok) {
        const lastError = response.status === 413 ? 'This workspace is too large to sync.' : 'Cloud save failed.';
        status(lastError + (durable ? ' Edits are saved on this device.' : ' Export a backup before closing this tab.'));
      } else {
        ({revision} = await response.json());
        base = snapshot;
        if (snapshot === pending) pending = null;
        persistDraft();
        status(pending ? 'Saving to your account…' : 'Saved to your Google account');
      }
    } catch { status(durable ? 'Offline. Edits are saved on this device and will sync when connected.' : 'Offline. Export a backup before closing this tab.'); }
    finally {
      sending = false;
      if (!paused && pending && pending !== snapshot) void flush();
    }
  }
  async function restore(firstLogin = false) {
    showLoading();
    try {
      const response = await session('/api/workspace');
      if (response.status === 401) {
        showPhase('sign-in');
        return;
      }
      if (!response.ok) throw new Error();
      const cloud = await response.json();
      if (cloud.workspace && !validImport(cloud.workspace)) throw new Error();
      guestWorkspace = data;
      guestStorageStatus = {storageWarning,storageBlocked,unreadableBackup};
      sessionKey = cloud.session;
      draftKey = 'deadline-rescue-draft:' + cloud.draftScope;
      revision = cloud.revision;
      signedIn = true;
      storageBlocked = false;
      unreadableBackup = null;
      storageWarning = '';
      const copyGuest = !cloud.workspace && firstLogin && !guestStorageStatus.storageBlocked
        && (data.tasks.length || data.resources.length)
        && window.confirm('Copy the deadlines and resources from this browser into your new Google workspace? Choose Cancel to start with an empty account.');
      data = cloud.workspace ? normalizeWorkspace(cloud.workspace)
        : copyGuest ? normalizeWorkspace(data) : {tasks:[],resources:[]};
      button.textContent = 'Sign out';
      base = cloud.workspace ? normalizeWorkspace(cloud.workspace) : empty();
      try {
        storedDraft = localStorage.getItem(draftKey);
        const draft = JSON.parse(storedDraft || 'null');
        if (draft && validImport(draft.base) && validImport(draft.workspace)) {
          base = normalizeWorkspace(draft.base);
          pending = normalizeWorkspace(draft.workspace);
          data = structuredClone(pending);
          durable = true;
          acceptCloud(cloud);
        }
      } catch { durable = false; }
      if (!paused) status(pending ? 'Recovering unsynced edits…' : 'Saved to your Google account');
      if (!cloud.workspace && !pending) persistWorkspace(data);
      else if (pending) void flush();
      render();
      showPhase('ready');
      if (firstLogin) $('#mainContent').focus();
      noticeCheck();
    } catch {
      showPhase('error');
      entryStatus.innerHTML = '<p>Could not load your workspace. Check your connection and try again.</p>';
      const retry = document.createElement('button');
      retry.className = 'btn secondary';
      retry.type = 'button';
      retry.textContent = 'Try again';
      retry.addEventListener('click', () => void restore(firstLogin), {once:true});
      entryStatus.append(retry);
    }
  }
  saveCloudWorkspace = workspace => {
    if (!signedIn) return false;
    pending = structuredClone(workspace);
    persistDraft();
    if (!paused) status('Saving to your account…');
    void flush();
    return true;
  };
  resolveButton.addEventListener('click', () => {
    if (!conflictCloud || !window.confirm('Keep your local changes for conflicting items? Changes to other items from both devices will be kept.')) return;
    acceptCloud(conflictCloud, true);
    conflictCloud = null;
    paused = false;
    resolveButton.hidden = true;
    void flush();
  });
  reauthButton.addEventListener('click', () => window.location.reload());
  deleteButton.addEventListener('click', async () => {
    if (pending || sending) { toast('Finish syncing before deleting your account.'); return; }
    if (window.prompt('This permanently deletes your cloud workspace and signs you out on all devices. Type DELETE to confirm.') !== 'DELETE') return;
    deleteButton.disabled = true;
    try {
      const response = await session('/api/account', 'DELETE');
      if (!response.ok) throw new Error();
      persistDraft();
      window.location.reload();
    } catch {
      toast('Could not delete your account. Please try again.');
      deleteButton.disabled = false;
    }
  });
  button.addEventListener('click', async () => {
    if (!signedIn) return;
    if (pending || sending) { toast('Finish cloud saving or export a backup before signing out.'); return; }
    button.disabled = true;
    try {
      const response = await session('/api/account/logout','POST');
      if (!response.ok && response.status !== 401) throw new Error();
      signedIn = false;
      sessionKey = undefined;
      data = guestWorkspace;
      ({storageWarning,storageBlocked,unreadableBackup} = guestStorageStatus);
      status('Saved on this device');
      closeModal();
      closeProfileMenu();
      showPhase('sign-in');
    } catch { toast('Could not sign out. Try again when connected.'); }
    finally { button.disabled = false; }
  });
  document.addEventListener('deadline:account-login',()=>void restore(true));
  window.addEventListener('online',()=>void flush());
  window.addEventListener('beforeunload',event=>{
    if (!pending || durable) return;
    event.preventDefault();
    event.returnValue = '';
  });
  setInterval(()=>void flush(),15000);
  void restore();
}

if (typeof fetch === 'function' && document.querySelector('#entryScreen')) installAccountSync();
})();
