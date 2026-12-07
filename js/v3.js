"use strict";
/* =====================================================================
   Versão 3: KYC, validações, contrato, comprovativos, recibo festivo,
   grupos solidários, provisões e fecho diário
   ===================================================================== */
const KYCE={incompleto:'Incompleto',pendente:'Por verificar',verificado:'Verificado',devolvido:'Devolvido'};
const DOCE={pendente:'Por validar',validado:'Validado',devolvido:'Devolvido'};
const CONTE={por_emitir:'Por emitir',emitido:'Emitido, à espera do assinado',carregado:'Assinado, por validar',validado:'Validado',devolvido:'Devolvido'};
const kycTag=c=>{const e=c.kycEstado||'incompleto';return `<span class="tag ${e==='verificado'?'ok':e==='devolvido'?'red':e==='pendente'?'amb':''}">KYC · ${KYCE[e]}</span>`};
const docTag=d=>`<span class="tag ${d.estado==='validado'?'ok':d.estado==='devolvido'?'red':'amb'}">${DOCE[d.estado||'pendente']}</span>`;
const posso_validar=autor=>can('admin')||(can()&&autor!==meU().id);
const digits=s=>String(s||'').replace(/\D/g,'');
const telOk=t=>/^(258)?8[2-7]\d{7}$/.test(digits(t));
const docsOf=(cid,tipo)=>db.docs.filter(d=>d.clienteId===cid&&(!tipo||(tipo instanceof RegExp?tipo.test(d.tipo):d.tipo===tipo)));

/* ---------- verificações automáticas ---------- */
function kycChecks(c){const R=[],add=(s,t)=>R.push([s,t]),others=db.clientes.filter(x=>x.id!==c.id);
 const age=c.nascimento?diff(TODAY,c.nascimento)/365.25:null;
 add(c.nome&&c.nome.trim().split(/\s+/).length>=2?'ok':'fail','Nome completo (nome e apelido)');
 if(!c.doc)add('fail','Número do BI em falta');else add(/^\d{12}[A-Z]$/i.test(c.doc.replace(/\s/g,''))?'ok':'warn','Formato do BI ('+c.doc+')'+(/^\d{12}[A-Z]$/i.test(c.doc.replace(/\s/g,''))?'':' — esperado 12 algarismos e 1 letra'));
 if(c.docValidade)add(c.docValidade>=TODAY?'ok':'fail','Validade do BI: '+fd(c.docValidade)+(c.docValidade<TODAY?' — caducado':''));else add('warn','Validade do BI não registada');
 if(age==null)add('warn','Data de nascimento não registada');else add(age>=18?'ok':'fail',age>=18?`Maior de idade (${Math.floor(age)} anos)`:'Menor de idade');
 if(c.nuit)add(/^\d{9}$/.test(digits(c.nuit))?'ok':'warn','NUIT'+(/^\d{9}$/.test(digits(c.nuit))?'':' — esperado 9 algarismos'));else add('warn','NUIT não registado');
 add(telOk(c.tel)?'ok':'fail',c.tel?'Telefone '+c.tel+(telOk(c.tel)?'':' — número moçambicano inválido'):'Telefone em falta');
 const dup=(k,l)=>{if(!c[k])return;const o=others.find(x=>x[k]&&digits(x[k])===digits(c[k])&&digits(c[k]).length>=6);if(o)add('fail',`${l} igual ao de ${o.nome}`)};
 dup('doc','BI');dup('nuit','NUIT');dup('tel','Telefone');
 const st=(re,l,req)=>{const ds=docsOf(c.id,re);if(ds.some(d=>d.estado==='validado'))add('ok',l+' validado');else if(ds.some(d=>(d.estado||'pendente')==='pendente'))add('warn',l+' carregado, por validar');else if(ds.some(d=>d.estado==='devolvido'))add(req?'fail':'warn',l+' devolvido — carregar de novo');else add(req?'fail':'warn',l+' em falta')};
 st(/^BI/,'Foto do BI',1);st('Foto do cliente','Foto do cliente',1);st('Comprovativo de residência','Comprovativo de residência',0);
 add(c.referenciaNome&&c.referenciaTel?'ok':'warn','Referência comunitária'+(c.referenciaNome?': '+c.referenciaNome:' em falta'));
 add(c.morada?'ok':'warn','Morada'+(c.morada?'':' em falta'));
 return{R,nFail:R.filter(x=>x[0]==='fail').length,nWarn:R.filter(x=>x[0]==='warn').length}}
function compChecks(k,exceptId){const R=[],add=(s,t)=>R.push([s,t]),l=loanBy(k.loanId||k.emprestimoId);
 if(!l){add('fail','Empréstimo não encontrado');return{R,nFail:1}}
 const o=st(l),c=cli(l.clienteId);
 add(['emdia','atraso'].includes(o.estado)?'ok':'fail','Empréstimo '+l.num+' '+(['emdia','atraso'].includes(o.estado)?'activo':EST[o.estado].toLowerCase()));
 const v=+k.valor||0;add(v>0&&v<=o.saldo+0.01?'ok':'fail',v>o.saldo+0.01?`Valor ${mt(v)} maior do que a dívida (${mt(o.saldo)})`:`Valor ${mt(v)} dentro da dívida (${mt(o.saldo)})`);
 const due=o.venc>0?o.venc:o.prox?o.prox.falta:0;if(v>0&&due&&Math.abs(v-due)>0.01)add('warn',`Valor diferente do esperado (${mt(due)})`);else if(v>0)add('ok','Valor igual ao esperado');
 if(!k.data)add('fail','Data em falta');else{add(k.data<=TODAY?'ok':'fail',k.data<=TODAY?'Data '+fd(k.data):'Data no futuro');if(k.data<l.inicio)add('fail','Data anterior ao desembolso')}
 const ref=String(k.referencia||'').trim();
 if(k.metodo!=='Dinheiro'){if(!ref)add('fail','Referência da transacção em falta');else{add(/^[A-Z0-9.\-]{6,24}$/i.test(ref)?'ok':'warn','Referência '+ref+(/^[A-Z0-9.\-]{6,24}$/i.test(ref)?'':' — formato invulgar'));
  const up=ref.toUpperCase(),p=db.pays.find(x=>!x.anulado&&String(x.referencia||'').toUpperCase()===up),q=db.comps.find(x=>x.id!==exceptId&&x.estado!=='devolvido'&&String(x.referencia||'').toUpperCase()===up);
  if(p)add('fail',`Referência já usada no pagamento ${p.num}`);else if(q)add('fail',`Referência já usada no comprovativo ${q.num}`);else add('ok','Referência nunca usada')}}
 if(k.origem){const d=digits(k.origem).slice(-9),own=[c.tel,c.fiadorTel].map(x=>digits(x).slice(-9)).filter(Boolean);add(own.includes(d)?'ok':'warn','Número de origem '+k.origem+(own.includes(d)?' é do cliente ou do fiador':' não é do cliente nem do fiador'))}
 else if(k.metodo!=='Dinheiro')add('warn','Número de origem não indicado');
 add(k.caminho||k._file?'ok':'warn',k.caminho||k._file?'Imagem do comprovativo anexada':'Sem imagem do comprovativo');
 return{R,nFail:R.filter(x=>x[0]==='fail').length,nWarn:R.filter(x=>x[0]==='warn').length}}
