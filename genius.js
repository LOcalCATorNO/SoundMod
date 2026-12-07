// Import visible lyrics only at the user's request; no background scraping or access bypass.
(async()=>{
 if(!/lyrics$/i.test(location.pathname))return;
 let pending;try{pending=await chrome.runtime.sendMessage({type:'genius-pending'});if(!pending?.ok){await new Promise(r=>setTimeout(r,700));pending=await chrome.runtime.sendMessage({type:'genius-pending'});}}catch{return;}
 if(!pending?.ok)return;
 const host=document.createElement('div');host.style.cssText='position:fixed;bottom:24px;right:24px;z-index:2147483647';const shadow=host.attachShadow({mode:'closed'});const b=document.createElement('button');b.style.cssText='background:#181818;color:white;border:1px solid #ffffff50;border-radius:20px;padding:14px 20px;font:600 14px system-ui;cursor:pointer;box-shadow:0 6px 24px #0005';b.textContent='SoundMod · Перенести текст';shadow.append(b);document.body.append(host);
 b.onclick=async()=>{const selection=window.getSelection()?.toString().trim();const text=selection||[...document.querySelectorAll('[data-lyrics-container="true"]')].map(e=>e.innerText.trim()).filter(Boolean).join('\n\n');if(!text){b.textContent='Выдели текст песни и нажми снова';return;}b.disabled=true;try{const r=await chrome.runtime.sendMessage({type:'genius-import',text});if(!r?.ok)throw Error(r?.error||'Ошибка');b.textContent='Текст добавлен';}catch(e){b.textContent=e.message;b.disabled=false;}};
})();
