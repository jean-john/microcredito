"use strict";
/* ---------- utilizador e permissões ---------- */
let ME=null,RECOVERY=/type=recovery/.test(INIT_HASH);
const meU=()=>ME||{id:'',nome:'',papel:'Consulta'};
const can=lv=>{const p=meU().papel;return lv==='admin'?p==='Administrador':(p==='Administrador'||p==='Agente')};

/* ---------- ecrãs de entrada ---------- */
function screen(n){$('#gate').hidden=n==='app';$('#app').hidden=n!=='app'}
function gate(html){screen('gate');$('#gate-body').innerHTML=html;const f=$('#gate-body input');if(f)f.focus()}
const gmsg=(t,err)=>{const m=$('#gmsg');if(m){m.textContent=t;m.className='gmsg'+(err?' e':'');m.hidden=!t}};
function showAuth(mode,msg){mode=mode||'entrar';
 const T={
  entrar:`<h1>Entrar</h1><p class="mut" style="margin:0">Use o email e a palavra-passe da sua conta.</p><form data-g="entrar"><div><label class="lbl" for="ge">Email</label><input id="ge" name="email" type="email" autocomplete="username" required></div><div><label class="lbl" for="gp">Palavra-passe</label><input id="gp" name="pass" type="password" autocomplete="current-password" required></div><button class="btn">Entrar</button></form><p id="gmsg" class="gmsg" hidden></p><div class="glinks"><a data-g="criar" href="#">Criar conta</a><a data-g="recuperar" href="#">Esqueci-me da palavra-passe</a></div>`,
  criar:`<h1>Criar conta</h1><p class="mut" style="margin:0">A primeira conta fica administradora. As seguintes precisam de aprovação de um administrador.</p><form data-g="criar"><div><label class="lbl" for="gn">Nome completo</label><input id="gn" name="nome" required autocomplete="name"></div><div><label class="lbl" for="ge">Email</label><input id="ge" name="email" type="email" required autocomplete="username"></div><div><label class="lbl" for="gp">Palavra-passe</label><input id="gp" name="pass" type="password" minlength="10" required autocomplete="new-password"><p class="hint">Mínimo 10 caracteres, com letras e números.</p></div><button class="btn">Criar conta</button></form><p id="gmsg" class="gmsg" hidden></p><div class="glinks"><a data-g="entrar" href="#">Já tenho conta</a></div>`,
  recuperar:`<h1>Recuperar acesso</h1><p class="mut" style="margin:0">Enviamos-lhe um link para definir uma nova palavra-passe.</p><form data-g="recuperar"><div><label class="lbl" for="ge">Email</label><input id="ge" name="email" type="email" required></div><button class="btn">Enviar link</button></form><p id="gmsg" class="gmsg" hidden></p><div class="glinks"><a data-g="entrar" href="#">Voltar</a></div>`,
  nova:`<h1>Nova palavra-passe</h1><form data-g="nova"><div><label class="lbl" for="gp">Nova palavra-passe</label><input id="gp" name="pass" type="password" minlength="10" required autocomplete="new-password"><p class="hint">Mínimo 10 caracteres, com letras e números.</p></div><div><label class="lbl" for="gp2">Repita</label><input id="gp2" name="pass2" type="password" minlength="10" required autocomplete="new-password"></div><button class="btn">Guardar e entrar</button></form><p id="gmsg" class="gmsg" hidden></p>`,
  mfa:`<h1>Verificação em dois passos</h1><p class="mut" style="margin:0">Escreva o código de 6 dígitos da sua aplicação de autenticação.</p><form data-g="mfa"><div><label class="lbl" for="gc">Código</label><input id="gc" name="code" class="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></div><button class="btn">Confirmar</button></form><p id="gmsg" class="gmsg" hidden></p><div class="glinks"><a data-g="sair" href="#">Sair</a></div>`};
 gate(T[mode]);if(msg)gmsg(msg[0],msg[1])}
function showPending(email){screen('gate');if(RT){sb.removeChannel(RT);RT=null}
 gate(`<h1>Conta por aprovar</h1><p>A conta <b>${esc(email||'')}</b> foi criada e aguarda aprovação de um administrador.</p><p class="mut">Peça a um administrador para a aprovar em Utilizadores. Depois carregue em “Verificar de novo”.</p><div class="acts"><button class="btn" data-g="verificar">Verificar de novo</button><button class="btn g" data-g="sair">Sair</button></div>`)}
function showSetup(){if(/^sb_secret_/.test(CONF.supabaseAnonKey||''))return gate(`<h1>Chave errada</h1><p class="red">O config.js tem a chave <b>secreta</b> (sb_secret_…). Retire-a já, troque-a no Supabase e use a <b>publishable key</b> (sb_publishable_…).</p>`);
 gate(`<h1>Falta ligar a base de dados</h1><p>Abra o ficheiro <b>config.js</b> e cole o <b>Project URL</b> e a <b>publishable key</b> do Supabase. O guia completo está no README.</p>`)}
const strong=p=>p.length>=10&&/[a-zA-Z]/.test(p)&&/\d/.test(p);

/* ---------- 2FA ---------- */
async function needsMfa(){try{const {data}=await sb.auth.mfa.getAuthenticatorAssuranceLevel();return data&&data.nextLevel==='aal2'&&data.currentLevel!=='aal2'}catch(e){return false}}
async function verifyMfa(code){const {data:f,error:e1}=await sb.auth.mfa.listFactors();if(e1)throw e1;const t=(f.totp||[]).find(x=>x.status==='verified');if(!t)throw new Error('Sem verificação em dois passos activa.');
 const {error}=await sb.auth.mfa.challengeAndVerify({factorId:t.id,code:String(code).trim()});if(error)throw error}