const checksHTML=ch=>`<ul class="flags">${ch.R.map(([s,t])=>`<li class="${s==='fail'?'red':s==='warn'?'amb':'ok'}">${esc(t)}</li>`).join('')}</ul>`;
function pendValid(){const docs=db.docs.filter(d=>(d.estado||'pendente')==='pendente'),comps=db.comps.filter(k=>k.estado==='pendente'),kyc=db.clientes.filter(c=>c.kycEstado==='pendente'),conts=db.peds.filter(p=>p.estado==='aprovado'&&p.contratoEstado==='carregado');
 return{docs,comps,kyc,conts,total:docs.length+comps.length+kyc.length+conts.length}}

/* ---------- grupos solidários ---------- */
const grupoOf=id=>db.grupos.find(g=>g.id===id);
const membros=gid=>db.clientes.filter(c=>c.grupoId===gid);
function grupoRisco(gid){const ms=membros(gid),late=ms.filter(c=>score(c).atrasoAgora>(+db.cfg.carencia||0));return{ms,late,exp:sum(ms,c=>score(c).exp),bloq:late.length>0}}

/* ---------- provisões e fecho ---------- */
const BUCKETS=[['Em dia',0,0],['1 a 30 dias',1,30],['31 a 60 dias',31,60],['61 a 90 dias',61,90],['91 a 180 dias',91,180],['Mais de 180 dias',181,1e9]];
function aging(asOf){const c=carteira(asOf),pr=(db.cfg.provisoes||[0,5,25,50,75,100]).map(Number);
 const B=BUCKETS.map(([l,a,b],i)=>{const L=c.L.filter(x=>{const d=x.o.atraso>(+db.cfg.carencia||0)?x.o.atraso:0;return d>=a&&d<=b});const cap=sum(L,x=>x.o.capDev);return{l,n:L.length,cap,pct:pr[i]||0,prov:r2(cap*(pr[i]||0)/100)}});
 return{B,cap:c.cap,prov:sum(B,b=>b.prov),par30:c.par30}}
function fecho(d){const ps=db.pays.filter(p=>!p.anulado&&p.data===d),ls=db.loans.filter(l=>l.estado!=='cancelado'&&l.inicio===d),cx=db.caixa.filter(x=>x.data===d);
 const by=(arr,f,v)=>{const o={};arr.forEach(x=>{const k=f(x);o[k]=(o[k]||0)+v(x)});return o};
 return{ps,ls,cx,porMetodo:by(ps,p=>p.metodo,p=>(+p.valor)+(+p.multa||0)),porPessoa:by(ps,p=>usr(p.por),p=>(+p.valor)+(+p.multa||0)),desemb:by(ls,l=>l.desembMetodo||'Dinheiro',l=>+l.valor),
  entra:sum(ps,p=>(+p.valor)+(+p.multa||0))+sum(ls,l=>l.valor*(+l.proc||0)/100)+sum(cx.filter(x=>x.tipo==='capital'),x=>x.valor),sai:sum(ls,l=>l.valor)+sum(cx.filter(x=>x.tipo!=='capital'),x=>x.valor),saldo:caixaSaldo(d)}}

/* ---------- páginas novas ---------- */
V.validacoes=function(){const P=pendValid(),rec=[...db.docs.filter(d=>d.estado==='devolvido'),...db.comps.filter(k=>k.estado==='devolvido')].sort((a,b)=>String(b.validadoEm||b.decididoEm||'').localeCompare(String(a.validadoEm||a.decididoEm||''))).slice(0,12);
 return head(P.total?`${P.total} validação(ões) à espera`:'Tudo validado','Comprovativos, documentos, KYC e contratos passam por uma verificação automática e depois por uma pessoa. Quem carregou não valida o próprio trabalho (salvo administradores). O que tiver irregularidades é devolvido com o motivo.',can()?'<button class="btn y" data-act="novoComp">Carregar comprovativo</button>':'')+
 `<div class="card flush" style="margin-bottom:18px"><h2>Comprovativos de pagamento <span class="mut">(${P.comps.length})</span></h2>${tbl([['Nº'],['Cliente'],['Empréstimo'],['Valor','n'],['Método'],['Referência'],['Verificação'],['Carregado por']],P.comps.map(k=>{const l=loanBy(k.emprestimoId)||{},ch=compChecks({...k,loanId:k.emprestimoId},k.id);
  return `<tr class="cl" data-act="verComp" data-id="${k.id}"><td class="b">${esc(k.num)}</td><td>${esc(cli(l.clienteId).nome)}</td><td>${esc(l.num||'')}</td><td class="n">${mt(k.valor)}</td><td>${esc(k.metodo)}</td><td>${esc(k.referencia)||'—'}</td><td>${ch.nFail?`<span class="tag red">${ch.nFail} irregularidade(s)</span>`:ch.nWarn?`<span class="tag amb">${ch.nWarn} aviso(s)</span>`:'<span class="tag ok">Tudo certo</span>'}</td><td class="small">${esc(usr(k.por))}<br><span class="mut">${fdt(k.criado)}</span></td></tr>`}),'Nenhum comprovativo à espera.')}</div>
 <div class="grid2"><div class="card"><h2>Documentos por validar <span class="mut">(${P.docs.length})</span></h2>${P.docs.length?`<ul class="list">${P.docs.map(d=>`<li><div><b>${esc(d.tipo)}</b><span class="small mut">${esc(cli(d.clienteId).nome)} · ${esc(usr(d.por))} · ${fdt(d.criado)}</span></div><div class="chips"><button class="btn s g" data-act="docOpen" data-id="${d.id}">Ver</button>${posso_validar(d.por)?`<button class="btn s" data-act="docOk" data-id="${d.id}">Validar</button><button class="btn s d" data-act="docNo" data-id="${d.id}">Devolver</button>`:'<span class="small mut">outra pessoa valida</span>'}</div></li>`).join('')}</ul>`:'<p class="empty">Nenhum documento à espera.</p>'}</div>
 <div class="card"><h2>KYC por verificar <span class="mut">(${P.kyc.length})</span></h2>${P.kyc.length?`<ul class="list">${P.kyc.map(c=>{const ch=kycChecks(c);return `<li class="cl" data-act="cliTab" data-id="${c.id}" data-k="kyc"><div><b>${esc(c.nome)}</b><span class="small mut">${ch.nFail?`<span class="red">${ch.nFail} em falta</span>`:'pronto a verificar'}${ch.nWarn?' · '+ch.nWarn+' aviso(s)':''}</span></div>${kycTag(c)}</li>`}).join('')}</ul>`:'<p class="empty">Nenhum KYC à espera.</p>'}
 <h2 style="margin-top:20px">Contratos assinados por validar <span class="mut">(${P.conts.length})</span></h2>${P.conts.length?`<ul class="list">${P.conts.map(p=>`<li class="cl" data-act="verPed" data-id="${p.id}"><div><b>${esc(p.num)} · ${esc(cli(p.clienteId).nome)}</b><span class="small mut">${mt(p.valor)}</span></div><span class="tag amb">Por validar</span></li>`).join('')}</ul>`:'<p class="empty">Nenhum contrato à espera.</p>'}</div></div>
 ${rec.length?`<div class="card"><h2>Devolvidos recentemente</h2><ul class="list">${rec.map(x=>x.num?`<li class="cl" data-act="verComp" data-id="${x.id}"><div><b>Comprovativo ${esc(x.num)}</b><span class="small mut">${esc(x.motivo)} · ${esc(usr(x.decididoPor))}</span></div><span class="tag red">Devolvido</span></li>`:`<li class="cl" data-act="cliTab" data-id="${x.clienteId}" data-k="docs"><div><b>${esc(x.tipo)} · ${esc(cli(x.clienteId).nome)}</b><span class="small mut">${esc(x.motivo)} · ${esc(usr(x.validadoPor))}</span></div><span class="tag red">Devolvido</span></li>`).join('')}</ul></div>`:''}`};
