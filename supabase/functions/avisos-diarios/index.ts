// Supabase Edge Function: avisos-diarios
// Envia por email (Brevo) os lembretes de pagamento e os avisos de atraso do dia.
//
// Segredos necessários (Supabase → Edge Functions → Secrets):
//   BREVO_API_KEY     chave da API do Brevo (brevo.com → SMTP & API → API keys)
//   BREVO_REMETENTE   email remetente verificado no Brevo (ex.: microcredito@gmail.com)
//   AVISOS_SEGREDO    texto secreto à sua escolha, usado pelo agendamento diário
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem automaticamente. Se o projecto só tiver as
// chaves novas (sb_secret_...), crie também o segredo SERVICE_KEY com uma chave secreta.
// Ao instalar, DESLIGUE a opção "Verify JWT": a função faz a sua própria verificação.
//
// Chamadas aceites:
//   - agendamento diário, com o cabeçalho  x-segredo: <AVISOS_SEGREDO>
//   - um administrador com sessão iniciada (botões em Definições do sistema)
//   Corpo opcional: {"simular": true} → devolve a lista sem enviar nada.

import { createClient } from "npm:@supabase/supabase-js@2.119.1";

const MES = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pd = (s: string) => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const addDays = (s: string, n: number) => { const d = pd(s); d.setDate(d.getDate() + n); return iso(d); };
const addMonths = (s: string, n: number) => { const d = pd(s), day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return iso(d); };
const diff = (a: string, b: string) => Math.round((pd(a).getTime() - pd(b).getTime()) / 864e5);
const fd = (s: string) => { const d = pd(s); return `${pad(d.getDate())} ${MES[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`; };
const r2 = (x: unknown) => Math.round((+(x as number) || 0) * 100) / 100;

const FREQ: Record<string, { p: number; due: (s: string, k: number) => string }> = {
  semanal: { p: 52, due: (s, k) => addDays(s, 7 * k) },
  quinzenal: { p: 26, due: (s, k) => addDays(s, 14 * k) },
  mensal: { p: 12, due: (s, k) => addMonths(s, k) },
};
const DEF = {
  nome: "Microcrédito", moeda: "MT", multa: 5, carencia: 3, aviso: 3, autoEmail: false,
  tLemb: "Olá {nome}, lembramos que a prestação {inst} do empréstimo {num}, no valor de {valor}, vence a {data}. Obrigado. — {inst_nome}",
  tAtr: "Olá {nome}, a prestação {inst} do empréstimo {num} venceu a {data} e está em atraso há {dias} dias. Valor em falta: {valor}. Por favor regularize o pagamento. — {inst_nome}",
};

type Loan = { id: string; num: string; cliente_id: string; valor: number; taxa: number; metodo: string; freq: string; n: number; inicio: string; estado: string };
type Inst = { k: number; data: string; capital: number; juro: number; total: number; falta: number };

