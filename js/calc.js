"use strict";
/* ---------- cálculo das prestações e do estado de cada empréstimo ---------- */
function sched(l){
 const f=FREQ[l.freq]||FREQ.mensal,i=(+l.taxa||0)/100*12/f.p,n=Math.max(1,+l.n||1),P=+l.valor||0,out=[];
 if(l.metodo==='decrescente'&&i>0){const pmt=P*i/(1-Math.pow(1+i,-n));let bal=P;
  for(let k=1;k<=n;k++){const ju=r2(bal*i);const cap=k===n?r2(bal):r2(pmt-ju);bal=r2(bal-cap);out.push({k,data:f.due(l.inicio,k),capital:cap,juro:ju,total:r2(cap+ju)})}}
 else{const cap=r2(P/n),ju=r2(P*i);for(let k=1;k<=n;k++){const c=k===n?r2(P-cap*(n-1)):cap;out.push({k,data:f.due(l.inicio,k),capital:c,juro:ju,total:r2(c+ju)})}}
 return out}
const okPays=l=>db.pays.filter(p=>p.loanId===l.id&&!p.anulado);
// Estado de um empréstimo numa data (por defeito hoje). Cada pagamento abate a prestação mais antiga.
function calc(l,asOf){asOf=asOf||TODAY;
 const s=sched(l),ps=okPays(l).filter(p=>p.data<=asOf).sort((a,b)=>a.data.localeCompare(b.data)||String(a.num).localeCompare(String(b.num)));
 const car=+db.cfg.carencia||0,split={};let idx=0;
 s.forEach(x=>{x.pago=0;x.pagoEm=null});
 for(const p of ps){let rest=+p.valor;split[p.id]={cap:0,jur:0};
  while(rest>0.004&&idx<s.length){const x=s[idx],falta=r2(x.total-x.pago),a=Math.min(rest,falta);x.pago=r2(x.pago+a);rest=r2(rest-a);
   const fr=x.total?a/x.total:0;split[p.id].cap+=x.capital*fr;split[p.id].jur+=x.juro*fr;
   if(x.total-x.pago<0.01){x.pagoEm=p.data;idx++}}}
 let venc=0,late=null,next=null,capPago=0,mSug=0,maxLate=0,nLate=0,nDue=0;
 for(const x of s){x.falta=r2(x.total-x.pago);capPago+=x.total?x.capital*x.pago/x.total:0;
  if(x.data<=asOf||x.pagoEm)nDue++;
  x.atraso=x.pagoEm?Math.max(0,diff(x.pagoEm,x.data)):(x.data<asOf&&x.falta>0.009?diff(asOf,x.data):0);
  if(x.atraso>car){nLate++;maxLate=Math.max(maxLate,x.atraso)}
  if(x.falta>0.009){if(x.data<asOf){venc+=x.falta;if(!late)late=x;if(diff(asOf,x.data)>car)mSug+=x.falta*(+db.cfg.multa||0)/100}else if(!next)next=x}}
 const total=sum(s,x=>x.total),pago=sum(ps,p=>p.valor),saldo=Math.max(0,r2(total-pago)),atraso=late?diff(asOf,late.data):0;
 const estado=l.estado==='cancelado'?'cancelado':saldo<=0.009?'liquidado':atraso>car?'atraso':'emdia';
 return{s,ps,split,pago,multas:sum(ps,p=>p.multa),total,juros:r2(total-l.valor),saldo,capDev:Math.max(0,r2(l.valor-capPago)),venc:r2(venc),late,next,prox:late||next,atraso,estado,
  mSug:r2(mSug),prest:s[0]?s[0].total:0,pct:total?Math.min(100,pago/total*100):0,maxLate,nLate,nDue}}
let ST=new Map(),SC=new Map();
function resetCalc(){ST=new Map();SC=new Map()}
function st(l){if(!ST.has(l.id))ST.set(l.id,calc(l));return ST.get(l.id)}
const cli=id=>db.clientes.find(c=>c.id===id)||{id:'',nome:'(cliente removido)',tel:'',email:''};
const loanBy=id=>db.loans.find(l=>l.id===id);
const usr=id=>{if(!id)return'Sistema';const u=db.users.find(u=>u.id===id);return u?u.nome:'—'};
const activos=()=>db.loans.filter(l=>['emdia','atraso'].includes(st(l).estado));
const loansOf=cid=>db.loans.filter(l=>l.clienteId===cid);
const prestMensal=(prest,freq)=>prest*(FREQ[freq]||FREQ.mensal).p/12;

/* ---------- classificação de risco do cliente ---------- */
function score(c){if(SC.has(c.id))return SC.get(c.id);
 const ls=loansOf(c.id).filter(l=>l.estado!=='cancelado'),car=+db.cfg.carencia||0;
 let maxLate=0,nLate=0,nDue=0,liq=0,atrasoAgora=0;
 ls.forEach(l=>{const o=st(l);maxLate=Math.max(maxLate,o.maxLate);nLate+=o.nLate;nDue+=o.nDue;if(o.estado==='liquidado')liq++;if(o.estado==='atraso')atrasoAgora=Math.max(atrasoAgora,o.atraso)});
 const ml=Math.max(0,maxLate-car);
 let cls=c.bloqueado?'X':!nDue?'N':(ml>30||atrasoAgora>30)?'D':ml>15?'C':ml>0?'B':'A';
 const exp=sum(ls.filter(l=>['emdia','atraso'].includes(st(l).estado)),l=>st(l).saldo);
 const capExp=sum(ls.filter(l=>['emdia','atraso'].includes(st(l).estado)),l=>st(l).capDev);
 const prestM=sum(ls.filter(l=>['emdia','atraso'].includes(st(l).estado)),l=>prestMensal(st(l).prest,l.freq));
 const r={cls,label:CLS[cls],maxLate,nLate,nDue,liq,n:ls.length,atrasoAgora,exp,capExp,prestM,pontual:nDue?Math.round((nDue-nLate)/nDue*100):null};
 SC.set(c.id,r);return r}
