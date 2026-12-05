(()=>{'use strict';
const button=document.getElementById('downloadMonthlyReportPdf');
if(!button)return;
button.addEventListener('click',async()=>{
 const old=button.textContent;
 if(!window.html2canvas||!window.jspdf||!window.jspdf.jsPDF){alert('PDF components could not load. Check your internet connection and try again.');return}
 button.disabled=true;
 try{
  const pages=Array.from(document.querySelectorAll('.pdf-page'));
  const pdf=new window.jspdf.jsPDF({orientation:'landscape',unit:'mm',format:'a4',compress:true});
  for(let i=0;i<pages.length;i++){
   button.textContent='Generating page '+(i+1)+' of '+pages.length+'…';
   const page=pages[i],oldTransform=page.style.transform,oldMargin=page.style.margin;
   page.style.transform='none';page.style.margin='0';
   try{
    const canvas=await window.html2canvas(page,{scale:1.25,useCORS:true,backgroundColor:'#ffffff',width:1122,height:794,windowWidth:1122,windowHeight:794,scrollX:0,scrollY:0});
    const image=canvas.toDataURL('image/jpeg',0.88);
    if(i>0)pdf.addPage('a4','landscape');
    pdf.addImage(image,'JPEG',0,0,297,210,undefined,'FAST');
    canvas.width=1;canvas.height=1;
   }finally{page.style.transform=oldTransform;page.style.margin=oldMargin}
  }
  const month=document.body.dataset.reportMonth||'report';
  pdf.save('Monthly-Quran-Progress-'+month+'.pdf');
 }catch(e){alert('Could not generate PDF: '+e.message)}
 finally{button.disabled=false;button.textContent='Download PDF'}
});
})();