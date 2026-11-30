const $=id=>document.getElementById(id);
const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;if(cls)n.className=cls;return n};
const lang=()=>$('locale').value;
const state={doc:null,version:0,config:{},records:[],n:1,prompt:'',pending:false,checking:false};
const labels={matched:'Fee answer matched',incorrect:'Needs clarification',unclear:'Unclear answer',skipped:'Skipped · follow up',manual:'Self-review only'};
const preset={
'en-IN':{summary:'Give me an overview of the key terms.',late:'What is the late penalty?',scenario:'What if I miss 3 payments?'},
'te-IN':{summary:'పత్రం సారాంశం చెప్పండి.',late:'ఆలస్య రుసుము ఎంత?',scenario:'మూడు వాయిదాలు చెల్లించకపోతే ఏమవుతుంది?'},
'hi-IN':{summary:'दस्तावेज़ का सारांश बताइए।',late:'लेट जुर्माना कितना है?',scenario:'तीन किस्तें छूटने पर क्या होगा?'}};
async function request(path, options={}){
 const r=await fetch(path,{...options,signal:AbortSignal.timeout(path==='/api/upload'?70000:55000)});
 if(!r.ok){let j={};try{j=await r.json()}catch{}throw Error(j.error||'Request failed. Please try again.')}
 return r;
}
async function get(path){return (await request(path)).json()}
async function post(path,obj){return (await request(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(obj)})).json()}
function status(id,s=''){$(id).textContent=s}
const tabs=['ask','check','report'];
function openTab(t,focus=false){
 stopVoice();
 for(const name of tabs){let active=name===t;$('tab-'+name).setAttribute('aria-selected',String(active));$('tab-'+name).tabIndex=active?0:-1;$('view-'+name).hidden=!active;}
 if(focus)$('tab-'+t).focus();
}
for(const t of tabs){
 $('tab-'+t).onclick=()=>openTab(t);
 $('tab-'+t).onkeydown=e=>{if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;e.preventDefault();
 const i=tabs.indexOf(t), j=e.key==='Home'?0:e.key==='End'?2:(i+(e.key==='ArrowRight'?1:2))%3;openTab(tabs[j],true)};
}
function citation(c,expanded=false){
 const details=el('details',null,'source');details.open=expanded;
 details.append(el('summary',c.label+' · page '+c.page+(c.ocr?' · OCR (verify)':'')),el('blockquote',c.text));
 return details;
}
function chatIntro(){
 const box=el('div',null,'empty');
 box.append(el('strong',state.doc?'What would you like to understand?':'Start with a document'),el('p',state.doc?.demo?'Ask about the loan’s late fee, or try the teach-back to see what happens after a misunderstanding.':state.doc?'Ask a question, or select a key passage and compare it with your own explanation.':'Upload your own file or try the fictional loan sample. Use Wispr Flow to dictate into the text field, then review your words before sending.'));
 $('chatlog').replaceChildren(box);
}
function buttons(){
 const enabled=!!state.doc, active=!!state.prompt;
 for(const id of ['send','micQuestion','question'])$(id).disabled=!enabled||state.pending;
 $('startCheck').disabled=!enabled||state.checking;
 $('locale').disabled=state.checking;
 for(const id of ['grade','micAnswer','answer','skip'])$(id).disabled=!enabled||state.checking;
 $('checkform').hidden=!active;$('skip').hidden=!active;
 $('download').disabled=!enabled;
 $('chips').hidden=!enabled;
 for(const b of $('chips').children){b.hidden=!state.doc?.demo&&b.dataset.kind!=='summary';b.disabled=state.pending}
}
function setDocument(doc){
 state.version++;stopVoice();state.doc=doc;state.pending=false;state.records=[];state.checking=false;
 state.n=1;state.prompt='';
 $('question').value='';$('answer').value='';$('checkform').hidden=true;$('promptbox').hidden=true;$('feedback').replaceChildren();
 $('docbox').hidden=!doc;$('stateBadge').textContent=doc?(doc.demo?'FICTIONAL SAMPLE':'DOCUMENT LOADED'):'NO DOCUMENT';
 $('passagePicker').hidden=!doc||doc.demo;$('passage').replaceChildren();
 if(doc){
  $('doctag').textContent=doc.demo?'FICTIONAL SAMPLE':'SOURCE LOADED';
  $('docname').textContent=doc.name;
  $('docmeta').textContent=doc.clauses.length+' passages · '+doc.source;
  for(const c of doc.clauses){const opt=el('option',c.label+' · page '+c.page);opt.value=c.id;$('passage').append(opt)}
 }
 status('uploadStatus',doc?.notes?.join(' ')||'');status('askStatus');status('checkStatus');
 chatIntro();buttons();renderReport();openTab('ask');
}
let uploadToken=0;
$('demo').onclick=async()=>{const token=++uploadToken;status('uploadStatus','Loading sample…');try{const doc=await get('/api/demo');if(token===uploadToken)setDocument(doc)}catch(e){if(token===uploadToken)status('uploadStatus',e.message)}};
$('clear').onclick=()=>{uploadToken++;setDocument(null)};
$('file').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 const token=++uploadToken;if(file.size>8*1024*1024){status('uploadStatus','The file exceeds 8 MB.');return}
 status('uploadStatus','Extracting document passages locally…');
 try{const r=await request('/api/upload',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Filename':encodeURIComponent(file.name),'X-Language':lang(),'X-OCR':$('ocr').checked?'1':'0'},body:file});
 const doc=await r.json();if(token===uploadToken)setDocument(doc);
 }catch(err){if(token===uploadToken)status('uploadStatus',err.message)}
};
function addBubble(reply,isUser=false){
 const box=el('div',null,'bubble'+(isUser?' user':''));
 if(reply.lang)box.lang=reply.lang;
 box.append(el('p',reply.text));
 const replayText=reply.mode==='excerpts'&&reply.citations?.length?
  reply.text+' '+reply.citations.map(c=>c.text).join(' '):reply.text;
 if(!isUser){
  box.prepend(el('span',reply.mode==='local AI draft'?'Local AI draft · verify against source':reply.mode==='scenario'?'Illustrative calculation':reply.mode==='unknown'?'Not found':reply.mode==='excerpts'?'Original source excerpts':'Source-grounded sample','mode'));
  for(const c of reply.citations||[])box.append(citation(c));
  const listen=el('button','Read aloud','link');listen.onclick=()=>speak(replayText,'askStatus',reply.lang);box.append(listen);
 }
 if($('chatlog').childElementCount>=45)$('chatlog').firstElementChild.remove();
 $('chatlog').append(box);$('chatlog').scrollTop=$('chatlog').scrollHeight;
 return replayText;
}
async function ask(q,overview=false){
 if(!state.doc||state.pending||!q.trim())return;
 stopVoice();const v=state.version, l=lang();state.pending=true;buttons();status('askStatus','Finding source passages…');
 addBubble({text:q,lang:l},true);$('question').value='';
 try{
  const data=await post('/api/ask',{q,lang:l,demo:state.doc.demo,clauses:state.doc.demo?undefined:state.doc.clauses,overview});
  if(v!==state.version)return;
  status('askStatus');
  const answer=addBubble({...data,lang:l});if($('autoplay').checked&&!$('view-ask').hidden&&!recording)speak(answer,'askStatus',l);
 }catch(e){if(v===state.version)status('askStatus',e.message)}
 finally{if(v===state.version){state.pending=false;buttons()}}
}
$('askform').onsubmit=e=>{e.preventDefault();ask($('question').value)};
$('chips').onclick=e=>{const k=e.target.dataset.kind;if(k)ask(preset[lang()][k],k==='summary')};
async function showPrompt(n,withVoice=true){
 const v=state.version,l=lang();const data=await post('/api/prompt',{demo:state.doc?.demo,n,lang:l});
 if(v!==state.version||l!==lang())return false;
 state.n=n;state.prompt=data.text;
 $('promptTag').textContent=state.doc.demo?'FICTIONAL SAMPLE · CLAUSE 5':'SELF-REVIEW · NO AUTOMATIC GRADE';
 $('promptText').textContent=data.text;$('promptText').lang=l;$('promptbox').hidden=false;buttons();
 if(withVoice&&$('autoplay').checked&&!$('view-check').hidden)speak(data.text,'checkStatus',l);
 return true;
}
$('readPrompt').onclick=()=>speak(state.prompt,'checkStatus');
function feedback(text,key,c){
 const box=el('div',null,'bubble status-'+key);
 box.append(el('span',labels[key],'mode'),el('p',text));if(c)box.append(citation(c,true));
 $('feedback').replaceChildren(box);
}
function stopChecking(){state.prompt='';$('promptbox').hidden=true;buttons()}
$('startCheck').onclick=async()=>{
 if(!state.doc)return;
 stopVoice(); const v=state.version; state.checking=true;buttons();
 status('checkStatus');$('feedback').replaceChildren();$('answer').value='';
 try{await showPrompt(1)}catch(e){if(v===state.version)status('checkStatus',e.message)}
 finally{if(v===state.version){state.checking=false;buttons()}}
};
$('passage').onchange=()=>{stopVoice();stopChecking();$('promptbox').hidden=true;$('feedback').replaceChildren()};
$('checkform').onsubmit=async e=>{
 e.preventDefault();if(!state.doc||!state.prompt||state.checking)return;
 const v=state.version,l=lang(),ans=$('answer').value.trim(),n=state.n,p=state.prompt;
 if(!ans)return;
 stopVoice();status('checkStatus');state.checking=true;buttons();
 try{
  if(!state.doc.demo){
   const c=state.doc.clauses.find(c=>c.id===$('passage').value);
   const info='Compare your answer with the excerpt below. The app has not graded your understanding of this document.';
   state.records.push({key:'manual',prompt:p,answer:ans,source:c?.label,text:info});feedback(info,'manual',c);stopChecking();
  }else{
   const data=await post('/api/grade',{n,answer:ans,lang:l});
   if(v!==state.version||l!==lang())return;
   state.records.push({key:data.status,prompt:p,answer:ans,source:data.citation.label,text:data.text});
   feedback(data.text,data.status,data.citation);
   if(data.status==='incorrect'){
    state.n=data.next;state.prompt=data.prompt;$('promptText').textContent=data.prompt;
    if($('autoplay').checked&&!$('view-check').hidden)speak(data.text+' '+data.prompt,'checkStatus',l);
   }else{
    if(data.status==='matched')stopChecking();
    if($('autoplay').checked&&!$('view-check').hidden)speak(data.text,'checkStatus',l);
   }
  }
  $('answer').value='';renderReport();
 }catch(err){if(v===state.version)status('checkStatus',err.message)}
 finally{if(v===state.version){state.checking=false;buttons()}}
};
$('skip').onclick=()=>{if(!state.prompt)return;stopVoice();state.records.push({key:'skipped',prompt:state.prompt,answer:'',text:'Ask the issuer to clarify this term.'});stopChecking();feedback('Saved as a follow-up.','skipped');renderReport()};
$('locale').onchange=async()=>{
 stopVoice();status('askStatus');status('checkStatus');
 for(const b of $('chips').children)b.textContent=({ 'en-IN':['Key terms','Late fee','What if I miss 3 payments?'],'te-IN':['ముఖ్య నిబంధనలు','ఆలస్య రుసుము','3 వాయిదాలు చెల్లించకపోతే?'],'hi-IN':['मुख्य शर्तें','विलंब शुल्क','3 किस्तें छूट जाएँ तो?']})[lang()][[...$('chips').children].indexOf(b)];
 if(state.prompt&&!state.checking)try{await showPrompt(state.n,false)}catch(e){status('checkStatus',e.message)}
};
function renderReport(){
 const out=$('report');out.replaceChildren();
 if(!state.records.length){out.append(el('p',state.doc?'No teach-back responses recorded yet.':'Load a document, then start a teach-back.','body-copy'));return}
 const row=el('div',null,'stats');
 const counts=[state.records.filter(x=>x.key==='matched').length,state.records.filter(x=>['incorrect','unclear','skipped'].includes(x.key)).length,state.records.filter(x=>x.key==='manual').length];
 ['Matched attempts','Follow-up attempts','Self-reviews'].forEach((s,i)=>{let box=el('div',null,'stat');box.append(el('b',counts[i]),el('span',s));row.append(box)});out.append(row);
 for(const r of state.records){const block=el('div',null,'record');block.append(el('strong',labels[r.key]),el('p',r.prompt));
 if(r.answer)block.append(el('p','You: '+r.answer));if(r.source)block.append(el('p','Source: '+r.source));
 block.append(el('p',r.text));out.append(block)}
}
$('download').onclick=()=>{
 if(!state.doc)return;
 const text=['CONSENTBRIDGE AI · UNDERSTANDING REPORT',state.doc.name,
 'Based on a local prototype. Not proof of legal consent or readiness to sign. Verify the original document.',
 ...state.records.flatMap(r=>['',labels[r.key],r.prompt,'Response: '+(r.answer||'—'),'Source: '+(r.source||'—'),r.text])].join('\n');
 const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));const a=el('a');a.href=url;a.download='consentbridge-report.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};

