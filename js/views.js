"use strict";
/* ---------- páginas ---------- */
const saud=()=>{const h=new Date().getHours();return h<12?'Bom dia':h<18?'Boa tarde':'Boa noite'};
function relMensal(k){
 const ini=k+'-01',fim=endOfMonth(k),asOf=fim<TODAY?fim:TODAY;
 const des=db.loans.filter(l=>l.estado!=='cancelado'&&l.inicio>=ini&&l.inicio<=fim);
 const ps=db.pays.filter(p=>!p.anulado&&p.data>=ini&&p.data<=fim);
 let cap=0,jur=0;db.loans.forEach(l=>{const o=calc(l,fim);o.ps.forEach(p=>{if(p.data>=ini&&o.split[p.id]){cap+=o.split[p.id].cap;jur+=o.split[p.id].jur}})});
 const multas=sum(ps,p=>p.multa),taxas=sum(des,l=>l.valor*(+l.proc||0)/100);
 const cx=db.caixa.filter(x=>x.data>=ini&&x.data<=fim),desp=sum(cx.filter(x=>x.tipo==='despesa'),x=>x.valor),capIn=sum(cx.filter(x=>x.tipo==='capital'),x=>x.valor),ret=sum(cx.filter(x=>x.tipo==='retirada'),x=>x.valor);
 const cart=carteira(asOf),novos=db.clientes.filter(c=>c.criado>=ini&&c.criado<=fim).length;
 const peds=db.peds.filter(p=>p.criado&&p.criado.slice(0,10)>=ini&&p.criado.slice(0,10)<=fim);
 return{k,ini,fim,asOf,des,ps,cap:r2(cap),jur:r2(jur),multas,taxas,desp,capIn,ret,res:r2(jur+multas+taxas-desp),cart,novos,peds,caixa:caixaSaldo(asOf)}}
function relMensalHTML(R){return `
 <div class="kpis">${kpi('Desembolsado',mt0(sum(R.des,l=>l.valor)),R.des.length+' empréstimo(s)')}${kpi('Recebido',mt0(sum(R.ps,p=>p.valor)+R.multas),`${mt0(R.cap)} capital · ${mt0(R.jur)} juros`)}${kpi('Resultado do mês',mt0(R.res),'juros + multas + taxas − despesas',R.res>=0?'hl':'')}${kpi('Carteira no fim do mês',mt0(R.cart.cap),R.cart.n+' empréstimos activos')}${kpi('PAR30',pct(R.cart.par30),mt0(R.cart.par)+' com mais de 30 dias')}${kpi('Caixa no fim do mês',mt0(R.caixa))}</div>
 <div class="grid2"><div class="card"><h2>Conta de resultados</h2><table class="" style="font-size:14.5px"><tbody>
 <tr><td>Juros recebidos</td><td class="n">${mt(R.jur)}</td></tr><tr><td>Multas recebidas</td><td class="n">${mt(R.multas)}</td></tr><tr><td>Taxas de processamento</td><td class="n">${mt(R.taxas)}</td></tr>
 <tr><td>Despesas</td><td class="n ${R.desp?'red':''}">${R.desp?'−':''}${mt(R.desp)}</td></tr><tr><td><b>Resultado</b></td><td class="n"><b>${mt(R.res)}</b></td></tr>
 <tr><td class="mut">Capital devolvido pelos clientes</td><td class="n mut">${mt(R.cap)}</td></tr><tr><td class="mut">Capital investido pelos sócios</td><td class="n mut">${mt(R.capIn)}</td></tr><tr><td class="mut">Retiradas dos sócios</td><td class="n mut">${mt(R.ret)}</td></tr></tbody></table></div>
 <div class="card"><h2>Actividade</h2><table style="font-size:14.5px"><tbody>
 <tr><td>Novos clientes</td><td class="n">${R.novos}</td></tr><tr><td>Pedidos recebidos</td><td class="n">${R.peds.length}</td></tr>
 <tr><td>Pedidos aprovados / rejeitados</td><td class="n">${R.peds.filter(p=>['aprovado','desembolsado'].includes(p.estado)).length} / ${R.peds.filter(p=>p.estado==='rejeitado').length}</td></tr>
 <tr><td>Empréstimos desembolsados</td><td class="n">${R.des.length}</td></tr><tr><td>Pagamentos recebidos</td><td class="n">${R.ps.length}</td></tr>
 <tr><td>Empréstimos em atraso (fim do mês)</td><td class="n">${R.cart.nAtr}</td></tr><tr><td>Valor vencido por pagar</td><td class="n">${mt(R.cart.venc)}</td></tr></tbody></table></div></div>
 <div class="card flush"><h2>Desembolsos do mês</h2>${tbl([['Nº'],['Cliente'],['Data'],['Valor','n'],['Por']],R.des.map(l=>`<tr><td>${esc(l.num)}</td><td>${esc(cli(l.clienteId).nome)}</td><td>${fd(l.inicio)}</td><td class="n">${mt(l.valor)}</td><td>${esc(usr(l.por))}</td></tr>`),'Nenhum desembolso neste mês.')}</div>
 <div class="card flush"><h2>Pagamentos do mês</h2>${tbl([['Recibo'],['Data'],['Cliente'],['Método'],['Valor','n'],['Multa','n']],R.ps.slice().sort((a,b)=>a.data.localeCompare(b.data)).map(p=>{const l=loanBy(p.loanId)||{};return `<tr><td>${esc(p.num)}</td><td>${fd(p.data)}</td><td>${esc(cli(l.clienteId).nome)}</td><td>${esc(p.metodo)}</td><td class="n">${mt(p.valor)}</td><td class="n">${+p.multa?mt(p.multa):'—'}</td></tr>`}),'Nenhum pagamento neste mês.')}</div>`}
