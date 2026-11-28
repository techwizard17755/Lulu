const chat=document.querySelector('#chat');
let voiceReplies=false;
let recognition=null;
let listening=false;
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
function bindVoiceControls(){
 document.querySelectorAll('#voice-mode,#voice-mode-chat').forEach(button=>button.addEventListener('click',()=>setVoiceMode(!voiceReplies)));
 document.querySelectorAll('#voice-input,#mic-button').forEach(button=>button.addEventListener('click',startVoiceInput));
}
document.querySelector('#composer').onsubmit=async e=>{
 e.preventDefault();const input=document.querySelector('#message');const message=input.value.trim();if(!message)return;
 document.querySelector('#welcome').style.display='none';
 chat.insertAdjacentHTML('beforeend',`<div class="bubble user">${escapeHtml(message)}</div>`);input.value='';
 try{
  const r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message})});
  const d=await r.json();
  const reply=d.reply||d.error||'I could not respond.';
  chat.insertAdjacentHTML('beforeend',`<div class="bubble assistant">${escapeHtml(reply)}</div>`);
  if(d.reply)speakReply(d.reply);
 }catch{
  const error='Local runtime not detected. Start Lulu and Virtuoso locally to enable real inference.';
  chat.insertAdjacentHTML('beforeend',`<div class="bubble assistant"><strong>${escapeHtml(error)}</strong><br>This page does not pretend an API response occurred.</div>`);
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
