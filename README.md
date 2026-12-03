# Navalha & Cia — site de barbearia

Site com agendamento online. Sem dependências: só precisa do Node 18+.

## Rodar localmente

```bash
node server.js
# abra http://localhost:3000
```

Sem `.env`, os agendamentos vão para `dados-local.json` (só para testar).

## Ligar o banco (Supabase)

1. Crie um projeto em supabase.com.
2. No **SQL Editor**, rode o conteúdo de `supabase.sql`.
3. Copie `.env.example` para `.env` e preencha `SUPABASE_URL` e `SUPABASE_SERVICE_KEY`
   (Project Settings → API → **service_role**).
4. Rode `node server.js`.

**A chave fica só no servidor.** O navegador só fala com `/api/...`; ele nunca vê a chave.
A tabela tem RLS ligado sem policies, então a chave pública (anon) não acessa nada.

## Colocar no ar (produção)

Hospede em qualquer serviço que rode Node (Render, Railway, Fly.io, VPS...):

- Defina as variáveis de ambiente **no painel do serviço** (não suba o `.env`):
  `NODE_ENV=production`, `TRUST_PROXY=true`, `SITE_URL=https://seudominio.com.br`,
  `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`.
- Comando de start: `node server.js`.
- Com `NODE_ENV=production`, qualquer acesso por `http://` é redirecionado (301) para `https://`
  e o cabeçalho HSTS é enviado. O certificado HTTPS vem do próprio serviço de hospedagem.

## O que já vem pronto

- Política de Privacidade (`privacidade.html`) e Termos (`termos.html`) — **modelos**: preencha os [colchetes] e revise com um(a) advogado(a).
- Banner de cookies com "Aceitar todos" / "Somente essenciais" e link "Preferências de cookies" no rodapé.
- Formulário validado no navegador (`main.js`) **e** no servidor (`server.js`), com máscara de telefone, datas válidas (fecha domingo e segunda), horários ocupados bloqueados, checkbox de aceite, campo-isca anti-robô e limite de tentativas por IP.
- Cabeçalhos de segurança (CSP, HSTS, X-Frame-Options etc.).

## Personalizar

- Nome, endereço, WhatsApp, preços e textos: `index.html`.
- Dias fechados, horários e serviços: `server.js` (constantes no topo) e `main.js`.
- Cores: variáveis no início de `style.css`.
