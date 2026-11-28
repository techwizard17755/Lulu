const chat=document.querySelector('#chat');
let voiceReplies=false;
let recognition=null;
let listening=false;
const luluConfig=window.LULU_CONFIG||{};
const publicApiBase=String(luluConfig.apiBaseUrl||'').replace(/\/+$/,'');
const turnstileSiteKey=String(luluConfig.turnstileSiteKey||'');
const isLocalHost=['localhost','127.0.0.1','::1','[::1]'].includes(location.hostname);
let turnstileScriptPromise=null;
let turnstileWidget=null;
let turnstileWaiter=null;
function publicApiUrl(path){
 let endpoint;
 try{endpoint=new URL(publicApiBase)}catch{throw new Error('Hosted AI API URL is invalid.')}
 if(endpoint.protocol!=='https:')throw new Error('Hosted AI API must use HTTPS.');
 return `${endpoint.origin}${endpoint.pathname.replace(/\/+$/,'')}${path}`;
}
function setConnectionStatus(title,detail){
 document.querySelector('#connection-title').textContent=title;
 document.querySelector('#connection-detail').textContent=detail;
}
async function checkHostedService(){
 if(isLocalHost)return;
 document.querySelector('#memory').hidden=true;
 document.querySelector('#profile').hidden=true;
 if(!publicApiBase){setConnectionStatus('Hosted AI','Not configured');return}
 document.querySelector('#hosted-ai-note').hidden=false;
 setConnectionStatus('Hosted AI','Checking service…');
 try{
  const response=await fetch(publicApiUrl('/api/health'),{cache:'no-store'});
  const status=await response.json();
  if(!response.ok||status.ok!==true)throw new Error('Hosted service is unavailable.');
  setConnectionStatus('Cloudflare AI','Qwen 3.8 27B · free daily quota');
 }catch{
  setConnectionStatus('Hosted AI','Service unavailable');
 }
}
function setSpeaking(speaking){
 document.querySelector('#bear')?.classList.toggle('speaking',speaking);
}
function setVoiceStatus(text){document.querySelector('#voice-status').textContent=text}
function speakReply(text){
 if(!voiceReplies||!('speechSynthesis' in window))return;
 window.speechSynthesis.cancel();
 const utterance=new SpeechSynthesisUtterance(text);
 const voices=window.speechSynthesis.getVoices();
 utterance.voice=voices.find(v=>/^en(-|_)/i.test(v.lang)&&/female|samantha|aria|jenny|zira|serena|ava|susan/i.test(v.name))
  ||voices.find(v=>/^en(-|_)/i.test(v.lang))
  ||null;
 utterance.rate=0.88;
 utterance.pitch=1.08;
 utterance.volume=0.92;
 utterance.onstart=()=>{setSpeaking(true);setVoiceStatus('Lulu is speaking')};
 utterance.onend=()=>{setSpeaking(false);if(voiceReplies)setVoiceStatus('Voice replies on')};
 utterance.onerror=()=>{setSpeaking(false);if(voiceReplies)setVoiceStatus('Speech playback unavailable')};
 window.speechSynthesis.speak(utterance);
}
function setVoiceMode(enabled){
 voiceReplies=enabled&&('speechSynthesis' in window);
 if(enabled&&!voiceReplies)setVoiceStatus('Speech synthesis is not supported in this browser');
 else setVoiceStatus(voiceReplies?'Voice replies on':'Voice mode off');
 document.querySelectorAll('#voice-mode,#voice-mode-chat').forEach(button=>{
  button.setAttribute('aria-pressed',String(voiceReplies));
  button.classList.toggle('enabled',voiceReplies);
  const state=button.querySelector('small');
  if(state)state.textContent=voiceReplies?'On':'Off';
 });
 if(!voiceReplies&&'speechSynthesis' in window){window.speechSynthesis.cancel();setSpeaking(false)}
}
function startVoiceInput(){
 const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(!SpeechRecognition){setVoiceStatus('Voice input is not supported in this browser');return}
 if(!recognition){
  recognition=new SpeechRecognition();
  recognition.lang=navigator.language||'en-US';
  recognition.continuous=false;
  recognition.interimResults=false;
  recognition.onstart=()=>{listening=true;updateMicrophoneButtons();setVoiceStatus('Listening… tap the microphone to stop')};
  recognition.onresult=event=>{
   const transcript=event.results?.[0]?.[0]?.transcript;
   if(transcript){document.querySelector('#message').value=transcript;document.querySelector('#composer').requestSubmit()}
  };
  recognition.onerror=event=>{listening=false;updateMicrophoneButtons();setVoiceStatus(event.error==='not-allowed'?'Microphone permission denied':`Voice input: ${event.error}`)};
  recognition.onend=()=>{listening=false;updateMicrophoneButtons();setVoiceStatus(voiceReplies?'Voice replies on':'Voice mode off')};
 }
 if(listening)recognition.stop();
 else recognition.start();
}
function updateMicrophoneButtons(){
 document.querySelectorAll('#voice-input,#mic-button').forEach(button=>button.setAttribute('aria-pressed',String(listening)));
}
function loadTurnstile(){
 if(window.turnstile)return Promise.resolve();
 if(!turnstileScriptPromise)turnstileScriptPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  script.async=true;
  script.defer=true;
  script.onload=resolve;
  script.onerror=()=>reject(new Error('Public chat verification could not load.'));
  document.head.append(script);
 });
 return turnstileScriptPromise;
}
async function getTurnstileToken(){
 if(!turnstileSiteKey)throw new Error('Public chat verification is not configured yet.');
 await loadTurnstile();
 document.querySelector('#turnstile-wrap').hidden=false;
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>finish(null,new Error('Verification timed out. Please try again.')),120000);
  const finish=(token,error)=>{
   clearTimeout(timer);
   turnstileWaiter=null;
   if(error)reject(error);else resolve(token);
  };
  turnstileWaiter={resolve:token=>finish(token),reject:error=>finish(null,error)};
  const options={
   sitekey:turnstileSiteKey,
   callback:token=>turnstileWaiter?.resolve(token),
   'error-callback':()=>turnstileWaiter?.reject(new Error('Verification failed. Please try again.')),
   'expired-callback':()=>turnstileWaiter?.reject(new Error('Verification expired. Please try again.'))
  };
  if(turnstileWidget===null)turnstileWidget=window.turnstile.render('#turnstile',options);
  else window.turnstile.reset(turnstileWidget);
 });
}
async function requestReply(message){
 if(publicApiBase){
  const turnstileToken=await getTurnstileToken();
  try{
   const response=await fetch(publicApiUrl('/api/public-chat'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message,turnstileToken})});
   const data=await response.json();
   if(!response.ok)throw new Error(data.error||'Virtuoso could not answer this request.');
   return data.reply;
  }finally{
   turnstileWaiter=null;
   if(turnstileWidget!==null)window.turnstile?.reset(turnstileWidget);
  }
 }
 if(!isLocalHost)throw new Error('The hosted AI service has not been configured. This site cannot reach your PC’s local Virtuoso.');
 const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message})});
 const data=await response.json();
 if(!response.ok)throw new Error(data.error||'Virtuoso could not answer this request.');
 return data.reply;
}
function bindVoiceControls(){
 document.querySelectorAll('#voice-mode,#voice-mode-chat').forEach(button=>button.addEventListener('click',()=>setVoiceMode(!voiceReplies)));
 document.querySelectorAll('#voice-input,#mic-button').forEach(button=>button.addEventListener('click',startVoiceInput));
}
document.querySelector('#composer').onsubmit=async e=>{
 e.preventDefault();const input=document.querySelector('#message');const message=input.value.trim();if(!message)return;
 document.querySelector('#welcome').style.display='none';
 chat.insertAdjacentHTML('beforeend',`<div class="bubble user">${escapeHtml(message)}</div>`);input.value='';
 try{
  const reply=await requestReply(message);
  if(typeof reply!=='string'||!reply.trim())throw new Error('Virtuoso returned an empty reply.');
  chat.insertAdjacentHTML('beforeend',`<div class="bubble assistant">${escapeHtml(reply)}</div>`);
  speakReply(reply);
 }catch(error){
  chat.insertAdjacentHTML('beforeend',`<div class="bubble assistant"><strong>${escapeHtml(error.message||'Virtuoso could not answer this request.')}</strong></div>`);
 }
 chat.scrollTop=chat.scrollHeight;
};
document.querySelector('#profile').onclick=async()=>{try{const d=await (await fetch('/api/profile')).json();document.querySelector('#chat').innerHTML=`<div class="bubble assistant"><strong>${escapeHtml(d.name||'Lulu')}</strong><br>${escapeHtml(d.note||'Personal assistant profile unavailable.')}</div>`}catch{document.querySelector('#chat').innerHTML='<div class="bubble assistant"><strong>Lulu</strong><br>A local personal-assistant profile is not available.</div>'}};
document.querySelector('#memory').onclick=async()=>{try{const d=await (await fetch('/api/history')).json();document.querySelector('#chat').innerHTML=d.reverse().map(x=>`<div class="bubble ${x.role==='user'?'user':'assistant'}">${escapeHtml(x.content)}</div>`).join('')}catch{document.querySelector('#chat').innerHTML='<div class="bubble assistant">No local conversation history is available.</div>'}};
function escapeHtml(v){const e=document.createElement('div');e.textContent=v;return e.innerHTML}
const date=document.querySelector('#date');
if(date)date.textContent=new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric'}).format(new Date()).toUpperCase();
document.querySelectorAll('[data-prompt]').forEach(button=>button.onclick=()=>{const input=document.querySelector('#message');input.value=button.dataset.prompt;input.focus();document.querySelector('#composer').requestSubmit();});
document.querySelector('#new-chat').onclick=()=>{chat.innerHTML='';document.querySelector('#welcome').style.display='';document.querySelector('#message').value='';document.querySelector('#message').focus()};
bindVoiceControls();
checkHostedService();
