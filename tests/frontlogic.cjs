// Browser-independent frontend integration tests: a small DOM facade + real HTTP endpoints.
const fs=require('node:fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events');
class Node {
 constructor(){this.children=[];this.attrs={};this.value='';this.dataset={};this._text='';this.classList={toggle(){}}}
 append(...args){this.children.push(...args)}
 prepend(...args){this.children.unshift(...args)}
 replaceChildren(...args){this.children=args}
 set textContent(s){this._text=s;this.children=[]}
 get textContent(){return this._text+this.children.map(c=>c.textContent).join(' ')}
 setAttribute(k,v){this.attrs[k]=v}
 focus(){this.focused=true}
}
(async()=>{
 const py=process.env.CONSENTBRIDGE_PYTHON||path.join('.venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');const root=path.resolve(__dirname,'..');
 const child=spawn(path.resolve(root,py),['app.py','--port','8913'],{cwd:root});
 try{
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Server quit before starting')})]);
  const ids=Object.fromEntries([...fs.readFileSync(path.join(root,'static','index.html'),'utf8').matchAll(/ id="([^"]+)"/g)].map(x=>[x[1],new Node()]));
  for(const k of ['summary','late','scenario']){const b=new Node();b.dataset.kind=k;ids.chips.append(b)}
  ids.locale.value='en-IN';ids.provider.value='wispr';ids.playbackProvider.value='browser';ids.autoplay.checked=true;
  ids.question.id='question';ids.answer.id='answer';
  const audio=[];
  let recognizeCalls=0; const fakeRecognition=class { start(){recognizeCalls++;queueMicrotask(()=>{this.onresult({results:[[{transcript:'What is the late penalty?'}]]});this.onend()})} stop(){} abort(){} };
  const synth={getVoices:()=>['en-IN','te-IN'].map(lang=>({lang})),speak:u=>audio.push([u.text,u.lang]),cancel(){}};
  const sandbox={document:{getElementById:id=>ids[id],createElement:()=>new Node()},window:{SpeechRecognition:fakeRecognition,speechSynthesis:synth},
   speechSynthesis:synth,SpeechSynthesisUtterance:class {constructor(t){this.text=t}},fetch:(p,o)=>fetch('http://127.0.0.1:8913'+p,o),
   AbortSignal,setTimeout,clearTimeout,console,navigator:{platform:'MacIntel'}};
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(root,'static','app.js'),'utf8'),sandbox);
  const run=s=>vm.runInContext(s,sandbox);
  await ids.demo.onclick();
  assert.equal(ids.stateBadge.textContent,'FICTIONAL SAMPLE');
  ids.micQuestion.onclick();
  assert.equal(ids.question.focused,true);
  assert.match(ids.askStatus.textContent,/hold Fn/);
  assert.equal(ids.micQuestion.attrs['aria-pressed'],'false');
  assert.equal(recognizeCalls,0);
  ids.question.value='What is the late penalty?';
  assert.doesNotMatch(ids.chatlog.textContent,/₹500 charge/);
  await run("ask($('question').value)");
  assert.match(ids.chatlog.textContent,/Clause 5.*₹500/);
  assert.ok(audio.some(([t])=>t.includes('₹500')));
  ids.locale.value='te-IN';
  await run("ask(preset[lang()].scenario)");
  assert.match(ids.chatlog.textContent,/30,309/);
  assert.equal(audio.at(-1)[1],'te-IN');
  ids.locale.value='en-IN';ids['tab-check'].onclick();
  await ids.startCheck.onclick();
  ids.micAnswer.onclick();
  assert.equal(ids.answer.focused,true);
  assert.match(ids.checkStatus.textContent,/Check/);
  assert.equal(recognizeCalls,0);
  ids.answer.value='Nothing';await ids.checkform.onsubmit({preventDefault(){}});
  assert.match(ids.feedback.textContent,/Needs clarification/);
  assert.match(ids.promptText.textContent,/miss 2 monthly/);
  ids.answer.value='1,000.';await ids.checkform.onsubmit({preventDefault(){}});
  assert.match(ids.report.textContent,/Fee answer matched/);
  const test=run("encodeWav([new Float32Array(4800).fill(0.25)],48000)");
  const b=Buffer.from(test);
  assert.equal(b.toString('ascii',0,4),'RIFF');
  assert.equal(b.readUInt16LE(22),1);assert.equal(b.readUInt32LE(24),16000);
  assert.equal(b.readUInt32LE(40),3200);assert.equal(b.readInt16LE(44),8192);
  ids.provider.value='browser';ids.provider.onchange();ids['tab-ask'].onclick();ids.micQuestion.onclick();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(recognizeCalls,1);
  assert.match(ids.question.value,/late penalty/);
  ids.clear.onclick();assert.equal(ids.stateBadge.textContent,'NO DOCUMENT');assert.equal(ids.report.textContent,'Load a document, then start a teach-back.');
  console.log('Frontend logic passed: Flow focus and inserted text in both fields, browser fallback and stubbed playback, live local HTTP Q&A and grading, Telugu output, report UI, clear, and PCM WAV encoding.');
 }finally{child.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
