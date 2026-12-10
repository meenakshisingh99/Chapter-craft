(() => {
"use strict";
const $ = id => document.getElementById(id);
const transcript = $("transcript"), message = $("message"), results = $("results"), chapterList = $("chapterList");
let chapters = [], estimated = false, activeInput = "paste";

$("year").textContent = new Date().getFullYear();
transcript.addEventListener("input", () => $("charCount").textContent = `${transcript.value.length.toLocaleString()} characters`);

function showMessage(text, type="") { message.textContent=text; message.className=`message ${type}`; }
function parseTime(value) {
  const s=value.trim().replace(",", ".");
  if (!/^(?:\d{1,2}:)?\d{1,2}:\d{2}(?:\.\d+)?$/.test(s)) return null;
  const parts=s.split(":").map(Number);
  if(parts.some(n=>!Number.isFinite(n))) return null;
  let seconds=parts.length===3 ? parts[0]*3600+parts[1]*60+parts[2] : parts[0]*60+parts[1];
  return Number.isFinite(seconds) ? seconds : null;
}
function formatTime(sec) {
  sec=Math.max(0,Math.floor(sec));
  const h=Math.floor(sec/3600), m=Math.floor((sec%3600)/60), s=sec%60;
  return h>0 ? `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}` : `${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
}
function cleanText(t){return t.replace(/<[^>]*>/g," ").replace(/\[[^\]]*\]/g," ").replace(/\s+/g," ").trim();}
function titleFromText(text, mode) {
  let t=cleanText(text).replace(/^(?:[-–—:;,.]\s*)+/,"");
  t=t.replace(/^(uh|um|so|okay|ok|well|and|but|now|today)\b[\s,.:;-]*/i,"");
  const sentences=t.split(/(?<=[.!?])\s+/).filter(Boolean);
  t=sentences[0] || t;
  t=t.replace(/[.!?]+$/,"").trim();
  if(!t) return "New chapter";
  const max=mode==="short"?4:mode==="detailed"?12:8;
  const words=t.split(/\s+/).slice(0,max);
  let title=words.join(" ");
  title=title.charAt(0).toUpperCase()+title.slice(1);
  if(title.length>1 && /^[a-z]/.test(title)) title=title.charAt(0).toUpperCase()+title.slice(1);
  return title;
}
function parseTimedText(text) {
  const lines=text.replace(/\r/g,"").split("\n");
  const found=[];
  // SRT/VTT cue blocks: collect cue text after timing line.
  for(let i=0;i<lines.length;i++){
    const line=lines[i].trim();
    const match=line.match(/(?:^|\s)(\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?\s*-->\s*(?:\d{1,2}:)?\d{1,2}:\d{2}/);
    if(match){
      const start=line.split("-->")[0].trim().replace(",",".");
      const sec=parseTime(start);
      let body=[];
      for(let j=i+1;j<lines.length && lines[j].trim();j++) body.push(lines[j].trim());
      if(sec!==null) found.push({time:sec,text:body.join(" ")});
    }
  }
  if(found.length) return found;
  // Timestamped transcript: timestamp at beginning of each line.
  for(const line of lines){
    const m=line.trim().match(/^((?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?)\s*(?:[-–—|:]\s*)?(.*)$/);
    if(m){const sec=parseTime(m[1]); if(sec!==null) found.push({time:sec,text:m[2]||""});}
  }
  return found;
}
function parseDuration(){const v=$("duration").value.trim();return v?parseTime(v):null;}
function buildEstimated(text,duration) {
  const sentences=cleanText(text).split(/(?<=[.!?])\s+/).filter(s=>s.length>18);
  if(sentences.length<3) return [];
  const count=Math.min(8,Math.max(3,Math.min(sentences.length,Math.ceil(duration/150))));
  const groups=Array.from({length:count},()=>[]);
  sentences.forEach((s,i)=>groups[Math.min(count-1,Math.floor(i*count/sentences.length))].push(s));
  return groups.map((g,i)=>({time:Math.floor((duration/count)*i),text:g.join(" ")}));
}
function renderChapters(){
  chapterList.innerHTML="";
  chapters.forEach((c,i)=>{
    const row=document.createElement("div"); row.className="chapter-row";
    const time=document.createElement("input"); time.className="time-input"; time.setAttribute("aria-label",`Chapter ${i+1} timestamp`); time.value=c.timeText || formatTime(c.time); time.addEventListener("input",()=>{c.timeText=time.value;});
    const title=document.createElement("input"); title.setAttribute("aria-label",`Chapter ${i+1} title`); title.value=c.title; title.maxLength=100; title.addEventListener("input",()=>c.title=title.value);
    const remove=document.createElement("button"); remove.className="remove-btn"; remove.type="button"; remove.textContent="×"; remove.title="Remove chapter"; remove.setAttribute("aria-label",`Remove chapter ${i+1}`); remove.addEventListener("click",()=>{chapters.splice(i,1);renderChapters();validate();});
    row.append(time,title,remove); chapterList.append(row);
  });
}
function validate(){
  const warnings=[], parsed=chapters.map(c=>parseTime(c.timeText||formatTime(c.time)));
  if(chapters.length<3) warnings.push("Add at least 3 chapters.");
  if(parsed.length && parsed[0]!==0) warnings.push("The first chapter must start at 00:00.");
  if(parsed.some(x=>x===null)) warnings.push("One or more timestamps have an invalid format.");
  if(parsed.every(x=>x!==null)){
    for(let i=1;i<parsed.length;i++){
      if(parsed[i]<=parsed[i-1]) warnings.push("Timestamps must be in ascending order with no duplicates.");
      else if(parsed[i]-parsed[i-1]<10) warnings.push(`Chapter ${i} is less than 10 seconds long.`);
    }
    const duration=parseDuration();
    if(duration!==null && parsed.some(x=>x>duration)) warnings.push("A chapter timestamp is beyond the video duration.");
  }
  const box=$("validationBox"); box.className=`validation ${warnings.length?"warn":"good"}`;
  if(warnings.length){box.innerHTML="<strong>Review these items:</strong><ul>"+warnings.map(w=>`<li>${escapeHtml(w)}</li>`).join("")+"</ul>";}
  else box.textContent="✓ Your chapter list passes the basic YouTube manual chapter checks.";
  return warnings;
}
function escapeHtml(s){return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function generate(){
  showMessage("");
  const raw=activeInput==="upload"?transcript.value:transcript.value;
  if(!raw.trim()){showMessage("Please paste a transcript or upload an SRT/VTT file first.","error");return;}
  let parsed=parseTimedText(raw);
  estimated=false;
  if(!parsed.length){
    const duration=parseDuration();
    if(!duration || duration<30){showMessage("No timestamps were found. For plain text, enter a video duration of at least 00:30 so estimated timings can be created.","error");return;}
    parsed=buildEstimated(raw,duration); estimated=true;
    if(!parsed.length){showMessage("Please provide more transcript text (at least three meaningful sentences) or use timestamped text.","error");return;}
  }
  parsed=parsed.sort((a,b)=>a.time-b.time);
  // Combine repeated timestamps.
  const combined=[];
  parsed.forEach(item=>{if(combined.length && combined[combined.length-1].time===item.time) combined[combined.length-1].text+=" "+item.text; else combined.push({...item});});
  const mode=$("chapterMode").value;
  chapters=combined.map(item=>({time:item.time,timeText:formatTime(item.time),title:titleFromText(item.text,mode)}));
  results.classList.remove("hidden");
  $("estimateBadge").classList.toggle("hidden",!estimated);
  $("resultSummary").textContent=`${chapters.length} chapters found. Edit titles and timestamps before copying.`;
  renderChapters(); validate();
  results.scrollIntoView({behavior:"smooth",block:"start"});
  showMessage("Chapters generated. Please review them against your video.","success");
}
$("generateBtn").addEventListener("click",generate);
$("sampleBtn").addEventListener("click",()=>{
  $("pastePanel").classList.remove("hidden");$("uploadPanel").classList.add("hidden");
  document.querySelectorAll(".tab").forEach(t=>{const on=t.dataset.tab==="paste";t.classList.toggle("active",on);t.setAttribute("aria-selected",String(on));});
  activeInput="paste";
  transcript.value="00:00 Welcome to this complete beginner tutorial. Today we are going to learn how to organize your YouTube videos with chapters.\n01:15 First, open your video description and understand where chapters appear.\n02:40 Next, prepare your timestamps and write a clear title for every section.\n04:25 Now let's walk through a practical example and see how the format works.\n06:10 Finally, check your chapters and publish your updated description.";
  $("duration").value="08:00"; $("charCount").textContent=`${transcript.value.length} characters`; showMessage("Sample transcript loaded.","success");
});
document.querySelectorAll(".tab").forEach(tab=>tab.addEventListener("click",()=>{
  activeInput=tab.dataset.tab;
  document.querySelectorAll(".tab").forEach(t=>{const on=t===tab;t.classList.toggle("active",on);t.setAttribute("aria-selected",String(on));});
  $("pastePanel").classList.toggle("hidden",activeInput!=="paste");$("uploadPanel").classList.toggle("hidden",activeInput!=="upload");
}));
$("fileInput").addEventListener("change",async e=>{
  const file=e.target.files[0]; if(!file)return;
  if(file.size>5*1024*1024){showMessage("Please choose a file smaller than 5 MB.","error");e.target.value="";return;}
  try{transcript.value=await file.text();$("fileName").textContent=`Selected: ${file.name}`;$("charCount").textContent=`${transcript.value.length} characters`;showMessage("File loaded locally. Press Generate chapters.","success");}
  catch(err){showMessage("Could not read this file. Please try another SRT or VTT file.","error");}
});
$("resetBtn").addEventListener("click",()=>{
  transcript.value="";$("duration").value="";$("fileInput").value="";$("fileName").textContent="No file selected";$("charCount").textContent="0 characters";chapters=[];results.classList.add("hidden");showMessage("Everything has been reset.","success");
});
$("addChapterBtn").addEventListener("click",()=>{chapters.push({time:0,timeText:"00:00",title:"New chapter"});renderChapters();validate();});
$("copyBtn").addEventListener("click",async()=>{
  const lines=collectOutput(); if(!lines){showMessage("Fix invalid timestamps before copying.","error");return;}
  try{await navigator.clipboard.writeText(lines);showMessage("Chapters copied. Paste them into your YouTube description.","success");}
  catch(e){showMessage("Clipboard access was blocked by your browser. Select and copy the chapter text manually by using Download .txt.","error");}
});
$("downloadBtn").addEventListener("click",()=>{
  const lines=collectOutput();if(!lines){showMessage("Fix invalid timestamps before downloading.","error");return;}
  const blob=new Blob([lines+"\n"],{type:"text/plain;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="chaptercraft-youtube-chapters.txt";document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);showMessage("Your TXT file has been prepared.","success");
});
function collectOutput(){
  const times=chapters.map(c=>parseTime(c.timeText||formatTime(c.time)));
  if(times.some(t=>t===null))return null;
  return chapters.map((c,i)=>`${formatTime(times[i])} ${c.title.trim()||"Chapter "+(i+1)}`).join("\n");
}
})();