let playback=null, voiceEpoch=0, recording=null;
function haltSpeech(){if('speechSynthesis'in window)window.speechSynthesis.cancel();if(playback){playback.audio.pause();URL.revokeObjectURL(playback.url);playback=null}}
function cancelRecording(){if(!recording)return;const rec=recording;recording=null;rec.button.setAttribute('aria-pressed','false');clearTimeout(rec.timer);rec.cancel?.()}
function stopVoice(){voiceEpoch++;haltSpeech();cancelRecording()}
$('stopSpeech').onclick=()=>{stopVoice();status($('view-check').hidden?'askStatus':'checkStatus',$('provider').value==='wispr'?'In-app audio stopped. To cancel Flow dictation, use the Flow app’s cancel shortcut.':'In-app audio stopped.')};
const flowShortcut=()=>{
 const platform=navigator.userAgentData?.platform||navigator.platform||'';
 if(/mac/i.test(platform))return 'hold Fn (or Ctrl + Option on a Mac without an Apple Fn key)';
 if(/win/i.test(platform))return 'hold Ctrl + Windows';
 return 'use your Flow dictation shortcut';
};
function updateAudioSettings(){
 const mode=$('provider').value;
 for(const [id,label] of [['micQuestion','question'],['micAnswer','teach-back answer']]){
  const b=$(id),wispr=mode==='wispr';
  const title=wispr?'Use Wispr Flow for '+label:'Dictate '+label;
  b.setAttribute('aria-label',title);b.setAttribute('aria-pressed','false');b.title=title;b.classList.toggle('flow-mic',wispr);
 }
 $('voiceNote').textContent=mode==='wispr'?'Use your installed, signed-in Wispr Flow app. Wispr processes dictation in the cloud. This page receives only the inserted text. Read-aloud is separate.':mode==='azure'?'Azure transcribes audio sent to Microsoft by the app.':'Browser dictation may send audio to your browser or OS provider.';
 $('flowHelp').hidden=mode!=='wispr';
}
$('provider').onchange=()=>{stopVoice();status('askStatus');status('checkStatus');updateAudioSettings()};
$('playbackProvider').onchange=()=>{stopVoice()};
async function speak(text,statusId,l=lang()){
 if(!text||recording)return;
 stopVoice();const token=voiceEpoch;
 if($('playbackProvider').value==='azure'){
  try{const r=await request('/api/tts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text.slice(0,2200),lang:l})});
  const blob=await r.blob();if(token!==voiceEpoch)return;const url=URL.createObjectURL(blob),audio=new Audio(url);
  playback={url,audio};audio.onended=()=>{if(token===voiceEpoch){URL.revokeObjectURL(url);playback=null}};
  await audio.play();
  }catch(e){if(token===voiceEpoch){haltSpeech();status(statusId,e.name==='NotAllowedError'?'Playback was blocked. Click Read aloud to try again.':e.message)}}
  return;
 }
 if(!('speechSynthesis'in window)){status(statusId,'This browser has no speech playback. Use Azure Voice or read the text.');return}
 const voices=speechSynthesis.getVoices();
 const voice=voices.find(v=>v.lang.toLowerCase()===l.toLowerCase())||voices.find(v=>v.lang.toLowerCase().startsWith(l.slice(0,2)));
 if(!voice&&!l.startsWith('en')){status(statusId,'No installed voice matches this language. Select Azure Voice, install a system voice, or use the text.');return}
 const utter=new SpeechSynthesisUtterance(text.slice(0,2200));utter.lang=l;utter.rate=.92;if(voice)utter.voice=voice;
 utter.onerror=e=>{if(token===voiceEpoch&&e.error!=='interrupted'&&e.error!=='canceled')status(statusId,'Voice playback was unavailable. Try Read aloud or enable Azure Voice.')};
 speechSynthesis.speak(utter);
}
function review(rec, text){
 if(rec.epoch!==voiceEpoch)return;
 const t=text.trim();if(!t){status(rec.status,'No speech detected. Try again or type your response.');return}
 rec.input.value=t.slice(0,1200);rec.input.focus();
 status(rec.status,'Transcript ready. Review it, then '+(rec.input.id==='question'?'select Ask.':'select Check.'));
}
function resetMic(rec){if(recording===rec){recording=null;rec.button.setAttribute('aria-pressed','false')}clearTimeout(rec.timer)}
function browserMic(rec){
 const R=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!R){resetMic(rec);status(rec.status,'Browser dictation is unavailable. Try desktop Chrome or Azure Voice, or type here.');return}
 const r=new R();r.lang=rec.lang;r.continuous=false;r.interimResults=false;r.maxAlternatives=1;
 rec.cancel=()=>{try{r.abort()}catch{}};
 rec.finish=()=>{try{r.stop()}catch{}};
 r.onresult=e=>{if(rec.epoch!==voiceEpoch)return;rec.got=true;review(rec,Array.from(e.results).map(x=>x[0].transcript).join(' '))};
 r.onerror=e=>{
  if(rec.epoch!==voiceEpoch)return;rec.got=true;
  const map={'not-allowed':'Microphone permission was denied. Allow it in your browser or type here.','audio-capture':'No accessible microphone was found.','network':'Browser dictation could not connect. Try Azure Voice or type here.','language-not-supported':'This browser cannot recognize this language. Try Azure Voice or type here.','no-speech':'No speech detected. Try again or type here.'};
  status(rec.status,map[e.error]||'Dictation ended. Try again or type here.');
 };
 r.onend=()=>{resetMic(rec);if(rec.epoch===voiceEpoch&&!rec.got)status(rec.status,'No transcript received. Try again or type here.')};
 try{r.start();rec.timer=setTimeout(rec.finish,28000)}catch{resetMic(rec);status(rec.status,'Dictation could not start. Try again or type here.')}
}
function encodeWav(chunks,rate){
 const len=chunks.reduce((n,c)=>n+c.length,0), source=new Float32Array(len);let offset=0;
 for(const chunk of chunks){source.set(chunk,offset);offset+=chunk.length}
 const samples=Math.min(475000,Math.floor(len*16000/rate)),b=new ArrayBuffer(44+samples*2),v=new DataView(b);
 const ascii=(i,s)=>{for(const c of s)v.setUint8(i++,c.charCodeAt(0))};
 ascii(0,'RIFF');v.setUint32(4,36+samples*2,true);ascii(8,'WAVEfmt ');v.setUint32(16,16,true);
 v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);
 v.setUint16(32,2,true);v.setUint16(34,16,true);ascii(36,'data');v.setUint32(40,samples*2,true);
 const ratio=rate/16000;
 for(let i=0;i<samples;i++){
  const start=Math.floor(i*ratio),end=Math.min(len,Math.max(start+1,Math.floor((i+1)*ratio)));
  let sum=0;for(let j=start;j<end;j++)sum+=source[j];const f=Math.max(-1,Math.min(1,sum/(end-start)));v.setInt16(44+i*2,Math.round(f*(f<0?32768:32767)),true);
 }
 return b;
}
async function azureMic(rec){
 let ctx=null, stream=null, node=null;
 const chunks=[];
 const release=()=>{if(node){node.port.onmessage=null;node.disconnect()}stream?.getTracks().forEach(t=>t.stop());if(ctx&&ctx.state!=='closed')ctx.close().catch(()=>{})};
 rec.cancel=release;
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw Error('Microphone access needs localhost or HTTPS.');
  stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true}});
  if(rec.epoch!==voiceEpoch){release();return}
  ctx=new AudioContext();await ctx.audioWorklet.addModule('/recorder.js');
  if(rec.epoch!==voiceEpoch){release();return}
  node=new AudioWorkletNode(ctx,'consent-recorder');
  node.port.onmessage=e=>{if(chunks.length<11500)chunks.push(e.data)};
  const source=ctx.createMediaStreamSource(stream),silent=ctx.createGain();silent.gain.value=0;source.connect(node).connect(silent).connect(ctx.destination);
  await ctx.resume();
  if(rec.epoch!==voiceEpoch){release();return}
  rec.finish=async()=>{
   resetMic(rec);const wav=encodeWav(chunks,ctx.sampleRate);release();
   if(wav.byteLength<3244){review(rec,'');return}
   status(rec.status,'Transcribing recorded audio…');
   try{const r=await request('/api/stt',{method:'POST',headers:{'Content-Type':'audio/wav','X-Language':rec.lang},body:wav});const data=await r.json();review(rec,data.text||'')}
   catch(e){if(rec.epoch===voiceEpoch)status(rec.status,e.message)}
  };
  rec.timer=setTimeout(rec.finish,26000);
  status(rec.status,'Listening… click the microphone again to finish.');
 }catch(e){release();resetMic(rec);if(rec.epoch===voiceEpoch)status(rec.status,e.name==='NotAllowedError'?'Microphone permission was denied. Allow it or type here.':e.message)}
}
function toggleMic(buttonId,inputId,statusId){
 const button=$(buttonId);
 if($('provider').value==='wispr'){
  stopVoice();
  $(inputId).focus();
  status(statusId,'With the cursor here, '+flowShortcut()+', speak, then release. Review the words Flow inserts and select '+(inputId==='question'?'Ask.':'Check.'));
  return;
 }
 if(recording?.button===button){if(recording.finish)recording.finish();else{stopVoice();status(statusId,'Recording cancelled.')}return}
 stopVoice();const rec={epoch:voiceEpoch,button,input:$(inputId),status:statusId,lang:lang()};recording=rec;button.setAttribute('aria-pressed','true');
 status(statusId,'Listening… speak now, then review the transcript.');
 if($('provider').value==='azure')azureMic(rec);else browserMic(rec);
}
$('micQuestion').onclick=()=>toggleMic('micQuestion','question','askStatus');
$('micAnswer').onclick=()=>toggleMic('micAnswer','answer','checkStatus');
setDocument(null);
updateAudioSettings();
if('speechSynthesis'in window)speechSynthesis.getVoices();
get('/api/config').then(c=>{
 state.config=c;
 if(c.azure){const option=el('option','Azure microphone');option.value='azure';$('provider').append(option);const output=el('option','Azure voice');output.value='azure';$('playbackProvider').append(output)}
 if(!c.ocr){$('ocr').disabled=true;$('ocr').parentElement.title='Install Tesseract and restart the server.'}
}).catch(()=>{});
