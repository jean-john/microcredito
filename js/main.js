"use strict";
/* ---------- eventos ---------- */
document.addEventListener('click',e=>{const a=e.target.closest('a[data-m]');if(a){const m=MSGS[+a.dataset.m];if(m)mark(m,a.dataset.c)}},true);
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b||b.closest('#gate'))return;const a=ACT[b.dataset.act];if(!a)return;e.preventDefault();a(b.dataset.id,b)});
document.addEventListener('submit',e=>{const f=e.target.closest('form[data-f]');if(!f)return;e.preventDefault();const k=f.dataset.f,need=PERM[k]||'edit';
 if(need==='admin'&&!can('admin')||need==='edit'&&!can())return toast('Sem permissão para esta acção.',1);
 const fn=FORMS[k];if(fn)fn(Object.fromEntries(new FormData(f)),f)});
const SEARCH={qCli:'cli',qEmp:'emp',qPag:'pag',qPed:'ped',qAud:'aud'};
document.addEventListener('input',e=>{const t=e.target;
 if(SEARCH[t.id]){F[SEARCH[t.id]]=t.value;const p=t.selectionStart;render();const n=$('#'+t.id);if(n){n.focus();try{n.setSelectionRange(p,p)}catch(x){}}}
 else if(t.closest('#pedF'))simPed();
 else if(t.closest('#simF')){SIM[t.name]=+t.value;$('#simOut').innerHTML=simOut()}});
document.addEventListener('change',e=>{const t=e.target;
 if(t.id==='mPag'){F.pagM=t.value;render()}else if(t.id==='anPag'){F.pagAn=t.checked;render()}else if(t.id==='relM'){F.relM=t.value;render()}else if(t.id==='tAud'){F.audT=t.value;render()}
 else if(t.name==='loanId'&&t.closest('#pagF'))pagInfo(true);else if(t.closest('#pedF'))simPed()});
addEventListener('hashchange',()=>{if(!ME)return;closeMenu();if(ov.classList.contains('open')&&!QUEUE)close();render();scrollTo(0,0)});
$('#ubtn').addEventListener('click',e=>{e.preventDefault();ACT.menuUser('',$('#ubtn'))});
if(!navigator.onLine)$('#offline').hidden=false;
boot();
