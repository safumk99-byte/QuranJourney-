(()=>{'use strict';
const $=id=>document.getElementById(id),A=window.QuranJourneyAuth;
let students=[],records=[],mode='class_late',countingStarted=false,sessionSaved=false,countingTimer=null,sessionStartMs=0,sessionDurationMs=0,graceMinutes=5,sessionId=null,saveFailed=false;
let commonCounterData=null,selectedCounterStudentIds=new Set(),counterKnownStudentIds=new Set(),counterSelectionInitialized=false,counterQueue=Promise.resolve(),pendingCounterRequests=0;
let sharedCounterTapSequence=0,completionNotices=[];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const msg=(t,bad=false)=>{const e=$('message');e.textContent=t;e.style.display='block';e.style.color=bad?'#b42318':'inherit';window.scrollTo({top:0,behavior:'smooth'})};
const mins=t=>{const [h,m]=String(t||'00:00').split(':').map(Number);return h*60+m};
const timeNow=()=>{const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
const startTime=()=>mode==='class_late'?savedTimes?.class_late_time:savedTimes?.tasbeeh_time;
function stopTimer(){if(countingTimer){clearInterval(countingTimer);countingTimer=null}}
function lockSessionControls(x){['className','countdownDuration','arrivalGrace','sessionDate'].forEach(id=>$(id).disabled=x);document.querySelectorAll('[data-mode]').forEach(b=>b.disabled=x)}
function fillStudents(){const cs=[...new Set(students.map(s=>s.class_name).filter(Boolean))].sort();$('className').innerHTML=cs.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')||'<option value="">No classes</option>';const o=students.map(s=>'<option value="'+s.id+'">'+esc(s.name)+' — '+esc(s.class_name||'')+'</option>').join('');$('jamaahStudent').innerHTML=o;$('manualStudent').innerHTML=o;$('filterStudent').innerHTML='<option value="">All students</option>'+o;renderSession()}
function renderSession(){stopTimer();countingStarted=false;sessionSaved=false;sessionStartMs=0;sessionId=null;saveFailed=false;lockSessionControls(false);$('timedSession').classList.remove('is-counting','is-saved');const c=$('className').value,rows=students.filter(s=>s.class_name===c);$('registerClassLabel').textContent=c||'—';$('registerStudentCount').textContent=rows.length;$('countingStatus').textContent='Ready to start';$('countingHelp').textContent='Tick students as they arrive. Unticked students at the end are absent.';$('countdownDisplay').textContent=String(Number($('countdownDuration').value)||20).padStart(2,'0')+':00';$('arrivalGraceLabel').textContent=(Number($('arrivalGrace').value)||0)+' min';$('startCounting').disabled=!rows.length;$('startCounting').hidden=false;$('startCounting').textContent='Start countdown';$('stopCounting').hidden=true;$('sessionRows').innerHTML=rows.map(s=>'<tr data-student="'+s.id+'"><td><strong>'+esc(s.name)+'</strong></td><td><input class="arrival-check" type="checkbox" aria-label="Mark '+esc(s.name)+' as arrived" disabled></td><td class="arrival">—</td><td class="late">0</td></tr>').join('')||'<tr><td colspan="4">No students in this class.</td></tr>'}
function updateRows(){if(!countingStarted)return;const left=Math.max(0,sessionDurationMs-(Date.now()-sessionStartMs));$('countdownDisplay').textContent=String(Math.floor(left/60000)).padStart(2,'0')+':'+String(Math.floor(left%60000/1000)).padStart(2,'0');document.querySelectorAll('#sessionRows tr[data-student]').forEach(tr=>{const ms=Number(tr.dataset.arrivalMs||0),late=tr.querySelector('.arrival-check').checked?Math.min(Math.max(0,Math.floor((ms-sessionStartMs)/60000)-graceMinutes),Math.max(0,Math.floor(sessionDurationMs/60000)-graceMinutes)):0;tr.querySelector('.late').textContent=(late*10).toLocaleString('en-IN')});if(left<=0)finishCountdown()}
async function finishCountdown(stoppedEarly=false){if(sessionSaved)return;sessionSaved=true;countingStarted=false;stopTimer();const duration=Number($('countdownDuration').value),grace=Number($('arrivalGrace').value),arrived=[...document.querySelectorAll('#sessionRows tr[data-student]')].filter(tr=>tr.querySelector('.arrival-check').checked).map(tr=>{const elapsed=Number(tr.dataset.arrivalMs)-sessionStartMs,late=Math.min(Math.max(0,Math.floor(elapsed/60000)-grace),Math.max(0,duration-grace)),d=new Date(Number(tr.dataset.arrivalMs));return {student_id:Number(tr.dataset.student),present:true,absent:false,arrival_time:String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'),late_minutes:late}});try{const saveResult=arrived.length?await A.api('/swalath/session',{method:'POST',body:JSON.stringify({category:mode,class_name:$('className').value,record_date:$('sessionDate').value,countdown_duration_minutes:duration,arrival_grace_minutes:grace,session_id:sessionId,students:arrived})}):{saved_students:0,already_saved_students:0};const savedCount=Number(saveResult.saved_students)||0;const existingCount=Number(saveResult.already_saved_students)||0;$('countdownDisplay').textContent=stoppedEarly?$('countdownDisplay').textContent:'00:00';$('stopCounting').hidden=true;$('startCounting').hidden=false;$('startCounting').disabled=true;$('countingStatus').textContent=stoppedEarly?'Countdown stopped':'Countdown completed';$('countingHelp').textContent=arrived.length+' arrived students saved. '+(stoppedEarly?'All arrival records up to the stop time were saved.':'Unticked students were absent.');$('timedSession').classList.add('is-saved');lockSessionControls(true);document.querySelectorAll('.arrival-check').forEach(c=>c.disabled=true);await Promise.all([loadRecords(),loadCommonCounter()]);const completionMessage=stoppedEarly?'Countdown stopped. ':'Countdown completed. ';renderSession();msg(completionMessage+savedCount+' new arrival records saved; '+existingCount+' were already saved. You can start a new countdown.')}catch(e){sessionSaved=false;saveFailed=true;$('stopCounting').hidden=true;$('startCounting').hidden=false;$('startCounting').disabled=false;$('startCounting').textContent='Retry save';$('countingStatus').textContent='Save failed';$('countingHelp').textContent='Your checked arrivals are retained. Retry saving this same session.';msg('Could not save countdown register: '+e.message,true)}}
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

function renderCompletionNotices(){
 completionNotices=completionNotices.filter(item=>item.expiresAt>sharedCounterTapSequence);
 const box=$('swalathCompletionNotice');
 box.hidden=!completionNotices.length;
 box.innerHTML=completionNotices.map(item=>'<div class="swalath-completion-toast" data-completion-student="'+esc(item.studentId)+'"><span class="swalath-completion-check" aria-hidden="true">✓</span><span><strong>'+esc(item.studentName)+'</strong><small>Completed Swalath</small></span><span class="swalath-completion-countdown">'+(item.expiresAt-sharedCounterTapSequence)+' counts</span></div>').join('');
}
function renderCommonCounter(data=commonCounterData){
 if(!data)return;
 const studentsNow=data.students||[];
 if(!counterSelectionInitialized){selectedCounterStudentIds=new Set(studentsNow.map(s=>String(s.student_id)));counterSelectionInitialized=true;}
 for(const s of studentsNow){const id=String(s.student_id);if(!counterKnownStudentIds.has(id)&&counterSelectionInitialized)selectedCounterStudentIds.add(id);counterKnownStudentIds.add(id);}
 const selected=studentsNow.filter(s=>selectedCounterStudentIds.has(String(s.student_id)));
 const target=selected.reduce((n,s)=>n+Number(s.assigned_count||0),0);
 const recited=selected.reduce((n,s)=>n+Number(s.recited_count||0),0);
 const remaining=selected.reduce((n,s)=>n+Number(s.remaining_count||0),0);
 const highest=Math.max(0,...selected.map(s=>Number(s.remaining_count)||0));
 $('commonRemaining').textContent=highest.toLocaleString('en-IN');
 $('commonTotalRemaining').textContent=remaining.toLocaleString('en-IN');
 $('commonRecited').textContent=recited.toLocaleString('en-IN');
 $('commonTarget').textContent=target.toLocaleString('en-IN');
 $('commonProgressBar').style.width=(target?Math.min(100,recited/target*100):0)+'%';
 $('commonParticipantList').innerHTML=studentsNow.length?studentsNow.map(s=>{
  const id=String(s.student_id),checked=selectedCounterStudentIds.has(id);
  return '<label class="swalath-participant-option'+(checked?' is-selected':'')+'"><input type="checkbox" data-counter-student="'+esc(id)+'" '+(checked?'checked':'')+'><span><strong>'+esc(s.student_name)+'</strong><small>'+(s.completed?'Completed':Number(s.remaining_count).toLocaleString('en-IN')+' remaining')+'</small></span></label>';
 }).join(''):'<p class="swalath-common-empty">No Swalath records yet.</p>';
 const done=selected.filter(s=>s.completed),pending=selected.filter(s=>!s.completed);
 $('commonStudentStatus').innerHTML=selected.length?(
  (done.length?'<div class="swalath-completed-banner">Completed ('+done.length+')</div>':'')+
  done.map(s=>'<div class="swalath-student-complete"><strong>'+esc(s.student_name)+'</strong><span>Completed ✓</span></div>').join('')+
  (pending.length?'<div class="swalath-pending-banner">Remaining ('+pending.length+')</div>':'')+
  pending.map(s=>'<div class="swalath-student-pending"><strong>'+esc(s.student_name)+'</strong><span>'+Number(s.remaining_count).toLocaleString('en-IN')+' remaining</span></div>').join('')
 ): '<p class="swalath-common-empty">Select students who are reciting.</p>';
 renderCompletionNotices();
 $('commonCountMinus').disabled=highest===0||selected.length===0;
 $('commonCounterStatus').textContent=!selected.length?'Select the participants before counting.':highest===0?'All selected students have completed their Swalath.':pendingCounterRequests?'Count saved in the background…':'One tap reduces each selected student’s remaining Swalath by one.';
}
async function loadCommonCounter(){
 try{commonCounterData=await A.api('/swalath/common-counter');renderCommonCounter()}
 catch(e){$('commonRemaining').textContent='—';$('commonCounterStatus').textContent='Shared counter is temporarily unavailable.';$('commonStudentStatus').innerHTML='<p class="swalath-common-empty">Counter data could not be loaded.</p>';$('commonCountMinus').disabled=true}
}
function incrementCommonCounter(){
 if(!commonCounterData)return;
 const ids=[...selectedCounterStudentIds].filter(id=>(commonCounterData.students||[]).some(s=>String(s.student_id)===id&&Number(s.remaining_count)>0));
 if(!ids.length)return;
 const selected=new Set(ids);
 sharedCounterTapSequence++;
 for(const s of commonCounterData.students){const id=String(s.student_id);if(selected.has(id)&&Number(s.remaining_count)===1){completionNotices=completionNotices.filter(item=>item.studentId!==id);completionNotices.push({studentId:id,studentName:s.student_name,expiresAt:sharedCounterTapSequence+5});}}
 renderCompletionNotices();
 commonCounterData={...commonCounterData,students:commonCounterData.students.map(s=>{
  if(!selected.has(String(s.student_id))||Number(s.remaining_count)<=0)return s;
  return {...s,recited_count:Number(s.recited_count||0)+1,remaining_count:Math.max(0,Number(s.remaining_count)-1),completed:Number(s.remaining_count)<=1};
 })};
 pendingCounterRequests++;
 renderCommonCounter();
 const send=()=>A.api('/swalath/common-counter/count',{method:'POST',body:JSON.stringify({count:1,student_ids:ids.map(Number)})});
 counterQueue=counterQueue.then(send).then(()=>{}).catch(async e=>{
  pendingCounterRequests=0;
  await Promise.all([loadCommonCounter(),loadRecords()]);
  msg('Could not save counter tap: '+e.message,true);
 }).finally(()=>{
  pendingCounterRequests=Math.max(0,pendingCounterRequests-1);
  if(pendingCounterRequests===0)Promise.all([loadCommonCounter(),loadRecords()]);
 });
}
async function refresh(){students=await A.api('/students');fillStudents();await Promise.all([loadRecords(),loadCommonCounter()])}
$('className').addEventListener('change',()=>{if(!countingStarted)renderSession()});
$('countdownDuration').addEventListener('change',()=>{if(!countingStarted){$('countdownDuration').value=Math.max(1,Math.min(240,Number($('countdownDuration').value)||20));renderSession()}});
$('arrivalGrace').addEventListener('change',()=>{if(!countingStarted){$('arrivalGrace').value=Math.max(0,Math.min(240,Number($('arrivalGrace').value)||0));renderSession()}});
$('sessionRows').addEventListener('change',e=>{if(!e.target.classList.contains('arrival-check')||!countingStarted)return;const tr=e.target.closest('tr');if(e.target.checked){tr.dataset.arrivalMs=String(Date.now());const d=new Date(Number(tr.dataset.arrivalMs));tr.querySelector('.arrival').textContent=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}else{delete tr.dataset.arrivalMs;tr.querySelector('.arrival').textContent='—'}updateRows()});
$('startCounting').addEventListener('click',()=>{if(saveFailed){finishCountdown(false);return}if(countingStarted||sessionSaved)return;const d=Number($('countdownDuration').value),g=Number($('arrivalGrace').value);if(!Number.isInteger(d)||d<1||d>240||!Number.isInteger(g)||g<0||g>d){msg('Enter a valid countdown and arrival time not greater than countdown.',true);return}sessionDurationMs=d*60000;graceMinutes=g;sessionStartMs=Date.now();sessionId=crypto.randomUUID();saveFailed=false;countingStarted=true;lockSessionControls(true);$('countingStatus').textContent='Countdown running';$('countingHelp').textContent='Tick students when they arrive. After the grace period, each full late minute adds 10 Swalath.';$('timedSession').classList.add('is-counting');document.querySelectorAll('.arrival-check').forEach(c=>c.disabled=false);$('startCounting').disabled=true;$('startCounting').hidden=true;$('stopCounting').hidden=false;updateRows();countingTimer=setInterval(updateRows,250)});
$('stopCounting').addEventListener('click',()=>{if(!countingStarted)return;if(!confirm('Stop the countdown now and save all students marked as arrived so far?'))return;finishCountdown(true)});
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
$('commonCountMinus').addEventListener('click',incrementCommonCounter);
$('commonParticipantList').addEventListener('change',e=>{const input=e.target.closest('input[data-counter-student]');if(!input)return;const id=String(input.dataset.counterStudent);if(input.checked)selectedCounterStudentIds.add(id);else selectedCounterStudentIds.delete(id);renderCommonCounter()});
$('selectAllCounterStudents').addEventListener('click',()=>{selectedCounterStudentIds=new Set((commonCounterData?.students||[]).map(s=>String(s.student_id)));renderCommonCounter()});
$('clearCounterStudents').addEventListener('click',()=>{selectedCounterStudentIds.clear();renderCommonCounter()});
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