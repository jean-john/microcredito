"use strict";
/* ---------- definições por defeito ---------- */
function blank(){return{cfg:{nome:'JJ Microcrédito',moeda:'MT',taxa:10,metodo:'flat',freq:'mensal',n:6,proc:2,multa:5,carencia:3,aviso:3,
 esforcoMax:35,quatroOlhos:false,sessaoMin:30,autoEmail:false,exigirKyc:true,exigirContrato:true,
 instNuit:'',instMorada:'',instRep:'',foro:'Maputo',provisoes:[0,5,25,50,75,100],
 tLemb:'Olá {nome}, lembramos que a prestação {inst} do empréstimo {num}, no valor de {valor}, vence a {data}. Obrigado. — {inst_nome}',
 tAtr:'Olá {nome}, a prestação {inst} do empréstimo {num} venceu a {data} e está em atraso há {dias} dias. Valor em falta: {valor}. Por favor regularize o pagamento. — {inst_nome}',
 tPag:'Olá {nome}, recebemos {valor} referente ao empréstimo {num} (recibo {recibo}). Saldo em dívida: {saldo}. Obrigado pela confiança! — {inst_nome}',
 tNovo:'Olá {nome}, o seu empréstimo {num} de {montante} foi aprovado. Prestação: {valor} ({freq}), a primeira a {data} e a última a {fim}. Total a devolver: {total}. — {inst_nome}'}}}
const KEYS=['users','clientes','peds','loans','pays','caixa','notif','docs','log','comps','grupos'];
let db=blank();KEYS.forEach(k=>db[k]=[]);