V.grupos=function(){const G=db.grupos.slice().sort((a,b)=>a.nome.localeCompare(b.nome));
 return head('Grupos solidários','Grupos de 3 a 10 pessoas co-responsáveis pela dívida umas das outras. Se um membro está em atraso, o grupo fica bloqueado para novos créditos.',can()?'<button class="btn y" data-act="novoGrupo">Novo grupo</button>':'')+
 `<div class="card flush">${tbl([['Grupo'],['Reunião'],['Membros','n'],['Em dívida','n'],['Em atraso'],['Estado']],G.map(g=>{const r=grupoRisco(g.id);return `<tr class="cl" data-act="verGrupo" data-id="${g.id}"><td><b>${esc(g.nome)}</b><br><span class="small mut">${esc(g.num)}${g.liderId?' · líder: '+esc(cli(g.liderId).nome):''}</span></td><td class="small">${esc(g.reuniao)||'—'}${g.local?'<br><span class="mut">'+esc(g.local)+'</span>':''}</td><td class="n">${r.ms.length}${r.ms.length&&(r.ms.length<3||r.ms.length>10)?' <span class="tag amb">3 a 10</span>':''}</td><td class="n">${mt0(r.exp)}</td><td>${r.late.length?`<span class="red">${r.late.length} membro(s)</span>`:'—'}</td><td>${!g.activo?'<span class="tag">Inactivo</span>':r.bloq?'<span class="tag red">Bloqueado</span>':'<span class="tag ok">Pode receber crédito</span>'}</td></tr>`}),'Ainda não há grupos.')}</div>`};

function relProvisoes(){const A=aging(TODAY),mx=Math.max(1,...A.B.map(b=>b.cap));
 return `<div class="kpis">${kpi('Capital em dívida',mt0(A.cap))}${kpi('Provisão necessária',mt0(A.prov),pct(A.cap?A.prov/A.cap*100:0)+' da carteira','hl')}${kpi('PAR30',pct(A.par30))}</div>
 <div class="card flush">${tbl([['Antiguidade do atraso'],['Empréstimos','n'],['Capital em dívida','n'],['% provisão','n'],['Provisão','n']],A.B.map(b=>`<tr><td>${b.l}</td><td class="n">${b.n}</td><td class="n">${mt(b.cap)}</td><td class="n">${b.pct}%</td><td class="n b">${mt(b.prov)}</td></tr>`).concat([`<tr><td class="b">Total</td><td class="n b">${sum(A.B,b=>b.n)}</td><td class="n b">${mt(A.cap)}</td><td></td><td class="n b">${mt(A.prov)}</td></tr>`]),'',)}</div>
 <div class="card"><h2>Carteira por antiguidade</h2>${A.B.map((b,i)=>hbar(b.l,b.cap,mx,mt0(b.cap),i===0?'var(--ok)':i<2?'var(--amb)':'var(--red)')).join('')}<p class="small mut" style="margin:12px 0 0">As percentagens de provisão alteram-se em Definições. Confirme-as com as normas do Banco de Moçambique aplicáveis à sua licença.</p></div>
 <div class="acts" style="margin-top:14px"><button class="btn g" data-act="printProv">Imprimir / PDF</button></div>`}
function relFecho(){const d=F.fechoD||TODAY,f=fecho(d),row=(o)=>Object.entries(o).map(([k,v])=>`<tr><td>${esc(k)}</td><td class="n">${mt(v)}</td></tr>`);
 return `<div class="tools"><label class="small b" for="fechoD">Dia</label><input id="fechoD" type="date" value="${d}" max="${TODAY}" style="width:auto"><button class="btn g" data-act="printFecho">Imprimir / PDF</button></div>
 <div class="kpis">${kpi('Entradas do dia',mt0(f.entra),f.ps.length+' pagamento(s)')}${kpi('Saídas do dia',mt0(f.sai),f.ls.length+' desembolso(s)')}${kpi('Saldo em caixa no fecho',mt0(f.saldo),'','hl')}</div>
 <div class="grid3" style="margin-top:18px"><div class="card flush"><h2>Recebido por método</h2>${tbl([['Método'],['Valor','n']],row(f.porMetodo),'Nada recebido.','')}</div>
 <div class="card flush"><h2>Recebido por pessoa</h2>${tbl([['Pessoa'],['Valor','n']],row(f.porPessoa),'Nada recebido.','')}</div>
 <div class="card flush"><h2>Desembolsado por método</h2>${tbl([['Método'],['Valor','n']],row(f.desemb),'Nada desembolsado.','')}</div></div>
 <div class="card flush" style="margin-top:18px"><h2>Pagamentos do dia (para conciliar com os extractos M-Pesa, e-Mola, mKesh e banco)</h2>${tbl([['Recibo'],['Cliente'],['Método'],['Referência'],['Valor','n'],['Registado por']],f.ps.map(p=>{const l=loanBy(p.loanId)||{};return `<tr><td>${esc(p.num)}</td><td>${esc(cli(l.clienteId).nome)}</td><td>${esc(p.metodo)}</td><td>${esc(p.referencia)||'—'}</td><td class="n">${mt(+p.valor+(+p.multa||0))}</td><td>${esc(usr(p.por))}</td></tr>`}),'Nenhum pagamento neste dia.')}</div>`}

