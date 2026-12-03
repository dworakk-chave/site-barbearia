'use strict';
/**
 * Servidor da Barbearia — sem dependências (Node 18+).
 * - A chave do banco (SUPABASE_SERVICE_KEY) fica SOMENTE aqui, no .env / variáveis do servidor.
 * - Em produção, força HTTPS (redirect 301 + HSTS).
 * - Valida o formulário no servidor (nunca confie só no front-end).
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// ---------- .env ----------
(function loadEnv() {
  const file = path.join(__dirname, '.env');
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (!m) continue;
    const value = m[2].replace(/^(['"])(.*)\1$/, '$2');
    if (!(m[1] in process.env)) process.env[m[1]] = value;
  }
})();

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const TRUST_PROXY = process.env.TRUST_PROXY === 'true';
const SITE_URL = process.env.SITE_URL || ''; // ex.: https://minhabarbearia.com.br
const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
const SUPABASE_KEY = (process.env.SUPABASE_SERVICE_KEY || '').trim();
const USE_SUPABASE = Boolean(SUPABASE_URL && SUPABASE_KEY);
const LOCAL_DB = path.join(__dirname, 'dados-local.json');

// ---------- Regras de negócio ----------
const SERVICOS = ['corte', 'barba', 'combo', 'sobrancelha'];
const HORARIOS = ['09:00', '10:00', '11:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00'];
const DIAS_FECHADOS = [0, 1]; // domingo e segunda
const DIAS_MAX_ANTECEDENCIA = 60;

function hojeSP() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}
function somaDias(iso, dias) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10);
}
function dataValida(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
function diaSemana(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
function validarData(iso) {
  if (!dataValida(iso)) return 'Escolha uma data válida.';
  const hoje = hojeSP();
  if (iso < hoje) return 'A data não pode estar no passado.';
  if (iso > somaDias(hoje, DIAS_MAX_ANTECEDENCIA)) return `Agendamos com até ${DIAS_MAX_ANTECEDENCIA} dias de antecedência.`;
  if (DIAS_FECHADOS.includes(diaSemana(iso))) return 'Fechado aos domingos e segundas. Escolha outro dia.';
  return null;
}

function validarAgendamento(b) {
  const erros = {};
  const s = (v) => (typeof v === 'string' ? v.trim() : '');

  const nome = s(b.nome).replace(/\s+/g, ' ');
  if (nome.length < 2 || nome.length > 80) erros.nome = 'Informe seu nome (2 a 80 caracteres).';
  else if (!/^[\p{L}][\p{L}\s'.-]*$/u.test(nome)) erros.nome = 'Use apenas letras no nome.';

  const telefone = s(b.telefone).replace(/\D/g, '');
  if (!/^[1-9]{2}9?\d{8}$/.test(telefone)) erros.telefone = 'Telefone inválido. Use DDD + número.';

  const email = s(b.email);
  if (email && (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))) erros.email = 'E-mail inválido.';

  const servico = s(b.servico);
  if (!SERVICOS.includes(servico)) erros.servico = 'Escolha um serviço.';

  const data = s(b.data);
  const erroData = validarData(data);
  if (erroData) erros.data = erroData;

  const hora = s(b.hora);
  if (!HORARIOS.includes(hora)) erros.hora = 'Escolha um horário.';

  const observacao = s(b.observacao);
  if (observacao.length > 300) erros.observacao = 'Máximo de 300 caracteres.';

  if (b.consentimento !== true) erros.consentimento = 'É necessário aceitar a Política de Privacidade e os Termos.';

  return { erros, valor: { nome, telefone, email: email || null, servico, data, hora, observacao: observacao || null } };
}

// ---------- Armazenamento ----------
async function sb(pathAndQuery, options = {}) {
  // Chaves antigas (service_role) são JWT e vão também em Authorization.
  // Chaves novas (sb_secret_...) não são JWT e vão só no cabeçalho apikey.
  const headers = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (SUPABASE_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE_KEY}`;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathAndQuery}`, { ...options, headers });
  if (!res.ok && res.status !== 409) {
    // Registra o motivo no log do servidor (a resposta do Supabase nunca contém a chave)
    let corpo = '';
    try { corpo = (await res.clone().text()).slice(0, 300); } catch { /* ignora */ }
    console.error('[supabase]', res.status, corpo);
  }
  return res;
}

const storage = {
  async ocupados(data) {
    if (USE_SUPABASE) {
      const res = await sb(`agendamentos?data=eq.${encodeURIComponent(data)}&select=hora`);
      if (!res.ok) throw new Error(`supabase ${res.status}`);
      return (await res.json()).map((r) => r.hora);
    }
    return lerLocal().filter((r) => r.data === data).map((r) => r.hora);
  },
  /** retorna 'ok' | 'conflito' */
  async inserir(rec) {
    if (USE_SUPABASE) {
      const res = await sb('agendamentos', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(rec),
      });
      if (res.status === 409) return 'conflito'; // unique (data, hora)
      if (!res.ok) throw new Error(`supabase ${res.status}`);
      return 'ok';
    }
    const todos = lerLocal();
    if (todos.some((r) => r.data === rec.data && r.hora === rec.hora)) return 'conflito';
    todos.push({ ...rec, criado_em: new Date().toISOString() });
    fs.writeFileSync(LOCAL_DB, JSON.stringify(todos, null, 2));
    return 'ok';
  },
};
function lerLocal() {
  try { return JSON.parse(fs.readFileSync(LOCAL_DB, 'utf8')); } catch { return []; }
}

