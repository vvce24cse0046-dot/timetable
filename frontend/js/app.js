/* ============================================================
   app.js — the web page (UI + talking to the backend API)
   The scheduler / room assignment / lookup tables live in core.js
   ============================================================ */
const C = TimetableCore;
const { toMin, fmtMin, computePeriods, buildColumns, uid } = C;

/* ---------- where the backend lives ----------
   - opened from the Express server (http://localhost:5000)  -> same origin
   - opened any other way (Live Server, double-click)        -> http://localhost:5000 */
const API_BASE = location.port === '5000' ? '' : 'http://localhost:5000';
const STORAGE_KEY = 'timetable-app-state';   // browser copy, used only if the backend is down

/* ============================================================
   STATE
   ============================================================ */
const TABS = [
  {id:'sections',  label:'Sections',             num:'01'},
  {id:'teachers',  label:'Teachers',             num:'02'},
  {id:'rooms',     label:'Classrooms',           num:'03'},
  {id:'subjects',  label:'Subjects & Credits',   num:'04'},
  {id:'settings',  label:'Timing Settings',      num:'05'},
  {id:'timetable', label:'Timetable',            num:'06'},
  {id:'lookup',    label:'Rooms & Staff Lookup', num:'07'},
];
let currentTab = 'sections';
let currentView = 'sections';   // timetable tab: 'sections' | 'teachers'
let lookupView = 'rooms';       // lookup tab: 'rooms' | 'staff' | 'live'
let searchText = '';
let dayFilter = '';
let liveDay = null;
let livePeriod = null;
let state = null;
let online = false;
let saveTimer = null;

function defaultState(){
  return {
    settings:{
      days:['Mon','Tue','Wed','Thu','Fri'],
      startTime:'09:00',
      endTime:'16:30',
      shortBreak:{start:'11:00', end:'11:30'},
      lunchBreak:{start:'13:30', end:'14:30'}
    },
    sections:[], teachers:[], rooms:[], allotments:[], timetable:null
  };
}

