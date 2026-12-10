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
   margin:9,
   filename:(isRanking?'Monthly-Ranking-':'Monthly-Quran-Progress-')+month+'.pdf',
   image:{type:'jpeg',quality:0.96},
   html2canvas:{scale:1,useCORS:true,allowTaint:false,backgroundColor:'#ffffff',scrollX:0,scrollY:0,windowWidth:726,width:726,onclone:(clonedDoc)=>{const clonedTarget=clonedDoc.getElementById('pdfContent');if(clonedTarget){clonedTarget.style.width='726px';clonedTarget.style.maxWidth='726px';clonedTarget.style.minWidth='0';clonedTarget.style.overflow='visible';}clonedDoc.body.style.width='726px';clonedDoc.body.style.minWidth='0';clonedDoc.body.style.margin='0';if(isRanking){const style=clonedDoc.createElement('style');style.textContent='#pdfContent .ranking-table{width:100%!important;max-width:100%!important;table-layout:fixed!important;font-size:8px!important}#pdfContent .ranking-table th,#pdfContent .ranking-table td{padding:5px 2px!important;font-size:8px!important;line-height:1.3!important;white-space:normal!important;overflow-wrap:anywhere!important}#pdfContent .ranking-table th{font-size:7.5px!important}#pdfContent .ranking-table .rank{font-size:9px!important}#pdfContent .ranking-table td:nth-child(2){text-align:left!important;word-break:break-word!important}';clonedDoc.head.appendChild(style);}}},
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