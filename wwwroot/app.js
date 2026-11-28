const chat=document.querySelector('#chat');
document.querySelector('#composer').onsubmit=async e=>{
 e.preventDefault();const input=document.querySelector('#message');const message=input.value.trim();if(!message)return;
 chat.insertAdjacentHTML('beforeend',`<div class="bubble user">${escapeHtml(message)}</div>`);input.value='';
 try{
  const r=await fetch('http://127.0.0.1:5101/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message})});
  const d=await r.json();
  chat.insertAdjacentHTML('beforeend',`<div class="bubble assistant">${escapeHtml(d.reply||d.error||'I could not respond.')}</div>`);
 }catch{
  chat.insertAdjacentHTML('beforeend','<div class="bubble assistant"><strong>Local runtime not detected.</strong><br>Start Lulu and Virtuoso locally to enable real inference. This public page is a presentation interface and never pretends that an API response occurred.</div>');
 }
 chat.scrollTop=chat.scrollHeight;
};
document.querySelector('#profile').onclick=async()=>{try{const d=await (await fetch('http://127.0.0.1:5101/api/profile')).json();document.querySelector('#chat').innerHTML=`<div class="bubble assistant"><strong>${d.name||'Lulu'}</strong><br>${d.note||'Personal assistant profile unavailable.'}</div>`}catch{document.querySelector('#chat').innerHTML='<div class="bubble assistant"><strong>Lulu</strong><br>A local personal-assistant profile requires the Lulu runtime. No consciousness or independent human beliefs are claimed.</div>'}};
document.querySelector('#memory').onclick=async()=>{try{const d=await (await fetch('http://127.0.0.1:5101/api/history')).json();document.querySelector('#chat').innerHTML=d.reverse().map(x=>`<div class="bubble ${x.role==='user'?'user':'assistant'}">${escapeHtml(x.content)}</div>`).join('')}catch{document.querySelector('#chat').innerHTML='<div class="bubble assistant">No local conversation history is available.</div>'}};
function escapeHtml(v){const e=document.createElement('div');e.textContent=v;return e.innerHTML}