/* ---------- contrato ---------- */
function contratoHTML(p){const c=cli(p.clienteId),cfg=db.cfg,s=sched({...p,inicio:TODAY}),tot=sum(s,x=>x.total),g=c.grupoId?grupoOf(c.grupoId):null,fr=FREQ[p.freq].l.toLowerCase();
 const L=(t)=>`<p style="margin:0 0 7pt;text-align:justify">${t}</p>`;
 return `<h1 style="text-align:center;font-size:16pt;margin:0 0 4pt">CONTRATO DE MÚTUO (MICROCRÉDITO)</h1><p style="text-align:center;margin:0 0 14pt">N.º ${esc(p.num)}</p>
 ${L(`<b>Entre:</b> ${esc(cfg.nome)}${cfg.instNuit?', NUIT '+esc(cfg.instNuit):''}${cfg.instMorada?', com sede em '+esc(cfg.instMorada):''}, aqui representada por ${esc(cfg.instRep||'[REPRESENTANTE]')}, doravante <b>Mutuante</b>;`)}
 ${L(`<b>e</b> ${esc(c.nome)}, portador(a) do BI n.º ${esc(c.doc||'[BI]')}${c.docValidade?' válido até '+fd(c.docValidade):''}${c.nuit?', NUIT '+esc(c.nuit):''}, residente em ${esc(c.morada||'[MORADA]')}, telefone ${esc(c.tel||'[TELEFONE]')}, doravante <b>Mutuário(a)</b>${c.fiadorNome?`;`:'.'}`)}
 ${c.fiadorNome?L(`<b>e</b> ${esc(c.fiadorNome)}, portador(a) do documento n.º ${esc(c.fiadorDoc||'[DOC]')}, residente em ${esc(c.fiadorMorada||'[MORADA]')}, telefone ${esc(c.fiadorTel||'[TELEFONE]')}, na qualidade de <b>Fiador(a)</b> e principal pagador(a).`):''}
 ${L('É celebrado o presente contrato, que se rege pelas cláusulas seguintes:')}
 ${L(`<b>1.ª (Objecto e montante)</b> O Mutuante empresta ao Mutuário a quantia de <b>${mt(p.valor)}</b>, destinada a ${esc(p.finalidade||'actividade económica do Mutuário')}.`)}
 ${L(`<b>2.ª (Juros e encargos)</b> O empréstimo vence juros à taxa de <b>${p.taxa}% ao mês</b>, calculados ${p.metodo==='flat'?'sobre o capital inicial (juro fixo)':'sobre o capital em dívida (juro decrescente)'}. É devida uma taxa de processamento de ${p.proc}% (${mt(p.valor*p.proc/100)}), descontada ou paga no desembolso.`)}
 ${L(`<b>3.ª (Reembolso)</b> O Mutuário obriga-se a reembolsar <b>${mt(tot)}</b> em <b>${p.n} prestações ${fr}s</b> de ${mt(s[0]?s[0].total:0)}, conforme o plano anexo, contado a partir da data do desembolso. Os pagamentos podem ser feitos em dinheiro contra recibo, por M-Pesa, e-Mola, mKesh ou transferência bancária, indicando sempre a referência da transacção.`)}
 ${L(`<b>4.ª (Mora)</b> Considera-se em mora a prestação não paga ${cfg.carencia} dias após o vencimento. Sobre o valor em atraso incide uma multa de ${cfg.multa}%, sem prejuízo dos juros contratuais.`)}
 ${L(`<b>5.ª (Garantias)</b> ${p.garantia?`Em garantia do cumprimento, o Mutuário entrega/onera o seguinte bem: ${esc(p.garantia)}${+p.garantiaValor?', avaliado em '+mt(p.garantiaValor):''}. `:''}${c.fiadorNome?'O Fiador responde solidariamente por todas as obrigações do Mutuário, renunciando ao benefício da excussão prévia. ':''}${g?`O Mutuário integra o grupo solidário “${esc(g.nome)}” (${esc(g.num)}), cujos membros são co-responsáveis nos termos do regulamento do grupo.`:''}${!p.garantia&&!c.fiadorNome&&!g?'Não foram prestadas garantias adicionais.':''}`)}
 ${L(`<b>6.ª (Incumprimento)</b> A falta de pagamento de duas prestações consecutivas, ou a prestação de informações falsas, confere ao Mutuante o direito de exigir de imediato a totalidade da dívida.`)}
 ${L(`<b>7.ª (Liquidação antecipada)</b> O Mutuário pode liquidar antecipadamente a dívida, total ou parcialmente, a todo o tempo.`)}
 ${L(`<b>8.ª (Dados pessoais)</b> O Mutuário autoriza o tratamento dos seus dados para gestão do crédito e o envio de lembretes por SMS, WhatsApp e email.`)}
 ${L(`<b>9.ª (Foro)</b> Para as questões emergentes deste contrato é competente o foro da cidade de ${esc(cfg.foro||'Maputo')}.`)}
 ${L(`Feito em duplicado, a ____ de ______________ de ${TODAY.slice(0,4)}.`)}
 <table style="width:100%;margin-top:26pt;font-size:10pt"><tr>${['O Mutuante','O(A) Mutuário(a)'].concat(c.fiadorNome?['O(A) Fiador(a)']:[]).map(x=>`<td style="border:0;text-align:center;padding-top:30pt">______________________<br>${x}</td>`).join('')}</tr><tr>${['1.ª testemunha','2.ª testemunha'].map(x=>`<td style="border:0;text-align:center;padding-top:30pt">______________________<br>${x}</td>`).join('')}</tr></table>
 <div style="break-before:page"></div><h2>Anexo — Plano de prestações</h2><p class="small">Datas indicativas a contar de hoje; as definitivas contam a partir da data do desembolso.</p>
 <table><thead><tr><th>#</th><th>Vencimento</th><th class="n">Capital</th><th class="n">Juro</th><th class="n">Prestação</th></tr></thead><tbody>${s.map(x=>`<tr><td>${x.k}</td><td>${fd(x.data)}</td><td class="n">${mt(x.capital)}</td><td class="n">${mt(x.juro)}</td><td class="n">${mt(x.total)}</td></tr>`).join('')}<tr><td colspan="4"><b>Total</b></td><td class="n"><b>${mt(tot)}</b></td></tr></tbody></table>
 <p class="small" style="margin-top:14pt">Modelo gerado pelo sistema — reveja-o com um jurista antes de o usar.</p>`}
function contratoBloco(p){if(!['aprovado','desembolsado'].includes(p.estado))return'';const ce=p.contratoEstado||'por_emitir',doc=p.contratoDocId&&db.docs.find(d=>d.id===p.contratoDocId);
 let a='';if(p.estado==='aprovado'&&can()){a+=`<button class="btn g s" data-act="contEmitir" data-id="${p.id}">${ce==='por_emitir'?'Emitir contrato (PDF)':'Imprimir contrato de novo'}</button>`;
  if(['emitido','devolvido','carregado'].includes(ce))a+=`<form data-f="contUp" class="acts" style="margin:0"><input type="hidden" name="id" value="${p.id}"><input type="file" name="file" accept="image/*,application/pdf" required style="width:auto;max-width:240px"><button class="btn s">${ce==='carregado'?'Substituir assinado':'Carregar assinado'}</button></form>`;
  if(ce==='carregado'&&doc&&posso_validar(doc.por))a+=`<button class="btn s" data-act="docOk" data-id="${doc.id}">Validar contrato</button><button class="btn s d" data-act="docNo" data-id="${doc.id}">Devolver</button>`}
 if(doc)a+=`<button class="btn g s" data-act="docOpen" data-id="${doc.id}">Ver assinado</button>`;
 return `<div class="card" style="margin-top:16px;padding:16px 18px"><h3 style="margin:0 0 6px">Contrato <span class="tag ${ce==='validado'?'ok':ce==='devolvido'?'red':'amb'}">${CONTE[ce]}</span></h3>${ce==='devolvido'&&p.contratoMotivo?`<p class="red small" style="margin:0 0 8px">Devolvido: ${esc(p.contratoMotivo)}</p>`:''}<p class="small mut" style="margin:0 0 10px">1. Emitir e imprimir · 2. Assinar (cliente${cli(p.clienteId).fiadorNome?', fiador':''} e instituição) · 3. Carregar a foto ou PDF do assinado · 4. Outra pessoa valida</p><div class="acts">${a}</div></div>`}
