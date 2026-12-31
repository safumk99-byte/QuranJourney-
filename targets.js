(()=>{'use strict';
const $=id=>document.getElementById(id);
const auth=window.QuranJourneyAuth;
let students=[],summaries=[],pauses=[],resets=[],loadQueue=Promise.resolve(),controlBusy=false;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pages=value=>{const n=Number(value);return Number.isFinite(n)?n.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})+' pages':'—'};
const dateLabel=value=>{if(!value)return '';const d=new Date(String(value).slice(0,10)+'T12:00:00');return Number.isNaN(d.getTime())?'':d.toLocaleDateString('en-IN',{day:'numeric',month:'short'})};
function periodLabel(row){if(!row)return '';return dateLabel(row.period_start)+' – '+dateLabel(row.period_end)}
function setMessage(message,error=false){const node=$('targetsMessage');node.textContent=message;node.classList.toggle('is-error',error);node.hidden=!message}
function populateClasses(){const select=$('targetClass'),old=select.value,classes=[...new Set(students.map(s=>String(s.class_name||'Unassigned class').trim()))].sort((a,b)=>a.localeCompare(b));select.innerHTML='<option value="">All Classes</option>'+classes.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('');if(classes.includes(old))select.value=old}
function targetProgressCard(period,label,kind){if(!period)return '<article class="target-progress-card target-'+kind+'"><span class="target-period-kicker">'+label+'</span><p class="note">Target data unavailable</p></article>';const n=v=>Number.isFinite(Number(v))?Number(v):0,fmt=v=>n(v).toFixed(1),target=Math.max(0,n(period.target)),done=Math.max(0,n(period.completed)),left=Math.max(0,n(period.remaining)),base=Math.max(0,n(period.base_target)),carry=Math.max(0,n(period.carry_in)),pct=target>0?Math.min(100,Math.max(0,done/target*100)):(done>0?100:0),days=n(period.working_days),totalDays=n(period.total_working_days)||days,status=String(period.status||'—'),todayDate=new Date();todayDate.setHours(12,0,0,0);const end=period.period_end?new Date(String(period.period_end).slice(0,10)+'T12:00:00'):todayDate,remainingWorkDays=Math.max(0,totalDays-days),dayText=kind==='week'?days+' elapsed working days':days+' / '+totalDays+' working days elapsed';return '<article class="target-progress-card target-'+kind+'"><div class="target-progress-heading"><div><span class="target-period-kicker">'+label+' · '+esc(periodLabel(period))+'</span><strong>'+fmt(done)+' <small>/ '+fmt(target)+' pages</small></strong></div><span class="target-status">'+esc(status)+'</span></div><div class="target-progress-track" role="progressbar" aria-label="'+label+' completion" aria-valuemin="0" aria-valuemax="'+target+'" aria-valuenow="'+Math.min(done,target)+'" aria-valuetext="'+fmt(done)+' of '+fmt(target)+' pages completed"><span style="width:'+pct.toFixed(1)+'%"></span></div><div class="target-progress-numbers"><span>Completed <b>'+fmt(done)+' pages</b></span><span>Remaining <b>'+fmt(left)+' pages</b></span></div><div class="target-progress-breakdown"><span>New target <b>'+fmt(base)+'</b></span><span>Carry-forward <b>'+fmt(carry)+'</b></span><span>Total target <b>'+fmt(target)+'</b></span></div>'+(done>target?'<p class="target-overachievement">'+fmt(done-target)+' pages above target</p>':'')+'<small class="target-period-footnote">'+dayText+' · '+remainingWorkDays+' working days remaining</small></article>'}
function selectedStudent(){return students.find(s=>String(s.id)===$('targetControlStudent').value)}
function allStudentsSelected(){return $('targetControlStudent').value==='__all__'}
function setPauseMessage(message,error=false){const node=$('targetPauseMessage');node.textContent=message;node.classList.toggle('is-error',error);node.hidden=!message}
function populateBulkPauseOptions(){
 const classSelect=$('targetPauseClass'),oldClass=classSelect.value;
 const classes=[...new Set(students.map(s=>String(s.class_name||'Unassigned class').trim()))].sort((a,b)=>a.localeCompare(b));
 classSelect.innerHTML='<option value="">Select class</option>'+classes.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('');
 if(classes.includes(oldClass))classSelect.value=oldClass;
 renderBulkExceptOptions();
}
function renderBulkExceptOptions(){
 const className=$('targetPauseClass').value,selected=new Set([...$('targetPauseExcept').selectedOptions].map(o=>o.value));
 const members=students.filter(s=>String(s.class_name||'Unassigned class').trim()===className);
 $('targetPauseExcept').innerHTML=members.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('');
 [...$('targetPauseExcept').options].forEach(o=>o.selected=selected.has(o.value));
 $('pauseClassExcept').disabled=!className||members.length===0||controlBusy;
 $('pauseAllTargets').disabled=!className||members.length===0||controlBusy;
 $('resumeAllTargets').disabled=!className||members.length===0||controlBusy;
}
async function bulkClassTargetAction(action){
 if(controlBusy)return;
 const className=$('targetPauseClass').value;
 const reason=$('targetBulkPauseReason').value.trim();
 if(!className){setPauseMessage('Select a class first.',true);return}
 if(action==='pause'&&!reason){setPauseMessage('Enter a reason before pausing all targets.',true);return}
 const members=students.filter(s=>String(s.class_name||'Unassigned class').trim()===className);
 if(!members.length){setPauseMessage('No students found in this class.',true);return}
 const label=action==='pause'?'Pause targets for all '+members.length+' students in '+className+'?':'Resume all currently paused targets in '+className+'?';
 if(!window.confirm(label))return;
 controlBusy=true;renderPauseControls();setPauseMessage(action==='pause'?'Pausing all class targets…':'Resuming all class targets…');
 try{
  const endpoint=action==='pause'?'/targets/classes/pause-all':'/targets/classes/resume-all';
  const payload=action==='pause'
   ?{class_name:className,except_student_ids:[],start_date:$('targetPauseDate').value||null,reason}
   :{class_name:className,resume_date:$('targetPauseDate').value||null};
  const result=await auth.api(endpoint,{method:'POST',body:JSON.stringify(payload)});
  await Promise.all([loadPauseControls(),load()]);
  if(action==='pause'){
   $('targetBulkPauseReason').value='';
   setPauseMessage('Paused '+result.paused_count+' student(s) in '+className+'. '+result.skipped_count+' already paused or overlapping student(s) skipped.');
  }else{
   setPauseMessage('Resumed '+result.resumed_count+' student(s) in '+className+'. '+result.skipped_count+' student(s) skipped because the selected resume date is not after their pause start date.');
  }
 }catch(error){setPauseMessage(error?.message||'Could not update class target schedules. Please try again.',true)}
 finally{controlBusy=false;renderPauseControls();renderBulkExceptOptions()}
}
async function pauseClassExceptSelected(){
 if(controlBusy)return;
 const className=$('targetPauseClass').value,reason=$('targetBulkPauseReason').value.trim();
 if(!className){setPauseMessage('Select a class to pause.',true);return}
 if(!reason){setPauseMessage('Enter a reason before pausing this class.',true);return}
 const exceptStudentIds=[...$('targetPauseExcept').selectedOptions].map(o=>Number(o.value));
 const members=students.filter(s=>String(s.class_name||'Unassigned class').trim()===className);
 const pauseCount=members.length-exceptStudentIds.length;
 if(pauseCount<1){setPauseMessage('At least one student must be included in the pause.',true);return}
 if(!window.confirm('Pause targets for '+pauseCount+' student(s) in '+className+'? '+exceptStudentIds.length+' selected student(s) will be excluded.'))return;
 controlBusy=true;renderPauseControls();renderBulkExceptOptions();setPauseMessage('Pausing class targets…');
 try{
  const result=await auth.api('/targets/classes/pause',{method:'POST',body:JSON.stringify({class_name:className,except_student_ids:exceptStudentIds,start_date:$('targetPauseDate').value||null,reason})});
  await Promise.all([loadPauseControls(),load()]);
  $('targetBulkPauseReason').value='';
  setPauseMessage('Paused '+result.paused_count+' student(s) in '+className+'. Excluded '+result.except_count+' student(s).');
 }catch(error){setPauseMessage(error?.message||'Could not pause class targets. Please try again.',true)}
 finally{controlBusy=false;renderPauseControls();renderBulkExceptOptions()}
}
function populateResetClasses(){
 const select=$('targetResetClass'),old=select.value,classes=[...new Set(students.map(s=>String(s.class_name||'Unassigned class').trim()))].sort((a,b)=>a.localeCompare(b));
 select.innerHTML='<option value="">Select class</option>'+classes.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('');
 if(classes.includes(old))select.value=old;renderResetExceptOptions();
}
function renderResetExceptOptions(){
 const className=$('targetResetClass').value,selected=new Set([...$('targetResetExcept').selectedOptions].map(o=>o.value));
 const members=students.filter(s=>String(s.class_name||'Unassigned class').trim()===className);
 $('targetResetExcept').innerHTML=members.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join('');
 [...$('targetResetExcept').options].forEach(o=>o.selected=selected.has(o.value));
 $('resetClassTargets').disabled=!className||members.length===0||members.length===[...$('targetResetExcept').selectedOptions].length||controlBusy;
}
function renderResetHistory(){
 const rows=resets;
 $('targetResetHistory').innerHTML=rows.length?'<div class="target-history-list">'+rows.map(r=>'<article class="target-history-item"><div><strong>'+esc(dateLabel(r.reset_date))+' · '+esc(r.student_name)+'</strong><small>'+esc(r.class_name||'Unassigned class')+' · '+(r.action_type==='class'?'Class reset':'Individual reset')+' · By '+esc(r.performed_by||'Unknown')+'</small></div><span class="target-history-status">Reset</span></article>').join('')+'</div>':'<p class="note">No reset history.</p>';
}
async function resetClassTargets(){
 if(controlBusy)return;const className=$('targetResetClass').value,exceptStudentIds=[...$('targetResetExcept').selectedOptions].map(o=>Number(o.value)),resetDate=$('targetResetDate').value||null;
 const members=students.filter(s=>String(s.class_name||'Unassigned class').trim()===className),count=members.length-exceptStudentIds.length;
 if(!className||count<1){setPauseMessage('Select a class and leave at least one student included.',true);return}
 if(!window.confirm('Reset Weekly and Monthly targets for '+count+' student(s) in '+className+'? '+exceptStudentIds.length+' selected student(s) will be excluded. Quran history, lifetime pages and Current Juz will remain unchanged.'))return;
 controlBusy=true;renderPauseControls();renderResetExceptOptions();setPauseMessage('Resetting class targets…');
 try{
  const result=await auth.api('/targets/classes/reset',{method:'POST',body:JSON.stringify({class_name:className,except_student_ids:exceptStudentIds,reset_date:resetDate})});
  await Promise.all([loadPauseControls(),load(),loadResetHistory()]);
  setPauseMessage('Reset '+result.reset_count+' student(s) in '+className+'. Excluded '+result.except_count+' student(s).');
 }catch(error){setPauseMessage(error?.message||'Could not reset class targets.',true)}
 finally{controlBusy=false;renderPauseControls();renderResetExceptOptions()}
}
async function loadResetHistory(){
 try{const rows=await auth.api('/targets/resets');resets=Array.isArray(rows)?rows:[];renderResetHistory()}
 catch(error){$('targetResetHistory').innerHTML='<p class="note">Could not load reset history. '+esc(error?.message||'')+'</p>'}
}
function renderPauseControls(){
 populateBulkPauseOptions();
 const student=selectedStudent(),active=pauses.find(p=>String(p.student_id)===String(student?.id)&&p.active);
 const allSelected=allStudentsSelected();
 $('targetControlStatus').textContent=allSelected?'All '+students.length+' active students':!student?'Select a student':active?'Target paused':'Target active';
 $('pauseStudentTarget').disabled=allSelected||!student||!!active||controlBusy;
 $('resumeStudentTarget').disabled=allSelected||!student||!active||controlBusy;
 $('resetStudentTargets').disabled=(!student&&!allSelected)||controlBusy;
 $('resetStudentTargets').textContent=allSelected?'Reset All Students':'Reset Weekly & Monthly';
 renderResetExceptOptions();
 const history=pauses.filter(p=>String(p.student_id)===String(student?.id));
 $('targetPauseHistory').innerHTML=!student?'<p class="note">Select a student to view history.</p>':history.length?'<div class="target-history-list">'+history.map(p=>'<article class="target-history-item"><div><strong>'+esc(dateLabel(p.start_date))+' – '+(p.end_date?esc(dateLabel(p.end_date)):'Present')+'</strong><small>'+esc(p.reason)+'</small></div><span class="target-history-status '+(p.active?'is-paused':'')+'">'+(p.active?'Paused':'Resumed')+'</span></article>').join('')+'</div>':'<p class="note">No pause history for this student.</p>';
}
async function loadPauseControls(){
 const [rows,history]=await Promise.all([auth.api('/students'),auth.api('/targets/pauses')]);
 students=Array.isArray(rows)?rows:students;pauses=Array.isArray(history)?history:[];populateResetClasses();
 const select=$('targetControlStudent'),old=select.value;
 select.innerHTML='<option value="">Select student</option><option value="__all__">All students ('+students.length+')</option>'+students.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+' · '+esc(s.class_name||'Unassigned class')+'</option>').join('');
 if(students.some(s=>String(s.id)===old))select.value=old;
 renderPauseControls();
}
async function changeTargetPause(action){
 const student=selectedStudent();if(!student||controlBusy)return;
 const active=pauses.find(p=>String(p.student_id)===String(student.id)&&p.active);
 if(action==='pause'&&active)return;if(action==='resume'&&!active)return;
 const reason=$('targetPauseReason').value.trim();
 if(action==='pause'&&!reason){setPauseMessage('Enter a reason before pausing this target.',true);return}
 controlBusy=true;renderPauseControls();setPauseMessage(action==='pause'?'Pausing target…':'Resuming target…');
 try{
  const payload=action==='pause'?{start_date:$('targetPauseDate').value||null,reason}:{resume_date:null};
  await auth.api('/targets/students/'+encodeURIComponent(student.id)+'/'+action,{method:'POST',body:JSON.stringify(payload)});
  await Promise.all([loadPauseControls(),load()]);
  $('targetPauseReason').value='';setPauseMessage(action==='pause'?'Target paused for '+student.name+'.':'Target resumed for '+student.name+'.');
 }catch(error){setPauseMessage(error?.message||'Could not update target schedule. Please try again.',true)}
 finally{controlBusy=false;renderPauseControls()}
}
async function resetSelectedStudentTargets(){
 const student=selectedStudent(),allSelected=allStudentsSelected();if((!student&&!allSelected)||controlBusy)return;
 const resetDate=$('targetResetDate').value||null;
 if(allSelected){
  const count=students.length;
  if(!count){setPauseMessage('No active students are available to reset.',true);return}
  if(!window.confirm('Reset Weekly and Monthly Target progress for ALL '+count+' active students from the selected date? Previous Quran reading history, lifetime completed pages and Current Juz will remain unchanged.'))return;
  controlBusy=true;renderPauseControls();setPauseMessage('Resetting targets for all students…');
  try{
   const result=await auth.api('/targets/classes/reset',{method:'POST',body:JSON.stringify({class_name:'All students',except_student_ids:[],reset_date:resetDate})});
   await Promise.all([load(),loadResetHistory()]);
   setPauseMessage('Reset Weekly and Monthly targets for all '+result.reset_count+' active students. Quran reading history was preserved.');
  }catch(error){setPauseMessage(error?.message||'Could not reset all students’ targets.',true)}
  finally{controlBusy=false;renderPauseControls()}
  return;
 }
 if(!window.confirm('Reset Weekly and Monthly Target progress for '+student.name+' from the selected date? Previous Quran reading history and lifetime completed pages will remain unchanged.'))return;
 controlBusy=true;renderPauseControls();setPauseMessage('Resetting weekly and monthly targets…');
 try{
  await auth.api('/targets/students/'+encodeURIComponent(student.id)+'/reset',{method:'POST',body:JSON.stringify({reset_date:resetDate})});
  await Promise.all([load(),loadResetHistory()]);
  setPauseMessage('Weekly and Monthly Target progress reset for '+student.name+'. Reading history was preserved.');
 }catch(error){setPauseMessage(error?.message||'Could not reset this student’s targets. Please try again.',true)}
 finally{controlBusy=false;renderPauseControls()}
}
function render(){
 const q=$('targetSearch').value.trim().toLocaleLowerCase(),className=$('targetClass').value;
 const byId=new Map(summaries.map(item=>[String(item.student_id),item]));
 const visible=students.filter(s=>(!q||String(s.name||'').toLocaleLowerCase().includes(q))&&(!className||String(s.class_name||'Unassigned class').trim()===className)).sort((a,b)=>String(a.class_name||'').localeCompare(String(b.class_name||''))||String(a.name||'').localeCompare(String(b.name||'')));
 $('targetCount').textContent=visible.length+' / '+students.length+' students';
 $('targetsRows').innerHTML=visible.map(s=>{
  const data=byId.get(String(s.id)),weekly=data?.weekly,monthly=data?.monthly;
  const name=String(s.name||'Student').trim(),initial=esc(name.charAt(0).toUpperCase());
  return '<article class="targets-student-card"><header class="targets-student-head"><span class="targets-student-avatar" aria-hidden="true">'+initial+'</span><div class="targets-student-identity"><h3>'+esc(name)+'</h3><span>'+esc(s.class_name||'Unassigned class')+'</span></div><span class="targets-student-tag">Learning targets</span></header><div class="target-progress-grid">'+targetProgressCard(weekly,'Weekly Target','week')+targetProgressCard(monthly,'Monthly Target','month')+'</div></article>';
 }).join('');
 $('targetsTableWrap').hidden=visible.length===0;
 $('targetsEmpty').hidden=visible.length!==0;
}
function load(){const run=async()=>{$('refreshTargets').disabled=true;$('refreshTargets').textContent='Loading…';setMessage('Loading student targets…');$('targetsTableWrap').hidden=true;$('targetsEmpty').hidden=true;try{const [studentRows,targetRows]=await Promise.all([auth.api('/students',{cache:'no-store'}),auth.api('/targets/summary',{cache:'no-store'})]);if(!Array.isArray(studentRows)||!Array.isArray(targetRows))throw new Error('The server returned an unexpected target data format.');students=studentRows;summaries=targetRows;populateClasses();const sample=summaries[0];$('weeklyPeriod').textContent=sample?.weekly?periodLabel(sample.weekly):'Current week';$('monthlyPeriod').textContent=sample?.monthly?periodLabel(sample.monthly):'Current month';setMessage('');render()}catch(error){setMessage('Could not load targets. '+(error?.message||'Please try again.'),true);$('targetCount').textContent='Unavailable';$('targetsRows').innerHTML='';$('targetsTableWrap').hidden=true;$('targetsEmpty').hidden=true}finally{$('refreshTargets').disabled=false;$('refreshTargets').textContent='↻ Refresh'}};loadQueue=loadQueue.catch(()=>{}).then(run);return loadQueue}
$('targetResetDate').value=new Date().toLocaleDateString('en-CA');
$('targetResetClass').addEventListener('change',renderResetExceptOptions);
$('resetClassTargets').addEventListener('click',resetClassTargets);
$('targetSearch').addEventListener('input',render);$('targetClass').addEventListener('change',render);$('refreshTargets').addEventListener('click',load);$('targetControlStudent').addEventListener('change',renderPauseControls);$('targetPauseClass').addEventListener('change',renderBulkExceptOptions);$('pauseClassExcept').addEventListener('click',pauseClassExceptSelected);$('pauseAllTargets').addEventListener('click',()=>bulkClassTargetAction('pause'));$('resumeAllTargets').addEventListener('click',()=>bulkClassTargetAction('resume'));$('pauseStudentTarget').addEventListener('click',()=>changeTargetPause('pause'));$('resumeStudentTarget').addEventListener('click',()=>changeTargetPause('resume'));$('resetStudentTargets').addEventListener('click',resetSelectedStudentTargets);$('targetPauseDate').value=new Date().toLocaleDateString('en-CA');loadPauseControls().catch(error=>setPauseMessage(error?.message||'Could not load pause history.',true));loadResetHistory();load();
})();