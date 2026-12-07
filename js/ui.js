"use strict";
/* ---------- navegação ---------- */
const NAV=[['painel','Painel'],['pedidos','Pedidos'],['validacoes','Validações'],['clientes','Clientes'],['emprestimos','Empréstimos'],['pagamentos','Pagamentos'],['alertas','Alertas'],['relatorios','Relatórios']];
const MORE=[['caixa','Caixa'],['grupos','Grupos solidários'],['projeccoes','Projecções'],['utilizadores','Utilizadores'],['auditoria','Auditoria','admin'],['definicoes','Definições']];
const ALLR=[...NAV,...MORE,['conta','A minha conta']];
const route=()=>{const h=location.hash.slice(1).split('/')[0];const r=ALLR.find(x=>x[0]===h);if(!r)return'painel';if(r[2]==='admin'&&!can('admin'))return'painel';return h};
let F={cli:'',cliF:'todos',emp:'',empF:'todos',pag:'',pagM:'',pagAn:false,ped:'',pedF:'pendente',rel:'mensal',relM:'',aud:'',audT:''};

function render(){if(!ME)return;MSGS=[];
 const r=route(),al=alertas(),nA=al.filter(a=>a.t!=='breve').length,nP=db.peds.filter(p=>p.estado==='pendente').length,nAp=db.peds.filter(p=>p.estado==='aprovado').length;
 $('#brandname').innerHTML=esc(db.cfg.nome.replace(/^JJ\s*/,''))||'Microcrédito';
 const nV=pendValid().total;const badge=k=>k==='validacoes'&&nV?`<span class="bdg y">${nV}</span>`:k==='alertas'&&nA?`<span class="bdg">${nA}</span>`:k==='pedidos'&&(nP+nAp)?`<span class="bdg y">${nP+nAp}</span>`:'';
 const moreOn=MORE.some(m=>m[0]===r);
 $('#nav').innerHTML=NAV.map(([k,l])=>`<a href="#${k}" class="${k===r?'on':''}" ${k===r?'aria-current="page"':''}>${l}${badge(k)}</a>`).join('')+
  `<button class="more ${moreOn?'on':''}" data-act="menuMais" aria-haspopup="true" style="${moreOn?'color:var(--ink)':''}">${moreOn?esc(MORE.find(m=>m[0]===r)[1]):'Mais'} ▾</button>`;
 $('#ubtn').innerHTML=`<span class="av">${esc(initials(meU().nome))}</span><span>${esc(meU().nome)}</span>`;
 const ro=meU().papel==='Consulta'?'<div class="note"><span>A sua conta tem acesso apenas de consulta.</span></div>':'';
 $('#main').innerHTML=ro+V[r](al);
 document.title=(ALLR.find(x=>x[0]===r)||[0,''])[1]+' · '+db.cfg.nome}
function softRender(){if(QUEUE||$('#app').hidden)return;const a=document.activeElement,id=a&&a.id,pos=a&&a.selectionStart;render();
 if(id&&!ov.contains(a)){const n=document.getElementById(id);if(n&&n!==a){n.focus();try{n.setSelectionRange(pos,pos)}catch(e){}}}
 if(ov.classList.contains('open')&&md._refresh)try{md._refresh()}catch(e){}}

function popMenu(anchor,html){closeMenu();const m=document.createElement('div');m.className='menu';m.id='popmenu';m.innerHTML=html;document.body.appendChild(m);
 const r=anchor.getBoundingClientRect();m.style.top=(r.bottom+6)+'px';const w=m.offsetWidth;m.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+'px';
 setTimeout(()=>{const f=m.querySelector('a,button');if(f)f.focus()},10)}
function closeMenu(){const m=$('#popmenu');if(m)m.remove()}
document.addEventListener('click',e=>{if(!e.target.closest('#popmenu,[data-act=menuMais],#ubtn'))closeMenu()});

/* ---------- janelas, avisos, cópia, ficheiros ---------- */
const ov=$('#ov'),md=$('#md');
function modal(title,body,wide){md.className='md'+(wide?' wide':'');md._refresh=null;md._reauth=null;md._ok=null;
 md.innerHTML=`<div class="mdh"><h2>${title}</h2><button class="x" data-act="close" aria-label="Fechar">×</button></div>${body}`;ov.classList.add('open');
 setTimeout(()=>{const f=md.querySelector('input:not([type=hidden]):not([type=checkbox]),select,textarea');if(f&&!('ontouchstart' in window))f.focus()},30)}
