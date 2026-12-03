# JJ Microcrédito — sistema de gestão

Sistema web para gerir um microcrédito: clientes, empréstimos, prestações, pagamentos e recibos, alertas de vencimento e atraso, avisos aos clientes por WhatsApp, SMS e email, projecções, caixa, utilizadores com papéis e registo de actividade.

- **Site:** HTML/CSS/JS sem build, servido pelo GitHub Pages
- **Base de dados e login:** Supabase (PostgreSQL + Auth + Realtime), com regras de acesso por papel
- **Email automático:** Supabase Edge Function + Brevo, agendado todos os dias

```
index.html                                   aplicação
config.js                                    ligação ao Supabase (URL + anon key)
supabase/schema.sql                          tabelas, regras de acesso, funções
supabase/functions/avisos-diarios/index.ts   envio diário de emails
supabase/agendar_emails.sql                  agendamento diário (07:37 Maputo)
```

---

## Instalação (uma vez, cerca de 30 minutos)

### 1. Criar o projecto no Supabase
1. Crie uma conta em [supabase.com](https://supabase.com) e um **New project**. Escolha uma palavra-passe forte para a base de dados e guarde-a.
2. Espere 1–2 minutos até o projecto ficar pronto.

### 2. Criar as tabelas e as regras de acesso
1. No projecto: **SQL Editor → New query**.
2. Cole todo o conteúdo de `supabase/schema.sql` e carregue em **Run**. Deve aparecer "Success".

### 3. Ligar o site ao Supabase
1. No Supabase: **Project Settings → API** (ou o botão **Connect**). Copie o **Project URL** e a **Publishable key** (`sb_publishable_…`; em projectos antigos, a *anon public key*). **Nunca use nem partilhe a Secret key (`sb_secret_…`).**
2. Edite `config.js` aqui no GitHub (ícone do lápis), cole os dois valores e faça **Commit**.

> A *publishable key* pode ser pública. Quem não tiver conta aprovada não consegue ler nem alterar nada: as regras estão na base de dados.

### 4. Publicar no GitHub Pages
1. No repositório: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, ramo `main`, pasta `/ (root)`. Guarde.
2. Depois de 1–2 minutos o site fica em `https://<utilizador>.github.io/<repositório>/`.

> O GitHub Pages num repositório **privado** exige o plano GitHub Pro. Num repositório público o código fica visível, mas **os dados não**: estão no Supabase, protegidos por login.

### 5. Endereço do site no Supabase (para os emails de confirmação e recuperação)
**Authentication → URL Configuration**:
- **Site URL:** o endereço do GitHub Pages.
- **Redirect URLs:** acrescente o mesmo endereço.

### 6. Primeira entrada
1. Abra o site e carregue em **Criar conta**. **A primeira conta fica Administrador.**
2. Confirme o email e entre.
3. Se já usava a versão anterior, nessa versão vá a **Definições → Copiar todos os dados**. Depois, aqui, faça **Definições → Importar cópia** e cole o texto.
4. Para juntar o sócio: **Utilizadores → Convidar pessoa**. Ele cria a conta e você carrega em **Aprovar** e escolhe o papel.

| Papel | O que pode fazer |
|---|---|
| Administrador | Tudo: caixa, definições, utilizadores, anular pagamentos, cancelar empréstimos |
| Agente | Clientes, empréstimos, pagamentos e avisos |
| Consulta | Só ver |

---

## Email automático aos clientes (opcional)

Todas as manhãs, às 07:37, o servidor envia:
- um **lembrete** X dias antes do vencimento (X = "avisar com antecedência" nas Definições) e no próprio dia;
- um **aviso de atraso** no 1.º dia depois da tolerância e, depois disso, de 7 em 7 dias.

Só recebe quem tem email registado e "Aceita receber avisos automáticos" marcado. Os envios ficam no histórico de Alertas e nunca saem duas vezes no mesmo dia.

### a) Brevo (envio de emails, 300 por dia no plano gratuito)
1. Crie conta em [brevo.com](https://www.brevo.com).
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender**: o email que vai aparecer como remetente. Confirme-o.
3. **SMTP & API → API Keys → Generate a new API key**. Copie a chave.

> Para os emails não irem parar ao spam, o ideal é um domínio próprio (ex.: `avisos@seunegocio.co.mz`), autenticado no Brevo em *Domains*.

### b) Instalar a função de envio
**Edge Functions → Deploy a new function → Via Editor**. Nome: `avisos-diarios`. Apague o exemplo, cole o conteúdo de `supabase/functions/avisos-diarios/index.ts` e carregue em **Deploy**. Depois, nos detalhes da função, **desligue "Verify JWT"** (a função verifica sozinha quem a chama).

(Com a Supabase CLI: `supabase functions deploy avisos-diarios`.)

### c) Segredos da função
**Edge Functions → Secrets → Add new secret**:

| Nome | Valor |
|---|---|
| `BREVO_API_KEY` | a chave do Brevo |
| `BREVO_REMETENTE` | o email remetente confirmado no Brevo |
| `SERVICE_KEY` | só se a função se queixar de falta de chave: uma *Secret key* nova criada em Project Settings → API Keys |
| `AVISOS_SEGREDO` | um texto secreto à sua escolha (ex.: 30 letras e números ao acaso) |

### d) Agendar
Abra `supabase/agendar_emails.sql`, substitua os três valores marcados com `<<< >>>` (ID do projecto, publishable key e `AVISOS_SEGREDO`) e execute-o no **SQL Editor**.

### e) Ligar e testar
No site: **Definições → Enviar emails automáticos aos clientes todos os dias → Guardar**. Depois use **Ver os envios de hoje** para ver a lista sem enviar nada, e **Enviar agora** para testar. Para um teste real, crie um cliente com o seu próprio email e um empréstimo com uma prestação a vencer hoje.

### WhatsApp e SMS automáticos
Hoje, o envio por WhatsApp e SMS é feito com um clique na página **Alertas**. O modo **Avisar em sequência** passa por todos os clientes do dia. O Brevo também envia SMS e WhatsApp (WhatsApp Business, pago por mensagem). Quando tiver isso activo, a mesma função diária pode passar a usá-los.

---

## Cuidados

- **Cópias de segurança:** o plano gratuito do Supabase **não faz cópias automáticas**. Use **Definições → Copiar todos os dados** uma vez por semana e guarde o texto num local seguro. O plano Pro faz cópias diárias.
- **Projecto em pausa:** no plano gratuito, um projecto sem actividade durante 1 semana é pausado. Pode reactivá-lo no painel do Supabase.
- **Emails de confirmação e recuperação:** o serviço de email incluído no Supabase tem um limite baixo por hora. Para uso diário, configure o SMTP do Brevo em **Authentication → Emails → SMTP Settings** (smtp-relay.brevo.com, porta 587, com o login SMTP do Brevo).
- **Regulação:** a actividade de microcrédito em Moçambique é regulada pelo Banco de Moçambique. Confirme os requisitos de registo ou licenciamento antes de operar.
