(()=>{'use strict';
const button=document.getElementById('downloadMonthlyReportPdf');
if(!button)return;
button.addEventListener('click',async()=>{
 const old=button.textContent;
 const target=document.getElementById('pdfContent');
 if(!target){alert('Report content is missing. Please regenerate the report.');return}
 if(typeof window.html2pdf!=='function'){alert('PDF download library could not load. Check your internet connection and reopen the report.');return}
 button.disabled=true;
 try{
  button.textContent='Preparing A4 PDF…';
  const images=Array.from(target.querySelectorAll('img'));
  await Promise.all(images.map(img=>{
   if(img.complete&&img.naturalWidth>0)return Promise.resolve();
   return new Promise(resolve=>{
    img.addEventListener('load',resolve,{once:true});
    img.addEventListener('error',resolve,{once:true});
   });
  }));
  const body=document.body;
  const month=body.dataset.reportMonth||'monthly';
  const isRanking=body.dataset.reportType==='ranking';
  const orientation=body.dataset.pdfOrientation==='landscape'?'landscape':'portrait';
  const options={
   margin:isRanking?7:9,
   filename:(isRanking?'Monthly-Ranking-':'Monthly-Quran-Progress-')+month+'.pdf',
   image:{type:'jpeg',quality:0.96},
   html2canvas:{scale:isRanking?1.25:1.35,useCORS:true,allowTaint:false,backgroundColor:'#ffffff',scrollY:0,windowWidth:isRanking?1123:794},
   jsPDF:{unit:'mm',format:'a4',orientation,compress:true},
   pagebreak:{mode:['css','legacy'],before:['.student-report.next-student'],avoid:['tr','.student-meta']}
  };
  button.textContent='Generating PDF…';
  const pdfBlob=await window.html2pdf().set(options).from(target).outputPdf('blob');
  if(!(pdfBlob instanceof Blob))throw new Error('The PDF generator did not return a valid PDF file');
  const pdfUrl=URL.createObjectURL(pdfBlob);
  // Navigate the report tab to the PDF itself; iOS Safari can then use its native PDF viewer and Share > Save to Files.
  window.location.assign(pdfUrl);
  button.textContent='Opening PDF…';
 }catch(e){
  console.error('Monthly report PDF generation failed',e);
  alert('PDF could not be downloaded: '+(e&&e.message?e.message:'Unknown error')+'. Please try again.');
 }finally{
  button.disabled=false;
  if(button.textContent!=='PDF generated')button.textContent=old||'Download PDF';
 }
});
})();