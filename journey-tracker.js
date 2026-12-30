(()=>{'use strict';
const ROUTE=[30,29,28,27,26,...Array.from({length:25},(_,i)=>i+1)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function render(root,students,mode){
 if(!root)return;
 const rows=Array.isArray(students)?students:[];
 if(!rows.length){root.innerHTML='<p class="note">No student journeys available.</p>';return}
 root.innerHTML=rows.map(s=>{
  const juz=Number(s.current_juz)||30,idx=ROUTE.indexOf(juz),capacity=Math.max(0,Number(s.current_juz_capacity)||20),pages=Math.max(0,Number(s.next_juz_pages)||0),pct=Math.max(0,Math.min(100,capacity?pages/capacity*100:0)),done=Math.max(0,Number(s.actual_completed_pages??s.completed_pages)||0),photo=s.photo_data?'<img src="'+esc(s.photo_data)+'" alt="'+esc(s.name)+'" loading="lazy">':'<span>'+esc((s.name||'?').trim().charAt(0).toUpperCase())+'</span>';
  const stations=ROUTE.map((n,i)=>{const state=idx<0?'upcoming':i<idx?'completed':i===idx?'current':'upcoming';return '<div class="qj-route-stop '+state+'" data-juz="'+n+'">'+(state==='current'?'<span class="qj-stop-photo">'+photo+'</span>':'<span class="qj-stop-dot">'+(state==='completed'?'✓':n)+'</span>')+'<small>Juz '+n+'</small></div>'}).join('');
  const currentLabel=idx>=0?'Juz '+juz+(pct>0?' · '+pct.toFixed(0)+'%':''):'Progress unavailable';
  return '<article class="qj-journey-card"><div class="qj-journey-person"><div class="qj-journey-photo">'+photo+'</div><div class="qj-journey-identity"><strong>'+esc(s.name)+'</strong><small>'+esc(s.class_name||'')+'</small></div><div class="qj-journey-current"><b>'+currentLabel+'</b><small>'+done.toLocaleString('en-IN')+' / '+Math.max(1,Number(s.total_pages)||604).toLocaleString('en-IN')+' pages</small></div></div><div class="qj-route-scroll" aria-label="Quran Juz route"><div class="qj-route-line"></div><div class="qj-route-stops">'+stations+'</div></div><div class="qj-journey-foot"><span>Current station: <b>'+ (idx>=0?'Juz '+juz:'Not available')+'</b></span><span>Next station: <b>'+(idx>=0&&idx<ROUTE.length-1?'Juz '+ROUTE[idx+1]:'—')+'</b></span></div><div class="qj-journey-progress"><span style="width:'+pct.toFixed(1)+'%"></span></div><small class="qj-journey-note">Juz 30 → 29 → 28 → 27 → 26 → 1 → 2 → … → 25</small></article>';
 }).join('');
}
window.QuranJourneyTracker={render};
})();