function desembBloco(p){if(p.estado!=='aprovado'||!can())return'';const c=cli(p.clienteId),falta=[];
 if(db.cfg.exigirKyc&&c.kycEstado!=='verificado')falta.push('KYC do cliente verificado');
 if(db.cfg.exigirContrato&&p.contratoEstado!=='validado')falta.push('contrato assinado e validado');
 const g=c.grupoId&&grupoRisco(c.grupoId);if(g&&g.bloq)falta.push('grupo sem membros em atraso');
 if(falta.length)return `<div class="note red" style="margin-top:16px"><span><b>Desembolso bloqueado.</b> Falta: ${falta.join(', ')}.</span></div>`;
 return `<form data-f="desemb" class="card" style="margin-top:16px;padding:16px 18px"><input type="hidden" name="id" value="${p.id}"><h3 style="margin:0 0 10px">Desembolsar ${mt(p.valor)}</h3><div class="fg"><div><label for="dsd">Data</label><input id="dsd" name="data" type="date" value="${TODAY}" required></div><div><label>Método</label><select name="metodo" id="dsm">${opt(METODOS.map(x=>[x,x]),'M-Pesa')}</select></div><div><label>Número / conta de destino</label><input name="destino" placeholder="${esc(c.tel||'84…')}" value="${esc(c.tel||'')}"></div><div><label>Referência da transferência</label><input name="ref" placeholder="ID da transacção"></div></div><p class="hint">Para dinheiro em mão, destino e referência são opcionais.</p><div class="acts" style="margin-top:10px"><button class="btn y">Confirmar desembolso</button></div></form>`}

/* ---------- comprovativos ---------- */
function formComp(lid){const A=activos();if(!A.length)return toast('Não há empréstimos activos.');
 modal('Carregar comprovativo de pagamento',`<form data-f="comp" id="compF"><div class="fg">
 <div class="w"><label>Empréstimo</label><select name="loanId" required>${opt(A.sort((a,b)=>cli(a.clienteId).nome.localeCompare(cli(b.clienteId).nome)).map(l=>[l.id,cli(l.clienteId).nome+' — '+l.num]),lid||A[0].id)}</select></div>
 <div><label>Valor (${esc(cur())})</label><input name="valor" type="number" min="0.01" step="any" required></div><div><label>Data da transacção</label><input name="data" type="date" value="${TODAY}" max="${TODAY}" required></div>
 <div><label>Método</label><select name="metodo">${opt(METODOS.filter(x=>x!=='Dinheiro').map(x=>[x,x]),'M-Pesa')}</select></div><div><label>Referência / ID da transacção</label><input name="referencia" required placeholder="Ex.: o código da SMS de confirmação" autocomplete="off"></div>
 <div><label>Número de onde veio o dinheiro</label><input name="origem" type="tel" placeholder="84 123 4567"></div><div><label>Foto ou PDF do comprovativo</label><input name="file" type="file" accept="image/*,application/pdf" capture="environment"></div></div>
 <h3 style="margin-top:16px">Verificação automática</h3><div id="compChk"></div>
 <div class="acts" style="margin-top:16px"><button class="btn y">Submeter para validação</button><button type="button" class="btn g" data-act="close">Cancelar</button></div></form>`);compLive(true)}
function compLive(fill){const f=$('#compF');if(!f)return;const v=Object.fromEntries(new FormData(f)),l=loanBy(v.loanId);
 if(fill&&l){const o=st(l);f.elements.valor.value=(o.venc>0?o.venc:o.prox?o.prox.falta:0).toFixed(2)}
 const file=f.elements.file.files&&f.elements.file.files[0];$('#compChk').innerHTML=checksHTML(compChecks({...v,valor:+f.elements.valor.value,_file:file}))}
