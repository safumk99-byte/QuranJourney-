(()=>{'use strict';
function bind(){
 const button=document.getElementById('downloadMonthlyReportPdf');
 if(!button||button.dataset.pdfBound==='1')return;
 button.dataset.pdfBound='1';
 button.addEventListener('click',async()=>{
  const old=button.textContent;
  const target=document.getElementById('pdfContent');
  if(!target){alert('Report content is missing. Please regenerate the report.');return}
  button.disabled=true;
  try{
   button.textContent='Loading PDF generator…';
   if(typeof window.html2pdf!=='function'){
    await new Promise((resolve,reject)=>{
     const script=document.createElement('script');
     script.src='https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.2/dist/html2pdf.bundle.min.js';
     script.onload=resolve;
     script.onerror=()=>reject(new Error('PDF library could not load. Check your internet connection and retry.'));
     document.head.appendChild(script);
    });
   }
   if(typeof window.html2pdf!=='function')throw new Error('PDF generator is unavailable.');
   button.textContent='Preparing A4 PDF…';
   const images=Array.from(target.querySelectorAll('img'));
   await Promise.all(images.map(img=>{
    if(img.complete&&img.naturalWidth>0)return Promise.resolve();
    return new Promise(resolve=>{
     img.addEventListener('load',resolve,{once:true});
     img.addEventListener('error',resolve,{once:true});
     setTimeout(resolve,8000);
    });
   }));
   const body=document.body;
   const month=body.dataset.reportMonth||'monthly';
   const monthDate=/^\\d{4}-\\d{2}$/.test(month)?new Date(Number(month.slice(0,4)),Number(month.slice(5,7))-1,1):null;
   const monthLabel=monthDate?monthDate.toLocaleDateString('en-IN',{month:'long',year:'numeric'}):'Monthly';
   const monthSlug=monthLabel.replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'');
   const isRanking=body.dataset.reportType==='ranking';
   const orientation=body.dataset.pdfOrientation==='landscape'?'landscape':'portrait';
   const options={
    margin:6,
    filename:(isRanking?'Monthly-Ranking-':'Monthly-Quran-Progress-')+monthSlug+'.pdf',
    image:{type:'jpeg',quality:0.96},
    html2canvas:{scale:2,useCORS:true,allowTaint:false,backgroundColor:'#ffffff',scrollX:0,scrollY:0,windowWidth:1123,width:1055,onclone:clonedDoc=>{
     const clonedTarget=clonedDoc.getElementById('pdfContent');
     if(clonedTarget){clonedTarget.style.width='1055px';clonedTarget.style.maxWidth='1055px';clonedTarget.style.minWidth='0';clonedTarget.style.boxSizing='border-box';clonedTarget.style.overflow='visible';const monthHeading=clonedDoc.createElement('div');monthHeading.textContent='Report Month: '+monthLabel;monthHeading.style.cssText='font:700 15px Arial,sans-serif;color:#174b38;padding:0 0 8px;margin:0 0 10px;border-bottom:1px solid #d5e4da';clonedTarget.insertBefore(monthHeading,clonedTarget.firstChild)}
     clonedDoc.body.style.width='1055px';clonedDoc.body.style.minWidth='0';clonedDoc.body.style.margin='0';clonedDoc.body.style.overflow='visible';
    }},
    jsPDF:{unit:'mm',format:'a4',orientation,compress:true},
    pagebreak:{mode:['css','legacy'],before:['.student-report.next-student'],avoid:['tr','.student-meta']}
   };
   button.textContent='Generating PDF…';
   const pdfBlob=await window.html2pdf().set(options).from(target).outputPdf('blob');
   if(!(pdfBlob instanceof Blob)||pdfBlob.size===0)throw new Error('The PDF generator returned an empty file.');
   const pdfUrl=URL.createObjectURL(pdfBlob);
   window.location.href=pdfUrl;
   button.textContent='Opening PDF…';
  }catch(e){
   console.error('Monthly report PDF generation failed',e);
   alert('PDF could not be generated: '+(e&&e.message?e.message:'Unknown error')+'. Please tap Download PDF again.');
   button.disabled=false;
   button.textContent=old||'Download PDF';
  }
 });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})();