function sched(l: Loan): Inst[] {
  const f = FREQ[l.freq] || FREQ.mensal, i = (+l.taxa || 0) / 100 * 12 / f.p, n = Math.max(1, +l.n || 1), P = +l.valor || 0, out: Inst[] = [];
  if (l.metodo === "decrescente" && i > 0) {
    const pmt = P * i / (1 - Math.pow(1 + i, -n)); let bal = P;
    for (let k = 1; k <= n; k++) { const ju = r2(bal * i); const cap = k === n ? r2(bal) : r2(pmt - ju); bal = r2(bal - cap); out.push({ k, data: f.due(l.inicio, k), capital: cap, juro: ju, total: r2(cap + ju), falta: 0 }); }
  } else {
    const cap = r2(P / n), ju = r2(P * i);
    for (let k = 1; k <= n; k++) { const c = k === n ? r2(P - cap * (n - 1)) : cap; out.push({ k, data: f.due(l.inicio, k), capital: c, juro: ju, total: r2(c + ju), falta: 0 }); }
  }
  return out;
}

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b, null, 1), { status, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-segredo" } });

// deno-lint-ignore no-explicit-any
async function all(sb: any, table: string, filter?: [string, string]) {
  let out: any[] = [], from = 0;
  for (;;) {
    let q = sb.from(table).select("*").range(from, from + 999);
    if (filter) q = q.eq(filter[0], filter[1]);
    const { data, error } = await q; if (error) throw error;
    out = out.concat(data); if (data.length < 1000) break; from += 1000;
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return json({ ok: true });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, (Deno.env.get("SERVICE_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))!, { auth: { persistSession: false } });

  // --- quem está a chamar ---
  const segredo = Deno.env.get("AVISOS_SEGREDO");
  let autorizado = !!segredo && req.headers.get("x-segredo") === segredo;
  if (!autorizado) {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data } = await sb.auth.getUser(token);
    if (data?.user) {
      const { data: p } = await sb.from("perfis").select("papel,activo").eq("id", data.user.id).maybeSingle();
      autorizado = !!p && p.activo && p.papel === "Administrador";
    }
  }
  if (!autorizado) return json({ erro: "Não autorizado." }, 401);

  let corpo: any = {}; try { corpo = await req.json(); } catch { /* sem corpo */ }
  const simular = !!corpo.simular;

  try {
    const { data: cfgRow } = await sb.from("config").select("dados").eq("id", 1).maybeSingle();
    const cfg = { ...DEF, ...(cfgRow?.dados || {}) };
    if (!cfg.autoEmail && !simular && !corpo.forcar) return json({ enviados: 0, motivo: "O envio automático está desligado nas Definições." });

    const HOJE = new Intl.DateTimeFormat("en-CA", { timeZone: Deno.env.get("FUSO") || "Africa/Maputo" }).format(new Date());
    const moeda = cfg.moeda || "MT";
    const mt = (x: number) => { const v = r2(x); const [a, b] = Math.abs(v).toFixed(2).split("."); return (v < 0 ? "−" : "") + a.replace(/\B(?=(\d{3})+(?!\d))/g, " ") + "," + b + " " + moeda; };
    const fill = (t: string, v: Record<string, unknown>) => String(t || "").replace(/\{(\w+)\}/g, (m, k) => (v[k] ?? m) as string);

    const [clientes, loans, pays, enviadosHoje] = await Promise.all([
      all(sb, "clientes"), all(sb, "emprestimos", ["estado", "activo"]), all(sb, "pagamentos"),
      sb.from("notificacoes").select("emprestimo_id,k,tipo").eq("canal", "email").gte("t", HOJE + "T00:00:00+02:00").then((r) => r.data || []),
    ]);
    const jaEnviado = new Set(enviadosHoje.map((n: any) => `${n.emprestimo_id}|${n.k}|${n.tipo}`));
    const cliById = new Map(clientes.map((c: any) => [c.id, c]));
    const pagoPor = new Map<string, number>();
    pays.filter((p: any) => !p.anulado).forEach((p: any) => pagoPor.set(p.emprestimo_id, r2((pagoPor.get(p.emprestimo_id) || 0) + +p.valor)));

    const av = +cfg.aviso || 0, car = +cfg.carencia || 0, lista: any[] = [];
    for (const l of loans as Loan[]) {
      const c: any = cliById.get(l.cliente_id);
      if (!c || !c.email || c.notif === false) continue;
      const s = sched(l); let rest = pagoPor.get(l.id) || 0;
      for (const x of s) { const pago = r2(Math.min(rest, x.total)); rest = r2(rest - pago); x.falta = r2(x.total - pago); }
      for (const x of s.filter((y) => y.falta > 0.009)) {
        const d = diff(x.data, HOJE); let tipo: string | null = null;
        if (d === av || d === 0) tipo = "lembrete";
        else if (d < 0) { const late = -d; if (late > car && (late - car - 1) % 7 === 0) tipo = "atraso"; }
        if (!tipo || jaEnviado.has(`${l.id}|${x.k}|${tipo}`)) continue;
        const v = { nome: String(c.nome).split(" ")[0], num: l.num, inst: `${x.k}/${l.n}`, valor: mt(x.falta), data: fd(x.data), dias: Math.abs(d), inst_nome: cfg.nome };
        lista.push({ cliente_id: c.id, emprestimo_id: l.id, k: x.k, tipo, para: c.email, cliente: c.nome, emprestimo: l.num,
          assunto: (tipo === "atraso" ? "Prestação em atraso" : "Lembrete de pagamento") + " — " + l.num,
          texto: fill(tipo === "atraso" ? cfg.tAtr : cfg.tLemb, v) });
      }
    }
    if (simular) return json({ hoje: HOJE, aEnviar: lista.length, lista: lista.map(({ para, cliente, emprestimo, tipo, assunto, texto }) => ({ para, cliente, emprestimo, tipo, assunto, texto })) });

    const apiKey = Deno.env.get("BREVO_API_KEY"), remetente = Deno.env.get("BREVO_REMETENTE");
    if (!apiKey || !remetente) return json({ erro: "Faltam os segredos BREVO_API_KEY e/ou BREVO_REMETENTE." }, 500);

    const ok: string[] = [], falhas: string[] = [];
    for (const it of lista.slice(0, 280)) {
      const r = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST", headers: { "api-key": apiKey, "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ sender: { name: cfg.nome, email: remetente }, to: [{ email: it.para, name: it.cliente }], subject: it.assunto, textContent: it.texto }),
      });
      if (r.ok) {
        ok.push(`${it.cliente} (${it.emprestimo}, ${it.tipo})`);
        await sb.from("notificacoes").insert({ cliente_id: it.cliente_id, emprestimo_id: it.emprestimo_id, k: it.k, tipo: it.tipo, canal: "email", automatico: true, por: null });
      } else falhas.push(`${it.cliente}: ${r.status} ${(await r.text()).slice(0, 160)}`);
    }
    if (ok.length) await sb.from("logs").insert({ acao: `Envio automático: ${ok.length} email(s)`, por: null });
    return json({ hoje: HOJE, enviados: ok.length, ok, falhas });
  } catch (e) {
    return json({ erro: String((e as Error)?.message || e) }, 500);
  }
});