function verComp(id){const k=db.comps.find(x=>x.id===id);if(!k)return;const l=loanBy(k.emprestimoId)||{},c=cli(l.clienteId),ch=compChecks({...k,loanId:k.emprestimoId},k.id);
 const pay=k.pagamentoId&&db.pays.find(p=>p.id===k.pagamentoId);
 modal(`Comprovativo ${esc(k.num)} <span class="tag ${k.estado==='validado'?'ok':k.estado==='devolvido'?'red':'amb'}">${DOCE[k.estado]}</span>`,`<div class="grid2" style="gap:22px"><div>
 <div class="dl"><div><span>Cliente</span><b>${esc(c.nome)}</b></div><div><span>Empréstimo</span><b>${esc(l.num||'')}</b></div><div><span>Valor</span><b>${mt(k.valor)}</b></div><div><span>Data</span><b>${fd(k.data)}</b></div><div><span>Método</span><b>${esc(k.metodo)}</b></div><div><span>Referência</span><b>${esc(k.referencia)||'—'}</b></div><div><span>Origem</span><b>${esc(k.origem)||'—'}</b></div><div><span>Carregado por</span><b>${esc(usr(k.por))}</b></div></div>
 ${k.estado==='devolvido'?`<div class="note red"><span>Devolvido por ${esc(usr(k.decididoPor))}: ${esc(k.motivo)}</span></div>`:''}${pay?`<p>Gerou o pagamento <a href="#" data-act="verRec" data-id="${pay.id}">${esc(pay.num)}</a>.</p>`:''}
 <h3>Verificação automática</h3>${checksHTML(ch)}</div>
 <div><div class="doc" style="min-height:260px"><div class="th" id="compImg" style="height:320px">${k.caminho?'A carregar…':'Sem imagem'}</div></div></div></div>
 <div class="acts" style="margin-top:18px">${k.estado==='pendente'&&posso_validar(k.por)?`<button class="btn" data-act="compOk" data-id="${id}" ${ch.nFail?'disabled title="Corrija as irregularidades ou devolva"':''}>Validar e lançar pagamento</button><button class="btn d" data-act="compNo" data-id="${id}">Devolver</button>`:k.estado==='pendente'?'<span class="small mut">Outra pessoa tem de validar este comprovativo.</span>':''}${k.caminho?`<button class="btn g" data-act="compFile" data-id="${id}">Abrir imagem</button>`:''}</div>`,true);
 md._refresh=()=>verComp(id);
 if(k.caminho&&/\.(jpe?g|png|webp|heic)$/i.test(k.caminho))sb.storage.from('documentos').createSignedUrl(k.caminho,600).then(({data})=>{const el=$('#compImg');if(el&&data&&/^https:\/\//.test(data.signedUrl)){const im=new Image();im.alt='Comprovativo';im.src=data.signedUrl;im.style.objectFit='contain';el.textContent='';el.appendChild(im)}}).catch(()=>{});
 else if(k.caminho){const el=$('#compImg');if(el)el.textContent='PDF'}}

/* ---------- recibo festivo ---------- */
function marco(l,p){const o=st(l),c=cli(l.clienteId),nome=c.nome.split(' ')[0],antes=calc(l,addDays(p.data,-1)),pctAntes=antes.total?Math.min(100,(antes.pago)/antes.total*100):0;
 let seq=0;for(const x of o.s.filter(x=>x.falta<=0.009).reverse()){if(x.atraso<=(+db.cfg.carencia||0))seq++;else break}
 const late=o.s.some(x=>x.pagoEm===p.data&&x.atraso>(+db.cfg.carencia||0));
 let t,sub;
 if(o.estado==='liquidado'){t=`Empréstimo liquidado!`;sub=`Parabéns, ${nome}. Pagou tudo: ${mt(o.total)}. Já pode pedir um novo crédito.`}
 else if(o.ps.length===1){t='Primeiro pagamento feito!';sub=`Bom começo, ${nome}. Faltam ${mt(o.saldo)}.`}
 else if(pctAntes<50&&o.pct>=50){t='Já vai a meio caminho!';sub=`${Math.round(o.pct)}% pago. Continue assim, ${nome}.`}
 else if(pctAntes<75&&o.pct>=75){t='Falta pouco!';sub=`Mais de três quartos pagos. Faltam ${mt(o.saldo)}.`}
 else if(late){t='Pagamento recebido';sub=`Obrigado por regularizar, ${nome}. Faltam ${mt(o.saldo)}.`}
 else if(seq>=3){t=`${seq} prestações seguidas a tempo!`;sub=`${nome} é um pagador de confiança. Faltam ${mt(o.saldo)}.`}
 else{t='Pagamento recebido';sub=`Obrigado, ${nome}. Faltam ${mt(o.saldo)}${o.next?' · próxima a '+fd(o.next.data):''}.`}
 return{t,sub,pct:o.pct,seq,o,c,liq:o.estado==='liquidado'}}
function ring(p,size){const r=size/2-10,C=2*Math.PI*r;return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--soft)" stroke-width="12"/><circle class="ringfg" cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="#ffe600" stroke-width="12" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-p/100)}" transform="rotate(-90 ${size/2} ${size/2})" style="--c:${C}"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-size="${size/5}" font-weight="800" fill="currentColor">${Math.round(p)}%</text></svg>`}
function celebrar(payId){const p=db.pays.find(x=>x.id===payId);if(!p)return;const l=loanBy(p.loanId),M=marco(l,p);
 const conf=Array.from({length:28},(_,i)=>`<i style="left:${(i*37)%100}%;animation-delay:${(i%7)*0.08}s;background:${['#ffe600','#121212','#2fa65a','#ffe600'][i%4]};transform:rotate(${i*29}deg)"></i>`).join('');
 modal(`Recibo ${esc(p.num)}`,`<div class="cele"><div class="confetti" aria-hidden="true">${conf}</div>
 <div class="celetop">${ring(M.pct,150)}<div><p class="celebig">${esc(M.t)}</p><p class="celesub">${esc(M.sub)}</p>${M.seq>=2?`<p class="streak">${'<span></span>'.repeat(Math.min(M.seq,10))}<b>${M.seq} a tempo</b></p>`:''}</div></div>
 <div class="dl" style="margin-top:18px"><div><span>Recebido</span><b>${mt(+p.valor+(+p.multa||0))}</b></div><div><span>Cliente</span><b>${esc(M.c.nome)}</b></div><div><span>Empréstimo</span><b>${esc(l.num)}</b></div><div><span>Método</span><b>${esc(p.metodo)}${p.referencia?' · '+esc(p.referencia):''}</b></div><div><span>Saldo em dívida</span><b>${mt(M.o.saldo)}</b></div><div><span>Classificação</span><b>${esc(score(M.c).cls)} · ${esc(score(M.c).label)}</b></div></div></div>
 <p class="small mut" style="margin:6px 0 0">Enviar ao cliente:</p><div class="acts" style="margin-top:8px">${chans(mkMsg('recibo',l,null,p))}<button class="btn g" data-act="recImg" data-id="${p.id}">Imagem do recibo</button><button class="btn g" data-act="printRec" data-id="${p.id}">Imprimir</button><button class="btn g" data-act="verRec" data-id="${p.id}">Recibo em texto</button></div>`)}
async function reciboImg(payId){const p=db.pays.find(x=>x.id===payId),l=loanBy(p.loanId),M=marco(l,p),W=1080,H=1350,cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d');if(!g)return toast('Este navegador não consegue criar a imagem.',1);
 try{await document.fonts.ready}catch(e){}
 const F=(w,s)=>`${w} ${s}px "Hanken Grotesk", system-ui, sans-serif`;
 g.fillStyle='#ffffff';g.fillRect(0,0,W,H);g.fillStyle='#121212';g.fillRect(0,0,W,300);
 g.save();g.translate(80,70);g.scale(1.4,1.4);g.strokeStyle='#fff';g.lineWidth=16;g.stroke(new Path2D('M46 46V80a17 17 0 0 1-34 0'));g.stroke(new Path2D('M96 14V80a17 17 0 0 1-34 0'));g.fillStyle='#ffe600';g.beginPath();g.arc(46,22,10,0,7);g.fill();g.restore();
 g.fillStyle='#fff';g.font=F(800,54);g.fillText('JJ',260,140);g.font=F(500,40);g.fillText(db.cfg.nome.replace(/^JJ\s*/,'')||'Microcrédito',330,140);g.font=F(500,32);g.fillStyle='#cfcfc8';g.fillText('Recibo '+p.num+' · '+fd(p.data),260,200);
 g.fillStyle='#121212';g.font=F(800,64);wrap(g,M.t,80,420,W-160,74);g.font=F(500,36);g.fillStyle='#55554f';wrap(g,M.sub,80,500,W-160,46);
 g.fillStyle='#121212';g.font=F(600,34);g.fillText('Valor recebido',80,660);g.font=F(800,110);g.fillText(mt(+p.valor+(+p.multa||0)),80,775);
 g.fillStyle='#efefea';rr(g,80,840,W-160,44,22);g.fill();g.fillStyle='#ffe600';rr(g,80,840,Math.max(44,(W-160)*M.pct/100),44,22);g.fill();
 g.fillStyle='#121212';g.font=F(700,34);g.fillText(Math.round(M.pct)+'% pago',80,940);g.textAlign='right';g.fillText('Falta '+mt(M.o.saldo),W-80,940);g.textAlign='left';
 g.font=F(500,32);g.fillStyle='#55554f';[['Cliente',M.c.nome],['Empréstimo',l.num],['Método',p.metodo+(p.referencia?' · '+p.referencia:'')],['Próxima prestação',M.o.next?fd(M.o.next.data)+' · '+mt(M.o.next.falta):'—']].forEach(([a,b],i)=>{g.fillStyle='#77776f';g.fillText(a,80,1030+i*62);g.fillStyle='#121212';g.font=F(700,32);g.textAlign='right';g.fillText(String(b).slice(0,40),W-80,1030+i*62);g.textAlign='left';g.font=F(500,32)});
 g.fillStyle='#121212';g.fillRect(0,H-70,W,70);g.fillStyle='#ffe600';g.font=F(700,28);g.fillText('Obrigado pela confiança · '+db.cfg.nome,80,H-25);
 const blob=await new Promise(r=>cv.toBlob(r,'image/png')),name=`recibo-${p.num}.png`;
 try{const file=new File([blob],name,{type:'image/png'});if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:'Recibo '+p.num});return}}catch(e){if(e&&e.name==='AbortError')return}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000);toast('Imagem descarregada — envie-a por WhatsApp.')}
