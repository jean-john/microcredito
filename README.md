# JJ Microcrédito — sistema de gestão (versão 3)

Sistema web para gerir um microcrédito de ponta a ponta:

- **Pedidos de crédito** com análise de risco automática, parecer, aprovação por um administrador (opção dos "quatro olhos") e desembolso
- **Clientes** com classificação de risco A–D pelo histórico de pagamentos, rendimento e taxa de esforço, limite de crédito, fiador, bloqueio e **documentos/fotos** (BI, negócio, contratos)
- **Empréstimos e pagamentos**: plano de prestações, multas, recibos; pagamentos **nunca se apagam**, anulam-se com motivo
- **Alertas e avisos** por WhatsApp, SMS e email, com envio automático diário por email
- **Relatórios**: mensal (resultados, PAR30, carteira), por pessoa, extractos de cliente em PDF, exportação para Excel
- **Segurança**: login com aprovação de contas, papéis, **verificação em dois passos (2FA)**, sessão que expira, confirmação da palavra-passe em acções críticas, **auditoria** completa de todas as alterações, validações na própria base de dados
- **Caixa**, **projecções**, tempo real entre utilizadores e aviso quando a ligação à internet falha
- **Novo na versão 3:**
  - **KYC** com verificações automáticas: formato do BI e do NUIT, validade, maioridade, telefone moçambicano, duplicados, documentos e referência comunitária.
  - **Validações**: documentos, comprovativos, KYC e contratos são validados por uma pessoa diferente de quem os carregou, ou devolvidos com o motivo.
  - **Contrato** gerado automaticamente. O assinado é carregado e validado antes do desembolso.
  - **Desembolso** por M-Pesa, e-Mola, mKesh ou banco, com destino e referência.
  - **Comprovativos de pagamento** com verificação automática: referência única, valor dentro da dívida, datas, número de origem e imagem.
  - **Recibo festivo** com progresso, marcos e pagamentos a tempo seguidos, e uma imagem para partilhar por WhatsApp.
  - **Grupos solidários** com bloqueio do novo ciclo se um membro estiver em atraso.
  - **Provisões por antiguidade do atraso (PAR)** e **fecho do dia** por método e por pessoa, para conciliar com os extractos.

| Parte | Tecnologia |
|---|---|
| Site | HTML/CSS/JS sem build, GitHub Pages |
| Base de dados, login, ficheiros | Supabase (PostgreSQL + Auth + Storage + Realtime) |
| Email automático | Supabase Edge Function + Brevo |

```
index.html, css/app.css, js/*.js     aplicação
config.js                            ligação ao Supabase (URL + publishable key)
vendor/supabase-2.119.1.js           biblioteca do Supabase (incluída, sem depender de CDN)
supabase/schema.sql                  tabelas, regras de acesso, funções, auditoria, ficheiros
supabase/functions/avisos-diarios/   envio diário de emails
supabase/agendar_emails.sql          agendamento diário (07:37 Maputo)
```

---

## Actualizar para a versão mais recente (quem já tem o sistema a funcionar)

1. **Supabase → SQL Editor → New query** → cole todo o `supabase/schema.sql` → **Run**. Os dados mantêm-se; o script acrescenta o que falta.
2. Abra o site e recarregue a página (no telemóvel, feche e volte a abrir).
3. Em **A minha conta**, active a **verificação em dois passos**: muito recomendado para administradores.
4. Em **Definições → Risco e segurança**, reveja a taxa de esforço máxima, o tempo de sessão e a regra dos quatro olhos.

A partir da versão 2, os empréstimos novos nascem de um **pedido aprovado**. Os agentes fazem pedidos e os administradores aprovam.

A partir da versão 3, um pedido só é aprovado com o **KYC verificado**, e só é desembolsado com o **contrato assinado validado**. Ambas as regras podem ser desligadas em Definições. Os clientes que já existiam começam com KYC "incompleto": complete os dados, carregue a foto do BI e a foto do cliente, valide-as e verifique o KYC.

---

## Instalação de raiz (cerca de 30 minutos)