/* ---------- entrar ---------- */
async function enter(user){
 if(await needsMfa())return showAuth('mfa');
 gate('<p class="mut">A abrir o sistema…</p>');
 const {data:p,error}=await sb.from('perfis').select('*').eq('id',user.id).maybeSingle();
 if(error){return showAuth('entrar',[errMsg(error),1])}
 if(!p||!p.activo){ME=p?fromRow('users',p):null;return showPending(user.email)}
 ME=fromRow('users',p);
 try{await loadAll()}catch(e){return showAuth('entrar',[errMsg(e),1])}
 if(/access_token|type=/.test(location.hash))history.replaceState(null,'',location.pathname+location.search);
 screen('app');initSim();live();render();touch();
 if(meU().papel==='Administrador'&&!db.cfg._aviso2fa){try{const {data}=await sb.auth.mfa.listFactors();if(!(data&&data.totp||[]).some(x=>x.status==='verified'))setTimeout(()=>toast('Dica: active a verificação em dois passos em A minha conta.'),1500)}catch(e){}}}
async function boot(){
 if(!sb)return showSetup();
 sb.auth.onAuthStateChange((ev)=>{
  if(ev==='PASSWORD_RECOVERY'){RECOVERY=true;showAuth('nova')}
  else if(ev==='SIGNED_OUT'){ME=null;if(RT){sb.removeChannel(RT);RT=null}if(!$('#gate-body .gmsg:not([hidden])'))showAuth('entrar',OUT_MSG);OUT_MSG=null}});
 const {data:{session}}=await sb.auth.getSession();
 if(RECOVERY&&session)return showAuth('nova');
 if(!session)return showAuth('entrar');
 await enter(session.user)}
let OUT_MSG=null;
function sair(msg){OUT_MSG=msg||null;close();sb.auth.signOut()}

/* ---------- sessão expira por inactividade ---------- */
let LAST_ACT=Date.now();
function touch(){LAST_ACT=Date.now()}
['click','keydown','pointermove','touchstart','scroll'].forEach(ev=>addEventListener(ev,touch,{passive:true}));
setInterval(()=>{if(!ME)return;const min=+db.cfg.sessaoMin||30;if(Date.now()-LAST_ACT>min*60000)sair(['Sessão terminada por inactividade. Entre de novo.',0])},30000);

/* ---------- confirmar identidade antes de acções críticas ---------- */
function reauth(title,text,btn,fn){modal(title,`<form data-f="reauth"><p style="margin-top:0">${text}</p><div class="fg"><div class="w"><label for="ra">A sua palavra-passe</label><input id="ra" name="pass" type="password" autocomplete="current-password" required></div>
 <div class="w" id="raCode" hidden><label for="rc">Código de verificação (2FA)</label><input id="rc" name="code" class="code" inputmode="numeric" maxlength="6"></div></div>
 <div class="acts" style="margin-top:18px"><button class="btn d">${btn}</button><button type="button" class="btn g" data-act="close">Voltar</button></div></form>`);
 md._reauth=fn;sb.auth.mfa.listFactors().then(({data})=>{if((data&&data.totp||[]).some(x=>x.status==='verified')){$('#raCode').hidden=false;$('#rc').required=true}}).catch(()=>{})}
async function doReauth(v){const {error}=await sb.auth.signInWithPassword({email:ME.email,password:v.pass});if(error)throw error;if(v.code)await verifyMfa(v.code)}

document.addEventListener('click',e=>{const a=e.target.closest('#gate [data-g]');if(!a||a.tagName==='FORM')return;e.preventDefault();const g=a.dataset.g;
 if(g==='sair')sair();else if(g==='verificar')sb.auth.getSession().then(({data})=>data.session?enter(data.session.user):showAuth('entrar'));else showAuth(g)});
document.addEventListener('submit',async e=>{const f=e.target.closest('form[data-g]');if(!f)return;e.preventDefault();const v=Object.fromEntries(new FormData(f)),g=f.dataset.g,b=f.querySelector('button');b.disabled=true;gmsg('');
 try{
  if(g==='entrar'){const {data,error}=await sb.auth.signInWithPassword({email:v.email.trim(),password:v.pass});if(error)throw error;await enter(data.user)}
  else if(g==='criar'){if(!strong(v.pass))throw new Error('A palavra-passe deve ter pelo menos 10 caracteres, com letras e números.');
   const {data,error}=await sb.auth.signUp({email:v.email.trim(),password:v.pass,options:{data:{nome:v.nome.trim()},emailRedirectTo:location.origin+location.pathname}});if(error)throw error;
   if(data.session)await enter(data.user);else showAuth('entrar',['Conta criada. Enviámos um email de confirmação para '+v.email.trim()+' — abra-o e depois entre aqui.',0])}
  else if(g==='recuperar'){const {error}=await sb.auth.resetPasswordForEmail(v.email.trim(),{redirectTo:location.origin+location.pathname});if(error)throw error;gmsg('Se o email existir, recebe um link dentro de minutos.')}
  else if(g==='nova'){if(v.pass!==v.pass2)throw new Error('As palavras-passe não coincidem.');if(!strong(v.pass))throw new Error('A palavra-passe deve ter pelo menos 10 caracteres, com letras e números.');
   const {data,error}=await sb.auth.updateUser({password:v.pass});if(error)throw error;RECOVERY=false;await enter(data.user)}
  else if(g==='mfa'){await verifyMfa(v.code);const {data}=await sb.auth.getUser();await enter(data.user)}
 }catch(err){gmsg(/coincidem|10 caracteres/.test(err.message)?err.message:errMsg(err),1)}finally{if(document.body.contains(b))b.disabled=false}});
