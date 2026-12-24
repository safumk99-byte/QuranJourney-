(()=>{'use strict';
const $=id=>document.getElementById(id),A=window.QuranJourneyAuth;
let students=[],records=[],mode='class_late',countingStarted=false,sessionSaved=false,countingTimer=null,savedTimes=null,savedModes=new Set();
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const msg=(t,bad=false)=>{const e=$('message');e.textContent=t;e.style.display='block';e.style.color=bad?'#b42318':'inherit';window.scrollTo({top:0,behavior:'smooth'})};
const mins=t=>{const [h,m]=String(t||'00:00').split(':').map(Number);return h*60+m};
const timeNow=()=>{const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
const startTime=()=>mode==='class_late'?savedTimes?.class_late_time:savedTimes?.tasbeeh_time;
function stopTimer(){if(countingTimer){clearInterval(countingTimer);countingTimer=null}}
function lockSessionControls(locked){$('className').disabled=locked;$('lateTime').disabled=locked;$('tasbeehTime').disabled=locked;$('sessionDate').disabled=locked;document.querySelectorAll('[data-mode]').forEach(b=>b.disabled=locked)}
function fillStudents(){
 const classes=[...new Set(students.map(s=>s.class_name).filter(Boolean))].sort();
 $('className').innerHTML=classes.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')||'<option value="">No classes</option>';
 const opts=students.map(s=>'<option value="'+s.id+'">'+esc(s.name)+' — '+esc(s.class_name||'')+'</option>').join('');
 $('jamaahStudent').innerHTML=opts;$('manualStudent').innerHTML=opts;$('filterStudent').innerHTML='<option value="">All students</option>'+opts;
 renderSession();
}
function renderSession(){
 stopTimer();countingStarted=false;sessionSaved=false;lockSessionControls(false);$('timedSession').classList.remove('is-counting','is-saved');
 $('registerClassLabel').textContent=$('className').value||'—';
 $('registerStudentCount').textContent=students.filter(s=>s.class_name===$('className').value).length;
 $('startCounting').disabled=!students.some(s=>s.class_name===$('className').value)||!savedTimes;
 $('startCounting').textContent='Start counting';$('countingStatus').textContent='Not started';$('countingHelp').textContent='The live counter has not started yet.';$('saveSession').disabled=true;
 const cls=$('className').value,rows=students.filter(s=>s.class_name===cls);
 $('sessionRows').innerHTML=rows.map(s=>'<tr data-student="'+s.id+'"><td data-label="Student"><strong>'+esc(s.name)+'</strong><div class="note count">0 Swalath</div></td><td data-label="Attendance"><select class="attendance-status" aria-label="Attendance status for '+esc(s.name)+'" disabled><option value="pending">Not marked</option><option value="present">Present</option><option value="absent">Absent</option></select></td><td data-label="Arrival time" class="arrival">—</td><td data-label="Late minutes" class="late">0</td></tr>').join('')||'<tr><td colspan="4">No students in this class.</td></tr>';
 updateRows();
}
function updateRows(){
 const start=mins(startTime()),now=mins(timeNow());
 document.querySelectorAll('#sessionRows tr[data-student]').forEach(tr=>{
  const status=tr.querySelector('.attendance-status').value,arrival=tr.dataset.arrivalTime||'';
  const end=status==='present'?mins(arrival):now,late=countingStarted&&status!=='absent'?Math.max(0,end-start):0;
  tr.querySelector('.late').textContent=status==='absent'?'—':late;
  tr.querySelector('.count').textContent=status==='absent'?'Absent · Excluded':(late*10).toLocaleString('en-IN')+' Swalath';
 });
}
async function loadSettings(){
 const rows=await A.api('/swalath/settings'),r=rows.find(x=>x.class_name===$('className').value);
 savedTimes=r?{class_late_time:r.class_late_time,tasbeeh_time:r.tasbeeh_time}:null;
 $('lateTime').value=r?.class_late_time||'06:15';$('tasbeehTime').value=r?.tasbeeh_time||'06:15';
 $('startCounting').disabled=!r||!students.some(s=>s.class_name===$('className').value);
 $('registerStartLabel').textContent=mode==='class_late'?(r?.class_late_time||'—'):(r?.tasbeeh_time||'—');
 $('settingsHint').textContent=r?'Saved times are ready for this class.':'Save the session times to enable counting.';
 updateRows();
}
function settingsMatchSaved(){return savedTimes&&$('lateTime').value===savedTimes.class_late_time&&$('tasbeehTime').value===savedTimes.tasbeeh_time}
function setMode(m){
 if(countingStarted){msg('Save the current register before switching sections.',true);return}
 if(savedModes.has(m)){msg('This register has already been saved for the selected date.',true);return}
 if(sessionSaved){sessionSaved=false;renderSession()}
 mode=m;$('sessionHeading').textContent=m==='class_late'?'Class Late':m==='tasbeeh'?'Class Tasbeeh':"Jama'ah";
 $('timedSession').hidden=m==='jamaah';$('jamaahSession').hidden=m!=='jamaah';
 $('registerStartLabel').textContent=m==='class_late'?(savedTimes?.class_late_time||'—'):(savedTimes?.tasbeeh_time||'—');
 document.querySelectorAll('[data-mode]').forEach(b=>{b.classList.toggle('primary',b.dataset.mode===m);b.setAttribute('aria-pressed',String(b.dataset.mode===m))});
 $('startCounting').disabled=savedModes.has(m)||!settingsMatchSaved()||!students.some(s=>s.class_name===$('className').value);
 updateRows();
}
async function loadRecords(){
 const q=new URLSearchParams();if($('filterStudent').value)q.set('student_id',$('filterStudent').value);if($('filterCategory').value)q.set('category',$('filterCategory').value);
 records=await A.api('/swalath/records'+(q.toString()?'?'+q:''));const assigned=records.reduce((n,r)=>n+r.assigned_count,0),recited=records.reduce((n,r)=>n+r.recited_count,0),remaining=records.reduce((n,r)=>n+Math.max(0,r.assigned_count-r.recited_count),0);
 $('totals').innerHTML='<div class="swalath-summary-card"><span>Total assigned</span><strong>'+assigned.toLocaleString('en-IN')+'</strong></div><div class="swalath-summary-card"><span>Total recited</span><strong>'+recited.toLocaleString('en-IN')+'</strong></div><div class="swalath-summary-card"><span>Total remaining</span><strong>'+(remaining).toLocaleString('en-IN')+'</strong></div>';
 $('recordRows').innerHTML=records.map(r=>{
  const history=(r.recitation_history||[]).map(x=>esc(x.count)+' on '+esc(x.recited_at)).join('<br>')||'—';
  const categoryLabel=({class_late:'Class Late',tasbeeh:'Class Tasbeeh',jamaah:"Jama'ah",manual:'Manual'})[r.category]||r.category;
  return '<tr><td data-label="Date">'+esc(r.record_date)+'</td><td data-label="Student">'+esc(r.student_name)+'</td><td data-label="Type">'+esc(categoryLabel)+'</td><td data-label="Assigned">'+r.assigned_count.toLocaleString('en-IN')+'</td><td data-label="Recited">'+r.recited_count.toLocaleString('en-IN')+'</td><td data-label="Remaining"><strong>'+r.remaining_count.toLocaleString('en-IN')+'</strong></td><td data-label="Arrival">'+(r.category==='class_late'||r.category==='tasbeeh'?(r.absent?'Absent':(r.arrived?'Present':'Not yet arrived')):'—')+'</td><td data-label="Recitation history">'+history+'</td><td data-label="Actions"><button class="mini-btn" data-recite="'+r.id+'">Mark recited</button> <button class="mini-btn" data-edit="'+r.id+'">Edit</button> <button class="mini-btn" data-delete="'+r.id+'">Delete</button></td></tr>';
 }).join('')||'<tr><td colspan="9">No Swalath records found.</td></tr>';
}

async function loadCommonCounter(){
 let data;
 try{data=await A.api('/swalath/common-counter')}catch(e){$('commonRemaining').textContent='—';$('commonCounterStatus').textContent='Shared counter is temporarily unavailable.';$('commonStudentStatus').innerHTML='<p class="swalath-common-empty">Counter data could not be loaded.</p>';$('commonCountMinus').disabled=true;return;}
 const target=Number(data.target_count)||0,recited=Number(data.recited_count)||0,remaining=Number(data.remaining_count)||0;
 $('commonHighest').textContent=(Number(data.highest_student_remaining)||0).toLocaleString('en-IN');
 $('commonRemaining').textContent=remaining.toLocaleString('en-IN');
 $('commonRecited').textContent=recited.toLocaleString('en-IN');
 $('commonTarget').textContent=target.toLocaleString('en-IN');
 $('commonProgressBar').style.width=(target?Math.min(100,recited/target*100):0)+'%';
 const done=data.students.filter(s=>s.completed),pending=data.students.filter(s=>!s.completed);
 $('commonStudentStatus').innerHTML=data.students.length?(
  (done.length?'<div class="swalath-completed-banner">Completed ('+done.length+')</div>':'')+
  done.map(s=>'<div class="swalath-student-complete"><strong>'+esc(s.student_name)+'</strong><span>Completed ✓</span></div>').join('')+
  (pending.length?'<div class="swalath-pending-banner">Remaining ('+pending.length+')</div>':'')+
  pending.map(s=>'<div class="swalath-student-pending"><strong>'+esc(s.student_name)+'</strong><span>'+s.remaining_count.toLocaleString('en-IN')+' remaining</span></div>').join('')
 ): '<p class="swalath-common-empty">No Swalath records yet.</p>';
 const noStudents=!data.students.length;
 $('commonCountMinus').disabled=remaining===0||noStudents;
 $('commonCounterStatus').textContent=remaining===0?(target?'All students have completed their Swalath.':'No Swalath is currently assigned.'):'One tap reduces each student’s remaining Swalath by one.';
}
async function incrementCommonCounter(count){
 $('commonCountMinus').disabled=true;
 try{await A.api('/swalath/common-counter/count',{method:'POST',body:JSON.stringify({count})});await Promise.all([loadCommonCounter(),loadRecords()]);}
 catch(e){msg(e.message,true);await loadCommonCounter().catch(()=>{})}
}
async function refresh(){students=await A.api('/students');fillStudents();await loadSettings();await Promise.all([loadRecords(),loadCommonCounter()])}
$('className').addEventListener('change',async()=>{if(countingStarted||sessionSaved)return;savedTimes=null;savedModes.clear();renderSession();await loadSettings();$('registerClassLabel').textContent=$('className').value||'—'});
const updateSettingsValidity=()=>{$('startCounting').disabled=!settingsMatchSaved()||!students.some(s=>s.class_name===$('className').value)};
$('lateTime').addEventListener('input',updateSettingsValidity);
$('tasbeehTime').addEventListener('input',updateSettingsValidity);
$('sessionRows').addEventListener('change',e=>{
 if(!e.target.classList.contains('attendance-status'))return;
 const tr=e.target.closest('tr');
 if(e.target.value==='present'){const arrival=timeNow();tr.dataset.arrivalTime=arrival;tr.querySelector('.arrival').textContent=arrival}
 else{delete tr.dataset.arrivalTime;tr.querySelector('.arrival').textContent='—'}
 updateRows();
});
$('startCounting').addEventListener('click',async()=>{
 if(countingStarted||sessionSaved)return;
 if(!settingsMatchSaved()){msg('Save the session times before starting the register.',true);return}
 const classStudents=students.filter(s=>s.class_name===$('className').value);
 if(!classStudents.length){msg('No students are available in this class.',true);return}
 $('startCounting').disabled=true;
 try{
  const prior=await A.api('/swalath/records?category='+encodeURIComponent(mode));
  const ids=new Set(classStudents.map(s=>s.id));
  if(prior.some(r=>r.record_date===$('sessionDate').value&&ids.has(r.student_id))){
   savedModes.add(mode);msg('This register has already been saved for the selected date. Check the student records.',true);return;
  }
  countingStarted=true;lockSessionControls(true);
  $('startCounting').disabled=true;$('startCounting').textContent='Counting Started';$('countingStatus').textContent='Counting in progress';$('countingHelp').textContent='Counts update every minute. Set Present to freeze a student\'s total, or Absent to exclude them.';$('timedSession').classList.add('is-counting');$('registerStartLabel').textContent=startTime();
  $('saveSession').disabled=false;document.querySelectorAll('#sessionRows .attendance-status').forEach(c=>c.disabled=false);
  updateRows();stopTimer();countingTimer=setInterval(updateRows,1000);
 }catch(e){$('startCounting').disabled=false;msg('Could not verify the daily register: '+e.message,true)}
});
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));
$('saveSettings').addEventListener('click',async()=>{
 if(countingStarted||sessionSaved)return;
 try{
  const payload={class_name:$('className').value,class_late_time:$('lateTime').value,tasbeeh_time:$('tasbeehTime').value};
  const saved=await A.api('/swalath/settings',{method:'PUT',body:JSON.stringify(payload)});
  savedTimes={class_late_time:saved.class_late_time,tasbeeh_time:saved.tasbeeh_time};
  $('startCounting').disabled=!students.some(s=>s.class_name===$('className').value);
  $('settingsHint').textContent='Saved times are ready for this class.';
  $('registerStartLabel').textContent=mode==='class_late'?savedTimes.class_late_time:savedTimes.tasbeeh_time;
  msg('Swalath session times saved.');updateRows();
 }catch(e){msg(e.message,true)}
});
$('saveSession').addEventListener('click',async()=>{
 if(!countingStarted||sessionSaved)return;
 const list=[...document.querySelectorAll('#sessionRows tr[data-student]')].map(tr=>{const status=tr.querySelector('.attendance-status').value;return {student_id:Number(tr.dataset.student),present:status==='present',absent:status==='absent',arrival_time:status==='present'?tr.dataset.arrivalTime:timeNow()}});
 if(!list.length){msg('No students are available in this class.',true);return}
 $('saveSession').disabled=true;
 try{
  await A.api('/swalath/session',{method:'POST',body:JSON.stringify({category:mode,class_name:$('className').value,record_date:$('sessionDate').value,students:list})});
  sessionSaved=true;countingStarted=false;savedModes.add(mode);stopTimer();lockSessionControls(true);$('sessionDate').disabled=false;document.querySelectorAll('[data-mode]').forEach(b=>b.disabled=false);document.querySelectorAll('#sessionRows .attendance-status').forEach(c=>c.disabled=true);
  $('countingStatus').textContent='Register saved';$('countingHelp').textContent='This register has been saved. View the student records below.';$('timedSession').classList.remove('is-counting');$('timedSession').classList.add('is-saved');await Promise.all([loadRecords(),loadCommonCounter()]);msg('Swalath register saved for '+list.length+' students.');
 }catch(e){
  try{
   const prior=await A.api('/swalath/records?category='+encodeURIComponent(mode));
   const ids=new Set(students.filter(s=>s.class_name===$('className').value).map(s=>s.id));
   if(prior.some(r=>r.record_date===$('sessionDate').value&&ids.has(r.student_id))){
    sessionSaved=true;countingStarted=false;savedModes.add(mode);stopTimer();lockSessionControls(true);
    $('sessionDate').disabled=false;document.querySelectorAll('[data-mode]').forEach(b=>b.disabled=false);
    document.querySelectorAll('#sessionRows .attendance-status').forEach(c=>c.disabled=true);
    $('startCounting').disabled=true;$('countingStatus').textContent='Register already saved';
    await loadRecords();msg('The register is already saved for this date. Existing student records have been loaded.');return;
   }
  }catch(checkError){}
  $('saveSession').disabled=false;msg(e.message,true);
 }
});
$('rakaat').addEventListener('input',()=>{$('jamaahTotal').textContent=(Math.max(0,Math.min(4,Number($('rakaat').value)||0))*50).toLocaleString('en-IN')});
$('saveJamaah').addEventListener('click',async()=>{
 try{
  const rakaat=Number($('rakaat').value);if(!Number.isInteger(rakaat)||rakaat<1||rakaat>4)throw Error('Enter between 1 and 4 Masbooq rak\'ahs.');
  await A.api('/swalath/records',{method:'POST',body:JSON.stringify({student_id:Number($('jamaahStudent').value),category:'jamaah',jamaah_rakats:rakaat,record_date:$('sessionDate').value,description:rakaat+' Masbooq rak\'ahs',assigned_count:rakaat*50,recited_count:0})});
  await loadRecords();msg('Jama\'ah Swalath record added.');
 }catch(e){msg(e.message,true)}
});
$('addManual').addEventListener('click',async()=>{
 try{
  const count=Number($('manualCount').value);if(!Number.isInteger(count)||count<0)throw Error('Enter a valid count.');
  await A.api('/swalath/records',{method:'POST',body:JSON.stringify({student_id:Number($('manualStudent').value),category:'manual',record_date:$('sessionDate').value,description:$('manualDescription').value,assigned_count:count,recited_count:0})});
  await Promise.all([loadRecords(),loadCommonCounter()]);msg('Swalath record added.');
 }catch(e){msg(e.message,true)}
});
$('commonCountMinus').addEventListener('click',()=>incrementCommonCounter(1));
$('commonCounterReset').addEventListener('click',async()=>{
 if(!confirm('Reset Assigned counts for all students to 0? Recited totals and recitation history will be kept. The current shared-counter undo history will be cleared.'))return;
 $('commonCounterReset').disabled=true;
 try{
  const result=await A.api('/swalath/common-counter/reset',{method:'POST'});
  await Promise.all([loadCommonCounter(),loadRecords()]);
  msg('Assigned counts reset to 0 for '+result.reset_students+' students. Recited totals and history were preserved.');
 }catch(e){msg(e.message,true)}
 finally{$('commonCounterReset').disabled=false}
});
$('recordRows').addEventListener('click',async e=>{
 const b=e.target.closest('button');if(!b)return;
 const r=records.find(x=>String(x.id)===String(b.dataset.recite||b.dataset.edit||b.dataset.delete));if(!r)return;
 try{
  if(b.dataset.recite){const raw=prompt('How many Swalath were recited?',String(r.remaining_count));if(raw===null)return;const count=Number(raw);if(!Number.isInteger(count)||count<1)throw Error('Enter a positive whole number.');await A.api('/swalath/records/'+r.id+'/recite',{method:'POST',body:JSON.stringify({count})})}
  else if(b.dataset.edit){const description=prompt('Description:',r.description||'');if(description===null)return;let changes={description};if(r.category==='jamaah'){const initial=r.jamaah_rakats||(r.assigned_count%50===0?r.assigned_count/50:'');const rakats=Number(prompt('Masbooq rak\'ahs (1–4):',String(initial)));if(!Number.isInteger(rakats)||rakats<1||rakats>4)throw Error('Enter between 1 and 4 Masbooq rak\'ahs.');if(rakats*50<r.recited_count)throw Error('New assigned count cannot be less than the recited count.');changes.jamaah_rakats=rakats}else{const assigned=Number(prompt('Assigned Swalath count:',String(r.assigned_count)));if(!Number.isInteger(assigned)||assigned<r.recited_count)throw Error('Assigned count cannot be less than the recited count.');changes.assigned_count=assigned}await A.api('/swalath/records/'+r.id,{method:'PATCH',body:JSON.stringify(changes)})}
  else if(b.dataset.delete){if(!confirm('Delete this Swalath record and its recitation history?'))return;await A.api('/swalath/records/'+r.id,{method:'DELETE'})}
  await Promise.all([loadRecords(),loadCommonCounter()]);msg('Swalath record updated.');
 }catch(err){msg(err.message,true)}
});
$('sessionDate').addEventListener('change',()=>{if(countingStarted)return;savedModes.clear();sessionSaved=false;renderSession()});
$('filterStudent').addEventListener('change',loadRecords);$('filterCategory').addEventListener('change',loadRecords);
$('sessionDate').value=today();setMode('class_late');refresh().catch(e=>msg('Could not load Swalath: '+e.message,true));
})();