### 1. Supabase
1. Crie um projecto em [supabase.com](https://supabase.com).
2. **SQL Editor → New query**: cole `supabase/schema.sql` → **Run**.
3. **Authentication → URL Configuration**: em *Site URL* e *Redirect URLs* ponha o endereço do site (ex.: `https://jean-john.github.io/microcredito/`).
4. **Authentication → Sign In / Providers → Email**: deixe *Confirm email* ligado. Ponha **Minimum password length = 10**.
5. **Project Settings → API Keys**: copie o **Project URL** e a **Publishable key** (`sb_publishable_…`). **Nunca use nem partilhe a Secret key (`sb_secret_…`).**

### 2. Site
1. Ponha os dois valores no `config.js`.
2. **Settings → Pages**: *Deploy from a branch*, `main`, `/ (root)`.

### 3. Primeira entrada
1. **Criar conta**. **A primeira conta fica Administrador.**
2. Active a 2FA em **A minha conta**.
3. Para juntar alguém: **Utilizadores → Convidar pessoa**. A pessoa cria a conta e o administrador aprova-a e escolhe o papel.

| Papel | O que pode fazer |
|---|---|
| Administrador | Tudo: aprovar pedidos, caixa, definições, utilizadores, anular pagamentos, auditoria |
| Agente | Clientes, documentos, pedidos e análise, desembolsos aprovados, pagamentos, avisos |
| Consulta | Só ver |

---

## Como as regras de segurança funcionam

Todas as regras estão **na base de dados**, por isso ninguém as contorna, nem com o código do site alterado:

- Sem conta aprovada, ou sem o código 2FA quando este está activo, não se lê nada.
- Um agente não aprova pedidos nem cria empréstimos sem pedido aprovado.
- Com os **quatro olhos** ligados, quem faz o pedido não o pode aprovar.
- Cliente **bloqueado** ou acima do **limite** não é aprovado.
- Os pagamentos não podem:
  - ter data futura;
  - ter data anterior ao desembolso;
  - ultrapassar o que falta pagar;
  - entrar num empréstimo cancelado.
- Pagamentos, avisos e registos **não se apagam nem alteram**. Os pagamentos anulam-se com motivo e autor.
- Ninguém muda o próprio papel. Nunca se fica sem nenhum administrador.
- Cada alteração fica na **auditoria**, com o antes e o depois, e só os administradores a lêem.
- Os documentos ficam numa pasta **privada** e abrem com links que expiram em minutos.
- Documentos, comprovativos e KYC só mudam de estado pelas funções de validação. Quem carregou não valida (excepto administradores).
- Se o BI, o NUIT, o nome ou a data de nascimento mudarem, o KYC volta a "por verificar".
- Cada referência de transacção só pode ser usada uma vez. Pagamentos por carteira móvel ou banco exigem referência.
- O site recusa arrancar se tiver a chave secreta e usa *Content Security Policy*. A biblioteca do Supabase vai incluída no próprio site.

---

## Email automático aos clientes (opcional)

Todas as manhãs, às 07:37, o sistema envia emails aos clientes:
- um **lembrete** X dias antes do vencimento e no próprio dia;
- um **aviso de atraso** no 1.º dia depois da tolerância e, a seguir, de 7 em 7 dias.

Só recebem os clientes com email registado e com "Aceita avisos automáticos" marcado.

1. **Brevo** ([brevo.com](https://www.brevo.com), 300 emails/dia grátis): confirme um remetente e crie uma API key. O ideal é ter um domínio próprio autenticado.
2. **Edge Functions → Deploy a new function → Via Editor**: dê-lhe o nome `avisos-diarios`, cole o `supabase/functions/avisos-diarios/index.ts` e faça **Deploy**. Depois **desligue "Verify JWT"**, porque a função faz a sua própria verificação.
3. **Edge Functions → Secrets**:

   | Segredo | Valor |
   |---|---|
   | `BREVO_API_KEY` | a API key do Brevo |
   | `BREVO_REMETENTE` | o email remetente confirmado no Brevo |
   | `AVISOS_SEGREDO` | um texto secreto à sua escolha |
   | `SERVICE_KEY` | só se a função disser que falta: uma Secret key nova |

4. Em `supabase/agendar_emails.sql`, substitua os três `<<< >>>` e execute o ficheiro no SQL Editor.
5. No site, ligue o envio em **Definições** e teste com **Ver os envios de hoje** e **Enviar agora**.

WhatsApp e SMS são enviados com um clique em **Alertas**. O modo **Avisar em sequência** passa por todos os clientes do dia.

---

## Cuidados

- **Cópias de segurança:** o plano gratuito do Supabase não faz cópias automáticas. Use **Definições → Descarregar cópia completa** todas as semanas, ou passe para o plano Pro (cópias diárias).
- **Pausa no plano gratuito:** um projecto parado 7 dias é pausado. Reactiva-se no painel do Supabase.
- **Emails de login e recuperação:** para uso diário, configure o SMTP do Brevo em **Authentication → Emails → SMTP Settings**.
- **Regulação:** a actividade de microcrédito em Moçambique é regulada pelo Banco de Moçambique. Confirme os requisitos de registo ou licenciamento.