const clsTag=c=>{const s=score(c);return `<span class="tag ${s.cls}" title="${esc(s.label)}">${s.cls==='X'?'Bloqueado':s.cls==='N'?'Novo':s.cls+' · '+esc(s.label)}</span>`};

// Análise de um pedido: alertas automáticos
function riscoPedido(p){const c=cli(p.clienteId),s=score(c),cfg=db.cfg,flags=[];
 const sim=sched({...p,inicio:TODAY}),prest=sim[0]?sim[0].total:0,pm=prestMensal(prest,p.freq);
 if(c.bloqueado)flags.push(['red','Cliente bloqueado'+(c.motivoBloqueio?': '+c.motivoBloqueio:'')]);
 if(c.kycEstado!=='verificado')flags.push([cfg.exigirKyc?'red':'amb','KYC '+((typeof KYCE!=='undefined'&&KYCE[c.kycEstado||'incompleto'])||'incompleto').toLowerCase()]);else flags.push(['ok','KYC verificado']);
 if(c.grupoId&&typeof grupoRisco==='function'){const g=grupoRisco(c.grupoId),gn=(grupoOf(c.grupoId)||{}).nome||'';if(g.bloq)flags.push(['red',`Grupo ${gn}: ${g.late.length} membro(s) em atraso — novo ciclo bloqueado`]);else flags.push(['ok',`Grupo ${gn}: todos os membros em dia`])}
 if(s.cls==='D')flags.push(['red',`Histórico de alto risco (atraso máximo de ${s.maxLate} dias)`]);
 else if(s.cls==='C')flags.push(['amb',`Já teve atrasos de ${s.maxLate} dias`]);
 if(s.atrasoAgora>0)flags.push(['red',`Tem prestações em atraso agora (${s.atrasoAgora} dias)`]);
 if(+c.limite>0&&s.exp+(+p.valor)>+c.limite)flags.push(['red',`Ultrapassa o limite de crédito: ${mt0(s.exp)} em dívida + ${mt0(p.valor)} > ${mt0(c.limite)}`]);
 let esf=null;if(+c.rendimento>0){esf=(s.prestM+pm)/c.rendimento*100;if(esf>(+cfg.esforcoMax||35))flags.push(['red',`Taxa de esforço de ${pct(esf)} (máximo ${cfg.esforcoMax}%)`]);else flags.push(['ok',`Taxa de esforço de ${pct(esf)}`])}
 else flags.push(['amb','Rendimento mensal do cliente não registado']);
 if(!c.fiadorNome)flags.push(['amb','Sem fiador registado']);else flags.push(['ok','Fiador: '+c.fiadorNome]);
 if(!c.doc)flags.push(['amb','Sem número de documento de identificação']);
 if(!db.docs.some(d=>d.clienteId===c.id))flags.push(['amb','Sem documentos digitalizados']);
 if(+p.garantiaValor>0)flags.push(['ok',`Garantia de ${mt0(p.garantiaValor)} (${pct(p.garantiaValor/p.valor*100)} do valor)`]);
 if(s.cls==='A'&&s.liq)flags.push(['ok',`Bom pagador: ${s.liq} empréstimo(s) liquidado(s)`]);
 if(p.valor>caixaSaldo())flags.push(['red',`O caixa (${mt0(caixaSaldo())}) não chega para este valor`]);
 return{c,s,prest,pm,esf,flags,nRed:flags.filter(f=>f[0]==='red').length}}

/* ---------- caixa e alertas ---------- */
function caixaSaldo(asOf){asOf=asOf||'9999';let s=0;
 db.caixa.forEach(k=>{if(k.data<=asOf)s+=k.tipo==='capital'?+k.valor:-k.valor});
 db.loans.forEach(l=>{if(l.estado!=='cancelado'&&l.inicio<=asOf)s+=-l.valor+l.valor*(+l.proc||0)/100});
 db.pays.forEach(p=>{if(!p.anulado&&p.data<=asOf)s+=(+p.valor)+(+p.multa||0)});return r2(s)}
function alertas(){const a=[];const lim=addDays(TODAY,+db.cfg.aviso||3);
 activos().forEach(l=>{const o=st(l);o.s.filter(x=>x.falta>0.009).forEach(x=>{if(x.data<TODAY)a.push({l,x,t:'atraso',d:diff(TODAY,x.data)});else if(x.data<=lim)a.push({l,x,t:x.data===TODAY?'hoje':'breve',d:diff(x.data,TODAY)})})});
 return a.sort((p,q)=>p.x.data.localeCompare(q.x.data))}
function carteira(asOf){const L=db.loans.filter(l=>l.estado!=='cancelado'&&l.inicio<=asOf).map(l=>({l,o:asOf===TODAY?st(l):calc(l,asOf)})).filter(x=>['emdia','atraso'].includes(x.o.estado));
 const cap=sum(L,x=>x.o.capDev),par=sum(L.filter(x=>x.o.atraso>30),x=>x.o.capDev);
 return{L,cap,saldo:sum(L,x=>x.o.saldo),venc:sum(L,x=>x.o.venc),par,par30:cap?par/cap*100:0,n:L.length,nAtr:L.filter(x=>x.o.estado==='atraso').length}}
