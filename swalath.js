(()=>{'use strict';
const $=id=>document.getElementById(id),A=window.QuranJourneyAuth;
let students=[],records=[],mode='class_late',countingStarted=false,sessionSaved=false,countingTimer=null,sessionStartMs=0,sessionDurationMs=0,graceMinutes=5;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const msg=(t,bad=false)=>{const e=$('message');e.textContent=t;e.style.display='block';e.style.color=bad?'#b42318':'inherit';window.scrollTo({top:0,behavior:'smooth'})};
const mins=t=>{const [h,m]=String(t||'00:00').split(':').map(Number);return h*60+m};
const timeNow=()=>{const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
const startTime=()=>mode==='class_late'?savedTimes?.class_late_time:savedTimes?.tasbeeh_time;
function stopTimer(){if(countingTimer){clearInterval(countingTimer);countingTimer=null}}
function lockSessionControls(x){['className','countdownDuration','arrivalGrace','sessionDate'].forEach(id=>$(id).disabled=x);document.querySelectorAll('[data-mode]').forEach(b=>b.disabled=x)}
function fillStudents(){const cs=[...new Set(students.map(s=>s.class_name).filter(Boolean))].sort();$('className').innerHTML=cs.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')||'<option value="">No classes</option>';const o=students.map(s=>'<option value="'+s.id+'">'+esc(s.name)+' — '+esc(s.class_name||'')+'</option>').join('');$('jamaahStudent').innerHTML=o;$('manualStudent').innerHTML=o;$('filterStudent').innerHTML='<option value="">All students</option>'+o;renderSession()}
function renderSession(){stopTimer();countingStarted=false;sessionSaved=false;sessionStartMs=0;lockSessionControls(false);$('timedSession').classList.remove('is-counting','is-saved');const c=$('className').value,rows=students.filter(s=>s.class_name===c);$('registerClassLabel').textContent=c||'—';$('registerStudentCount').textContent=rows.length;$('countingStatus').textContent='Ready to start';$('countingHelp').textContent='Tick students as they arrive. Unticked students at the end are absent.';$('countdownDisplay').textContent=String(Number($('countdownDuration').value)||20).padStart(2,'0')+':00';$('arrivalGraceLabel').textContent=(Number($('arrivalGrace').value)||0)+' min';$('startCounting').disabled=!rows.length;$('startCounting').hidden=false;$('startCounting').textContent='Start countdown';$('stopCounting').hidden=true;$('sessionRows').innerHTML=rows.map(s=>'<tr data-student="'+s.id+'"><td><strong>'+esc(s.name)+'</strong></td><td><input class="arrival-check" type="checkbox" aria-label="Mark '+esc(s.name)+' as arrived" disabled></td><td class="arrival">—</td><td class="late">0</td></tr>').join('')||'<tr><td colspan="4">No students in this class.</td></tr>'}
function updateRows(){if(!countingStarted)return;const left=Math.max(0,sessionDurationMs-(Date.now()-sessionStartMs));$('countdownDisplay').textContent=String(Math.floor(left/60000)).padStart(2,'0')+':'+String(Math.floor(left%60000/1000)).padStart(2,'0');document.querySelectorAll('#sessionRows tr[data-student]').forEach(tr=>{const ms=Number(tr.dataset.arrivalMs||0),late=tr.querySelector('.arrival-check').checked?Math.min(Math.max(0,Math.floor((ms-sessionStartMs)/60000)-graceMinutes),Math.max(0,Math.floor(sessionDurationMs/60000)-graceMinutes)):0;tr.querySelector('.late').textContent=(late*10).toLocaleString('en-IN')});if(left<=0)finishCountdown()}
async function finishCountdown(){if(sessionSaved)return;sessionSaved=true;countingStarted=false;stopTimer();const duration=Number($('countdownDuration').value),grace=Number($('arrivalGrace').value),arrived=[...document.querySelectorAll('#sessionRows tr[data-student]')].filter(tr=>tr.querySelector('.arrival-check').checked).map(tr=>{const elapsed=Number(tr.dataset.arrivalMs)-sessionStartMs,late=Math.min(Math.max(0,Math.floor(elapsed/60000)-grace),Math.max(0,duration-grace)),d=new Date(Number(tr.dataset.arrivalMs));return {student_id:Number(tr.dataset.student),present:true,absent:false,arrival_time:String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'),late_minutes:late}});try{if(arrived.length)await A.api('/swalath/session',{method:'POST',body:JSON.stringify({category:mode,class_name:$('className').value,record_date:$('sessionDate').value,countdown_duration_minutes:duration,arrival_grace_minutes:grace,students:arrived})});$('countdownDisplay').textContent='00:00';$('stopCounting').hidden=true;$('startCounting').hidden=false;$('startCounting').disabled=true;$('countingStatus').textContent='Countdown completed';$('countingHelp').textContent=arrived.length+' arrived students saved. Unticked students were absent.';$('timedSession').classList.add('is-saved');lockSessionControls(true);document.querySelectorAll('.arrival-check').forEach(c=>c.disabled=true);await Promise.all([loadRecords(),loadCommonCounter()]);msg('Countdown completed. '+arrived.length+' arrived students saved; absent students received no Swalath.')}catch(e){sessionSaved=false;$('stopCounting').hidden=true;$('startCounting').hidden=false;$('startCounting').disabled=true;$('countingStatus').textContent='Save failed';$('countingHelp').textContent=e.message;msg('Could not save countdown register: '+e.message,true)}}
function setMode(m){if(countingStarted){msg('Wait until the current countdown finishes.',true);return}mode=m;$('timedSession').hidden=m==='jamaah';$('jamaahSession').hidden=m!=='jamaah';document.querySelectorAll('[data-mode]').forEach(b=>{b.classList.toggle('primary',b.dataset.mode===m);b.setAttribute('aria-pressed',String(b.dataset.mode===m))});if(m!=='jamaah')renderSession()}
async function loadRecords(){
 const q=new URLSearchParams();if($('filterStudent').value)q.set('student_id',$('filterStudent').value);if($('filterCategory').value)q.set('category',$('filterCategory').value);
 records=await A.api('/swalath/records'+(q.toString()?'?'+q:''));const assigned=records.reduce((n,r)=>n+r.assigned_count,0),recited=records.reduce((n,r)=>n+r.recited_count,0),remaining=records.reduce((n,r)=>n+Math.max(0,r.assigned_count-r.recited_count),0);
 $('totals').innerHTML='<div class="swalath-summary-card"><span>Total assigned</span><strong>'+assigned.toLocaleString('en-IN')+'</strong></div><div class="swalath-summary-card"><span>Total recited</span><strong>'+recited.toLocaleString('en-IN')+'</strong></div><div class="swalath-summary-card"><span>Total remaining</span><strong>'+(remaining).toLocaleString('en-IN')+'</strong></div>';
 $('recordRows').innerHTML=records.map(r=>{
  const categoryLabel=({class_late:'Class Late',tasbeeh:'Class Tasbeeh',jamaah:"Jama'ah",manual:'Manual'})[r.category]||r.category;
  return '<tr><td data-label="Date">'+esc(r.record_date)+'</td><td data-label="Student">'+esc(r.student_name)+'</td><td data-label="Type">'+esc(categoryLabel)+'</td><td data-label="Assigned">'+r.assigned_count.toLocaleString('en-IN')+'</td><td data-label="Recited">'+r.recited_count.toLocaleString('en-IN')+'</td><td data-label="Remaining"><strong>'+r.remaining_count.toLocaleString('en-IN')+'</strong></td><td data-label="Arrival">'+(r.category==='class_late'||r.category==='tasbeeh'?(r.absent?'Absent':(r.arrived?'Present':'Not yet arrived')):'—')+'</td><td data-label="Actions"><button class="mini-btn" data-recite="'+r.id+'">Mark recited</button> <button class="mini-btn" data-edit="'+r.id+'">Edit</button> <button class="mini-btn" data-delete="'+r.id+'">Delete</button></td></tr>';
 }).join('')||'<tr><td colspan="8">No Swalath records found.</td></tr>';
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
async function refresh(){students=await A.api('/students');fillStudents();await Promise.all([loadRecords(),loadCommonCounter()])}
$('className').addEventListener('change',()=>{if(!countingStarted)renderSession()});
$('countdownDuration').addEventListener('change',()=>{if(!countingStarted){$('countdownDuration').value=Math.max(1,Math.min(240,Number($('countdownDuration').value)||20));renderSession()}});
$('arrivalGrace').addEventListener('change',()=>{if(!countingStarted){$('arrivalGrace').value=Math.max(0,Math.min(240,Number($('arrivalGrace').value)||0));renderSession()}});
$('sessionRows').addEventListener('change',e=>{if(!e.target.classList.contains('arrival-check')||!countingStarted)return;const tr=e.target.closest('tr');if(e.target.checked){tr.dataset.arrivalMs=String(Date.now());const d=new Date(Number(tr.dataset.arrivalMs));tr.querySelector('.arrival').textContent=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}else{delete tr.dataset.arrivalMs;tr.querySelector('.arrival').textContent='—'}updateRows()});
$('startCounting').addEventListener('click',()=>{if(countingStarted||sessionSaved)return;const d=Number($('countdownDuration').value),g=Number($('arrivalGrace').value);if(!Number.isInteger(d)||d<1||d>240||!Number.isInteger(g)||g<0||g>d){msg('Enter a valid countdown and arrival time not greater than countdown.',true);return}sessionDurationMs=d*60000;graceMinutes=g;sessionStartMs=Date.now();countingStarted=true;lockSessionControls(true);$('countingStatus').textContent='Countdown running';$('countingHelp').textContent='Tick students when they arrive. After the grace period, each full late minute adds 10 Swalath.';$('timedSession').classList.add('is-counting');document.querySelectorAll('.arrival-check').forEach(c=>c.disabled=false);$('startCounting').disabled=true;$('startCounting').hidden=true;$('stopCounting').hidden=false;updateRows();countingTimer=setInterval(updateRows,250)});
$('stopCounting').addEventListener('click',()=>{if(!countingStarted)return;if(!confirm('Stop this countdown? The current session and all arrival ticks will be discarded without saving.'))return;stopTimer();countingStarted=false;sessionSaved=false;sessionStartMs=0;lockSessionControls(false);$('timedSession').classList.remove('is-counting','is-saved');document.querySelectorAll('#sessionRows tr[data-student]').forEach(tr=>{const check=tr.querySelector('.arrival-check');check.checked=false;check.disabled=true;delete tr.dataset.arrivalMs;tr.querySelector('.arrival').textContent='—';tr.querySelector('.late').textContent='0'});$('countdownDisplay').textContent=String(Number($('countdownDuration').value)||20).padStart(2,'0')+':00';$('countingStatus').textContent='Countdown stopped';$('countingHelp').textContent='The session was cancelled. No attendance or Swalath records were saved.';$('startCounting').hidden=false;$('startCounting').disabled=!document.querySelector('#sessionRows tr[data-student]');$('stopCounting').hidden=true;});
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));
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
$('sessionDate').addEventListener('change',()=>{if(!countingStarted)renderSession()});
$('filterStudent').addEventListener('change',loadRecords);$('filterCategory').addEventListener('change',loadRecords);
$('sessionDate').value=today();setMode('class_late');refresh().catch(e=>msg('Could not load Swalath: '+e.message,true));
})();