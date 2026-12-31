(()=>{'use strict';const K='quranJourney.students.v1',$=id=>document.getElementById(id);let students=[],photo='';const previousProgress=new Map(),dailyProgressByStudent=new Map(),paceEntriesByStudent=new Map();let paceHolidays=[];let dailyProgressLoadedFor='';const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};function normalizeCurriculumJuz(value){const n=Number(value);if(n>=1&&n<=5)return 31-n;if(n>=26&&n<=30)return n;return 30}function mapStudent(s){const currentJuz=normalizeCurriculumJuz(s.current_juz);return {id:String(s.id),apiId:s.id,studentCode:s.student_code,name:s.name,className:s.class_name||'Unassigned class',totalPages:Number(s.total_pages)||604,completedPages:Number(s.completed_pages)||0,currentJuz,nextJuzPages:currentJuz===26?0:(Number(s.next_juz_pages)||0),journeyStartDate:s.journey_start_date||'',createdAt:s.created_at||new Date().toISOString(),photoData:s.photo_data||''}}async function load(){try{const rows=await window.QuranJourneyAuth.api('/students');students=rows.map(mapStudent);try{const calendar=await window.QuranJourneyAuth.api('/calendar/holidays');paceHolidays=Array.isArray(calendar)?calendar:[]}catch(_){paceHolidays=[]}renderParentStudentOptions();render();setupCharacterAssessment();await loadDailyProgress()}catch(e){students=[];render();alert('Could not load students from the server: '+e.message)}}let characterScores=new Map();
function assessmentMonth(){return $('characterAssessmentMonth')?.value||today().slice(0,7)}
function renderCharacterAssessment(){
 const root=$('characterAssessmentRows');if(!root)return;
 const q=String($('characterAssessmentSearch')?.value||'').trim().toLowerCase(),cls=$('characterAssessmentClass')?.value||'';
 const visible=students.filter(s=>(!q||s.name.toLowerCase().includes(q))&&(!cls||(s.className||'Unassigned class')===cls));
 $('characterAssessmentCount').textContent=visible.length+' students';
 root.innerHTML=visible.length?visible.map(s=>{const v=characterScores.get(String(s.apiId))||{cleanliness_points:10,discipline_points:10,worship_points:0};return '<tr data-character-student="'+esc(s.apiId)+'"><td><strong>'+esc(s.name)+'</strong><small style="display:block;color:var(--muted,#71867b)">'+esc(s.className||'Unassigned class')+'</small></td><td><div class="assessment-score-control"><button type="button" class="assessment-minus" data-minus="cleanliness_points" '+(Number(v.cleanliness_points)<=0?'disabled':'')+'>−</button><strong>'+Number(v.cleanliness_points)+'/10</strong></div></td><td><div class="assessment-score-control"><button type="button" class="assessment-minus" data-minus="discipline_points" '+(Number(v.discipline_points)<=0?'disabled':'')+'>−</button><strong>'+Number(v.discipline_points)+'/10</strong></div></td><td><input type="number" min="0" max="10" step="1" data-score="worship_points" value="'+Number(v.worship_points||0)+'" aria-label="Worship score for '+esc(s.name)+'"></td><td><button type="button" class="btn primary assessment-save" data-save-character="'+esc(s.apiId)+'">Save Worship</button></td></tr>'}).join(''):'<tr><td colspan="5">No students match this filter.</td></tr>';
}
async function loadCharacterAssessment(){
 const root=$('characterAssessmentRows');if(!root)return;
 root.innerHTML='<tr><td colspan="5">Loading monthly scores…</td></tr>';
 const [year,month]=assessmentMonth().split('-').map(Number);
 try{
  const results=await Promise.all(students.map(async s=>{const v=await window.QuranJourneyAuth.api('/students/'+encodeURIComponent(s.apiId)+'/character-points?year='+year+'&month='+month);return[String(s.apiId),v]}));
  characterScores=new Map(results);
  const current=year===new Date().getFullYear()&&month===new Date().getMonth()+1;
  if(current){await Promise.all(students.map(async s=>{const key=String(s.apiId),v=characterScores.get(key);if(v?.exists)return;const saved=await window.QuranJourneyAuth.api('/students/'+encodeURIComponent(s.apiId)+'/character-points',{method:'PUT',body:JSON.stringify({year,month,cleanliness_points:10,discipline_points:10,worship_points:0})});characterScores.set(key,{...saved,exists:true})}));}
  renderCharacterAssessment();
  $('characterAssessmentMessage').textContent='Scores loaded for '+assessmentMonth()+'.';
 }catch(err){root.innerHTML='<tr><td colspan="5">Could not load monthly scores: '+esc(err.message)+'</td></tr>';$('characterAssessmentMessage').textContent='Unable to load assessment scores.'}
}
async function saveCharacterAssessment(studentId,button,changedField=null){
 const row=button.closest('tr');if(!row)return;
 const key=String(studentId),prior=characterScores.get(key)||{cleanliness_points:10,discipline_points:10,worship_points:0};
 const wi=row.querySelector('[data-score="worship_points"]'),worship=Number(wi?.value);
 if(!Number.isInteger(worship)||worship<0||worship>10){wi?.focus();$('characterAssessmentMessage').textContent='Worship score must be a whole number from 0 to 10.';return}
 const values={cleanliness_points:Number(prior.cleanliness_points),discipline_points:Number(prior.discipline_points),worship_points:worship};
 if(changedField)values[changedField]=Math.max(0,Number(prior[changedField])-1);
 const [year,month]=assessmentMonth().split('-').map(Number);
 button.disabled=true;button.textContent='Saving…';row.classList.add('is-saving');
 try{
  const saved=await window.QuranJourneyAuth.api('/students/'+encodeURIComponent(studentId)+'/character-points',{method:'PUT',body:JSON.stringify({year,month,...values})});
  characterScores.set(key,{...saved,exists:true});
  $('characterAssessmentMessage').textContent='Assessment saved for '+(students.find(s=>String(s.apiId)===key)?.name||'student')+' · '+assessmentMonth()+'.';
  if(changedField)renderCharacterAssessment();else button.textContent='Saved';
 }catch(err){$('characterAssessmentMessage').textContent='Could not save scores: '+err.message;button.textContent='Retry'}
 finally{button.disabled=false;row.classList.remove('is-saving')}
}
function setupCharacterAssessment(){
 const month=$('characterAssessmentMonth');if(!month)return;
 month.value=today().slice(0,7);
 const cls=$('characterAssessmentClass');const classes=[...new Set(students.map(s=>s.className||'Unassigned class'))].sort();
 cls.innerHTML='<option value="">All Classes</option>'+classes.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('');
 month.addEventListener('change',loadCharacterAssessment);
 cls.addEventListener('change',renderCharacterAssessment);
 $('characterAssessmentSearch').addEventListener('input',renderCharacterAssessment);
 $('characterAssessmentRows').addEventListener('click',e=>{const m=e.target.closest('[data-minus]');if(m){const row=m.closest('tr');if(row)saveCharacterAssessment(row.dataset.characterStudent,m,m.dataset.minus);return}const b=e.target.closest('[data-save-character]');if(b)saveCharacterAssessment(b.dataset.saveCharacter,b)});
 loadCharacterAssessment();
}
async function loadDailyProgress(){const date=today();dailyProgressLoadedFor=date;const results=await Promise.all(students.map(async s=>{try{const rows=await window.QuranJourneyAuth.api('/students/'+encodeURIComponent(s.apiId)+'/reading');paceEntriesByStudent.set(s.id,Array.isArray(rows)?rows:[]);const todays=rows.filter(e=>String(e.date||e.entry_date||'').slice(0,10)===date);const has=(e,type)=>Boolean(type==='new'?(reportRange(e)||e.new_lesson):type==='recent'?(reportRange(e,'recent_')||e.recent_revision):(reportRange(e,'general_')||e.general_revision));return[s.id,{newLesson:todays.some(e=>has(e,'new')),recent:todays.some(e=>has(e,'recent')),general:todays.some(e=>has(e,'general'))}]}catch(_){paceEntriesByStudent.set(s.id,[]);return[s.id,null]}}));dailyProgressByStudent.clear();results.forEach(([id,status])=>dailyProgressByStudent.set(id,status));render()}function renderParentStudentOptions(){
 const select=$('parentStudentIds'),list=$('parentStudentOptions'),search=$('parentStudentSearch'),summary=$('parentStudentSelection');
 if(!select||!list)return;
 const selected=new Set(Array.from(select.selectedOptions).map(o=>o.value));
 select.innerHTML=students.map(s=>'<option value="'+esc(s.apiId)+'">'+esc(s.name)+' · '+esc(s.className||'Unassigned class')+'</option>').join('');
 Array.from(select.options).forEach(o=>{o.selected=selected.has(o.value)});
 const draw=()=>{
  const query=String(search?.value||'').trim().toLowerCase();
  const visible=students.filter(s=>(String(s.name||'')+' '+String(s.className||'')).toLowerCase().includes(query));
  list.innerHTML=visible.length?visible.map(s=>'<label class="parent-student-option"><input type="checkbox" data-student-id="'+esc(s.apiId)+'" '+(selected.has(String(s.apiId))?'checked':'')+'><span><strong>'+esc(s.name)+'</strong><small>'+esc(s.className||'Unassigned class')+'</small></span></label>').join(''):'<p class="note parent-student-empty">No matching students</p>';
  if(summary)summary.textContent=selected.size+' student'+(selected.size===1?'':'s')+' selected';
 };
 if(!list.dataset.bound){
  list.addEventListener('change',event=>{
   const input=event.target.closest('input[data-student-id]');
   if(!input)return;
   const option=Array.from(select.options).find(o=>o.value===String(input.dataset.studentId));
   if(option)option.selected=input.checked;
   renderParentStudentOptions();
  });
  search?.addEventListener('input',()=>renderParentStudentOptions());
  list.dataset.bound='1';
 }
 draw();
}
async function loadRankingPdfLibraries(){
 const load=url=>new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=url;script.async=true;script.onload=resolve;script.onerror=()=>{script.remove();reject(new Error('Could not load '+url))};document.head.appendChild(script)});
 if(!window.jspdf?.jsPDF){
  try{await load('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.2/jspdf.umd.min.js')}
  catch(_){await load('https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js')}
 }
 if(!window.jspdf?.jsPDF)throw new Error('PDF engine unavailable');
 if(!window.jspdf.jsPDF.API.autoTable){
  try{await load('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.4/jspdf.plugin.autotable.min.js')}
  catch(_){await load('https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js')}
 }
 if(!window.jspdf.jsPDF.API.autoTable)throw new Error('PDF table engine unavailable');
}
async function downloadMonthlyRanking(){
 const input=$('rankingReportMonth'),button=$('downloadMonthlyRanking');
 if(!input?.value){alert('Select a report month.');return}
 const [year,month]=input.value.split('-').map(Number);
 const monthLabel=new Date(year,month-1,1).toLocaleDateString('en-IN',{month:'long',year:'numeric'});
 const old=button?.textContent;
 if(button){button.disabled=true;button.textContent='Preparing PDF…'}
 try{
  const rows=await window.QuranJourneyAuth.api('/points/monthly-ranking?year='+year+'&month='+month);
  if(!Array.isArray(rows))throw new Error('Ranking data response is invalid.');
  await loadRankingPdfLibraries();
  const {jsPDF}=window.jspdf;
  const doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4',compress:true});
  const pageWidth=doc.internal.pageSize.getWidth();
  doc.setFont('helvetica','bold');doc.setFontSize(19);doc.setTextColor(7,91,69);
  doc.text('Monthly Ranking Report',14,17);
  doc.setFont('helvetica','normal');doc.setFontSize(10);doc.setTextColor(65,91,78);
  doc.text('Report Month: '+monthLabel+'   |   Students: '+rows.length,14,24);
  const number=v=>Number(v||0).toLocaleString('en-IN',{maximumFractionDigits:2});
  const body=rows.map(r=>[String(r.rank??''),String(r.name??''),number(r.cleanliness_points),number(r.discipline_points),number(r.attendance_points),number(r.worship_points),number(r.hifz),number(r.pareeksha),number(r.total_points)]);
  let tableStart=30;
  let headerAdded=false;
  try{
   const assetUrl=new URL('/QuranJourney-/assets/hifz%20header.png',window.location.origin).href;
   const response=await fetch(assetUrl,{cache:'no-store'});
   if(!response.ok)throw new Error('Institution header image request failed: HTTP '+response.status);
   const headerBlob=await response.blob();
   if(!headerBlob.type.startsWith('image/'))throw new Error('Institution header asset is not an image.');
   const headerData=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(headerBlob)});
   const headerImage=new Image();headerImage.src=headerData;
   await new Promise((resolve,reject)=>{headerImage.onload=resolve;headerImage.onerror=()=>reject(new Error('Institution header image could not be decoded.'))});
   if(!headerImage.naturalWidth||!headerImage.naturalHeight)throw new Error('Institution header image has invalid dimensions.');
   const maxWidth=pageWidth-28,maxHeight=32;
   const scale=Math.min(maxWidth/headerImage.naturalWidth,maxHeight/headerImage.naturalHeight);
   const headerW=headerImage.naturalWidth*scale,headerH=headerImage.naturalHeight*scale;
   doc.addImage(headerData,'PNG',(pageWidth-headerW)/2,6,headerW,headerH);
   headerAdded=true;
   doc.setFont('helvetica','bold');doc.setFontSize(16);doc.setTextColor(7,91,69);
   doc.text('Monthly Ranking Report',14,headerH+14);
   doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(65,91,78);
   doc.text('Report Month: '+monthLabel+'   |   Students: '+rows.length,14,headerH+20);
   tableStart=headerH+26;
  }catch(error){
   console.error('Institution header image failed to embed in PDF:',error);
   doc.setFont('helvetica','bold');doc.setFontSize(16);doc.setTextColor(7,91,69);
   doc.text('MANSHAU THAHFEEZUL QURAN COLLEGE',14,14);
   doc.setFontSize(15);doc.text('Monthly Ranking Report',14,22);
   doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(65,91,78);
   doc.text('Report Month: '+monthLabel+'   |   Students: '+rows.length,14,28);
   tableStart=34;
  }
  doc.autoTable({startY:tableStart,head:[['Rank','Student Name','Cleanliness','Discipline','Attendance','Worship','Hifz','Exam','Total']],body:body.length?body:[['','','','','','','','','No students found']],theme:'grid',margin:{left:10,right:10,bottom:14},styles:{font:'helvetica',fontSize:8,cellPadding:2.2,textColor:[25,59,47],lineColor:[213,228,218],lineWidth:.2,overflow:'linebreak'},headStyles:{fillColor:[229,244,235],textColor:[23,75,56],fontStyle:'bold'},columnStyles:{0:{cellWidth:13,halign:'center'},1:{cellWidth:48,halign:'left'},2:{halign:'center'},3:{halign:'center'},4:{halign:'center'},5:{halign:'center'},6:{halign:'center'},7:{halign:'center'},8:{fontStyle:'bold',halign:'center'}},didParseCell:data=>{if(data.section==='body'&&data.column.index===0){const rank=Number(data.cell.raw);if(rank===1){data.cell.styles.fillColor=[212,175,55];data.cell.styles.textColor=[255,255,255];data.cell.styles.fontStyle='bold'}else if(rank===2){data.cell.styles.fillColor=[160,170,180];data.cell.styles.textColor=[255,255,255];data.cell.styles.fontStyle='bold'}else if(rank===3){data.cell.styles.fillColor=[176,115,74];data.cell.styles.textColor=[255,255,255];data.cell.styles.fontStyle='bold'}else{data.cell.styles.fillColor=[235,241,237];data.cell.styles.textColor=[32,68,54];data.cell.styles.fontStyle='bold'}}},didDrawPage:()=>{doc.setFontSize(8);doc.setTextColor(113,134,123);doc.text('Quran Journey · '+monthLabel,pageWidth-10,doc.internal.pageSize.getHeight()-5,{align:'right'})}});
  const blob=doc.output('blob');
  if(!(blob instanceof Blob)||blob.size<500)throw new Error('Generated PDF is empty or incomplete.');
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');link.href=url;link.download='Monthly-Ranking-'+monthLabel.replace(/[^A-Za-z0-9]+/g,'-')+'.pdf';link.rel='noopener';link.style.display='none';document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),180000);
  if(button)button.textContent='PDF Ready — check Downloads';
 }catch(err){console.error('Monthly ranking PDF failed',err);alert('PDF download failed: '+(err.message||'Unknown error'))}
 finally{if(button){button.disabled=false;if(button.textContent==='Preparing PDF…')button.textContent=old||'Download Ranking PDF'}}
}
function setupParentAccounts(){const form=$('parentAccountForm');if(!form)return;form.addEventListener('submit',async e=>{e.preventDefault();const btn=$('createParentBtn'),msg=$('parentAccountMessage'),loginId=$('parentLoginId').value.trim(),password=$('parentPassword').value,student_ids=Array.from($('parentStudentIds').selectedOptions).map(o=>Number(o.value));msg.classList.remove('show');msg.textContent='';if(loginId.length<3||password.length<1||!student_ids.length){msg.textContent='Enter a Login ID, a password, and select at least one student.';msg.classList.add('show');return}btn.disabled=true;btn.textContent='Creating…';try{const result=await window.QuranJourneyAuth.api('/parents',{method:'POST',body:JSON.stringify({login_id:loginId,password,student_ids})});msg.textContent='Parent account created successfully. Login ID: '+result.login_id+' · Linked students: '+result.linked_students+'. Share the password privately.';msg.classList.add('show');form.reset()}catch(err){msg.textContent=err.message;msg.classList.add('show')}finally{btn.disabled=false;btn.textContent='Create Parent Account'}});renderParentStudentOptions();}let parentResetAccounts=[];function renderParentResetSelection(){const select=$('parentResetStudent'),info=$('parentResetLoginInfo');if(!select||!info)return;const selected=parentResetAccounts.find(a=>String(a.id)===select.value);if(!selected){info.textContent='Select a student to view the Parent Login ID.';return}info.textContent='Parent Login ID: '+selected.login_id}async function loadParentAccounts(){const select=$('parentResetStudent'),message=$('parentResetMessage');if(!select)return;select.innerHTML='<option value="">Loading students…</option>';if(message){message.classList.remove('show');message.textContent=''}try{parentResetAccounts=await window.QuranJourneyAuth.api('/parents');const options=[];parentResetAccounts.forEach(account=>{const linked=Array.isArray(account.linked_student_details)?account.linked_student_details:[];if(linked.length){linked.forEach(student=>options.push({parentId:account.id,label:student.name+' — '+account.login_id}))}else options.push({parentId:account.id,label:'No linked students — '+account.login_id})});select.innerHTML='<option value="">Choose a student</option>'+options.map(option=>'<option value="'+esc(option.parentId)+'">'+esc(option.label)+'</option>').join('');renderParentResetSelection()}catch(err){parentResetAccounts=[];select.innerHTML='<option value="">Could not load Parent accounts</option>';if(message){message.textContent='Could not load Parent accounts: '+esc(err.message);message.classList.add('show')}}}function setupParentPasswordReset(){const form=$('parentResetForm'),select=$('parentResetStudent'),input=$('parentResetPassword'),message=$('parentResetMessage');if(!form||form.dataset.bound)return;form.dataset.bound='1';select.addEventListener('change',renderParentResetSelection);form.addEventListener('submit',async event=>{event.preventDefault();const account=parentResetAccounts.find(a=>String(a.id)===select.value),password=input.value,button=$('parentResetSubmit');if(!account){message.textContent='Select a student first.';message.classList.add('show');return}if(password.length<6){message.textContent='Enter at least 6 characters.';message.classList.add('show');return}if(!confirm('Reset the password for Parent Login ID "'+account.login_id+'"? The previous password will stop working.'))return;button.disabled=true;button.textContent='Resetting…';message.classList.remove('show');message.textContent='';try{await window.QuranJourneyAuth.api('/parents/'+encodeURIComponent(account.id)+'/reset-password',{method:'POST',body:JSON.stringify({new_password:password})});form.reset();renderParentResetSelection();message.textContent='Password reset successfully for '+account.login_id+'. Share the new password privately.';message.classList.add('show')}catch(err){message.textContent=err.message||'Could not reset this password.';message.classList.add('show')}finally{button.disabled=false;button.textContent='Reset Password'}})}function save(){/* Student records are saved through the API, not localStorage. */}function readingPace(rows,holidayRows,className){const dated=(Array.isArray(rows)?rows:[]).map(e=>({date:String(e.date||e.entry_date||'').slice(0,10),pages:Math.max(0,Number(e.pages)||0)})).filter(e=>e.date&&e.pages>0).sort((a,b)=>a.date.localeCompare(b.date));if(!dated.length)return{average:0,elapsed:0};const start=dated[0].date,end=today(),classKey=String(className||'').trim().toLowerCase(),offDays=new Set((Array.isArray(holidayRows)?holidayRows:[]).filter(h=>{const hc=String(h.class_name||h.className||'').trim().toLowerCase();return !hc||hc===classKey}).map(h=>String(h.date||h.holiday_date||'').slice(0,10)).filter(Boolean));let workingDays=0;for(let day=new Date(start+'T12:00:00');day<=new Date(end+'T12:00:00');day.setDate(day.getDate()+1)){const key=day.getFullYear()+'-'+String(day.getMonth()+1).padStart(2,'0')+'-'+String(day.getDate()).padStart(2,'0');if(day.getDay()!==5&&!offDays.has(key))workingDays++}const totalPages=dated.reduce((sum,e)=>sum+e.pages,0);return{average:workingDays>0?totalPages/workingDays:0,elapsed:workingDays}}function pace(s){const paceData=readingPace(paceEntriesByStudent.get(s.id)||[],paceHolidays,s.className),average=paceData.average,left=Math.max(0,(Number(s.totalPages)||604)-Math.max(0,Number(s.completedPages)||0)),days=left===0?0:average>0?Math.ceil(left/average):null;let date='—';if(days===0)date='Completed';else if(days!==null){const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+days);date=d.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}return{elapsed:paceData.elapsed,average,days,date}}function juz(s){return Math.max(26,Math.min(30,Number(s.currentJuz)||30))}function render(){const q=$('directorySearch').value.trim().toLowerCase(),old=$('directoryClass').value,classes=[...new Set(students.map(s=>s.className||'Unassigned class'))].sort();$('directoryClass').innerHTML='<option value="">All Classes</option>'+classes.map(c=>'<option>'+esc(c)+'</option>').join('');if(classes.includes(old))$('directoryClass').value=old;const list=students.filter(s=>(!q||s.name.toLowerCase().includes(q))&&(!$('directoryClass').value||(s.className||'Unassigned class')===$('directoryClass').value));$('directoryCount').textContent=students.length+' students';$('directoryCards').innerHTML=list.map(s=>{const p=s.photoData||'',nextPages=Number(s.nextJuzPages)||0,pct=Math.min(100,Math.round((Number(s.completedPages)||0)/(Number(s.totalPages)||604)*100)),from=previousProgress.has(s.id)?previousProgress.get(s.id):0,estimate=pace(s),daily=dailyProgressByStudent.get(s.id),mark=(label,value)=>'<span class="directory-daily-item '+(daily===null||!daily?'pending':value?'done':'not-done')+'">'+label+' '+(daily===null||!daily?'·':value?'✓':'–')+'</span>';return '<article class="directory-card"><div class="directory-card-head">'+(p?'<img class="directory-photo" src="'+p+'" alt="">':'<div class="directory-photo directory-avatar">'+esc(s.name.charAt(0).toUpperCase())+'</div>')+'<div class="directory-student-title"><h3>'+esc(s.name)+'</h3><span class="class-chip">'+esc(s.className||'Unassigned class')+'</span></div><span class="directory-juz-badge">JUZ '+juz(s)+(nextPages?' + '+nextPages+'p JUZ '+Math.min(30,juz(s)+1):'')+'</span></div><div class="directory-details"><div class="directory-metric pages-metric"><span>📖 Pages completed</span><strong>'+s.completedPages+' <small>/ '+s.totalPages+'</small></strong></div><div class="directory-metric progress-metric"><span>🌿 Quran progress</span><strong class="progress-percent" data-from="'+from+'" data-to="'+pct+'">'+from+'%</strong></div></div><div class="directory-details pace-details"><div class="directory-metric"><span>📈 Average pace</span><strong>'+(estimate.elapsed>0?estimate.average.toFixed(2)+' pages/day':'—')+'</strong></div><div class="directory-metric"><span>📅 Estimated completion</span><strong>'+esc(estimate.date)+'</strong></div></div><div class="directory-progress" role="progressbar" aria-label="'+esc(s.name)+' Quran completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'"><span data-from="'+from+'" data-to="'+pct+'" style="width:'+from+'%"></span></div><div class="directory-daily-progress" aria-label="Today’s reading progress">'+mark('New',daily?.newLesson)+' '+mark('Recent',daily?.recent)+' '+mark('General',daily?.general)+'</div><div class="directory-actions"><button class="btn secondary" data-view="'+s.id+'" type="button">View Student</button><a class="btn primary" href="./challenge.html?id='+encodeURIComponent(s.id)+'">Challenge Zone</a><button class="btn secondary" data-edit="'+s.id+'">Edit</button><button class="btn danger" data-delete="'+s.id+'">Delete</button></div></article>'}).join('');$('directoryEmpty').hidden=list.length>0;const bars=[...$('directoryCards').querySelectorAll('.directory-progress span')];if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){bars.forEach(bar=>bar.style.width=bar.dataset.to+'%');$('directoryCards').querySelectorAll('.progress-percent').forEach(el=>el.textContent=el.dataset.to+'%')}else{requestAnimationFrame(()=>{bars.forEach(bar=>bar.style.width=bar.dataset.to+'%');$('directoryCards').querySelectorAll('.progress-percent').forEach(el=>{const from=Number(el.dataset.from)||0,to=Number(el.dataset.to)||0,start=performance.now(),duration=850;function tick(now){const t=Math.min(1,(now-start)/duration),ease=1-Math.pow(1-t,3);el.textContent=Math.round(from+(to-from)*ease)+'%';if(t<1)requestAnimationFrame(tick)}requestAnimationFrame(tick)})})}list.forEach(s=>previousProgress.set(s.id,Math.min(100,Math.round((Number(s.completedPages)||0)/(Number(s.totalPages)||604)*100))))}function reset(){ $('dirStudentForm').reset();$('dirStudentId').value='';$('dirCurrentJuz').value=30;$('dirNextJuzPages').value=0;$('dirTotalPages').value=604;$('dirCompletedPages').value=0;$('dirStartDate').value=today();$('dirPhoto').value='';$('dirPhotoPreview').hidden=true;photo='';$('dirStudentForm').hidden=true;$('showAddForm').hidden=false;$('dirFormTitle').textContent='Add Student';$('dirSaveBtn').textContent='Save Student'}$('showAddForm').onclick=()=>{reset();$('dirStudentForm').hidden=false;$('showAddForm').hidden=true};$('dirCancelBtn').onclick=reset;$('dirPhoto').onchange=()=>{const f=$('dirPhoto').files[0];if(!f)return;if(!f.type.startsWith('image/')||f.size>12*1024*1024){alert('Choose an image under 12 MB.');return}const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas'),k=Math.min(1,480/Math.max(im.width,im.height));c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);photo=c.toDataURL('image/jpeg',.68);$('dirPhotoPreviewImg').src=photo;$('dirPhotoPreview').hidden=false};im.src=r.result};r.readAsDataURL(f)};$('dirRemovePhoto').onclick=()=>{photo='';$('dirPhoto').value='';$('dirPhotoPreview').hidden=true};$('dirStudentForm').onsubmit=async e=>{e.preventDefault();const id=$('dirStudentId').value,name=$('dirName').value.trim(),cls=$('dirClassName').value.trim()||'',total=Number($('dirTotalPages').value),done=Number($('dirCompletedPages').value),j=Number($('dirCurrentJuz').value),nextPages=Number($('dirNextJuzPages').value)||0,start=$('dirStartDate').value;const validStart=!start||(/^\d{4}-\d{2}-\d{2}$/.test(start)&&!Number.isNaN(Date.parse(start+'T00:00:00'))&&start<=today());if(!name||!Number.isInteger(total)||total<1||total>2000||!Number.isFinite(done)||done<0||done>total||!Number.isInteger(j)||j<26||j>30||!Number.isFinite(nextPages)||nextPages<0||nextPages>20||(j===26&&nextPages!==0)||!validStart){const issues=[];if(!name)issues.push('Student Name');if(!Number.isInteger(total)||total<1||total>2000)issues.push('Total Quran Pages');if(!Number.isFinite(done)||done<0||done>total)issues.push('Pages Completed');if(!Number.isInteger(j)||j<1||j>30)issues.push('Current Juz (26–30)');if(!Number.isFinite(nextPages)||nextPages<0||nextPages>20||(j===26&&nextPages!==0))issues.push('Next Juz Pages');if(!validStart)issues.push('Journey Start Date');alert('Please correct: '+issues.join(', '));return}const old=students.find(s=>s.id===id),studentCode=old?.studentCode||('QJ-'+Date.now().toString(36).toUpperCase()+'-'+Math.random().toString(36).slice(2,6).toUpperCase()),photoData=photo||null;const payload={student_code:studentCode,name,class_name:cls||null,total_pages:total,completed_pages:done,current_juz:j,next_juz_pages:nextPages,journey_start_date:start||null,photo_data:photoData};try{if(id){await window.QuranJourneyAuth.api('/students/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify(payload)});}else{await window.QuranJourneyAuth.api('/students',{method:'POST',body:JSON.stringify(payload)});}await load();reset()}catch(err){alert('Could not save student: '+err.message)}};$('directorySearch').oninput=render;$('directoryClass').onchange=render;$('directoryCards').onclick=async e=>{const v=e.target.closest('[data-view]'),a=e.target.closest('[data-edit]'),d=e.target.closest('[data-delete]');if(v){location.href='./student.html?id='+encodeURIComponent(v.dataset.view);return}if(a){const s=students.find(x=>x.id===a.dataset.edit);if(!s)return;$('dirStudentId').value=s.id;$('dirName').value=s.name;$('dirClassName').value=s.className||'';$('dirCurrentJuz').value=juz(s);$('dirNextJuzPages').value=s.nextJuzPages||0;$('dirTotalPages').value=s.totalPages||604;$('dirCompletedPages').value=s.completedPages||0;$('dirStartDate').value=String(s.journeyStartDate||s.createdAt||'').slice(0,10);photo=s.photoData||'';if(photo){$('dirPhotoPreviewImg').src=photo;$('dirPhotoPreview').hidden=false}else $('dirPhotoPreview').hidden=true;$('dirFormTitle').textContent='Edit Student';$('dirSaveBtn').textContent='Save Changes';$('dirStudentForm').hidden=false;$('showAddForm').hidden=true;window.scrollTo({top:0,behavior:'smooth'})}else if(d){const s=students.find(x=>x.id===d.dataset.delete);if(s&&confirm('Delete '+s.name+'?')){try{await window.QuranJourneyAuth.api('/students/'+encodeURIComponent(s.id),{method:'DELETE'});await load()}catch(err){alert('Could not delete student: '+err.message)}}}};
function monthlyReportDate(v){return String(v||'').slice(0,10)}
function reportRange(e,prefix=''){const val=(snake,camel)=>e[snake]??e[camel]??null;const ss=Number(val(prefix+'start_surah',prefix+'startSurah')),sa=Number(val(prefix+'start_ayah',prefix+'startAyah')),es=Number(val(prefix+'end_surah',prefix+'endSurah')),ea=Number(val(prefix+'end_ayah',prefix+'endAyah'));if(!ss||!sa||!es||!ea)return '';const names=['Al-Fatihah','Al-Baqarah','Aal-Imran','An-Nisa','Al-Ma\'idah','Al-An\'am','Al-A\'raf','Al-Anfal','At-Tawbah','Yunus','Hud','Yusuf','Ar-Ra\'d','Ibrahim','Al-Hijr','An-Nahl','Al-Isra','Al-Kahf','Maryam','Ta-Ha','Al-Anbiya','Al-Hajj','Al-Mu\'minun','An-Nur','Al-Furqan','Ash-Shu\'ara','An-Naml','Al-Qasas','Al-Ankabut','Ar-Rum','Luqman','As-Sajdah','Al-Ahzab','Saba','Fatir','Ya-Sin','As-Saffat','Sad','Az-Zumar','Ghafir','Fussilat','Ash-Shura','Az-Zukhruf','Ad-Dukhan','Al-Jathiyah','Al-Ahqaf','Muhammad','Al-Fath','Al-Hujurat','Qaf','Adh-Dhariyat','At-Tur','An-Najm','Al-Qamar','Ar-Rahman','Al-Waqi\'ah','Al-Hadid','Al-Mujadilah','Al-Hashr','Al-Mumtahanah','As-Saff','Al-Jumu\'ah','Al-Munafiqun','At-Taghabun','At-Talaq','At-Tahrim','Al-Mulk','Al-Qalam','Al-Haqqah','Al-Ma\'arij','Nuh','Al-Jinn','Al-Muzzammil','Al-Muddaththir','Al-Qiyamah','Al-Insan','Al-Mursalat','An-Naba','An-Nazi\'at','Abasa','At-Takwir','Al-Infitar','Al-Mutaffifin','Al-Inshiqaq','Al-Buruj','At-Tariq','Al-A\'la','Al-Ghashiyah','Al-Fajr','Al-Balad','Ash-Shams','Al-Layl','Ad-Duha','Ash-Sharh','At-Tin','Al-Alaq','Al-Qadr','Al-Bayyinah','Az-Zalzalah','Al-Adiyat','Al-Qari\'ah','At-Takathur','Al-Asr','Al-Humazah','Al-Fil','Quraysh','Al-Ma\'un','Al-Kawthar','Al-Kafirun','An-Nasr','Al-Masad','Al-Ikhlas','Al-Falaq','An-Nas'];return (names[ss-1]||('Surah '+ss))+' '+sa+' – '+(names[es-1]||('Surah '+es))+' '+ea}
function reportPageLabel(value){const n=Number(value)||0;return n===0?'—':n===0.5?'½ page':n===1.5?'1½ pages':n+' '+(n===1?'page':'pages')}
async function downloadMonthlyProgress(){
 const month=$('progressReportMonth').value;
 if(!month){alert('Please select the report month.');return}
 if(!students.length){alert('No students are available.');return}
 const button=$('downloadMonthlyProgress');button.disabled=true;button.textContent='Preparing report…';
 try{
  const rollOrder=['Zamil','Baaz','Mueen','Farhan','Sabith','Zahran','Abrar','Uvais','Yaseen','Mirshad'];
  const ordered=[...students].sort((a,b)=>{
   const ai=rollOrder.findIndex(n=>n.toLowerCase()===a.name.trim().toLowerCase()),bi=rollOrder.findIndex(n=>n.toLowerCase()===b.name.trim().toLowerCase());
   return (ai<0?999:ai)-(bi<0?999:bi)||(a.name||'').localeCompare(b.name||'');
  });
  const holidays=await window.QuranJourneyAuth.api('/calendar/holidays').catch(()=>[]);
  const results=await Promise.all(ordered.map(async s=>{
   const [readingRows,attendanceRows]=await Promise.all([
    window.QuranJourneyAuth.api('/students/'+encodeURIComponent(s.apiId)+'/reading'),
    window.QuranJourneyAuth.api('/students/'+encodeURIComponent(s.apiId)+'/attendance')
   ]);
   const entries=(Array.isArray(readingRows)?readingRows:[]).filter(e=>monthlyReportDate(e.date||e.entry_date).slice(0,7)===month)
    .sort((a,b)=>monthlyReportDate(a.date||a.entry_date).localeCompare(monthlyReportDate(b.date||b.entry_date))||Number(a.id)-Number(b.id));
   return {student:s,entries,attendance:Array.isArray(attendanceRows)?attendanceRows:[]};
  }));
  const escHtml=v=>esc(v??'—');
  const pageLabel=v=>{
   const n=Math.max(0,Number(v)||0),whole=Math.floor(n),fraction=Math.round((n-whole)*4),fractionLabel=['','¼','½','¾'][fraction];
   return (whole?String(whole):'')+fractionLabel+' '+(n===1?'page':'pages');
  };
  const dateOf=v=>String(v||'').slice(0,10);
  const studentSections=results.map((result,index)=>{
   const s=result.student,entries=result.entries,attendance=result.attendance;
   const first=month+'-01',[year,monthNumber]=month.split('-').map(Number),last=new Date(year,monthNumber,0).getDate(),lastDate=month+'-'+String(last).padStart(2,'0');
   const latestRecorded=[...entries.map(e=>dateOf(e.date||e.entry_date)),...attendance.map(a=>dateOf(a.date))].filter(d=>d>=first&&d<=lastDate).sort().slice(-1)[0]||today();
   const visibleThrough=(latestRecorded>today()?latestRecorded:today())<lastDate?(latestRecorded>today()?latestRecorded:today()):lastDate;
   const journeyStart=dateOf(s.journeyStartDate||s.createdAt)||first;
   const otherStart=[...entries.map(e=>dateOf(e.date||e.entry_date)),...attendance.map(a=>dateOf(a.date))].filter(Boolean).sort()[0]||first;
   const from=(journeyStart||otherStart)>first?(journeyStart||otherStart):first;
   const dates=[];
   if(from<=visibleThrough){for(let d=new Date(from+'T12:00:00');d<=new Date(visibleThrough+'T12:00:00');d.setDate(d.getDate()+1))dates.push(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'))}
   const groups=new Map();
   for(const e of entries){const d=dateOf(e.date||e.entry_date);if(!groups.has(d))groups.set(d,[]);groups.get(d).push(e)}
   const studentHolidays=(Array.isArray(holidays)?holidays:[]).filter(h=>!h.class_name||String(h.class_name).trim().toLowerCase()===String(s.className||'').trim().toLowerCase());
   const stack=values=>values.length?values.map(v=>'<span class="daily-entry-item">'+escHtml(v)+'</span>').join(''):'—';
   const attendanceForDate=date=>{
    const rows=attendance.filter(a=>dateOf(a.date)===date).sort((a,b)=>Number(a.period||0)-Number(b.period||0));
    if(!rows.length)return '—';
    const labels={present:'Present',late:'Late',absent:'Absent',leave:'Leave'};
    return rows.map(a=>{const p=Number(a.period),prefix=Number.isFinite(p)&&p>0?'P'+p+': ':'';return prefix+(labels[String(a.status||'').toLowerCase()]||String(a.status||'Unknown'))}).map(escHtml).join(' · ');
   };
   const statusForDate=(date,hasReading)=>{
    const hs=studentHolidays.filter(h=>dateOf(h.date||h.holiday_date)===date),weekday=new Date(date+'T12:00:00').getDay();
    if(weekday===5)return {label:'Holiday',detail:hs.map(h=>h.reason||h.category).filter(Boolean).join(' | ')||'Friday'};
    if(hs.length)return {label:'No-Class Day',detail:hs.map(h=>h.reason||h.category).filter(Boolean).join(' | ')||'No-class day'};
    const rows=attendance.filter(a=>dateOf(a.date)===date);
    if(rows.length){const states=rows.map(a=>String(a.status||'').toLowerCase());if(states.some(x=>x==='present'||x==='late'))return {label:hasReading?'Recited':'Not Recited',detail:''};if(states.every(x=>x==='absent'))return {label:'Absent',detail:''};if(states.every(x=>x==='leave'))return {label:'Leave',detail:''};return {label:'No Attendance Record',detail:''}}
    return {label:hasReading?'Recited':'No Attendance Record',detail:''};
   };
   const tableRows=dates.map(date=>{
    const items=groups.get(date)||[];
    const newLessons=items.map(e=>reportRange(e)||e.new_lesson||'').filter(Boolean);
    const newPages=items.filter(e=>Number(e.pages)>0).map(e=>pageLabel(e.pages));
    const recent=items.map(e=>{const range=reportRange(e,'recent_')||e.recent_revision||'';return range+(Number(e.recent_pages)>0?' · '+pageLabel(e.recent_pages):'')}).filter(v=>v&&v!=='—');
    const general=items.map(e=>{const range=reportRange(e,'general_')||e.general_revision||'';return range+(Number(e.general_pages)>0?' · '+pageLabel(e.general_pages):'')}).filter(v=>v&&v!=='—');
    const remarks=items.map(e=>e.remarks||'').filter(Boolean);
    const status=statusForDate(date,items.length>0);
    const points=items.reduce((sum,e)=>sum+Math.round((Number(e.pages)||0)*10)+(Number(e.recent_pages)||0)+(Number(e.general_pages)||0),0);
    const statusHtml='<strong class="daily-status">'+escHtml(status.label)+'</strong>'+(status.detail?'<small class="daily-status-reason">'+escHtml(status.detail)+'</small>':'');
    return '<tr><td>'+escHtml(date)+'</td><td>'+stack(newLessons)+'</td><td>'+stack(newPages)+'</td><td>'+stack(recent)+'</td><td>'+stack(general)+'</td><td>'+attendanceForDate(date)+'</td><td>'+statusHtml+'</td><td>'+stack(remarks)+'</td><td><strong>'+points+'</strong></td></tr>';
   }).join('');
   const pct=Math.min(100,Math.round((Number(s.completedPages)||0)/(Number(s.totalPages)||604)*100));
   const roll=rollOrder.findIndex(n=>n.toLowerCase()===s.name.trim().toLowerCase())+1;
   const rollLabel=roll>0?String(roll).padStart(2,'0'):'—';
   const noRows='<tr><td colspan="9">No dates available for this student in the selected month.</td></tr>';
   return '<section class="student-report'+(index?' next-student':'')+'"><img class="college-header" src="https://safumk99-byte.github.io/QuranJourney-/assets/hifz%20header.png" alt="Manshau Thahfeezul Quran College"><header><h1>Monthly Quran Progress Report</h1><p>'+escHtml(month)+' · Roll-number order · All students</p></header><div class="student-meta"><strong>Roll No. '+rollLabel+'</strong><strong>'+escHtml(s.name)+'</strong><span>'+escHtml(s.className||'Unassigned class')+'</span><span>Overall Quran Progress: '+(Number(s.completedPages)||0)+' / '+(Number(s.totalPages)||604)+' pages ('+pct+'%)</span></div><table class="daily-history"><caption>Daily Reading Table · '+escHtml(s.name)+'</caption><thead><tr><th>Date</th><th>New Lesson</th><th>New Lesson Pages</th><th>Recent Revision</th><th>General Revision</th><th>Attendance</th><th>Daily Status / No-Class Reason</th><th>Remarks</th><th>Points</th></tr></thead><tbody>'+(tableRows||noRows)+'</tbody></table><footer>Quran Journey · Monthly progress · '+escHtml(s.name)+'</footer></section>';
  }).join('');
  const w=window.open('','_blank');
  if(!w){alert('Please allow pop-ups to prepare the PDF.');return}
  w.document.open();
  w.document.write('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Monthly Quran Progress Report</title><style>*{box-sizing:border-box}body{margin:0;background:#fff;font:12px/1.3 Arial,sans-serif;color:#193b2f}.student-report{width:100%;background:#fff}.student-report.next-student{break-before:page;page-break-before:always}.college-header{display:block;width:100%;height:auto;max-height:68px;object-fit:contain;object-position:center;margin:0 0 6px}header{border-bottom:2px solid #08745b;padding-bottom:7px;margin-bottom:8px}h1{font-size:20px;color:#075b45;margin:0 0 4px}header p{color:#62786d;margin:2px 0;font-size:10px}.student-meta{display:flex;flex-wrap:wrap;gap:6px 16px;align-items:center;padding:5px 0 7px;color:#254b3d}.student-meta strong{font-size:11px}.student-meta span{font-size:10px;color:#526b5e}.daily-history{width:100%;border-collapse:collapse;table-layout:fixed;font-size:8px}.daily-history caption{caption-side:top;text-align:left;color:#62786d;font-size:10px;padding:0 0 7px}.daily-history th,.daily-history td{border:1px solid #d5e4da;padding:3px 3px;text-align:left;vertical-align:top;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.35}.daily-history th{background:#edf4f0;color:#254b3d;white-space:normal;font-size:7.5px}.daily-history tbody tr:nth-child(even){background:#fbfefc}.daily-entry-item{display:block;padding:3px 2px;border-bottom:1px solid #e8eee9;line-height:1.4;min-width:0}.daily-entry-item:last-child{border-bottom:0}.daily-status{display:block}.daily-status-reason{display:block;color:#65766f;font-size:8px;margin-top:3px}.daily-history tr{break-inside:avoid;page-break-inside:avoid}footer{margin-top:10px;padding-top:6px;border-top:1px solid #e2ebe5;color:#7b8d83;font-size:8px}@page{size:A4 landscape;margin:6mm}@media print{body{margin:0}.student-report.next-student{break-before:page;page-break-before:always}.daily-history thead{display:table-header-group}.daily-history tfoot{display:table-footer-group}.daily-history tr{break-inside:avoid;page-break-inside:avoid}.college-header, .daily-history th{-webkit-print-color-adjust:exact;print-color-adjust:exact}.student-report{break-inside:auto;page-break-inside:auto}}@media screen and (max-width:700px){body{margin:8px}.student-report{margin-bottom:30px}.daily-history{min-width:1000px}.student-report{overflow-x:auto}}.toolbar{position:sticky;top:0;z-index:5;background:#edf6f0;padding:10px;text-align:center;margin:-18px -18px 18px}.toolbar button{border:0;border-radius:8px;padding:12px 22px;background:#087e68;color:#fff;font-size:15px;font-weight:700}.toolbar button:disabled{opacity:.6}</style></head><body data-pdf-orientation="landscape"><div class="toolbar"><button id="downloadMonthlyReportPdf" type="button">Download PDF</button><span> · '+results.length+' students</span></div><main id="pdfContent">'+studentSections+'</main><script src="https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.2/html2pdf.bundle.min.js"></script><script src="./monthly-report-pdf.js?v=ios-pdf-blob-20261206"></script></body></html>');
  w.document.close();
 }catch(e){alert('Could not create monthly progress PDF: '+e.message)}
 finally{button.disabled=false;button.textContent='Download Monthly PDF'}
}
$('progressReportMonth').value=today().slice(0,7);$('rankingReportMonth').value=today().slice(0,7);const reportParams=new URLSearchParams(location.search),requestedMonth=reportParams.get('month');if(requestedMonth&&/^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth)){if(reportParams.get('report')==='monthly-progress')$('progressReportMonth').value=requestedMonth;if(reportParams.get('report')==='monthly-ranking')$('rankingReportMonth').value=requestedMonth}if(location.hash)setTimeout(()=>document.querySelector(location.hash)?.scrollIntoView({behavior:'smooth',block:'center'}),120);$('downloadMonthlyProgress').addEventListener('click',downloadMonthlyProgress);
;setupParentAccounts();setupParentPasswordReset();$('refreshParentAccounts')?.addEventListener('click',loadParentAccounts);$('downloadMonthlyRanking')?.addEventListener('click',downloadMonthlyRanking);window.addEventListener('focus',()=>{if(today()!==dailyProgressLoadedFor)loadDailyProgress()});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&today()!==dailyProgressLoadedFor)loadDailyProgress()});loadParentAccounts();load();reset()})();