function wrap(g,t,x,y,w,lh){const ws=String(t).split(' ');let line='';for(const wd of ws){const tt=line?line+' '+wd:wd;if(g.measureText(tt).width>w&&line){g.fillText(line,x,y);line=wd;y+=lh}else line=tt}g.fillText(line,x,y)}
function rr(g,x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}

/* ---------- grupos ---------- */
function verGrupo(id){const g=grupoOf(id);if(!g)return;const r=grupoRisco(id),livres=db.clientes.filter(c=>!c.grupoId).sort((a,b)=>a.nome.localeCompare(b.nome));
 modal(`${esc(g.nome)} <span class="tag">${esc(g.num)}</span> ${r.bloq?'<span class="tag red">Bloqueado</span>':'<span class="tag ok">Em ordem</span>'}`,`<div class="dl"><div><span>Reunião</span><b>${esc(g.reuniao)||'—'}</b></div><div><span>Local</span><b>${esc(g.local)||'—'}</b></div><div><span>Líder</span><b>${g.liderId?esc(cli(g.liderId).nome):'—'}</b></div><div><span>Membros</span><b>${r.ms.length}</b></div><div><span>Em dívida (grupo)</span><b>${mt0(r.exp)}</b></div></div>
 ${r.bloq?`<div class="note red"><span>Novos créditos bloqueados: ${r.late.map(c=>esc(c.nome)).join(', ')} em atraso. Todos os membros respondem por esta dívida.</span></div>`:''}${r.ms.length&&(r.ms.length<3||r.ms.length>10)?'<div class="note"><span>Um grupo solidário deve ter entre 3 e 10 membros.</span></div>':''}
 <h3>Membros</h3>${r.ms.length?`<ul class="list">${r.ms.map(c=>{const s=score(c);return `<li><div><b class="cl" data-act="verCli" data-id="${c.id}" style="cursor:pointer">${esc(c.nome)}${g.liderId===c.id?' <span class="tag y" style="background:var(--ac);color:#121212">Líder</span>':''}</b><span class="small mut">${esc(c.tel)} · em dívida ${mt0(s.exp)}${s.atrasoAgora?` · <span class="red">${s.atrasoAgora} d de atraso</span>`:''}</span></div><div class="chips">${clsTag(c)}${can()?`<button class="btn s g" data-act="grpLider" data-id="${c.id}" data-g="${id}">Líder</button><button class="btn s g" data-act="grpSair" data-id="${c.id}">Retirar</button>`:''}</div></li>`}).join('')}</ul>`:'<p class="mut">Ainda sem membros.</p>'}
 ${can()?`<form data-f="grpAdd" class="acts" style="margin-top:12px"><input type="hidden" name="g" value="${id}"><select name="c" style="width:auto;min-width:240px" required>${opt([['','Acrescentar membro…'],...livres.map(c=>[c.id,c.nome])],'')}</select><button class="btn s">Acrescentar</button></form>`:''}
 <div class="acts" style="margin-top:18px">${can()?`<button class="btn g" data-act="editGrupo" data-id="${id}">Editar grupo</button>`:''}</div>`,true);md._refresh=()=>verGrupo(id)}
function formGrupo(g){g=g||{activo:true};modal(g.id?'Editar grupo':'Novo grupo solidário',`<form data-f="grupo"><input type="hidden" name="id" value="${esc(g.id||'')}"><div class="fg"><div class="w"><label>Nome do grupo</label><input name="nome" required value="${esc(g.nome)}" placeholder="Ex.: Mulheres do Mercado Central"></div><div><label>Reunião</label><input name="reuniao" value="${esc(g.reuniao)}" placeholder="Ex.: sábados, 8h"></div><div><label>Local</label><input name="local" value="${esc(g.local)}"></div><div class="w"><label>Notas / regulamento</label><textarea name="notas">${esc(g.notas)}</textarea></div><div class="w"><label class="chk"><input type="checkbox" name="activo" ${g.activo!==false?'checked':''}> Grupo activo</label></div></div><div class="acts" style="margin-top:18px"><button class="btn">Guardar</button><button type="button" class="btn g" data-act="close">Cancelar</button></div></form>`)}

/* ---------- KYC na ficha do cliente ---------- */
function kycTab(c){const ch=kycChecks(c),e=c.kycEstado||'incompleto',reqOk=docsOf(c.id,/^BI/).some(d=>d.estado==='validado')&&docsOf(c.id,'Foto do cliente').some(d=>d.estado==='validado');
 return `<div class="risk" style="grid-template-columns:minmax(0,1fr) auto"><div><b style="font-size:17px">KYC: ${KYCE[e]}</b><p class="small mut" style="margin:4px 0 0">${e==='pendente'&&!reqOk?'<span class="amb">Valide primeiro a foto do BI e a foto do cliente (separador Documentos ou Validações).</span><br>':''}${c.kycEm?`${e==='verificado'?'Verificado':'Decidido'} por ${esc(usr(c.kycPor))} a ${fdt(c.kycEm)}`:'Conheça o seu cliente: identidade, documentos, contactos e referências.'}${c.kycMotivo?`<br><span class="${e==='devolvido'?'red':'amb'}">${esc(c.kycMotivo)}</span>`:''}</p></div>${kycTag(c)}</div>
 ${checksHTML(ch)}<div class="acts" style="margin-top:16px">${can()&&['incompleto','devolvido'].includes(e)?`<button class="btn" data-act="kycSub" data-id="${c.id}" ${ch.nFail?'disabled title="Complete primeiro o que está a vermelho"':''}>Pedir verificação</button>`:''}${can()&&e==='pendente'?`<button class="btn" data-act="kycOk" data-id="${c.id}" ${ch.nFail||!reqOk?'disabled title="A foto do BI e a foto do cliente têm de estar validadas"':''}>Verificar KYC</button><button class="btn d" data-act="kycNo" data-id="${c.id}">Devolver</button>`:''}${can()&&e==='verificado'?'<span class="small mut">Se o BI, NUIT, nome ou nascimento mudarem, o KYC volta a “por verificar”.</span>':''}<button class="btn g" data-act="editCli" data-id="${c.id}">Completar dados</button><button class="btn g" data-act="cliTab" data-id="${c.id}" data-k="docs">Documentos</button></div>`}