function esc(s){ return String(s==null?'':s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function sortedSections(){ return C.sortedSections(state); }
function allotment(id){ return state.allotments.find(a=>a.id===id); }
function sectionLabel(id){ const s=state.sections.find(x=>x.id===id); return s? s.label : '—'; }
function teacherName(id){ const t=state.teachers.find(x=>x.id===id); return t? t.name : '—'; }
function roomName(id){ const r=state.rooms.find(x=>x.id===id); return r? r.name : ''; }

/* ============================================================
   TALKING TO THE BACKEND  (MongoDB lives behind these calls)
   ============================================================ */
async function api(path, options = {}){
  const res = await fetch(API_BASE + path, { headers:{'Content-Type':'application/json'}, ...options });
  const data = await res.json().catch(()=>({}));
  if(!res.ok){
    const err = new Error(data.error || ('Request failed ('+res.status+')'));
    err.status = res.status;          // only set when the server answered
    throw err;
  }
  return data;
}

function updateDbStatus(){
  const el = document.getElementById('dbStatus');
  if(!el) return;
  el.textContent = online ? '● MongoDB connected' : '○ Offline — saved in this browser only';
  el.className = 'db-status' + (online ? '' : ' off');
}

async function loadState(){
  try{
    state = await api('/api/state');
    online = true;
  }catch(e){
    online = false;
    try{
      const saved = localStorage.getItem(STORAGE_KEY);
      if(saved) state = JSON.parse(saved);
    }catch(_){}
  }
  if(!state) state = defaultState();
  if(!Array.isArray(state.rooms)) state.rooms = [];
  state.sections.forEach(s=>{ if(!('roomId' in s)) s.roomId = ''; });
  updateDbStatus();
}

function scheduleSave(){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(doSave, 450);
}

// saves are queued one after another so they never overlap
let saveChain = Promise.resolve();
function doSave(){
  saveChain = saveChain.then(putState, putState);
  return saveChain;
}
async function putState(){
  try{ localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }catch(_){}
  try{
    await api('/api/state', { method:'PUT', body: JSON.stringify(state) });
    online = true; updateDbStatus(); flashSaved();
    return true;
  }catch(e){
    if(!e.status) online = false;     // no answer from the server at all
    updateDbStatus();
    return false;
  }
}

function flashSaved(){
  const el = document.getElementById('saveIndicator');
  if(!el) return;
  el.classList.add('show');
  clearTimeout(flashSaved._t);
  flashSaved._t = setTimeout(()=>el.classList.remove('show'), 1400);
}

/* ============================================================
   SHELL / TAB SWITCHING
   ============================================================ */
function renderShell(){
  document.getElementById('tabrail').innerHTML = TABS.map(t=>(
    `<button class="${t.id===currentTab?'active':''}" onclick="switchTab('${t.id}')">
      <span class="num">${t.num}</span>${esc(t.label)}
     </button>`
  )).join('');
}
function switchTab(id){ currentTab = id; renderShell(); renderPanel(); }
function renderPanel(){
  const panel = document.getElementById('panel');
  if(currentTab==='sections') panel.innerHTML = renderSections();
  else if(currentTab==='teachers') panel.innerHTML = renderTeachers();
  else if(currentTab==='rooms') panel.innerHTML = renderRooms();
  else if(currentTab==='subjects') panel.innerHTML = renderSubjects();
  else if(currentTab==='settings') panel.innerHTML = renderSettings();
  else if(currentTab==='timetable') panel.innerHTML = renderTimetableTab();
  else if(currentTab==='lookup') panel.innerHTML = renderLookup();
}
function rerenderCurrent(){ renderPanel(); }

/* ============================================================
   SECTIONS TAB
   ============================================================ */
function renderSections(){
  const rows = sortedSections();
  const roomOpts = `<option value="">— none —</option>` +
    state.rooms.filter(r=>r.type!=='lab').map(r=>`<option value="${r.id}">${esc(r.name)}</option>`).join('');
  const addForm = `<div class="addrow-form">
        <div class="field"><label>Year</label><input type="number" min="1" id="newSecYear" value="1" style="width:80px"></div>
        <div class="field"><label>Label</label><input type="text" id="newSecLabel" placeholder="e.g. 1D"></div>
        <button class="btn" onclick="addSection()">+ Add section</button>
      </div>`;
  let body = '';
  if(rows.length===0){
    body = `<div class="empty"><p>No sections yet. Add your first one below, or load the sample data to see how it all fits together.</p>
      <button class="btn brass" onclick="loadExample()">Load example data (1A–1C, 2A–2C)</button></div>` + addForm;
  } else {
    body = `<table class="data"><thead><tr><th style="width:90px">Year</th><th>Section label</th><th>Home classroom</th><th style="width:50px"></th></tr></thead><tbody>`;
    rows.forEach(s=>{
      body += `<tr>
        <td><input type="number" min="1" value="${esc(s.year)}" aria-label="Year" oninput="updateSection('${s.id}','year',this.value)"></td>
        <td><input type="text" value="${esc(s.label)}" aria-label="Section label" oninput="updateSection('${s.id}','label',this.value)"></td>
        <td><select aria-label="Home classroom" onchange="updateSection('${s.id}','roomId',this.value)">${roomOpts.replace(`value="${s.roomId||''}"`, `value="${s.roomId||''}" selected`)}</select></td>
        <td><button class="row-del" title="Delete section" onclick="deleteSection('${s.id}')">✕</button></td>
      </tr>`;
    });
    body += `</tbody></table>` + addForm;
  }
  return `<h2>Sections</h2>
    <p class="lede">Each row is one class group — like 1A or 2C — that gets its own weekly timetable. Pick a home classroom (add rooms on the Classrooms tab) and that section's theory classes go there whenever it is free.</p>
    <div class="card">${body}</div>`;
}
function addSection(){
  const year = document.getElementById('newSecYear').value || 1;
  const label = document.getElementById('newSecLabel').value.trim();
  if(!label) return;
  state.sections.push({id:uid(), year:Number(year), label, roomId:''});
  scheduleSave(); rerenderCurrent();
}
function updateSection(id, field, value){
  const s = state.sections.find(x=>x.id===id); if(!s) return;
  s[field] = field==='year' ? (Number(value)||1) : value;
  scheduleSave();
}
function deleteSection(id){
  state.sections = state.sections.filter(s=>s.id!==id);
  state.allotments = state.allotments.filter(a=>a.sectionId!==id);
  scheduleSave(); rerenderCurrent();
}

/* ============================================================
   TEACHERS TAB
   ============================================================ */
function renderTeachers(){
  let body;
  if(state.teachers.length===0){
    body = `<div class="empty"><p>No teachers added yet.</p></div>`;
  } else {
    body = `<table class="data"><thead><tr><th>Name</th><th style="width:50px"></th></tr></thead><tbody>`;
    state.teachers.forEach(t=>{
      body += `<tr>
        <td><input type="text" value="${esc(t.name)}" aria-label="Teacher name" oninput="updateTeacher('${t.id}',this.value)"></td>
        <td><button class="row-del" title="Delete teacher" onclick="deleteTeacher('${t.id}')">✕</button></td>
      </tr>`;
    });
    body += `</tbody></table>`;
  }
  body += `<div class="addrow-form">
      <div class="field"><label>Name</label><input type="text" id="newTeacherName" placeholder="e.g. Dr. Sharma"></div>
      <button class="btn" onclick="addTeacher()">+ Add teacher</button>
    </div>`;
  return `<h2>Teachers</h2>
    <p class="lede">The builder makes sure no teacher is ever double‑booked across any year or section at the same time.</p>
    <div class="card">${body}</div>`;
}
function addTeacher(){
  const name = document.getElementById('newTeacherName').value.trim();
  if(!name) return;
  state.teachers.push({id:uid(), name});
  scheduleSave(); rerenderCurrent();
}
function updateTeacher(id, value){
  const t = state.teachers.find(x=>x.id===id); if(!t) return;
  t.name = value; scheduleSave();
}
function deleteTeacher(id){
  state.teachers = state.teachers.filter(t=>t.id!==id);
  state.allotments.forEach(a=>{ if(a.teacherId===id) a.teacherId=''; });
  scheduleSave(); rerenderCurrent();
}

/* ============================================================
   CLASSROOMS TAB
   ============================================================ */
function renderRooms(){
  let body;
  if(state.rooms.length===0){
    body = `<div class="empty"><p>No classrooms added yet. Add your rooms below, or load the sample data.</p>
      <button class="btn brass" onclick="loadExample()">Load example data</button></div>`;
  } else {
    body = `<table class="data"><thead><tr><th>Room name</th><th style="width:160px">Type</th><th style="width:50px"></th></tr></thead><tbody>`;
    state.rooms.forEach(r=>{
      body += `<tr>
        <td><input type="text" value="${esc(r.name)}" aria-label="Room name" oninput="updateRoom('${r.id}','name',this.value)"></td>
        <td><select aria-label="Room type" onchange="updateRoom('${r.id}','type',this.value)">
              <option value="classroom" ${r.type!=='lab'?'selected':''}>Classroom</option>
              <option value="lab" ${r.type==='lab'?'selected':''}>Lab</option>
            </select></td>
        <td><button class="row-del" title="Delete room" onclick="deleteRoom('${r.id}')">✕</button></td>
      </tr>`;
    });
    body += `</tbody></table>`;
  }
  body += `<div class="addrow-form">
      <div class="field"><label>Room name</label><input type="text" id="newRoomName" placeholder="e.g. Room 104 or Lab 3"></div>
      <div class="field"><label>Type</label><select id="newRoomType"><option value="classroom">Classroom</option><option value="lab">Lab</option></select></div>
      <button class="btn" onclick="addRoom()">+ Add room</button>
    </div>`;
  return `<h2>Classrooms</h2>
    <p class="lede">Rooms are assigned automatically after the timetable is stamped. Theory classes use the section's home classroom when it's free; lab sessions go to lab rooms and stay in the same room for both hours. No room is ever used by two classes at the same time.</p>
    <div class="card">${body}</div>`;
}
function addRoom(){
  const name = document.getElementById('newRoomName').value.trim();
  const type = document.getElementById('newRoomType').value;
  if(!name) return;
  state.rooms.push({id:uid(), name, type});
  scheduleSave(); rerenderCurrent();
}
function updateRoom(id, field, value){
  const r = state.rooms.find(x=>x.id===id); if(!r) return;
  r[field] = value; scheduleSave();
}
function deleteRoom(id){
  state.rooms = state.rooms.filter(r=>r.id!==id);
  state.sections.forEach(s=>{ if(s.roomId===id) s.roomId=''; });
  scheduleSave(); rerenderCurrent();
}

/* ============================================================
   SUBJECTS / ALLOTMENTS TAB
   ============================================================ */
function renderSubjects(){
  if(state.sections.length===0 || state.teachers.length===0){
    return `<h2>Subjects & Credits</h2>
      <p class="lede">Add at least one section and one teacher first — subjects are assigned to a section and a teacher.</p>
      <div class="card empty"><p>Waiting on sections and teachers.</p></div>`;
  }
  const secOptions = sortedSections().map(s=>`<option value="${s.id}">${esc(s.label)}</option>`).join('');
  const teacherOptions = `<option value="">— choose —</option>` + state.teachers.map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('');

  let body;
  if(state.allotments.length===0){
    body = `<div class="empty"><p>No subjects allotted yet.</p></div>`;
  } else {
    body = `<table class="data"><thead><tr>
      <th style="width:80px">Section</th><th>Subject</th><th style="width:100px">Type</th>
      <th style="width:90px">Hrs/week</th><th>Teacher</th><th style="width:50px"></th>
    </tr></thead><tbody>`;
    state.allotments.forEach(a=>{
      const labNote = a.type==='lab' ? `<div class="note">${Math.ceil(a.hours/2)} lab session(s) × 2 hrs = ${Math.ceil(a.hours/2)*2} hrs</div>` : '';
      body += `<tr>
        <td><select aria-label="Section" onchange="updateAllotment('${a.id}','sectionId',this.value)">${secOptions.replace(`value="${a.sectionId}"`, `value="${a.sectionId}" selected`)}</select></td>
        <td><input type="text" value="${esc(a.subject)}" aria-label="Subject name" onchange="updateAllotment('${a.id}','subject',this.value)"></td>
        <td><select aria-label="Type" onchange="updateAllotment('${a.id}','type',this.value)">
              <option value="theory" ${a.type==='theory'?'selected':''}>Theory</option>
              <option value="lab" ${a.type==='lab'?'selected':''}>Lab</option>
            </select></td>
        <td><input type="number" min="1" value="${esc(a.hours)}" aria-label="Hours per week" onchange="updateAllotment('${a.id}','hours',this.value)">${labNote}</td>
        <td><select aria-label="Teacher" onchange="updateAllotment('${a.id}','teacherId',this.value)">${teacherOptions.replace(`value="${a.teacherId}"`, `value="${a.teacherId}" selected`)}</select></td>
        <td><button class="row-del" title="Delete" onclick="deleteAllotment('${a.id}')">✕</button></td>
      </tr>`;
    });
    body += `</tbody></table>`;
  }

  body += `<div class="addrow-form">
    <div class="field"><label>Section</label><select id="newAllotSec">${secOptions}</select></div>
    <div class="field"><label>Subject</label><input type="text" id="newAllotSubj" placeholder="e.g. Operating Systems"></div>
    <div class="field"><label>Type</label><select id="newAllotType"><option value="theory">Theory</option><option value="lab">Lab</option></select></div>
    <div class="field"><label>Hrs/week</label><input type="number" min="1" value="3" id="newAllotHours" style="width:80px"></div>
    <div class="field"><label>Teacher</label><select id="newAllotTeacher">${teacherOptions}</select></div>
    <button class="btn" onclick="addAllotment()">+ Add subject</button>
  </div>`;

  const capacity = computePeriods(state.settings).periods.length * state.settings.days.length;
  const totals = {};
  state.allotments.forEach(a=>{
    const blocks = a.type==='lab' ? Math.ceil(a.hours/2)*2 : Number(a.hours)||0;
    totals[a.sectionId] = (totals[a.sectionId]||0) + blocks;
  });
  let cap = `<div class="card"><h3>Weekly load per section <span class="note" style="display:inline">(capacity: ${capacity} slots/week)</span></h3><div>`;
  sortedSections().forEach(s=>{
    const t = totals[s.id]||0;
    const over = t > capacity;
    cap += `<span class="mono" style="margin-right:14px;">${esc(s.label)}: ${t}h <span class="cap-pill ${over?'over':''}">${over?'over capacity':'fits'}</span></span>`;
  });
  cap += `</div></div>`;

  return `<h2>Subjects & Credits</h2>
    <p class="lede">Theory runs in 1‑hour sessions; a lab's hours are grouped into 2‑hour blocks. Weekly hours come straight from each subject's credit.</p>
    <div class="card">${body}</div>${cap}`;
}
function addAllotment(){
  const sectionId = document.getElementById('newAllotSec').value;
  const subject = document.getElementById('newAllotSubj').value.trim();
  const type = document.getElementById('newAllotType').value;
  const hours = Number(document.getElementById('newAllotHours').value)||1;
  const teacherId = document.getElementById('newAllotTeacher').value;
  if(!subject || !sectionId || !teacherId) return;
  state.allotments.push({id:uid(), sectionId, subject, type, hours, teacherId});
  scheduleSave(); rerenderCurrent();
}
function updateAllotment(id, field, value){
  const a = state.allotments.find(x=>x.id===id); if(!a) return;
  a[field] = field==='hours' ? (Number(value)||1) : value;
  scheduleSave(); rerenderCurrent();
}
function deleteAllotment(id){
  state.allotments = state.allotments.filter(a=>a.id!==id);
  scheduleSave(); rerenderCurrent();
}

/* ============================================================
   SETTINGS TAB
   ============================================================ */
const ALL_DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
function renderSettings(){
  const s = state.settings;
  const dayChecks = ALL_DAYS.map(d=>{
    const checked = s.days.includes(d);
    return `<label><input type="checkbox" ${checked?'checked':''} onchange="toggleDay('${d}', this.checked)">${d}</label>`;
  }).join('');
  const cols = buildColumns(computePeriods(s));
  const preview = cols.map(c=> c.type==='period'
      ? `<span class="period-chip">P${c.idx+1} · ${fmtMin(c.start)}–${fmtMin(c.end)}</span>`
      : `<span class="period-chip brk">${esc(c.label)}</span>`
    ).join('');

  return `<h2>Timing Settings</h2>
    <p class="lede">College hours, breaks and working days — these decide how many 1‑hour periods exist per day.</p>
    <div class="card">
      <h3>Working days</h3>
      <div class="daycheck">${dayChecks}</div>
      <h3>College hours</h3>
      <div class="timegrid">
        <div class="field"><label>Start</label><input type="time" value="${s.startTime}" onchange="updateSetting('startTime',this.value)"></div>
        <div class="field"><label>End</label><input type="time" value="${s.endTime}" onchange="updateSetting('endTime',this.value)"></div>
      </div>
      <h3 style="margin-top:16px;">Short break</h3>
      <div class="timegrid">
        <div class="field"><label>Start</label><input type="time" value="${s.shortBreak.start}" onchange="updateSetting('shortBreak.start',this.value)"></div>
        <div class="field"><label>End</label><input type="time" value="${s.shortBreak.end}" onchange="updateSetting('shortBreak.end',this.value)"></div>
      </div>
      <h3 style="margin-top:16px;">Lunch break</h3>
      <div class="timegrid">
        <div class="field"><label>Start</label><input type="time" value="${s.lunchBreak.start}" onchange="updateSetting('lunchBreak.start',this.value)"></div>
        <div class="field"><label>End</label><input type="time" value="${s.lunchBreak.end}" onchange="updateSetting('lunchBreak.end',this.value)"></div>
      </div>
      <h3 style="margin-top:16px;">Resulting periods per day</h3>
      <div class="period-preview">${preview}</div>
    </div>
    <div class="card">
      <h3>Data</h3>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button class="btn brass" onclick="loadExample()">Load example data</button>
        <button class="btn danger" onclick="clearAll()">Clear all data</button>
      </div>
    </div>`;
}
function updateSetting(path, value){
  if(path.includes('.')){ const [a,b] = path.split('.'); state.settings[a][b] = value; }
  else state.settings[path] = value;
  scheduleSave(); rerenderCurrent();
}
function toggleDay(day, on){
  const set = new Set(state.settings.days);
  if(on) set.add(day); else set.delete(day);
  state.settings.days = ALL_DAYS.filter(d=>set.has(d));
  scheduleSave(); rerenderCurrent();
}
function loadExample(){
  if((state.sections.length||state.teachers.length||state.allotments.length||state.rooms.length) &&
     !window.confirm('This adds sample sections, teachers, rooms and subjects alongside what you already have. Continue?')) return;
  const ex = C.exampleData();
  state.sections = state.sections.concat(ex.sections);
  state.teachers = state.teachers.concat(ex.teachers);
  state.rooms = state.rooms.concat(ex.rooms);
  state.allotments = state.allotments.concat(ex.allotments);
  scheduleSave(); rerenderCurrent();
}
function clearAll(){
  if(!window.confirm('This clears all sections, teachers, rooms, subjects and the generated timetable. This cannot be undone. Continue?')) return;
  state = defaultState();
  scheduleSave(); rerenderCurrent();
}

/* ============================================================
   GENERATE  (asks the backend; falls back to the browser if it is offline)
   ============================================================ */
async function runGenerate(){
  let result = null;
  const saved = await doSave();                 // make sure MongoDB has the latest data
  if(saved){
    try{
      result = await api('/api/timetable/generate', { method:'POST' });
    }catch(e){
      if(e.status){ alert(e.message); return; } // the server answered with a real error
    }
  }
  if(!result){
    result = C.generateSchedule(state);          // offline fallback
    if(result.error){ alert(result.error); return; }
  }
  state.timetable = { grids:result.grids, unplaced:result.unplaced||{}, generatedAt:result.generatedAt };
  scheduleSave(); rerenderCurrent();
}

/* ============================================================
   TIMETABLE TAB
   ============================================================ */
function computeConflicts(){
  const usage = {};
  if(!state.timetable) return {};
  state.sections.forEach(s=>{
    const grid = state.timetable.grids[s.id]; if(!grid) return;
    state.settings.days.forEach(day=>{
      (grid[day]||[]).forEach((allotId, idx)=>{
        if(!allotId) return;
        const a = allotment(allotId); if(!a || !a.teacherId) return;
        const key = day+'|'+idx+'|'+a.teacherId;
        (usage[key] = usage[key]||[]).push(s.id);
      });
    });
  });
  const conflictKeys = {};
  Object.keys(usage).forEach(k=>{ if(usage[k].length>1) conflictKeys[k]=usage[k]; });
  return conflictKeys;
}

function computeConsecutiveViolations(){
  if(!state.timetable) return {};
  const periods = computePeriods(state.settings).periods;
  const adj = i => i+1 < periods.length && periods[i].end === periods[i+1].start;
  const teachOcc = {};
  state.teachers.forEach(t=>{
    teachOcc[t.id] = {};
    state.settings.days.forEach(d=> teachOcc[t.id][d] = new Array(periods.length).fill(null));
  });
  state.sections.forEach(s=>{
    const grid = state.timetable.grids[s.id]; if(!grid) return;
    state.settings.days.forEach(day=>{
      (grid[day]||[]).forEach((allotId, idx)=>{
        if(!allotId || idx >= periods.length) return;
        const a = allotment(allotId); if(!a || !a.teacherId) return;
        if(teachOcc[a.teacherId] && teachOcc[a.teacherId][day]) teachOcc[a.teacherId][day][idx] = allotId;
      });
    });
  });
  const violKeys = {};
  state.teachers.forEach(t=>{
    state.settings.days.forEach(day=>{
      const occ = teachOcc[t.id][day];
      for(let i=0; i<periods.length-1; i++){
        if(occ[i] && occ[i+1] && adj(i) && occ[i] !== occ[i+1]){
          violKeys[day+'|'+i+'|'+t.id] = true;
          violKeys[day+'|'+(i+1)+'|'+t.id] = true;
        }
      }
    });
  });
  return violKeys;
}

function renderTimetableTab(){
  const cols = buildColumns(computePeriods(state.settings));

  if(state.sections.length===0 || state.allotments.length===0){
    return `<h2>Timetable</h2>
      <p class="lede">Add sections, teachers and subjects first, then come back here to generate.</p>
      <div class="card empty"><p>Nothing to schedule yet.</p></div>`;
  }

  let unplacedCard = '';
  if(state.timetable && Object.keys(state.timetable.unplaced||{}).length>0){
    const items = Object.entries(state.timetable.unplaced).map(([id,count])=>{
      const a = allotment(id); if(!a) return '';
      return `<li><strong>${esc(a.subject)}</strong> — ${esc(sectionLabel(a.sectionId))} (${esc(teacherName(a.teacherId))}): ${count} hour${count>1?'s':''} couldn't be placed automatically. Use a dropdown below in an empty slot to place ${count>1?'them':'it'} by hand.</li>`;
    }).join('');
    unplacedCard = `<div class="card unplaced-card"><h3>⚠ Needs manual placement</h3><ul>${items}</ul></div>`;
  }

  const conflicts        = state.timetable ? computeConflicts() : {};
  const consecViolations = state.timetable ? computeConsecutiveViolations() : {};
  const roomOf           = state.timetable ? C.assignRooms(state) : {};
  const hasConflicts = Object.keys(conflicts).length > 0;
  const hasConsec    = Object.keys(consecViolations).length > 0;
  const hasRooms     = state.rooms.length > 0;
  const noRoomSlots  = Object.values(roomOf).filter(v=>!v).length;

  let body = '';
  if(!state.timetable){
    body = `<div class="empty"><p>No timetable generated yet.</p></div>`;
  } else if(currentView==='sections'){
    body = sortedSections().map(s=> renderSectionTable(s, cols, conflicts, consecViolations, roomOf)).join('');
  } else {
    body = state.teachers.map(t=> renderTeacherTable(t, cols, conflicts, consecViolations, roomOf)).join('');
  }

  const statusParts = [];
  if(hasConflicts) statusParts.push(`<span style="color:var(--stamp-red)">⚠ teacher double-booked (red outline)</span>`);
  if(hasConsec)    statusParts.push(`<span style="color:#B07000">⚠ back-to-back classes could not be avoided (amber outline) — reduce that teacher's weekly hours or add more free periods</span>`);
  if(hasRooms && noRoomSlots>0) statusParts.push(`<span style="color:var(--stamp-red)">⚠ ${noRoomSlots} class period(s) have no free room — add more classrooms</span>`);
  if(!hasRooms && state.timetable) statusParts.push(`<span style="color:var(--ink-soft)">No classrooms added yet — add rooms on the Classrooms tab to see room numbers</span>`);
  if(!hasConflicts && !hasConsec && state.timetable && (hasRooms ? noRoomSlots===0 : true))
    statusParts.unshift(`<span style="color:var(--good)">✓ No conflicts · No consecutive classes${hasRooms?' · Every class has a room':''}</span>`);
  const statusHtml = state.timetable ? `<span class="note">${statusParts.join(' &nbsp;·&nbsp; ')}</span>` : '';

  return `<h2>Timetable</h2>
    <p class="lede">Generate, then fine‑tune any slot with its dropdown. <strong>Red</strong> = teacher double-booked. <strong>Amber</strong> = back-to-back (no gap between classes). Rooms update automatically.</p>
    <div class="gen-row">
      <button class="btn brass" onclick="runGenerate()"><span class="stamp-icon">⌗</span> ${state.timetable?'Re-stamp timetable':'Stamp timetable'}</button>
      ${state.timetable ? `<button class="btn ghost" onclick="exportExcel()">⬇ Download Excel</button>` : ''}
      ${statusHtml}
    </div>
    ${unplacedCard}
    ${state.timetable ? `<div class="view-toggle">
      <button class="${currentView==='sections'?'active':''}" onclick="setView('sections')">By section</button>
      <button class="${currentView==='teachers'?'active':''}" onclick="setView('teachers')">By teacher</button>
    </div>` : ''}
    ${body}`;
}
function setView(v){ currentView=v; rerenderCurrent(); }

function renderSectionTable(section, cols, conflicts, consecViolations, roomOf){
  const grid = state.timetable.grids[section.id];
  if(!grid) return '';
  const hasRooms = state.rooms.length>0;
  const sectionAllots = state.allotments.filter(a=>a.sectionId===section.id);
  const optionsHtml = `<option value="">— empty —</option>` + sectionAllots.map(a=>
    `<option value="${a.id}">${esc(a.subject)} (${a.type==='lab'?'Lab':'Theory'})</option>`).join('');

  let head = `<tr><th class="daycorner mono">Day</th>`;
  cols.forEach(c=>{
    if(c.type==='period') head += `<th>P${c.idx+1}<small>${fmtMin(c.start)}–${fmtMin(c.end)}</small></th>`;
    else head += `<th>${esc(c.label)}</th>`;
  });
  head += `</tr>`;

  let rows = '';
  state.settings.days.forEach((day, dayIdx)=>{
    rows += `<tr><th>${day}</th>`;
    cols.forEach(c=>{
      if(c.type==='break'){
        if(dayIdx===0) rows += `<td class="breakcell" rowspan="${state.settings.days.length}"><span>${esc(c.label.toUpperCase())}</span></td>`;
        return;
      }
      const idx = c.idx;
      const allotId = (grid[day]||[])[idx];
      const a = allotId ? allotment(allotId) : null;
      const tid = a ? a.teacherId : '';
      const confKey    = day+'|'+idx+'|'+tid;
      const isConflict = !!a && !!conflicts[confKey];
      const isConsec   = !!a && !!consecViolations[confKey];
      let inner;
      if(a){
        const rid = roomOf[section.id+'|'+day+'|'+idx];
        const roomLine = hasRooms
          ? (rid ? `<div class="room">Room: ${esc(roomName(rid))}</div>` : `<div class="room none">No room free</div>`)
          : '';
        inner = `<div class="ticket ${a.type==='lab'?'lab':''} ${isConsec?'consec-warn':''}">
            <span class="tag">${a.type==='lab'?'LAB':'TH'}</span>
            <div class="subj">${esc(a.subject)}</div>
            <div class="teach">${esc(teacherName(a.teacherId))}</div>
            ${roomLine}
          </div>`;
      } else {
        inner = `<div class="freecell">·</div>`;
      }
      const cellClass = isConflict ? 'conflict' : isConsec ? 'consec' : '';
      const cellTitle = isConflict ? 'Teacher double-booked at this slot'
        : isConsec ? 'Teacher has no gap between this class and the adjacent one — move one of the amber slots to a non-adjacent period' : '';
      rows += `<td class="periodcell ${cellClass}" title="${cellTitle}">
          <select class="cellselect" onchange="setCell('${section.id}','${day}',${idx},this.value)">
            ${optionsHtml.replace(`value="${allotId||''}"`, `value="${allotId||''}" selected`)}
          </select>
          ${inner}
        </td>`;
    });
    rows += `</tr>`;
  });

  const homeRoom = roomName(section.roomId);
  return `<div class="tt-block">
    <h3>${esc(section.label)} <span class="badge">Year ${section.year}${homeRoom?' · Home: '+esc(homeRoom):''}</span></h3>
    <table class="tt"><thead>${head}</thead><tbody>${rows}</tbody></table>
  </div>`;
}

function renderTeacherTable(teacher, cols, conflicts, consecViolations, roomOf){
  const hasRooms = state.rooms.length>0;
  let head = `<tr><th class="daycorner mono">Day</th>`;
  cols.forEach(c=>{
    if(c.type==='period') head += `<th>P${c.idx+1}<small>${fmtMin(c.start)}–${fmtMin(c.end)}</small></th>`;
    else head += `<th>${esc(c.label)}</th>`;
  });
  head += `</tr>`;

  let totalHours = 0;
  let rows = '';
  state.settings.days.forEach((day, dayIdx)=>{
    rows += `<tr><th>${day}</th>`;
    cols.forEach(c=>{
      if(c.type==='break'){
        if(dayIdx===0) rows += `<td class="breakcell" rowspan="${state.settings.days.length}"><span>${esc(c.label.toUpperCase())}</span></td>`;
        return;
      }
      const idx = c.idx;
      let found = null, foundSection = null;
      state.sections.forEach(s=>{
        const grid = state.timetable.grids[s.id]; if(!grid) return;
        const allotId = (grid[day]||[])[idx];
        if(allotId){
          const a = allotment(allotId);
          if(a && a.teacherId===teacher.id){ found = a; foundSection = s; }
        }
      });
      if(found) totalHours++;
      const confKey    = day+'|'+idx+'|'+teacher.id;
      const isConflict = !!conflicts[confKey];
      const isConsec   = !!consecViolations[confKey];
      const cellClass  = isConflict ? 'conflict' : isConsec ? 'consec' : '';
      const cellTitle  = isConflict ? 'Double-booked' : isConsec ? 'No gap between this class and the adjacent one' : '';
      let inner = `<div class="freecell">free</div>`;
      if(found){
        const rid = roomOf[foundSection.id+'|'+day+'|'+idx];
        const roomLine = hasRooms
          ? (rid ? `<div class="room">Room: ${esc(roomName(rid))}</div>` : `<div class="room none">No room free</div>`)
          : '';
        inner = `<div class="ticket ${found.type==='lab'?'lab':''}">
            <div class="sec">${esc(foundSection.label)}</div>
            <div class="subj">${esc(found.subject)}</div>
            ${roomLine}
          </div>`;
      }
      rows += `<td class="periodcell ${cellClass}" title="${cellTitle}">${inner}</td>`;
    });
    rows += `</tr>`;
  });

  return `<div class="tt-block">
    <h3>${esc(teacher.name)} <span class="badge">${totalHours} hrs/week</span></h3>
    <table class="tt"><thead>${head}</thead><tbody>${rows}</tbody></table>
  </div>`;
}

function setCell(sectionId, day, idx, allotId){
  if(!state.timetable) return;
  state.timetable.grids[sectionId][day][idx] = allotId || null;
  scheduleSave(); rerenderCurrent();
}

/* ============================================================
   ROOMS & STAFF LOOKUP  — spreadsheet style (flat rows), no timetable grid
   ============================================================ */
function initLive(){
  const days = state.settings.days;
  const periods = computePeriods(state.settings).periods;
  if(!days.includes(liveDay)){
    const names = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    const today = names[new Date().getDay()];
    liveDay = days.includes(today) ? today : days[0];
  }
  if(livePeriod==null || livePeriod>=periods.length){
    const now = new Date();
    const m = now.getHours()*60 + now.getMinutes();
    const idx = periods.findIndex(p=>m>=p.start && m<p.end);
    livePeriod = idx>=0 ? idx : 0;
  }
}

const CLASSROOM_COLS = [
  {key:'classroom', label:'Classroom'}, {key:'roomType', label:'Room Type'},
  {key:'day', label:'Day'}, {key:'time', label:'Time', cls:'mono'},
  {key:'section', label:'Section'}, {key:'subject', label:'Subject'},
  {key:'classType', label:'Class Type'}, {key:'professor', label:'Professor'}
];
const PROFESSOR_COLS = [
  {key:'professor', label:'Professor'}, {key:'day', label:'Day'},
  {key:'time', label:'Time', cls:'mono'}, {key:'section', label:'Section'},
  {key:'subject', label:'Subject'}, {key:'classType', label:'Class Type'},
  {key:'classroom', label:'Classroom'}
];
const LIVE_ROOM_COLS = [
  {key:'classroom', label:'Classroom'}, {key:'roomType', label:'Room Type'}, {key:'status', label:'Status', statusCol:true},
  {key:'section', label:'Section'}, {key:'subject', label:'Subject'}, {key:'professor', label:'Professor'}
];
const LIVE_STAFF_COLS = [
  {key:'professor', label:'Professor'}, {key:'status', label:'Status', statusCol:true},
  {key:'section', label:'Section'}, {key:'subject', label:'Subject'}, {key:'classroom', label:'Classroom'}
];

// Draws rows as a spreadsheet. groupKey = a thick line is drawn whenever this column changes.
function sheetTable(cols, rows, groupKey){
  if(rows.length===0) return `<div class="empty"><p>No rows match your search.</p></div>`;
  let prev = null;
  const body = rows.map((r,i)=>{
    const g = groupKey ? r[groupKey] : null;
    const cls = (groupKey && prev!==null && g!==prev) ? 'grp' : '';
    prev = g;
    const cells = cols.map(c=>{
      let klass = c.cls || '';
      const v = r[c.key];
      if(c.statusCol) klass = (v==='Free') ? 'good' : 'busy';
      else if(v==='-' || v==='Not used this week' || v==='No classes this week') klass = 'dim';
      return `<td class="${klass}">${esc(v)}</td>`;
    }).join('');
    return `<tr class="${cls}"><td class="rn">${i+1}</td>${cells}</tr>`;
  }).join('');
  return `<div class="sheet-wrap"><table class="sheet">
      <thead><tr><th class="rn"></th>${cols.map(c=>`<th>${esc(c.label)}</th>`).join('')}</tr></thead>
      <tbody>${body}</tbody></table></div>
    <p class="sheet-count">${rows.length} row${rows.length===1?'':'s'}</p>`;
}

function renderLookup(){
  const head = `<h2>Rooms & Staff Lookup</h2>
    <p class="lede">Spreadsheet view of what is going on: which class is in which room, and where each professor teaches. Type in the search box (classroom, professor, subject or section) to filter, or download everything as an Excel file.</p>`;
  if(!state.timetable){
    return head + `<div class="card empty"><p>No timetable yet. Go to the Timetable tab and click “Stamp timetable” first.</p></div>`;
  }
  initLive();
  const periods = computePeriods(state.settings).periods;
  const dayOpts = state.settings.days.map(d=>`<option value="${d}" ${d===liveDay?'selected':''}>${d}</option>`).join('');
  const filterOpts = `<option value="">All days</option>` + state.settings.days.map(d=>`<option value="${d}" ${d===dayFilter?'selected':''}>${d}</option>`).join('');
  const perOpts = periods.map((p,i)=>`<option value="${i}" ${i===livePeriod?'selected':''}>P${i+1} · ${fmtMin(p.start)}–${fmtMin(p.end)}</option>`).join('');

  const controls = lookupView==='live'
    ? `<select onchange="onLiveDay(this.value)" aria-label="Day">${dayOpts}</select>
       <select onchange="onLivePeriod(this.value)" aria-label="Period">${perOpts}</select>`
    : `<select onchange="onDayFilter(this.value)" aria-label="Filter by day">${filterOpts}</select>`;

  const tab = (id,label)=>`<button class="${lookupView===id?'active':''}" onclick="setLookupView('${id}')">${label}</button>`;
  return head + `
    <div class="lookup-bar">
      <input type="text" id="lookupSearch" placeholder="Search classroom, professor, subject or section…" value="${esc(searchText)}" oninput="onSearchInput(this.value)">
      ${controls}
      <button class="btn brass" onclick="exportExcel()">⬇ Download Excel</button>
    </div>
    <div id="lookupResults">${buildLookupResults()}</div>
    <div class="sheet-tabs">
      ${tab('rooms','Classroom List')}${tab('staff','Professor List')}${tab('live','Who is where now')}
    </div>`;
}
function setLookupView(v){ lookupView = v; rerenderCurrent(); }
function onSearchInput(v){ searchText = v; refreshLookup(); }
function onDayFilter(v){ dayFilter = v; refreshLookup(); }
function onLiveDay(v){ liveDay = v; refreshLookup(); }
function onLivePeriod(v){ livePeriod = Number(v); refreshLookup(); }
function refreshLookup(){
  const box = document.getElementById('lookupResults');
  if(box) box.innerHTML = buildLookupResults();
}

function buildLookupResults(){
  if(!state.timetable) return `<div class="empty"><p>Generate a timetable first.</p></div>`;
  const noRooms = state.rooms.length===0
    ? `<div class="card unplaced-card"><h3>No classrooms added yet</h3><div class="note">Add your rooms on the Classrooms tab and the Classroom column will fill in automatically.</div></div>` : '';

  if(lookupView==='rooms'){
    return noRooms + sheetTable(CLASSROOM_COLS, C.classroomRows(state,{search:searchText, day:dayFilter}), 'classroom');
  }
  if(lookupView==='staff'){
    return noRooms + sheetTable(PROFESSOR_COLS, C.professorRows(state,{search:searchText, day:dayFilter}), 'professor');
  }
  const live = C.liveRows(state, liveDay, livePeriod, {search:searchText});
  if(!live) return `<div class="empty"><p>No such period.</p></div>`;
  return `<div class="sheet-title">Classrooms — ${esc(live.day)} · P${live.period} · ${esc(live.time)}</div>` +
    sheetTable(LIVE_ROOM_COLS, live.classrooms) +
    `<div class="sheet-title">Professors — ${esc(live.day)} · P${live.period} · ${esc(live.time)}</div>` +
    sheetTable(LIVE_STAFF_COLS, live.professors);
}

/* ============================================================
   EXCEL DOWNLOAD  (the backend builds the .xlsx from MongoDB)
   ============================================================ */
async function exportExcel(){
  if(!state.timetable){ alert('Generate the timetable first (Timetable tab → Stamp timetable).'); return; }
  const saved = await doSave();               // so the file matches what is on screen
  if(!saved){ alert('The backend is not reachable, so the Excel file cannot be created.\n\nStart it with:  cd backend  then  npm run dev'); return; }
  try{
    const res = await fetch(API_BASE + '/api/export/excel');
    if(!res.ok){
      const err = await res.json().catch(()=>({}));
      throw new Error(err.error || ('HTTP '+res.status));
    }
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'Classroom_and_Professor_Schedule.xlsx';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href), 3000);
  }catch(e){
    alert('Could not download the Excel file: ' + e.message);
  }
}

/* ============================================================
   INIT
   ============================================================ */
async function init(){
  await loadState();
  renderShell();
  renderPanel();
}
window.addEventListener('DOMContentLoaded', init);