// ---------- Rate limit simples (em memória) ----------
const hits = new Map();
function limitado(ip, max = 5, janelaMs = 10 * 60 * 1000) {
  const agora = Date.now();
  const lista = (hits.get(ip) || []).filter((t) => agora - t < janelaMs);
  lista.push(agora);
  hits.set(ip, lista);
  return lista.length > max;
}
setInterval(() => {
  const agora = Date.now();
  for (const [ip, lista] of hits) {
    const nova = lista.filter((t) => agora - t < 10 * 60 * 1000);
    if (nova.length) hits.set(ip, nova); else hits.delete(ip);
  }
}, 60 * 1000).unref();

// ---------- Arquivos estáticos (lista branca: server.js e .env nunca são servidos) ----------
const ESTATICOS = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/privacidade': ['privacidade.html', 'text/html; charset=utf-8'],
  '/privacidade.html': ['privacidade.html', 'text/html; charset=utf-8'],
  '/termos': ['termos.html', 'text/html; charset=utf-8'],
  '/termos.html': ['termos.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/main.js': ['main.js', 'text/javascript; charset=utf-8'],
};

function securityHeaders(res, https) {
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; " +
    "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
  if (https) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
}

function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function lerCorpo(req, limite = 10_000) {
  return new Promise((resolve, reject) => {
    let tam = 0;
    const partes = [];
    req.on('data', (c) => {
      tam += c.length;
      if (tam > limite) { reject(Object.assign(new Error('grande'), { status: 413 })); req.destroy(); return; }
      partes.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(partes).toString('utf8')));
    req.on('error', reject);
  });
}

function ipDe(req) {
  if (TRUST_PROXY) {
    const xff = req.headers['x-forwarded-for'];
    if (xff) return String(xff).split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'desconhecido';
}

// ---------- Servidor ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const proto = TRUST_PROXY ? (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() : (req.socket.encrypted ? 'https' : 'http');
  const https = proto === 'https';

  // Verificação de saúde da hospedagem (não passa pelo redirecionamento)
  if (url.pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end('ok');
  }

  // Força HTTPS em produção
  if (IS_PROD && !https) {
    const host = SITE_URL ? new URL(SITE_URL).host : req.headers.host; // SITE_URL evita host-header injection
    res.writeHead(301, { Location: `https://${host}${req.url}` });
    return res.end();
  }
  securityHeaders(res, https);

  try {
    // API: horários ocupados
    if (req.method === 'GET' && url.pathname === '/api/horarios') {
      const data = url.searchParams.get('data') || '';
      const erro = validarData(data);
      if (erro) return json(res, 422, { erro });
      const ocupados = await storage.ocupados(data);
      return json(res, 200, { data, horarios: HORARIOS, ocupados });
    }

    // API: criar agendamento
    if (req.method === 'POST' && url.pathname === '/api/agendamentos') {
      if (!(req.headers['content-type'] || '').startsWith('application/json')) return json(res, 415, { erro: 'Formato não suportado.' });
      const origin = req.headers.origin;
      if (origin) {
        let ok = false;
        try { ok = new URL(origin).host === req.headers.host; } catch { /* ignora */ }
        if (!ok) return json(res, 403, { erro: 'Origem não permitida.' });
      }
      if (limitado(ipDe(req))) return json(res, 429, { erro: 'Muitas tentativas. Tente novamente em alguns minutos.' });
      if (IS_PROD && !USE_SUPABASE) return json(res, 503, { erro: 'Serviço indisponível no momento.' });

      let corpo;
      try { corpo = JSON.parse(await lerCorpo(req)); } catch (e) {
        return json(res, e.status === 413 ? 413 : 400, { erro: 'Requisição inválida.' });
      }
      if (!corpo || typeof corpo !== 'object') return json(res, 400, { erro: 'Requisição inválida.' });

      // Honeypot: robôs preenchem; fingimos sucesso
      if (typeof corpo.website === 'string' && corpo.website.trim() !== '') return json(res, 201, { ok: true });

      const { erros, valor } = validarAgendamento(corpo);
      if (Object.keys(erros).length) return json(res, 422, { erro: 'Corrija os campos destacados.', erros });

      const r = await storage.inserir(valor);
      if (r === 'conflito') return json(res, 409, { erro: 'Esse horário acabou de ser reservado. Escolha outro.', erros: { hora: 'Horário indisponível.' } });
      return json(res, 201, { ok: true });
    }

    // Estáticos
    if (req.method === 'GET' || req.method === 'HEAD') {
      const alvo = ESTATICOS[url.pathname];
      if (alvo) {
        const conteudo = fs.readFileSync(path.join(__dirname, alvo[0]));
        res.writeHead(200, { 'Content-Type': alvo[1], 'Cache-Control': alvo[0].endsWith('.html') ? 'no-cache' : 'public, max-age=3600' });
        return res.end(req.method === 'HEAD' ? undefined : conteudo);
      }
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Página não encontrada.');
  } catch (err) {
    console.error('[erro]', err.message); // nunca devolve detalhes (nem chaves) ao cliente
    json(res, 500, { erro: 'Erro interno. Tente novamente mais tarde.' });
  }
});

server.listen(PORT, () => {
  console.log(`Barbearia no ar: http://localhost:${PORT}`);
  console.log(USE_SUPABASE ? 'Banco: Supabase (chave só no servidor)' : 'Banco: arquivo local dados-local.json (apenas desenvolvimento)');
  if (!IS_PROD) console.log('Modo desenvolvimento: HTTPS não é forçado. Em produção use NODE_ENV=production.');
});