/* ---------- acções e formulários v3 ---------- */
Object.assign(ACT,{
 novoComp:id=>formComp(id),verComp,
 compOk:id=>{const k=db.comps.find(x=>x.id===id);confirmBox('Validar comprovativo',`Lançar o pagamento de ${mt(k.valor)} (${esc(k.metodo)} · ${esc(k.referencia)})?`,'Validar',()=>run(async()=>{const pid=await rpc('comprovativo_decidir',{p_id:id,p_ok:true,p_motivo:''});await refetch('comps',id);await refetch('pays',pid);return pid},`Validou o comprovativo ${k.num}`).then(pid=>{if(pid&&pid!==true)celebrar(pid)}))},
 compNo:id=>{const k=db.comps.find(x=>x.id===id);askText('Devolver comprovativo','Motivo (ex.: referência não aparece no extracto, valor diferente, imagem ilegível)','Devolver',v=>run(async()=>{await rpc('comprovativo_decidir',{p_id:id,p_ok:false,p_motivo:v});await refetch('comps',id);return 1},`Devolveu o comprovativo ${k.num}: ${v}`).then(r=>{if(r)verComp(id)}),1)},
 compFile:async id=>{const k=db.comps.find(x=>x.id===id);try{const {data,error}=await sb.storage.from('documentos').createSignedUrl(k.caminho,300);if(error)throw error;const a=document.createElement('a');a.href=data.signedUrl;a.target='_blank';a.rel='noopener';document.body.appendChild(a);a.click();a.remove()}catch(e){toast(errMsg(e),1)}},
 docOk:id=>{const d=db.docs.find(x=>x.id===id);run(async()=>{await rpc('validar_documento',{p_id:id,p_ok:true,p_motivo:''});await refetch('docs',id);if(d.pedidoId)await refetch('peds',d.pedidoId);return 1},`Validou ${d.tipo} de ${cli(d.clienteId).nome}`).then(r=>{if(r){toast('Validado.');if(md._refresh)md._refresh()}})},
 docNo:id=>{const d=db.docs.find(x=>x.id===id),ref=md._refresh;askText('Devolver '+esc(d.tipo),'Motivo (ex.: foto desfocada, documento caducado, falta assinatura)','Devolver',v=>run(async()=>{await rpc('validar_documento',{p_id:id,p_ok:false,p_motivo:v});await refetch('docs',id);if(d.pedidoId)await refetch('peds',d.pedidoId);return 1},`Devolveu ${d.tipo} de ${cli(d.clienteId).nome}: ${v}`).then(r=>{if(r&&ref)ref()}),1)},
 kycSub:id=>run(async()=>{await rpc('kyc_submeter',{p_cliente:id});await refetch('clientes',id);return 1},'Pediu a verificação do KYC de '+cli(id).nome).then(r=>{if(r)verCli(id,'kyc')}),
 kycOk:id=>confirmBox('Verificar KYC',`Confirma que verificou pessoalmente a identidade e os documentos de ${esc(cli(id).nome)}?`,'Verificar',()=>run(async()=>{await rpc('kyc_decidir',{p_cliente:id,p_ok:true,p_motivo:''});await refetch('clientes',id);return 1},'Verificou o KYC de '+cli(id).nome).then(r=>{if(r)verCli(id,'kyc')})),
 kycNo:id=>askText('Devolver KYC','O que falta ou está errado','Devolver',v=>run(async()=>{await rpc('kyc_decidir',{p_cliente:id,p_ok:false,p_motivo:v});await refetch('clientes',id);return 1},`Devolveu o KYC de ${cli(id).nome}: ${v}`).then(r=>{if(r)verCli(id,'kyc')}),1),
 contEmitir:id=>{const p=db.peds.find(x=>x.id===id);run(async()=>{await rpc('contrato_emitir',{p_id:id});await refetch('peds',id);return 1},`Emitiu o contrato de ${p.num}`).then(r=>{if(r){printDoc('Contrato '+p.num,contratoHTML(p));verPed(id)}})},
 recImg:id=>reciboImg(id),
 novoGrupo:()=>formGrupo(),editGrupo:id=>formGrupo(grupoOf(id)),verGrupo,
 grpLider:(id,b)=>run(()=>upd('grupos',b.dataset.g,{liderId:id}),'Definiu a líder/o líder do grupo').then(r=>{if(r)verGrupo(b.dataset.g)}),
 grpSair:id=>{const g=cli(id).grupoId;run(()=>upd('clientes',id,{grupoId:null}),'Retirou '+cli(id).nome+' do grupo').then(r=>{if(r)verGrupo(g)})},
 printProv:()=>printDoc('Provisões',`<h1>Provisões para crédito malparado</h1><p>Situação a ${fd(TODAY)}</p>`+relProvisoes()),
 printFecho:()=>printDoc('Fecho do dia',`<h1>Fecho do dia ${fd(F.fechoD||TODAY)}</h1>`+relFecho())
});
Object.assign(FORMS,{
 async comp(v,f){const file=f.elements.file.files[0],l=loanBy(v.loanId),ch=compChecks({...v,valor:+v.valor,_file:file});
  if(ch.nFail)return toast('Há irregularidades: corrija-as antes de submeter.',1);
  if(file&&(file.size>10*1024*1024||!/^image\/|application\/pdf/.test(file.type)))return toast('Ficheiro inválido (foto ou PDF até 10 MB).',1);
  const r=await run(async()=>{let path='';if(file){path=`comprovativos/${l.id}/${newId()}-${file.name.normalize('NFD').replace(/[^\w.-]+/g,'_').slice(-50)}`;const {error}=await sb.storage.from('documentos').upload(path,file,{contentType:file.type});if(error)throw error}
   return await ins('comps',{emprestimoId:v.loanId,valor:r2(v.valor),data:v.data,metodo:v.metodo,referencia:v.referencia.trim().toUpperCase(),origem:v.origem||'',caminho:path,verificacoes:ch.R})},r=>`Carregou o comprovativo ${r.num} de ${cli(l.clienteId).nome}`);
  if(r){toast('Comprovativo submetido. Outra pessoa vai validá-lo.');verComp(r.id)}},
 async contUp(v,f){const file=f.elements.file.files[0],p=db.peds.find(x=>x.id===v.id);if(!file)return;if(file.size>10*1024*1024||!/^image\/|application\/pdf/.test(file.type))return toast('Ficheiro inválido (foto ou PDF até 10 MB).',1);
  const path=`${p.clienteId}/${newId()}-contrato-${p.num}.${(file.name.split('.').pop()||'pdf').slice(0,5)}`;
  const r=await run(async()=>{const {error}=await sb.storage.from('documentos').upload(path,file,{contentType:file.type});if(error)throw error;const d=await ins('docs',{clienteId:p.clienteId,nome:file.name.slice(0,200),tipo:'Contrato assinado',caminho:path,mime:file.type,tamanho:file.size});
   await rpc('contrato_carregar',{p_id:p.id,p_doc:d.id});await refetch('peds',p.id);await refetch('docs',d.id);return 1},`Carregou o contrato assinado de ${p.num}`);
  if(r){toast('Contrato carregado. Outra pessoa tem de o validar.');verPed(p.id)}},
 async grupo(v){const id=v.id;delete v.id;v.activo=!!v.activo;
  if(id){if(await run(()=>upd('grupos',id,v),'Editou o grupo '+v.nome))verGrupo(id)}else{const r=await run(()=>ins('grupos',v),r=>'Criou o grupo '+r.num+' '+v.nome);if(r)verGrupo(r.id)}},
 async grpAdd(v){if(!v.c)return;if(membros(v.g).length>=10)return toast('Um grupo solidário tem no máximo 10 membros.',1);if(await run(()=>upd('clientes',v.c,{grupoId:v.g}),`Acrescentou ${cli(v.c).nome} ao grupo`))verGrupo(v.g)}
});
document.addEventListener('input',e=>{if(e.target.closest('#compF'))compLive(false)});
document.addEventListener('change',e=>{const t=e.target;if(t.closest('#compF'))compLive(t.name==='loanId');else if(t.id==='fechoD'){F.fechoD=t.value;render()}});