/* ---------- ligação ao Supabase ---------- */
const CONF=window.MC_CONFIG||{};
const INIT_HASH=location.hash;
const KEY_OK=CONF.supabaseUrl&&CONF.supabaseAnonKey&&!/COLE_AQUI/.test(CONF.supabaseUrl+CONF.supabaseAnonKey)&&!/^sb_secret_|service_role/.test(CONF.supabaseAnonKey);
const sb=(window.supabase&&KEY_OK)?window.supabase.createClient(CONF.supabaseUrl,CONF.supabaseAnonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null;

// chave na app → [tabela, nomes antigos diferentes, campos numéricos]
const TB={
 clientes:['clientes',{},['rendimento','limite']],
 peds:['pedidos',{},['valor','taxa','proc','n','garantiaValor']],
 loans:['emprestimos',{},['valor','taxa','proc','n','garantiaValor']],
 pays:['pagamentos',{loanId:'emprestimo_id'},['valor','multa']],
 caixa:['caixa',{desc:'descr'},['valor']],
 notif:['notificacoes',{c:'cliente_id',l:'emprestimo_id'},['k']],
 docs:['documentos',{},['tamanho']],
 log:['logs',{a:'acao'},[]],
 users:['perfis',{},[]],
 comps:['comprovativos',{},['valor']],
 grupos:['grupos',{},[]]};
const KEY=Object.fromEntries(Object.entries(TB).map(([k,v])=>[v[0],k]));
const TS=['t','criado','decididoEm','anuladoEm','kycEm','validadoEm','contratoEmitido'];
const lt=x=>{if(!x)return'';const s=String(x);if(!s.includes('T')&&!s.includes(' '))return s;const d=new Date(s);return isNaN(d)?s.slice(0,16):iso(d)+'T'+pad(d.getHours())+':'+pad(d.getMinutes())};
function fromRow(k,r){const back=Object.fromEntries(Object.entries(TB[k][1]).map(([a,c])=>[c,a])),o={};
 for(const c in r)o[back[c]||camel(c)]=r[c];
 TB[k][2].forEach(n=>{if(o[n]!=null)o[n]=+o[n]});TS.forEach(t=>{if(typeof o[t]==='string'&&o[t].length>10)o[t]=lt(o[t])});return o}
function toRow(k,o,keep){const ren=TB[k][1],r={};keep=keep||[];
 for(const a in o){if(o[a]===undefined)continue;if(['id','num','por','t'].includes(a)&&!keep.includes(a))continue;r[ren[a]||snake(a)]=o[a]}return r}
function upsertLocal(k,o){const i=db[k].findIndex(x=>x.id===o.id);if(i>=0)db[k][i]=o;else if(k==='notif'||k==='log')db[k].unshift(o);else db[k].push(o)}
async function fetchAll(table,order,asc,limit){let out=[],from=0;const step=1000;
 for(;;){const {data,error}=await sb.from(table).select('*').order(order,{ascending:asc}).range(from,from+step-1);if(error)throw error;out=out.concat(data);if(data.length<step||(limit&&out.length>=limit))break;from+=step}
 return limit?out.slice(0,limit):out}
async function loadAll(){
 const spec={clientes:['nome',true],peds:['criado',false],loans:['inicio',true],pays:['data',true],caixa:['data',true],notif:['t',false,2000],docs:['criado',false],log:['t',false,400],users:['criado',true],comps:['criado',false],grupos:['nome',true]};
 const ks=Object.keys(spec),res=await Promise.all(ks.map(k=>fetchAll(TB[k][0],spec[k][0],spec[k][1],spec[k][2])));
 ks.forEach((k,i)=>db[k]=res[i].map(r=>fromRow(k,r)));
 const {data:c,error}=await sb.from('config').select('dados').eq('id',1).maybeSingle();if(error)throw error;
 db.cfg={...blank().cfg,...(c&&c.dados||{})};TODAY=iso(new Date());resetCalc();LAST_SYNC=Date.now()}
let LAST_SYNC=0;

const errMsg=e=>{const m=String(e&&(e.message||e.error_description||e.msg)||e);
 if(/row-level security|permission denied|42501/i.test(m))return'Sem permissão para esta acção.';
 if(/Failed to fetch|NetworkError|Load failed|network/i.test(m))return'Sem ligação à internet. Tente de novo quando a ligação voltar.';
 if(/foreign key/i.test(m))return'Não é possível: existem registos ligados a este.';
 if(/Invalid login credentials/i.test(m))return'Email ou palavra-passe incorrectos.';
 if(/Email not confirmed/i.test(m))return'Confirme primeiro o seu email (veja a caixa de entrada).';
 if(/already registered|already been registered/i.test(m))return'Já existe uma conta com este email.';
 if(/Password should be|at least \d+ char/i.test(m))return'A palavra-passe deve ter pelo menos 8 caracteres.';
 if(/rate limit|too many/i.test(m))return'Demasiadas tentativas. Espere um pouco e tente de novo.';
 if(/Invalid TOTP|invalid.*code|otp/i.test(m))return'Código de verificação incorrecto ou expirado.';
 if(/duplicate key/i.test(m))return'Este registo já existe.';
 return m.replace(/^Error:\s*/,'')};
async function ins(k,o,keep){const {data,error}=await sb.from(TB[k][0]).insert(toRow(k,o,keep)).select().single();if(error)throw error;const r=fromRow(k,data);upsertLocal(k,r);resetCalc();return r}
async function upd(k,id,o){const {data,error}=await sb.from(TB[k][0]).update(toRow(k,o)).eq('id',id).select().single();if(error)throw error;const r=fromRow(k,data);upsertLocal(k,r);resetCalc();return r}
async function del(k,id){const {error}=await sb.from(TB[k][0]).delete().eq('id',id);if(error)throw error;db[k]=db[k].filter(x=>x.id!==id);resetCalc()}
async function rpc(fn,args){const {data,error}=await sb.rpc(fn,args||{});if(error)throw error;return data}
async function refetch(k,id){const {data,error}=await sb.from(TB[k][0]).select('*').eq('id',id).maybeSingle();if(error)throw error;if(data)upsertLocal(k,fromRow(k,data));resetCalc();return data?fromRow(k,data):null}
let BUSY=false;
async function run(fn,acao){if(BUSY)return;BUSY=true;document.body.classList.add('busy');
 try{const r=await fn();if(acao)logA(typeof acao==='function'?acao(r):acao);resetCalc();render();return r||true}
 catch(e){toast(errMsg(e),1);console.error(e)}finally{BUSY=false;document.body.classList.remove('busy')}}
function logA(a){if(sb)sb.from('logs').insert({acao:String(a).slice(0,500)}).then(({error})=>{if(error)console.warn(error)})}

/* ---------- tempo real e ligação ---------- */
let RT=null,rtTimer=null,ONLINE=navigator.onLine!==false;
function setSync(state,text){const d=$('#syncdot');if(!d)return;d.className='dot '+state;d.title=text;const t=$('#synctxt');if(t)t.textContent=text}
function live(){if(RT)sb.removeChannel(RT);
 RT=sb.channel('mc-'+uid()).on('postgres_changes',{event:'*',schema:'public'},p=>{const tb=p.table;
  if(tb==='config'){if(p.new&&p.new.dados)db.cfg={...blank().cfg,...p.new.dados}}
  else{const k=KEY[tb];if(!k)return;if(p.eventType==='DELETE'){const id=p.old&&p.old.id;db[k]=db[k].filter(x=>x.id!==id)}else upsertLocal(k,fromRow(k,p.new));
   if(tb==='perfis'&&p.new&&ME&&p.new.id===ME.id){ME=fromRow('users',p.new);if(!ME.activo)return showPending(ME.email)}}
  resetCalc();clearTimeout(rtTimer);rtTimer=setTimeout(softRender,250)})
 .subscribe(s=>{if(s==='SUBSCRIBED')setSync('ok','Ligado · tempo real');else if(s==='CHANNEL_ERROR'||s==='TIMED_OUT')setSync('warn','Ligação instável — a tentar');else if(s==='CLOSED')setSync('bad','Desligado')})}
async function resync(){if(!ME||!sb)return;try{await loadAll();live();softRender()}catch(e){console.warn(e)}}
addEventListener('online',()=>{ONLINE=true;$('#offline').hidden=true;toast('Ligação restabelecida. A actualizar…');resync()});
addEventListener('offline',()=>{ONLINE=false;$('#offline').hidden=false;setSync('bad','Sem internet')});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&ME&&Date.now()-LAST_SYNC>120000)resync()});