function extractoHTML(c){const ls=loansOf(c.id),s=score(c);
 return `<h1 style="margin-bottom:4px">Extracto de cliente</h1><p class="sub" style="margin-bottom:16px">${esc(c.nome)} · ${esc(c.tel)} ${c.doc?'· Doc. '+esc(c.doc):''}</p>
 <div class="kpis">${kpi('Classificação',s.cls+' · '+esc(s.label))}${kpi('Em dívida',mt(s.exp))}${kpi('Empréstimos',s.n+' ('+s.liq+' liquidados)')}${kpi('Pontualidade',s.pontual==null?'—':s.pontual+'%')}</div>
 ${ls.map(l=>{const o=st(l);return `<div class="card" style="margin-top:16px"><h2>${esc(l.num)} · ${mt(l.valor)} · ${EST[o.estado]}</h2><p class="small mut" style="margin:-8px 0 10px">Desembolso ${fd(l.inicio)} · ${l.taxa}% ao mês · ${l.n} prestações ${FREQ[l.freq].l.toLowerCase()}s · total ${mt(o.total)} · pago ${mt(o.pago)} · saldo ${mt(o.saldo)}</p>
 <table><thead><tr><th>#</th><th>Vencimento</th><th class="n">Prestação</th><th class="n">Pago</th><th>Pago em</th><th>Situação</th></tr></thead><tbody>${o.s.map(x=>`<tr><td>${x.k}</td><td>${fd(x.data)}</td><td class="n">${mt(x.total)}</td><td class="n">${mt(x.pago)}</td><td>${x.pagoEm?fd(x.pagoEm):'—'}</td><td>${x.falta<=0.009?(x.atraso>db.cfg.carencia?'Paga com '+x.atraso+' d de atraso':'Paga'):x.data<TODAY?'Em atraso ('+x.atraso+' d)':x.pago>0?'Parcial':'Por pagar'}</td></tr>`).join('')}</tbody></table></div>`}).join('')||'<p class="empty">Sem empréstimos.</p>'}`}

const V={
painel(al){const c=carteira(TODAY),m=ym(TODAY);
 const recM=sum(db.pays.filter(p=>!p.anulado&&ym(p.data)===m),p=>(+p.valor)+(+p.multa||0));
 const nCli=new Set(c.L.map(x=>x.l.clienteId)).size;
 const months=[];for(let i=-5;i<=6;i++)months.push(ym(addMonths(m+'-01',i)));
 const real={},prev={};db.pays.forEach(p=>{if(p.anulado)return;const k=ym(p.data);real[k]=(real[k]||0)+(+p.valor)+(+p.multa||0)});
 c.L.forEach(({o})=>o.s.forEach(x=>{if(x.falta>0.009){const k=x.data<TODAY?m:ym(x.data);prev[k]=(prev[k]||0)+x.falta}}));
 const it=months.map(k=>{const h=k<m?[{v:real[k]||0}]:k===m?[{v:prev[k]||0,c:'fut'},{v:real[k]||0}]:[{v:prev[k]||0,c:'fut'}];return{l:mlab(k),v:h.reduce((s,x)=>s+x.v,0),h,t:mlong(k)}});
 const mx=Math.max(1,...it.map(b=>b.v));
 const late=al.filter(a=>a.t==='atraso'),soon=al.filter(a=>a.t!=='atraso');
 const cls={};db.clientes.forEach(cl=>{if(loansOf(cl.id).some(l=>['emdia','atraso'].includes(st(l).estado))){const s=score(cl).cls;cls[s]=(cls[s]||0)+1}});
 const ncls=Object.values(cls).reduce((a,b)=>a+b,0);
 const pend=db.peds.filter(p=>p.estado==='pendente'),apr=db.peds.filter(p=>p.estado==='aprovado');
 const ini=!db.clientes.length&&!db.loans.length;
 return head(`${saud()}, ${esc(meU().nome.split(' ')[0])}`,`Situação a ${fd(TODAY)} · ${c.n} empréstimos activos${c.nAtr?` · <span class="red">${c.nAtr} em atraso</span>`:''}`,can()?'<button class="btn y" data-act="novoPed">Novo pedido</button><button class="btn g" data-act="novoPag">Registar pagamento</button>':'')+
 (ini?`<div class="note"><span><b>Para começar:</b> registe o capital inicial em Caixa, depois os clientes e os pedidos de crédito.${can('admin')?' Se usava a versão anterior, importe a cópia em Definições.':''}</span>${can('admin')?'<a class="btn s" href="#caixa">Ir para Caixa</a>':''}</div>`:'')+
 (can('admin')&&pend.length?`<div class="note"><span><b>${pend.length} pedido(s)</b> à espera de decisão.</span><a class="btn s" href="#pedidos">Ver pedidos</a></div>`:'')+
 (can()&&pendValid().total?`<div class="note"><span><b>${pendValid().total} validação(ões)</b> à espera: comprovativos, documentos, KYC ou contratos.</span><a class="btn s" href="#validacoes">Validar</a></div>`:'')+
 (apr.length&&can()?`<div class="note"><span><b>${apr.length} pedido(s) aprovado(s)</b> à espera de desembolso.</span><button class="btn s" data-act="fPedGo" data-id="aprovado">Desembolsar</button></div>`:'')+
 `<div class="kpis">${kpi('Capital em dívida',mt0(c.cap),c.n+' empréstimos','hl')}${kpi('Total a receber',mt0(c.saldo),'capital + juros')}${kpi('Vencido por pagar',mt0(c.venc),'PAR30: '+pct(c.par30),'',c.venc?'red':'')}${kpi('Recebido este mês',mt0(recM),mlong(m))}${kpi('Saldo em caixa',mt0(caixaSaldo()),'disponível para emprestar')}${kpi('Clientes activos',nCli,db.clientes.length+' registados')}</div>
 <div class="grid2 wl"><div class="card"><h2>Cobranças: recebido e previsto</h2>${bars(it,mx,'<div class="leg"><span><i></i>Recebido</span><span><i class="fut"></i>Previsto (o vencido conta no mês actual)</span></div>')}</div>
 <div class="card"><h2>Qualidade da carteira</h2><p class="small mut" style="margin:-8px 0 8px">Clientes com crédito activo, pela classificação</p>${['A','B','C','D','N'].map(k=>hbar(`<span class="tag ${k}">${k==='N'?'Novo':k}</span> <span class="small mut">${CLS[k]}</span>`,cls[k]||0,ncls,cls[k]||0,k==='A'||k==='B'?'var(--ok)':k==='C'?'var(--amb)':k==='D'?'var(--red)':'var(--mut)')).join('')}
 <p class="small" style="margin:14px 0 0">Carteira em risco (PAR30): <b class="${c.par30>5?'red':''}">${pct(c.par30)}</b>${c.par30>5?' — acima de 5%, atenção':''}</p></div></div>
 <div class="grid2"><div class="card"><h2>Em atraso</h2>${late.length?`<ul class="list">${late.slice(0,7).map(li).join('')}</ul>`:'<p class="empty">Nenhuma prestação em atraso.</p>'}</div>
 <div class="card"><h2>A vencer nos próximos ${db.cfg.aviso} dias</h2>${soon.length?`<ul class="list">${soon.slice(0,7).map(li).join('')}</ul>`:'<p class="empty">Nada a vencer nos próximos dias.</p>'}</div></div>`},

pedidos(){const q=F.ped.toLowerCase(),f=F.pedF;
 const L=db.peds.filter(p=>(f==='todos'||p.estado===f)&&(p.num+' '+cli(p.clienteId).nome).toLowerCase().includes(q)).sort((a,b)=>String(b.criado).localeCompare(String(a.criado)));
 const cnt=k=>db.peds.filter(p=>k==='todos'||p.estado===k).length;
 return head('Pedidos de crédito','Pedido → análise → aprovação por um administrador → desembolso.'+(db.cfg.quatroOlhos?' Regra dos quatro olhos activa.':''),can()?'<button class="btn y" data-act="novoPed">Novo pedido</button>':'')+
 `<div class="tools"><input type="search" id="qPed" placeholder="Procurar por nº ou cliente…" value="${esc(F.ped)}">${chips('fPed',f,[['pendente','Pendentes ('+cnt('pendente')+')'],['aprovado','Aprovados ('+cnt('aprovado')+')'],['desembolsado','Desembolsados ('+cnt('desembolsado')+')'],['rejeitado','Rejeitados ('+cnt('rejeitado')+')'],['todos','Todos ('+cnt('todos')+')']])}</div>
 <div class="card flush">${tbl([['Nº'],['Cliente'],['Classif.'],['Valor','n'],['Prestação','n'],['Alertas'],['Parecer'],['Estado'],['Data']],L.map(p=>{const R=riscoPedido(p),c=cli(p.clienteId);
  return `<tr class="cl" data-act="verPed" data-id="${p.id}"><td class="b">${esc(p.num)}</td><td>${esc(c.nome)}</td><td>${clsTag(c)}</td><td class="n">${mt(p.valor)}</td><td class="n">${mt(R.prest)}<br><span class="small mut">${FREQ[p.freq].l.toLowerCase()} × ${p.n}</span></td><td>${p.estado==='pendente'||p.estado==='aprovado'?(R.nRed?`<span class="tag red">${R.nRed} risco(s)</span>`:'<span class="tag ok">Sem riscos</span>'):''}</td><td>${p.parecer?`<span class="tag ${p.parecer==='favoravel'?'ok':'red'}">${p.parecer==='favoravel'?'Favorável':'Desfavorável'}</span>`:'<span class="mut small">—</span>'}</td><td>${tag(p.estado)}</td><td class="small">${fd(String(p.criado).slice(0,10))}<br><span class="mut">${esc(usr(p.por))}</span></td></tr>`}),'Nenhum pedido nesta lista.')}</div>`},

clientes(){const q=F.cli.toLowerCase(),f=F.cliF;
 const L=db.clientes.filter(c=>(c.nome+' '+c.tel+' '+c.actividade+' '+c.morada+' '+c.doc).toLowerCase().includes(q)).filter(c=>{const s=score(c);return f==='todos'||(f==='atraso'&&s.atrasoAgora>0)||(f==='bloq'&&c.bloqueado)||(f==='risco'&&['C','D'].includes(s.cls))||(f==='sem'&&!s.exp)}).sort((a,b)=>a.nome.localeCompare(b.nome));
 return head('Clientes',`${db.clientes.length} clientes registados`,can()?'<button class="btn y" data-act="novoCli">Novo cliente</button>':'')+
 `<div class="tools"><input type="search" id="qCli" placeholder="Procurar por nome, telefone, documento, negócio…" value="${esc(F.cli)}">${chips('fCli',f,[['todos','Todos'],['atraso','Com atraso'],['risco','Risco C/D'],['sem','Sem crédito activo'],['bloq','Bloqueados']])}</div>
 <div class="card flush">${tbl([['Cliente'],['Classificação'],['KYC'],['Negócio'],['Empréstimos','n'],['Em dívida','n'],['Limite','n']],L.map(c=>{const s=score(c),ls=loansOf(c.id);
 return `<tr class="cl" data-act="verCli" data-id="${c.id}"><td><b>${esc(c.nome)}</b><br><span class="small mut">${esc(c.tel)}</span></td><td>${clsTag(c)}${s.atrasoAgora?` <span class="small red">${s.atrasoAgora} d</span>`:''}</td><td>${kycTag(c)}</td><td>${esc(c.actividade)}${c.grupoId&&grupoOf(c.grupoId)?'<br><span class="small mut">'+esc(grupoOf(c.grupoId).nome)+'</span>':''}</td><td class="n">${ls.filter(l=>['emdia','atraso'].includes(st(l).estado)).length} / ${ls.length}</td><td class="n">${mt(s.exp)}</td><td class="n">${+c.limite?mt0(c.limite):'<span class="mut">—</span>'}</td></tr>`}),'Nenhum cliente encontrado.')}</div>`},

emprestimos(){const q=F.emp.toLowerCase(),f=F.empF;
 const L=db.loans.filter(l=>(l.num+' '+cli(l.clienteId).nome).toLowerCase().includes(q)&&(f==='todos'||st(l).estado===f)).sort((a,b)=>b.inicio.localeCompare(a.inicio));
 const cnt=k=>db.loans.filter(l=>k==='todos'||st(l).estado===k).length;
 return head('Empréstimos',`${mt0(sum(db.loans.filter(l=>l.estado!=='cancelado'),l=>l.valor))} desembolsados no total`,can()?'<button class="btn y" data-act="novoPed">Novo pedido</button>':'')+
 `<div class="tools"><input type="search" id="qEmp" placeholder="Procurar por nº ou cliente…" value="${esc(F.emp)}">${chips('fEmp',f,['todos','emdia','atraso','liquidado','cancelado'].map(k=>[k,(k==='todos'?'Todos':EST[k])+' ('+cnt(k)+')']))}</div>
 <div class="card flush">${tbl([['Nº'],['Cliente'],['Valor','n'],['Prestação','n'],['Pago'],['Próximo vencimento'],['Saldo','n'],['Estado']],L.map(l=>{const o=st(l);
 return `<tr class="cl" data-act="verEmp" data-id="${l.id}"><td class="b">${esc(l.num)}</td><td>${esc(cli(l.clienteId).nome)}</td><td class="n">${mt(l.valor)}</td><td class="n">${mt(o.prest)}<br><span class="small mut">${FREQ[l.freq].l.toLowerCase()} × ${l.n}</span></td><td><div class="bar"><i style="width:${o.pct}%"></i></div><span class="small mut">${Math.round(o.pct)}%</span></td><td>${o.prox&&o.estado!=='cancelado'?fd(o.prox.data)+(o.atraso>0?`<br><span class="small red">${o.atraso} dias de atraso</span>`:''):'—'}</td><td class="n">${mt(o.saldo)}</td><td>${tag(o.estado)}</td></tr>`}),'Nenhum empréstimo nesta lista.')}</div>`},

pagamentos(){const q=F.pag.toLowerCase(),months=[...new Set(db.pays.map(p=>ym(p.data)))].sort().reverse();
 const L=db.pays.filter(p=>{const l=loanBy(p.loanId)||{};return (F.pagAn||!p.anulado)&&(p.num+' '+(l.num||'')+' '+cli(l.clienteId).nome).toLowerCase().includes(q)&&(!F.pagM||ym(p.data)===F.pagM)}).sort((a,b)=>b.data.localeCompare(a.data)||String(b.num).localeCompare(String(a.num)));
 const ok=L.filter(p=>!p.anulado);
 return head('Pagamentos',`${ok.length} pagamentos · ${mt(sum(ok,p=>p.valor))} em prestações${sum(ok,p=>p.multa)?' + '+mt(sum(ok,p=>p.multa))+' em multas':''}`,can()?'<button class="btn g" data-act="novoComp">Carregar comprovativo</button><button class="btn y" data-act="novoPag">Registar pagamento</button>':'')+
 `<div class="tools"><input type="search" id="qPag" placeholder="Procurar por cliente, recibo ou empréstimo…" value="${esc(F.pag)}"><select id="mPag" style="width:auto">${opt([['','Todos os meses'],...months.map(k=>[k,mlong(k)])],F.pagM)}</select><label class="chk small"><input type="checkbox" id="anPag" ${F.pagAn?'checked':''}> Mostrar anulados</label></div>
 <div class="card flush">${tbl([['Recibo'],['Data'],['Cliente'],['Empréstimo'],['Método'],['Valor','n'],['Multa','n'],['Registado por']],L.map(p=>{const l=loanBy(p.loanId)||{};
 return `<tr class="cl ${p.anulado?'off':''}" data-act="verRec" data-id="${p.id}"><td class="b">${esc(p.num)}${p.anulado?' <span class="tag red" style="text-decoration:none">Anulado</span>':''}</td><td>${fd(p.data)}</td><td>${esc(cli(l.clienteId).nome)}</td><td>${esc(l.num||'')}</td><td>${esc(p.metodo)}${p.referencia?'<br><span class="small mut">'+esc(p.referencia)+'</span>':''}</td><td class="n">${mt(p.valor)}</td><td class="n">${+p.multa?mt(p.multa):'—'}</td><td>${esc(usr(p.por))}</td></tr>`}),'Nenhum pagamento encontrado.')}</div>`},

alertas(al){const g=[['atraso','Em atraso'],['hoje','Vencem hoje'],['breve',`Vencem nos próximos ${db.cfg.aviso} dias`]];
 const pend=al.filter(a=>!avisadoHoje(a.l,a.x.k)).length;
 return head(`${al.filter(a=>a.t==='atraso').length} em atraso · ${al.filter(a=>a.t!=='atraso').length} a vencer`,`Avise por WhatsApp, SMS ou email. O canal preferido de cada cliente aparece a preto. ${db.cfg.autoEmail?'O envio automático por email está ligado.':'Pode ligar o envio automático por email em Definições.'}`,pend&&can()?`<button class="btn y" data-act="fila">Avisar em sequência (${pend})</button>`:'')+
 g.map(([t,l])=>{const x=al.filter(a=>a.t===t);return `<div class="card flush" style="margin-bottom:18px"><h2>${l} <span class="mut">(${x.length})</span></h2>${tbl([['Cliente'],['Empréstimo'],['Vencimento'],['Em falta','n'],['Último aviso'],['Avisar']],x.map(a=>{const c=cli(a.l.clienteId),n=ultimo(a.l,a.x.k);
 return `<tr><td><b>${esc(c.nome)}</b><br><span class="small mut">${esc(c.tel)}${c.email?' · '+esc(c.email):''}</span></td><td><a href="#emprestimos" data-act="verEmp" data-id="${a.l.id}">${esc(a.l.num)}</a><br><span class="small mut">prestação ${a.x.k}/${a.l.n}</span></td><td>${fd(a.x.data)}${t==='atraso'?`<br><span class="small red">${a.d} dias</span>`:''}</td><td class="n">${mt(a.x.falta)}</td><td>${n?`${fd(n.t.slice(0,10))}<br><span class="small mut">${CAN[n.canal]||''}${n.automatico?' · auto':''}</span>`:'<span class="mut">Nunca</span>'}</td><td><div class="chips">${chans(mkMsg(t==='atraso'?'atraso':'lembrete',a.l,a.x),1)}</div></td></tr>`}),'Nada nesta lista.')}</div>`}).join('')+
 `<div class="card flush"><h2>Histórico de avisos</h2>${tbl([['Data'],['Cliente'],['Tipo'],['Canal'],['Enviado por']],db.notif.slice(0,50).map(n=>`<tr><td>${fdt(n.t)}</td><td>${esc(cli(n.c).nome)}</td><td>${TIPO[n.tipo]||esc(n.tipo)}${n.num?' · '+esc(n.num):''}</td><td>${CAN[n.canal]||esc(n.canal)}</td><td>${n.automatico?'Automático':esc(usr(n.por))}</td></tr>`),'Ainda não foi enviado nenhum aviso.')}</div>`},

relatorios(){const t=F.rel,k=F.relM||ym(TODAY);
 const months=[];for(let i=0;i<24;i++){const x=ym(addMonths(ym(TODAY)+'-01',-i));months.push(x)}
 let body='';
 if(t==='mensal'){const R=relMensal(k);body=`<div class="tools"><select id="relM" style="width:auto">${opt(months.map(x=>[x,mlong(x)]),k)}</select><button class="btn g" data-act="printRel">Imprimir / guardar PDF</button><button class="btn g" data-act="csvRel">Exportar para Excel</button></div>${relMensalHTML(R)}`}
 else if(t==='agentes'){const m=ym(TODAY),U=db.users.slice().sort((a,b)=>a.nome.localeCompare(b.nome));
  const rows=U.map(u=>{const ls=db.loans.filter(l=>l.por===u.id&&l.estado!=='cancelado'),act=ls.filter(l=>['emdia','atraso'].includes(st(l).estado)),cap=sum(act,l=>st(l).capDev),par=sum(act.filter(l=>st(l).atraso>30),l=>st(l).capDev);
   return{u,n:act.length,tot:ls.length,cap,venc:sum(act,l=>st(l).venc),par30:cap?par/cap*100:0,rec:sum(db.pays.filter(p=>!p.anulado&&p.por===u.id&&ym(p.data)===m),p=>(+p.valor)+(+p.multa||0)),peds:db.peds.filter(p=>p.por===u.id).length}}).filter(r=>r.tot||r.rec||r.peds);
  const mx=Math.max(1,...rows.map(r=>r.cap));
  body=`<div class="card flush" style="margin-bottom:18px">${tbl([['Pessoa'],['Pedidos feitos','n'],['Empréstimos','n'],['Carteira','n'],['Vencido','n'],['PAR30','n'],['Recebido este mês','n']],rows.map(r=>`<tr><td><b>${esc(r.u.nome)}</b><br><span class="small mut">${esc(r.u.papel)}</span></td><td class="n">${r.peds}</td><td class="n">${r.n} / ${r.tot}</td><td class="n">${mt0(r.cap)}</td><td class="n ${r.venc?'red':''}">${mt0(r.venc)}</td><td class="n ${r.par30>5?'red':''}">${pct(r.par30)}</td><td class="n">${mt0(r.rec)}</td></tr>`),'Ainda sem actividade por pessoa.')}</div>
  <div class="card"><h2>Carteira por pessoa</h2>${rows.map(r=>hbar(esc(r.u.nome.split(' ')[0]),r.cap,mx,mt0(r.cap))).join('')||'<p class="empty">—</p>'}</div>`}
 else if(t==='extractos'){body=`<div class="card"><h2>Extracto de um cliente</h2><p class="mut" style="margin-top:-6px">Todos os empréstimos, prestações e pagamentos, pronto a imprimir ou enviar em PDF.</p><div class="acts"><select id="extCli" style="width:auto;min-width:260px">${opt(db.clientes.slice().sort((a,b)=>a.nome.localeCompare(b.nome)).map(c=>[c.id,c.nome]),'')}</select><button class="btn" data-act="printExt">Imprimir / PDF</button></div></div>`}
 else if(t==='provisoes')body=relProvisoes();
 else if(t==='fecho')body=relFecho();
 else{body=`<div class="card"><h2>Exportar para Excel</h2><p class="mut" style="margin-top:-6px">Ficheiros CSV que abrem directamente no Excel (separador “;”).</p><div class="acts">${[['clientes','Clientes'],['emprestimos','Empréstimos'],['prestacoes','Todas as prestações'],['pagamentos','Pagamentos'],['caixa','Movimentos de caixa'],['pedidos','Pedidos de crédito']].map(([k,l])=>`<button class="btn g" data-act="exp" data-id="${k}">${l}</button>`).join('')}</div></div>`}
 return head('Relatórios','Relatório mensal, desempenho por pessoa, extractos de clientes e exportação.')+`<div class="tabs">${[['mensal','Relatório mensal'],['fecho','Fecho do dia'],['provisoes','Provisões (PAR)'],['agentes','Por pessoa'],['extractos','Extractos'],['exportar','Exportar']].map(([x,l])=>`<button class="${t===x?'on':''}" data-act="fRel" data-id="${x}">${l}</button>`).join('')}</div>${body}`},

caixa(){const M=[];db.caixa.forEach(k=>M.push({d:k.data,t:{capital:'Entrada de capital',despesa:'Despesa',retirada:'Retirada de sócio'}[k.tipo],desc:k.desc,v:k.tipo==='capital'?+k.valor:-k.valor,id:k.id,por:k.por}));
 db.loans.filter(l=>l.estado!=='cancelado').forEach(l=>{M.push({d:l.inicio,t:'Desembolso',desc:l.num+' — '+cli(l.clienteId).nome,v:-l.valor,por:l.por});if(+l.proc)M.push({d:l.inicio,t:'Taxa de processamento',desc:l.num,v:l.valor*l.proc/100,por:l.por})});
 db.pays.filter(p=>!p.anulado).forEach(p=>{const l=loanBy(p.loanId)||{};M.push({d:p.data,t:'Recebimento',desc:p.num+' — '+cli(l.clienteId).nome,v:(+p.valor)+(+p.multa||0),por:p.por})});
 M.sort((a,b)=>a.d.localeCompare(b.d));let s=0;M.forEach(x=>{s+=x.v;x.s=s});M.reverse();
 const tot=t=>sum(M.filter(x=>x.t===t),x=>Math.abs(x.v));
 return head(`Saldo em caixa: ${mt(caixaSaldo())}`,'Todo o dinheiro que entra e sai: capital dos sócios, desembolsos, recebimentos e despesas.',can('admin')?'<button class="btn y" data-act="novoMov">Novo movimento</button>':'')+
 `<div class="kpis">${kpi('Capital investido',mt0(tot('Entrada de capital')))}${kpi('Desembolsado',mt0(tot('Desembolso')))}${kpi('Recebido',mt0(tot('Recebimento')+tot('Taxa de processamento')))}${kpi('Despesas e retiradas',mt0(tot('Despesa')+tot('Retirada de sócio')))}</div>
 <div class="card flush">${tbl([['Data'],['Tipo'],['Descrição'],['Valor','n'],['Saldo','n'],['']],M.map(x=>`<tr><td>${fd(x.d)}</td><td>${x.t}</td><td>${esc(x.desc)}<br><span class="small mut">${esc(usr(x.por))}</span></td><td class="n ${x.v<0?'red':''}">${x.v<0?'−':'+'}${mt(Math.abs(x.v))}</td><td class="n">${mt(x.s)}</td><td>${x.id&&can('admin')?`<button class="btn s g" data-act="delMov" data-id="${x.id}">Apagar</button>`:''}</td></tr>`),'Sem movimentos. Comece por registar o capital inicial.')}</div>`},

projeccoes(){const m=ym(TODAY),A=activos(),P={};for(let i=0;i<12;i++)P[ym(addMonths(m+'-01',i))]={c:0,j:0};
 A.forEach(l=>st(l).s.forEach(x=>{if(x.falta>0.009){const k=x.data<TODAY?m:ym(x.data);if(P[k]){const f=x.falta/x.total;P[k].c+=x.capital*f;P[k].j+=x.juro*f}}}));
 const ks=Object.keys(P),mx=Math.max(1,...ks.map(k=>P[k].c+P[k].j)),tc=sum(ks,k=>P[k].c),tj=sum(ks,k=>P[k].j);
 const it=ks.map(k=>({l:mlab(k),v:P[k].c+P[k].j,t:mlong(k),h:[{v:P[k].j,c:'jur'},{v:P[k].c}]}));const g=SIM;
 return head(`${mt0(tc+tj)} a entrar nos próximos 12 meses`,`Prestações por cobrar dos empréstimos activos: ${mt0(tc)} de capital e ${mt0(tj)} de juros.`)+
 `<div class="card"><h2>Cobrança prevista por mês</h2>${bars(it,mx,'<div class="leg"><span><i></i>Capital</span><span><i class="jur"></i>Juros</span></div>')}</div>
 <div class="card"><h2>Simulador de crescimento do fundo</h2><p class="mut" style="margin-top:-6px">Estimativa: cada mês a carteira rende o juro, perde a parte em incumprimento e paga as despesas fixas; o lucro é reinvestido.</p>
 <form class="fg" id="simF" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr))"><div><label for="s1">Capital inicial (${esc(cur())})</label><input id="s1" name="c" type="number" min="0" step="any" value="${g.c}"></div><div><label for="s2">Juro médio (% ao mês)</label><input id="s2" name="r" type="number" min="0" step="any" value="${g.r}"></div><div><label for="s3">Incumprimento (% ao mês)</label><input id="s3" name="d" type="number" min="0" step="any" value="${g.d}"></div><div><label for="s4">Despesas fixas / mês</label><input id="s4" name="e" type="number" min="0" step="any" value="${g.e}"></div><div><label for="s5">Meses</label><input id="s5" name="n" type="number" min="1" max="60" value="${g.n}"></div></form>
 <div id="simOut">${simOut()}</div></div>`},

utilizadores(){const U=db.users.slice().sort((a,b)=>(a.activo-b.activo)||a.nome.localeCompare(b.nome)),pend=U.filter(u=>!u.activo).length;
 return head('Utilizadores','Administrador: tudo · Agente: clientes, pedidos, pagamentos e avisos · Consulta: só ver.'+(pend?` <span class="red">${pend} por aprovar.</span>`:''),can('admin')?'<button class="btn y" data-act="convidar">Convidar pessoa</button>':'')+
 `<div class="card flush" style="margin-bottom:18px">${tbl([['Nome'],['Email'],['Papel'],['Pagamentos','n'],['Estado'],['']],U.map(u=>`<tr><td><span style="display:inline-flex;gap:10px;align-items:center"><span class="av">${esc(initials(u.nome))}</span><b>${esc(u.nome)}</b>${u.id===meU().id?' <span class="mut small">(você)</span>':''}</span></td><td>${esc(u.email)}</td><td>${esc(u.papel)}</td><td class="n">${db.pays.filter(p=>p.por===u.id&&!p.anulado).length}</td><td>${u.activo?'<span class="tag ok">Activo</span>':'<span class="tag amb">Por aprovar</span>'}</td><td>${can('admin')?`<div class="chips">${!u.activo?`<button class="btn s" data-act="aprovarUsr" data-id="${u.id}">Aprovar</button>`:''}<button class="btn s g" data-act="editUsr" data-id="${u.id}">Editar</button></div>`:''}</td></tr>`))}</div>
 <div class="card"><h2>Registo de actividade</h2>${db.log.length?`<ul class="list">${db.log.slice(0,80).map(x=>`<li><div><b>${esc(x.a)}</b><span class="small mut">${esc(usr(x.por))}</span></div><span class="small mut" style="white-space:nowrap">${fdt(x.t)}</span></li>`).join('')}</ul>`:'<p class="empty">Sem actividade ainda.</p>'}</div>`},

auditoria(){if(!AUD.loaded&&!AUD.loading)loadAud();
 const T=[['','Todas as tabelas'],['clientes','Clientes'],['pedidos','Pedidos'],['emprestimos','Empréstimos'],['pagamentos','Pagamentos'],['caixa','Caixa'],['perfis','Utilizadores'],['config','Definições'],['documentos','Documentos']];
 const L=AUD.rows.filter(a=>(!F.audT||a.tabela===F.audT)&&(!F.aud||JSON.stringify(a).toLowerCase().includes(F.aud.toLowerCase())));
 return head('Auditoria','Cada alteração feita na base de dados, com quem, quando, o antes e o depois. Ninguém a pode apagar nem alterar.','<button class="btn g" data-act="audMais">Actualizar</button>')+
 `<div class="tools"><input type="search" id="qAud" placeholder="Procurar…" value="${esc(F.aud)}"><select id="tAud" style="width:auto">${opt(T,F.audT)}</select></div>
 <div class="card flush">${AUD.loading&&!AUD.rows.length?'<p class="empty">A carregar…</p>':tbl([['Quando'],['Quem'],['Tabela'],['Operação'],['O que mudou']],L.slice(0,300).map(a=>`<tr><td class="small">${fdt(a.t)}</td><td>${esc(usr(a.por))}</td><td>${esc(a.tabela)}</td><td><span class="tag ${a.operacao==='DELETE'?'red':a.operacao==='INSERT'?'ok':'amb'}">${({INSERT:'Criou',UPDATE:'Alterou',DELETE:'Apagou'})[a.operacao]||esc(a.operacao)}</span></td><td class="small">${audDiff(a)}</td></tr>`),'Sem registos.')}</div>`},

definicoes(){const c=db.cfg,dis=can('admin')?'':'disabled';
 return head('Definições','Valores por defeito, regras de risco e segurança, mensagens e cópias de segurança.')+
 `<form data-f="cfg"><fieldset style="border:0;padding:0;margin:0" ${dis}>
 <div class="card"><h2>Instituição e crédito</h2><div class="fg">
 <div><label>Nome da instituição</label><input name="nome" value="${esc(c.nome)}" required></div><div><label>Moeda</label><input name="moeda" value="${esc(c.moeda)}"></div>
 <div><label>Juro padrão (% ao mês)</label><input name="taxa" type="number" step="any" min="0" value="${c.taxa}"></div><div><label>Nº de prestações padrão</label><input name="n" type="number" min="1" value="${c.n}"></div>
 <div><label>Método padrão</label><select name="metodo">${opt(Object.entries(MET),c.metodo)}</select></div><div><label>Frequência padrão</label><select name="freq">${opt(Object.entries(FREQ).map(([k,v])=>[k,v.l]),c.freq)}</select></div>
 <div><label>Taxa de processamento (% do valor)</label><input name="proc" type="number" step="any" min="0" value="${c.proc}"></div><div><label>Multa por atraso (% da prestação em falta)</label><input name="multa" type="number" step="any" min="0" value="${c.multa}"></div>
 <div><label>Tolerância antes de contar atraso (dias)</label><input name="carencia" type="number" min="0" value="${c.carencia}"></div><div><label>Avisar com quantos dias de antecedência</label><input name="aviso" type="number" min="0" value="${c.aviso}"></div></div></div>
 <div class="card"><h2>Risco e segurança</h2><div class="fg">
 <div><label>Taxa de esforço máxima (% do rendimento mensal)</label><input name="esforcoMax" type="number" min="1" max="100" value="${c.esforcoMax}"><p class="hint">Prestações mensais ÷ rendimento. Acima disto, o pedido mostra um alerta.</p></div>
 <div><label>Terminar sessão após inactividade (minutos)</label><input name="sessaoMin" type="number" min="5" max="480" value="${c.sessaoMin}"></div>
 <div class="w"><label class="chk"><input type="checkbox" name="quatroOlhos" ${c.quatroOlhos?'checked':''}> Regra dos quatro olhos: quem faz um pedido não o pode aprovar</label><p class="hint">Recomendado: cada empréstimo passa sempre por duas pessoas.</p></div>
 <div class="w"><label class="chk"><input type="checkbox" name="exigirKyc" ${c.exigirKyc!==false?'checked':''}> Exigir KYC verificado para aprovar e desembolsar</label></div>
 <div class="w"><label class="chk"><input type="checkbox" name="exigirContrato" ${c.exigirContrato!==false?'checked':''}> Exigir contrato assinado e validado antes do desembolso</label></div>
 <div class="w"><label>Provisões por antiguidade do atraso (%)</label><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px">${BUCKETS.map((b,i)=>`<div><span class="small mut">${b[0]}</span><input name="prov${i}" type="number" min="0" max="100" step="any" value="${(c.provisoes||[])[i]??0}"></div>`).join('')}</div><p class="hint">Valores de exemplo: confirme com as normas do Banco de Moçambique para a sua licença.</p></div></div></div>
 <div class="card"><h2>Dados para o contrato</h2><div class="fg"><div><label>NUIT da instituição</label><input name="instNuit" value="${esc(c.instNuit)}"></div><div><label>Representante (nome e cargo)</label><input name="instRep" value="${esc(c.instRep)}" placeholder="Ex.: Jean Marie, sócio-gerente"></div><div><label>Sede / morada</label><input name="instMorada" value="${esc(c.instMorada)}"></div><div><label>Foro (cidade)</label><input name="foro" value="${esc(c.foro)}"></div></div></div>
 <div class="card"><h2>Mensagens aos clientes</h2><div class="fg">
 <div class="w"><label>Lembrete antes do vencimento</label><textarea name="tLemb">${esc(c.tLemb)}</textarea></div>
 <div class="w"><label>Aviso de atraso</label><textarea name="tAtr">${esc(c.tAtr)}</textarea></div>
 <div class="w"><label>Pagamento recebido</label><textarea name="tPag">${esc(c.tPag)}</textarea></div>
 <div class="w"><label>Empréstimo aprovado</label><textarea name="tNovo">${esc(c.tNovo)}</textarea><p class="hint">Campos: {nome} {num} {inst} {valor} {data} {dias} {saldo} {montante} {total} {freq} {fim} {recibo} {inst_nome}</p></div>
 <div class="w"><label class="chk"><input type="checkbox" name="autoEmail" ${c.autoEmail?'checked':''}> Enviar emails automáticos aos clientes todas as manhãs</label><p class="hint">Lembrete ${c.aviso} dias antes e no próprio dia; aviso de atraso no 1.º dia depois da tolerância e depois de 7 em 7 dias. Só para clientes com email que aceitam avisos. Precisa da função de envio instalada (README).</p>
 ${can('admin')?'<div class="acts" style="margin-top:8px"><button type="button" class="btn s g" data-act="simular">Ver os envios de hoje</button><button type="button" class="btn s g" data-act="enviarAgora">Enviar agora</button></div>':''}</div></div></div>
 ${dis?'':'<div class="acts" style="margin-top:18px"><button class="btn">Guardar definições</button></div>'}</fieldset></form>
 <div class="card" style="margin-top:18px"><h2>Cópias de segurança e importação</h2><p class="mut" style="margin-top:-6px">No plano gratuito do Supabase não há cópias automáticas: descarregue uma cópia todas as semanas e guarde-a num local seguro.</p>
 <div class="acts"><button class="btn g" data-act="backup">Descarregar cópia completa</button>${can('admin')?'<button class="btn g" data-act="restaurar">Importar cópia</button>':''}</div></div>
 ${can('admin')?'<div class="card"><h2>Zona de cuidado</h2><p class="mut" style="margin-top:-6px">Apaga clientes, pedidos, empréstimos, pagamentos, caixa e avisos. Utilizadores, definições e auditoria ficam.</p><button class="btn d" data-act="limpar">Apagar todos os dados</button></div>':''}`},

conta(){const u=meU();if(!CONTA.loaded)loadConta();
 const f=CONTA.factor;
 return head('A minha conta',esc(u.email)+' · '+esc(u.papel))+`<div class="grid2">
 <div class="card"><h2>Perfil</h2><form data-f="perfil" class="fg"><div class="w"><label>Nome</label><input name="nome" required value="${esc(u.nome)}"></div><div class="w"><label>Telefone</label><input name="tel" value="${esc(u.tel)}"></div><div class="w"><button class="btn">Guardar</button></div></form></div>
 <div class="card"><h2>Palavra-passe</h2><form data-f="senha" class="fg"><div class="w"><label>Nova palavra-passe</label><input name="p1" type="password" minlength="10" required autocomplete="new-password"><p class="hint">Mínimo 10 caracteres, com letras e números.</p></div><div class="w"><label>Repita</label><input name="p2" type="password" minlength="10" required autocomplete="new-password"></div><div class="w"><button class="btn">Mudar palavra-passe</button></div></form></div></div>
 <div class="card"><h2>Verificação em dois passos (2FA)</h2>${!CONTA.loaded?'<p class="mut">A verificar…</p>':f?`<p><span class="tag ok">Activa</span> Além da palavra-passe, a entrada pede um código da sua aplicação de autenticação.</p><button class="btn d" data-act="mfaOff">Desactivar</button>`:
 `<p style="margin-top:0">Protege a conta mesmo que alguém descubra a palavra-passe. Use uma aplicação como Google Authenticator, Microsoft Authenticator ou Authy.${u.papel==='Administrador'?' <b>Muito recomendado para administradores.</b>':''}</p><div id="mfaBox"><button class="btn" data-act="mfaOn">Activar</button></div>`}</div>
 <div class="card"><h2>Sessão</h2><p class="mut" style="margin-top:-6px">A sessão termina sozinha após ${db.cfg.sessaoMin} minutos sem actividade.</p><button class="btn g" data-act="sair">Sair deste dispositivo</button></div>`}
};
let AUD={rows:[],loaded:false,loading:false};
async function loadAud(){AUD.loading=true;try{const {data,error}=await sb.from('auditoria').select('*').order('t',{ascending:false}).limit(1000);if(error)throw error;AUD.rows=data.map(a=>({...a,t:lt(a.t)}));AUD.loaded=true}catch(e){toast(errMsg(e),1);AUD.loaded=true}AUD.loading=false;if(route()==='auditoria')render()}
const HIDE=['id','criado','por','t'];
function audDiff(a){const b=a.antes||{},d=a.depois||{};const nm=(d.nome||b.nome||d.num||b.num||'');
 if(a.operacao==='INSERT')return `<b>${esc(nm)}</b>${d.valor?' · '+esc(mt(d.valor)):''}`;
 if(a.operacao==='DELETE')return `<b>${esc(nm)}</b> apagado`;
 const ch=Object.keys(d).filter(k=>!HIDE.includes(k)&&JSON.stringify(d[k])!==JSON.stringify(b[k]));
 return (nm?`<b>${esc(nm)}</b>: `:'')+ch.slice(0,6).map(k=>`${esc(k)}: <span class="mut">${esc(short(b[k]))}</span> → ${esc(short(d[k]))}`).join('; ')||'—'}
const short=v=>{const s=typeof v==='object'&&v!==null?JSON.stringify(v):String(v??'∅');return s.length>60?s.slice(0,57)+'…':s};
let CONTA={loaded:false,factor:null};
async function loadConta(){CONTA.loaded=false;try{const {data}=await sb.auth.mfa.listFactors();CONTA.factor=(data&&data.totp||[]).find(x=>x.status==='verified')||null}catch(e){}CONTA.loaded=true;if(route()==='conta')render()}
function li(a){const c=cli(a.l.clienteId);return `<li class="cl" data-act="verEmp" data-id="${a.l.id}"><div><b>${esc(c.nome)}</b><span class="small mut">${esc(a.l.num)} · prestação ${a.x.k}/${a.l.n} · ${a.t==='atraso'?`<span class="red">${a.d} dias de atraso</span>`:a.t==='hoje'?'vence hoje':'vence '+fd(a.x.data)}</span></div><span class="n"><b>${mt(a.x.falta)}</b></span></li>`}
let SIM={c:0,r:0,d:2,e:3000,n:12};
function initSim(){SIM={c:Math.round(carteira(TODAY).cap+caixaSaldo()),r:+db.cfg.taxa||10,d:2,e:3000,n:12}}
function simOut(){const g=SIM;let c=+g.c||0;const rows=[],n=Math.min(60,Math.max(1,+g.n||12));
 for(let i=1;i<=n;i++){const j=c*(+g.r||0)/100,p=c*(+g.d||0)/100,l=j-p-(+g.e||0);c=Math.max(0,c+l);rows.push({i,j,p,l,c})}
 const mx=Math.max(1,...rows.map(x=>x.c)),start=+g.c||0,step=Math.ceil(n/12),last=rows[rows.length-1];
 const it=rows.filter((x,i)=>(i+1)%step===0||i===rows.length-1).map(x=>({l:'M'+x.i,v:x.c,t:'Mês '+x.i,h:[{v:x.c}]}));
 return `<div class="sim" style="margin:4px 0 18px"><div><span>Capital ao fim de ${n} meses</span><b>${mt0(last.c)}</b></div><div><span>Crescimento</span><b class="${last.c>=start?'ok':'red'}">${start?pct((last.c/start-1)*100):'0%'}</b></div><div><span>Lucro médio mensal</span><b>${mt0(sum(rows,x=>x.l)/n)}</b></div></div>${bars(it,mx)}
 <details style="margin-top:14px"><summary>Ver mês a mês</summary><div class="tw"><table><thead><tr><th>Mês</th><th class="n">Juros</th><th class="n">Perdas</th><th class="n">Lucro</th><th class="n">Capital</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${x.i}</td><td class="n">${mt0(x.j)}</td><td class="n">${mt0(x.p)}</td><td class="n ${x.l<0?'red':''}">${mt0(x.l)}</td><td class="n"><b>${mt0(x.c)}</b></td></tr>`).join('')}</tbody></table></div></details>`}
