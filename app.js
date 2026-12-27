'use strict';
const $=s=>document.querySelector(s),main=$('#main'),state={data:null,view:'library',query:'',tag:null,doc:null};
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem('cnd:'+k))??d}catch{return d}},set=(k,v)=>{try{localStorage.setItem('cnd:'+k,JSON.stringify(v))}catch{}};
let prefs={size:19,line:'1.75',theme:'sepia',rate:'1',...get('prefs',{})},marks=new Set(get('marks',[])),playing=null,utterance=null;
delete prefs.voice; // La preferencia anterior ya no se utiliza.
const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
function btn(txt,fn,cls){const b=el('button',cls,txt);b.type='button';b.onclick=fn;return b}
const lineNames={'1.5':'Compacto','1.75':'Normal','2':'Amplio'};
const rateSteps=['.8','1','1.2'];
const lineSteps=['1.5','1.75','2'];
const synth='speechSynthesis' in window?window.speechSynthesis:null;
// En computador se mantiene estrictamente la voz elegida. Android necesita
// una alternativa porque Chrome expone los motores de síntesis del teléfono.
const isAndroid=/Android/i.test(navigator.userAgent||'')||String(navigator.userAgentData?.platform||'').toLowerCase()==='android';
const voiceName=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const voiceLang=v=>String(v?.lang||'').toLowerCase().replace(/_/g,'-');
const allowedVoiceNames=new Set(['google espanol de estados unidos','google us spanish','google spanish united states','google spanish us','google espanol estados unidos']);
function availableVoices(){try{return synth?synth.getVoices():[]}catch{return []}}
function selectedVoice(){
 const voices=availableVoices();
 const exact=voices.find(v=>voiceLang(v)==='es-us'&&(allowedVoiceNames.has(voiceName(v.name))||allowedVoiceNames.has(voiceName(v.voiceURI))));
 if(exact||!isAndroid)return exact||null;
 // Android usa nombres genéricos o identificadores del motor. Dar prioridad
 // a español latinoamericano y a voces Google/nativas, sin elegir Microsoft.
 const spanish=voices.filter(v=>/^es(?:-|$)/.test(voiceLang(v))&&!/microsoft/i.test((v.name||'')+' '+(v.voiceURI||'')));
 const latin=/^es-(us|mx|co|419|ar|cl|pe|ve|ec|uy|py|bo|gt|cr|hn|sv|ni|pa|do|pr|cu)(?:-|$)/;
 const score=v=>{
  const lang=voiceLang(v),name=(v.name||'')+' '+(v.voiceURI||'');
  return (/^es-us(?:-|$)/.test(lang)?60:latin.test(lang)?45:lang==='es'?15:0)+(/google|android|es-[a-z0-9]+-x-/i.test(name)?20:0)+(v.localService?8:0)+(v.default?2:0);
 };
 return [...spanish].sort((a,b)=>score(b)-score(a))[0]||null;
}
const voiceUnavailable='La voz Google español de Estados Unidos (es-US) no está disponible en este dispositivo o navegador.';
const androidVoiceError='No se pudo iniciar la lectura en español. Revisa que el motor de texto a voz de Android tenga una voz en español instalada y vuelve a intentar.';
const readingToolbar=$('#readingToolbar');
function syncToolbarOffset(){
 const height=readingToolbar.classList.contains('is-sticky')?Math.ceil(readingToolbar.getBoundingClientRect().height):0;
 document.documentElement.style.setProperty('--reading-tools-offset',height+'px')
}
function setSettings(open){
 const b=$('#settingsToggle'),wasSticky=readingToolbar.classList.contains('is-sticky'),scrollY=window.scrollY;
 const oldHeight=readingToolbar.getBoundingClientRect().height,headerHeight=readingToolbar.querySelector('header').getBoundingClientRect().height;
 const keepReading=!open&&wasSticky&&scrollY>headerHeight;
 // Al cerrar mientras se lee, el foco no debe arrastrar la página al encabezado.
 if(keepReading&&readingToolbar.contains(document.activeElement))main.focus({preventScroll:true});
 $('#settings').hidden=!open;
 readingToolbar.classList.toggle('is-sticky',open);
 b.setAttribute('aria-expanded',String(open));b.title=open?'Ocultar herramientas de lectura':'Mostrar herramientas de lectura';
 syncToolbarOffset();
 if(keepReading){
  const lostHeight=oldHeight-readingToolbar.getBoundingClientRect().height;
  window.scrollTo({top:Math.max(0,scrollY-lostHeight),behavior:'instant'});
 }
}
if(typeof ResizeObserver==='function')new ResizeObserver(syncToolbarOffset).observe(readingToolbar);
window.addEventListener('resize',syncToolbarOffset);
function applyPrefs(){
 document.body.dataset.theme=prefs.theme==='dark'?'dark':'sepia';
 document.documentElement.style.setProperty('--reading',prefs.size+'px');
 document.documentElement.style.setProperty('--leading',prefs.line);
 $('#fontSize').value=prefs.size;$('#fontValue').textContent=prefs.size+' px';
 $('#lineValue').textContent=lineNames[prefs.line]||'Normal';
 $('#lineToggle').title='Interlineado: '+$('#lineValue').textContent+' · cambiar';
 $('#lineToggle').setAttribute('aria-label',$('#lineToggle').title);
 $('#themeValue').textContent=prefs.theme==='dark'?'Sepia':'Nocturno';
 $('#themeToggle').title='Cambiar a tema '+$('#themeValue').textContent;
 $('#themeToggle').setAttribute('aria-label',$('#themeToggle').title);
 const t=$('#themeIcon');t.innerHTML=prefs.theme!=='dark'?'<path d="M20.8 14.3A9 9 0 0 1 9.7 3.2 9 9 0 1 0 20.8 14.3Z"/>':'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>';
 $('#rateValue').textContent=Number(prefs.rate)+'×';
 $('#rateToggle').title='Velocidad de voz: '+$('#rateValue').textContent+' · cambiar';
 $('#rateToggle').setAttribute('aria-label',$('#rateToggle').title);
 const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=prefs.theme==='dark'?'#1D1B16':'#F1E9D6';
 set('prefs',prefs)
}
const cycle=(steps,v)=>steps[(steps.indexOf(String(v))+1)%steps.length];
applyPrefs();setSettings(false);if(synth)availableVoices();
$('#settingsToggle').onclick=()=>setSettings($('#settings').hidden);
$('#fontSize').addEventListener('input',e=>{prefs.size=Number(e.target.value);applyPrefs()});
$('#lineToggle').onclick=()=>{prefs.line=cycle(lineSteps,prefs.line);applyPrefs()};
$('#themeToggle').onclick=()=>{prefs.theme=prefs.theme==='dark'?'sepia':'dark';applyPrefs()};
$('#rateToggle').onclick=()=>{prefs.rate=cycle(rateSteps,prefs.rate);applyPrefs()};
$('#passwordToggle').onclick=()=>{const p=$('#password'),b=$('#passwordToggle'),show=p.type==='password';p.type=show?'text':'password';const label=show?'Ocultar contraseña':'Mostrar contraseña';b.title=label;b.setAttribute('aria-label',label);b.setAttribute('aria-pressed',String(show));p.focus()};
// Solo el gestor de contraseñas del navegador puede persistir la credencial.
function offerPasswordSave(password){
 if(!window.isSecureContext||typeof window.PasswordCredential!=='function'||typeof navigator.credentials?.store!=='function')return;
 try{
  const credential=new PasswordCredential({id:'CND',password});
  // El rechazo o la falta de permiso no deben impedir el acceso a la biblioteca.
  Promise.resolve(navigator.credentials.store(credential)).catch(()=>{});
 }catch{}
}
$('#unlock').onsubmit=async e=>{
 e.preventDefault();
 const b=e.target.querySelector('button[type=submit]'),p=$('#password'),status=$('#loginStatus');
 if(b.disabled)return;
 const password=p.value;
 b.disabled=true;status.textContent='Abriendo biblioteca…';
 try{
  const response=await fetch('biblioteca.enc.json',{cache:'no-store'});
  if(!response.ok)throw Error('No se ha publicado la biblioteca cifrada.');
  const payload=await response.json();
  try{state.data=CND.upgrade(await CND.open(payload,password))}catch(err){throw Error('Contraseña incorrecta o biblioteca dañada.')}
  // Solicitar el guardado únicamente después de descifrar correctamente.
  offerPasswordSave(password);
  p.value='';p.type='password';$('#passwordToggle').setAttribute('aria-label','Mostrar contraseña');$('#passwordToggle').title='Mostrar contraseña';$('#passwordToggle').setAttribute('aria-pressed','false');
  status.textContent='';$('#login').hidden=true;$('#app').hidden=false;route('library')
 }catch(err){status.textContent=err.message==='Failed to fetch'?'No se pudo conectar con la biblioteca.':err.message}
 finally{b.disabled=false}
};
$('#unlock button[type=submit]').disabled=false;
$('#logout').onclick=()=>{stop();setSettings(false);state.data=null;state.doc=null;main.replaceChildren();$('#app').hidden=true;$('#login').hidden=false;$('#password').focus();location.hash=''};
$('#home').onclick=()=>route('library');document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>route(b.dataset.view));
function route(view,tag=null){stop();state.view=view;state.tag=tag;state.query='';state.doc=null;render();window.scrollTo(0,0)}
const normalize=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function tagButton(t){return btn(t,()=>route('library',t),'tag')}
function tagsNode(tags){const box=el('div','tags');for(const t of new Set(tags))box.append(tagButton(t));return box}
function appendTopicTags(parent,tags){if(new Set(tags).size>=2)parent.append(tagsNode(tags))}
function searchBox(placeholder,update){const s=el('input','search');s.type='search';s.placeholder=placeholder;s.setAttribute('aria-label',placeholder);s.value=state.query;s.oninput=()=>{state.query=s.value;update()};return s}
function empty(txt){return el('p','notice',txt)}
function render(){main.replaceChildren();document.querySelectorAll('nav button').forEach(b=>{b.classList.toggle('active',b.dataset.view===state.view||state.view==='reader'&&b.dataset.view==='library');b.setAttribute('aria-current',b.classList.contains('active')?'page':'false')});if(!state.data)return;if(state.view==='reader')return reader();if(state.view==='laws')return laws();library()}
function library(){const heading=state.view==='marks'?'Marcadores':state.tag?'Temas '+state.tag:'Temas';main.append(el('h1','',heading));if(state.tag)main.append(btn('Ver todos los temas',()=>route('library')));const list=el('div','list'),count=el('p','muted');function update(){list.replaceChildren();const q=normalize(state.query);const docs=state.data.documents.filter(d=>(state.view!=='marks'||marks.has(d.id))&&(!state.tag||d.tags.includes(state.tag))&&(!q||normalize([d.title,...d.tags,...d.blocks.map(x=>x.heading+' '+x.text)].join(' ')).includes(q)));count.textContent=docs.length+' temas';for(const d of docs){const row=el('div','list-row'),body=el('div');body.append(btn(d.title,()=>openDoc(d),'title-link'));appendTopicTags(body,d.tags);const m=btn(marks.has(d.id)?'★':'☆',()=>{toggleMark(d.id);update()},'mark');m.setAttribute('aria-label',marks.has(d.id)?'Quitar marcador':'Guardar marcador');row.append(body,m);list.append(row)}if(!docs.length)list.append(empty('No hay temas que coincidan.'))}main.append(searchBox('Buscar por título, contenido o etiqueta',update),count,list);update()}
function toggleMark(id){marks.has(id)?marks.delete(id):marks.add(id);set('marks',[...marks])}
function external(l){const a=el('a','title-link norm-link');a.append(el('span','',l.title));const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d','M14 3h7v7m0-7L10 14m8-1v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6');svg.append(path);a.append(svg);if(/^https?:\/\//i.test(l.url)){a.href=l.url;a.target='_blank';a.rel='noopener noreferrer'}return a}
function laws(){main.append(el('h1','','Normativa'));const list=el('div','list');function update(){list.replaceChildren();const matches=state.data.laws.filter(l=>normalize([l.title,l.description,...l.tags].join(' ')).includes(normalize(state.query)));for(const l of matches){const row=el('div','list-row'),body=el('div');body.append(external(l));if(l.description)body.append(el('p','muted',l.description));body.append(tagsNode(l.tags));row.append(body);list.append(row)}if(!matches.length)list.append(empty(state.data.laws.length?'No hay normas que coincidan.':'Todavía no hay enlaces normativos. Se añadirán desde el editor.'))}main.append(searchBox('Buscar norma por nombre, número o año',update),list);update()}
function openDoc(d){stop();state.back={view:state.view,tag:state.tag};state.view='reader';state.doc=d;render();window.scrollTo(0,0)}
function icon(b,on){b.replaceChildren();const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',on?'M6 6h12v12H6z':'M3 9v6h4l5 4V5L7 9H3z M16 9q4 3 0 6 M19 5q7 7 0 14');svg.append(p);b.append(svg);b.setAttribute('aria-label',on?'Detener lectura':'Escuchar apartado');b.title=on?'Detener':'Escuchar';b.setAttribute('aria-pressed',String(on))}
function stop(){
 const old=playing,active=utterance;playing=null;utterance=null;
 if(synth&&(old||active))synth.cancel();if(old)icon(old,false)
}
function speak(b,text){
 if(playing===b){stop();return}
 stop();
 if(!synth||typeof SpeechSynthesisUtterance!=='function'){
  alert(isAndroid?androidVoiceError:'El navegador no admite lectura en voz alta.');return
 }
 let voice=selectedVoice();
 if(!voice&&!isAndroid){alert(voiceUnavailable);return}
 // Android puede tener un motor TTS operativo aunque getVoices() esté vacío.
 // En ese caso se solicita el idioma al motor sin fijar un objeto de voz.
 let nativeFallback=isAndroid&&!voice;
 playing=b;icon(b,true);
 const chunks=text.match(/[^.!?\n]+[.!?\n]*|[.!?\n]+/g)||[text],queue=[];let chunk='';
 for(const part of chunks){if(chunk.length+part.length>230&&chunk){queue.push(chunk);chunk=''}if(part.length>350){if(chunk){queue.push(chunk);chunk=''}for(let i=0;i<part.length;i+=300)queue.push(part.slice(i,i+300))}else chunk+=part}
 if(chunk)queue.push(chunk);
 let i=0;
 function next(){
  if(playing!==b)return;
  if(i===queue.length){stop();return}
  const u=new SpeechSynthesisUtterance(queue[i]);utterance=u;u.rate=Number(prefs.rate);
  u.lang=voice?voice.lang:'es-US';if(voice)u.voice=voice;
  function fail(reason){
   if(playing!==b||utterance!==u)return;
   if(reason==='canceled'||reason==='interrupted'){stop();return}
   if(isAndroid&&!nativeFallback){
    // Un motor Android puede rechazar una voz anunciada. Reintentar el
    // mismo fragmento una vez con el motor nativo y el idioma solicitado.
    nativeFallback=true;voice=null;utterance=null;
    next();return
   }
   stop();alert(isAndroid?androidVoiceError:'No se pudo reproducir la voz Google español de Estados Unidos. Comprueba que esté disponible y que tengas conexión.')
  }
  u.onend=()=>{if(playing===b&&utterance===u){i++;next()}};
  u.onerror=e=>fail(e.error);
  try{synth.speak(u)}catch{fail('synthesis-failed')}
 }
 next()
}
function reader(){const d=state.doc;const layout=el('div','reader-layout'),toc=el('details','toc'),summary=el('summary','','Índice del tema');toc.open=innerWidth>760;toc.append(summary);const art=el('article','reader');const bar=el('div','reader-head');bar.append(btn('← Volver',()=>route(state.back?.view||'library',state.back?.tag)),btn(marks.has(d.id)?'★ Guardado':'☆ Guardar',e=>{toggleMark(d.id);e.currentTarget.textContent=marks.has(d.id)?'★ Guardado':'☆ Guardar'}));art.append(bar,el('h1','',d.title));appendTopicTags(art,d.tags);const norm=state.data.laws.filter(l=>l.tags.some(t=>d.tags.includes(t)));if(norm.length){const rel=el('div','related');rel.append(el('strong','','Normas relacionadas'));for(const l of norm)rel.append(external(l));art.append(rel)}d.blocks.forEach((block,i)=>{const sec=el('section','block');sec.id='apartado-'+i;const hd=el('div','block-head'),audio=btn('',()=>speak(audio,block.heading+'\n'+block.text),'audio');icon(audio,false);hd.append(el('h2','',block.heading||'Introducción'),audio);sec.append(hd,el('div','prose',block.text));art.append(sec);toc.append(btn(block.heading||'Introducción',()=>{if(innerWidth<=760)toc.open=false;sec.scrollIntoView({behavior:'smooth'})}))});if(d.quiz.length){const quiz=el('section','quiz');quiz.id='quiz';art.append(quiz);toc.append(btn('Evaluación',()=>{if(innerWidth<=760)toc.open=false;quiz.scrollIntoView({behavior:'smooth'})}));makeQuiz(quiz,d)}else art.append(el('p','muted','Este tema no incluye evaluación en el material original.'));layout.append(toc,art);main.append(layout)}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function makeQuiz(box,d,previous=[]){box.replaceChildren(el('h2','','Evaluación del tema'),el('p','muted','Escoge una respuesta por pregunta. Las soluciones se muestran al finalizar.'));const form=el('form'),all=[],orders=[];d.quiz.forEach((q,i)=>{const f=el('fieldset','question'),legend=el('legend','',(i+1)+'. '+q.question);f.append(legend);const order=shuffle(q.options.map((_,j)=>j));if(previous[i]&&order.every((v,j)=>v===previous[i][j]))order.push(order.shift());orders.push(order);const items=[];for(const j of order){const label=el('label','option'),input=el('input');input.type='radio';input.name='q'+i;input.value=j;input.required=true;label.append(input,el('span','',q.options[j]));f.append(label);items.push({label,input,j})}const feedback=el('div','feedback');feedback.hidden=true;f.append(feedback);form.append(f);all.push({items,feedback,q})});const result=el('p','notice');result.hidden=true;result.setAttribute('role','status');const submit=el('button','primary','Finalizar evaluación');submit.type='submit';const retry=btn('Repetir evaluación',()=>{makeQuiz(box,d,orders);box.scrollIntoView({behavior:'smooth'})});retry.hidden=true;const row=el('div','row');row.append(submit,retry);form.append(row,result);box.append(form);form.onsubmit=e=>{e.preventDefault();let score=0;for(const {items,feedback,q} of all){const chosen=items.find(o=>o.input.checked);if(chosen.j===q.correct)score++;for(const o of items){o.input.disabled=true;if(o.j===q.correct)o.label.classList.add('correct');else if(o.input.checked)o.label.classList.add('incorrect')}feedback.hidden=false;feedback.textContent=(chosen.j===q.correct?'Correcto. ': 'Incorrecto. Respuesta correcta: '+q.options[q.correct]+'\n')+q.explanation}result.hidden=false;result.textContent='Resultado: '+score+' de '+all.length+' ('+Math.round(score/all.length*100)+' %).';submit.hidden=true;retry.hidden=false;result.scrollIntoView({behavior:'smooth',block:'center'})}}