function close(){const q=QUEUE;QUEUE=null;ov.classList.remove('open');md.innerHTML='';md._refresh=null;if(q)render()}
ov.addEventListener('click',e=>{if(e.target===ov)close()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if($('#popmenu'))closeMenu();else if(ov.classList.contains('open'))close()}});
function toast(t,err){const x=$('#toast');x.textContent=t;x.className=err?'err on':'on';clearTimeout(x._t);x._t=setTimeout(()=>x.className=err?'err':'',err?6000:3400)}
async function copy(t){try{await navigator.clipboard.writeText(t);toast('Copiado.')}catch(e){modal('Copiar texto',`<p class="mut">Seleccione e copie o texto abaixo.</p><textarea style="min-height:240px" readonly>${esc(t)}</textarea>`);const a=md.querySelector('textarea');a.focus();a.select()}}
function download(name,text,type){const b=new Blob([text],{type:type||'text/plain;charset=utf-8'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
function csv(rows){const q=v=>{if(typeof v==='number')return String(r2(v)).replace('.',',');const s=String(v??'');return /[;"\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};return '﻿'+rows.map(r=>r.map(q).join(';')).join('\r\n')}
function printDoc(title,html){$('#print').innerHTML=`<div class="phead">${SYM('#121212').replace('class="sym"','class="sym" style="width:34px;height:34px"')}<div style="text-align:right"><b>${esc(db.cfg.nome)}</b><br><span style="font-size:9pt">${esc(title)} · emitido a ${fd(TODAY)} por ${esc(meU().nome)}</span></div></div>${html}`;setTimeout(()=>window.print(),60)}
function confirmBox(t,txt,btn,fn){modal(t,`<p style="margin-top:0">${txt}</p><div class="acts" style="margin-top:18px"><button class="btn d" data-act="ok">${btn}</button><button class="btn g" data-act="close">Voltar</button></div>`);md._ok=fn}
function askText(t,label,btn,fn,req){modal(t,`<form data-f="ask"><label class="lbl" for="askv">${label}</label><textarea id="askv" name="v" ${req?'required':''}></textarea><div class="acts" style="margin-top:16px"><button class="btn">${btn}</button><button type="button" class="btn g" data-act="close">Voltar</button></div></form>`);md._ask=fn}

/* ---------- peças de interface ---------- */
const opt=(arr,v)=>arr.map(([k,l])=>`<option value="${esc(k)}" ${String(v)===String(k)?'selected':''}>${esc(l)}</option>`).join('');
const tag=e=>`<span class="tag ${e}">${EST[e]||PEST[e]||e}</span>`;
const kpi=(l,v,e,cl,bc)=>`<div class="kpi ${cl||''}"><span>${l}</span><b class="${bc||''}">${v}</b>${e?`<em>${e}</em>`:''}</div>`;
const head=(t,sub,acts)=>`<div class="head"><div><h1>${t}</h1>${sub?`<p class="sub">${sub}</p>`:''}</div>${acts?`<div class="acts">${acts}</div>`:''}</div>`;
const tbl=(cols,rows,empty,cls)=>rows.length?`<div class="tw"><table class="${cls===undefined?'stack':cls}"><thead><tr>${cols.map(c=>`<th class="${c[1]||''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`:`<p class="empty">${empty||'Nada para mostrar.'}</p>`;
const bars=(items,mx,leg)=>`<div class="cols">${items.map(b=>`<div class="col" title="${esc(b.t)}: ${esc(mt0(b.v))}"><small>${b.v>0?esc(kfmt(b.v)):''}</small>${b.h.map(h=>`<i class="${h.c||''}" style="height:${mx?Math.max(.5,h.v/mx*100):0}%"></i>`).join('')}</div>`).join('')}</div><div class="labs">${items.map(b=>`<span>${esc(b.l)}</span>`).join('')}</div>${leg||''}`;
const hbar=(l,v,mx,txt,color)=>`<div class="hrow"><span>${l}</span><div class="bar"><i style="width:${mx?Math.max(1,v/mx*100):0}%;${color?'background:'+color:''}"></i></div><b class="n">${txt}</b></div>`;
const chips=(act,cur,items)=>`<div class="chips">${items.map(([k,l])=>`<button class="chip ${cur===k?'on':''}" data-act="${act}" data-id="${k}">${l}</button>`).join('')}</div>`;
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;const t=c.closest('table');c.dataset.l=t&&t.rows[0].cells[i]?t.rows[0].cells[i].textContent:''}}).observe(document.body,{childList:true,subtree:true});
