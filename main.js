'use strict';
(function () {
  /* =========================================================
   * 1) Banner de cookies (LGPD)
   * Escolha salva em localStorage. Cookies não essenciais
   * (ex.: analytics) só devem carregar se consent.analytics === true.
   * ========================================================= */
  var CHAVE = 'cookie-consent-v1';

  function lerConsent() {
    try { return JSON.parse(localStorage.getItem(CHAVE)); } catch (e) { return null; }
  }
  function salvarConsent(analytics) {
    var c = { essential: true, analytics: analytics, em: new Date().toISOString() };
    try { localStorage.setItem(CHAVE, JSON.stringify(c)); } catch (e) { /* modo privado */ }
    aplicarConsent(c);
    return c;
  }
  function aplicarConsent(c) {
    if (c && c.analytics) {
      // Ponto de extensão: carregue aqui seu analytics (ex.: Plausible/GA) de forma dinâmica.
      // Lembre de liberar o domínio no Content-Security-Policy do server.js.
    }
  }

  function criarBanner() {
    var el = document.createElement('div');
    el.className = 'cookie';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-live', 'polite');
    el.setAttribute('aria-label', 'Aviso de cookies');
    el.hidden = true;
    el.innerHTML =
      '<p>Usamos cookies/armazenamento essenciais para o site funcionar. Com sua permissão, também usaríamos cookies de ' +
      'estatística para melhorar o site. Saiba mais na <a href="/privacidade#cookies">Política de Privacidade</a>.</p>' +
      '<div class="cookie__acoes">' +
      '<button type="button" class="btn btn--sm" data-acao="aceitar">Aceitar todos</button>' +
      '<button type="button" class="btn btn--sm btn--ghost" data-acao="essenciais">Somente essenciais</button>' +
      '</div>';
    el.addEventListener('click', function (ev) {
      var acao = ev.target && ev.target.getAttribute('data-acao');
      if (!acao) return;
      salvarConsent(acao === 'aceitar');
      el.hidden = true;
    });
    document.body.appendChild(el);
    return el;
  }

  var banner = criarBanner();
  var consent = lerConsent();
  if (!consent) banner.hidden = false; else aplicarConsent(consent);

  document.addEventListener('click', function (ev) {
    if (ev.target && ev.target.hasAttribute && ev.target.hasAttribute('data-cookie-prefs')) {
      banner.hidden = false;
      var b = banner.querySelector('button');
      if (b) b.focus();
    }
  });

  var ano = document.getElementById('ano');
  if (ano) ano.textContent = new Date().getFullYear();

  /* =========================================================
   * 2) Formulário de agendamento (validação no navegador)
   * O servidor valida tudo de novo — esta parte é só UX.
   * ========================================================= */
  var form = document.getElementById('form-agenda');
  if (!form) return;

  var DIAS_FECHADOS = [0, 1];
  var MAX_DIAS = 60;
  var campos = ['nome', 'telefone', 'email', 'servico', 'data', 'hora', 'observacao', 'consentimento'];
  var el = {};
  campos.forEach(function (c) { el[c] = document.getElementById(c); });
  var statusEl = document.getElementById('status');
  var btn = document.getElementById('enviar');
  var sucesso = document.getElementById('sucesso');
  var SERVICOS = { corte: 'Corte', barba: 'Barba', combo: 'Corte + Barba', sobrancelha: 'Sobrancelha' };

  // Fecha o formulário e mostra a confirmação com o resumo do agendamento
  function mostrarConfirmacao(dados) {
    var p = dados.data.split('-');
    var primeiroNome = dados.nome.split(' ')[0];
    document.getElementById('sucesso-resumo').textContent =
      primeiroNome + ', seu horário está reservado: ' + (SERVICOS[dados.servico] || dados.servico) +
      ' em ' + p[2] + '/' + p[1] + '/' + p[0] + ' às ' + dados.hora + '.';
    form.hidden = true;
    sucesso.hidden = false;
    var titulo = document.getElementById('sucesso-titulo');
    titulo.focus();
    sucesso.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  document.getElementById('novo-agendamento').addEventListener('click', function () {
    sucesso.hidden = true;
    form.hidden = false;
    mostrarStatus('', '');
    el.nome.focus();
  });

  function isoLocal(d) {
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var dia = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + dia;
  }
  var hoje = new Date();
  var limite = new Date(); limite.setDate(limite.getDate() + MAX_DIAS);
  el.data.min = isoLocal(hoje);
  el.data.max = isoLocal(limite);

  function setErro(campo, msg) {
    var p = document.getElementById('erro-' + campo);
    if (p) p.textContent = msg || '';
    if (el[campo]) {
      if (msg) el[campo].setAttribute('aria-invalid', 'true');
      else el[campo].removeAttribute('aria-invalid');
    }
  }

  var validadores = {
    nome: function (v) {
      v = v.trim().replace(/\s+/g, ' ');
      if (v.length < 2) return 'Informe seu nome (mínimo 2 letras).';
      if (v.length > 80) return 'Nome muito longo (máximo 80).';
      if (!/^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ\s'.-]*$/.test(v)) return 'Use apenas letras no nome.';
      return '';
    },
    telefone: function (v) {
      var d = v.replace(/\D/g, '');
      if (!/^[1-9]{2}9?\d{8}$/.test(d)) return 'Telefone inválido. Use DDD + número.';
      return '';
    },
    email: function (v) {
      v = v.trim();
      if (!v) return '';
      if (v.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'E-mail inválido.';
      return '';
    },
    servico: function (v) { return v ? '' : 'Escolha um serviço.'; },
    data: function (v) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'Escolha uma data válida.';
      var p = v.split('-').map(Number);
      var d = new Date(p[0], p[1] - 1, p[2]);
      if (d.getMonth() !== p[1] - 1) return 'Escolha uma data válida.';
      if (v < el.data.min) return 'A data não pode estar no passado.';
      if (v > el.data.max) return 'Agendamos com até ' + MAX_DIAS + ' dias de antecedência.';
      if (DIAS_FECHADOS.indexOf(d.getDay()) !== -1) return 'Fechado aos domingos e segundas.';
      return '';
    },
    hora: function (v) { return v ? '' : 'Escolha um horário.'; },
    observacao: function (v) { return v.length > 300 ? 'Máximo de 300 caracteres.' : ''; },
    consentimento: function () {
      return el.consentimento.checked ? '' : 'É necessário aceitar a Política de Privacidade e os Termos.';
    }
  };

  function validarCampo(c) {
    var v = c === 'consentimento' ? '' : el[c].value;
    var msg = validadores[c](v);
    setErro(c, msg);
    return !msg;
  }

  // Máscara de telefone: (00) 00000-0000
  el.telefone.addEventListener('input', function () {
    var d = el.telefone.value.replace(/\D/g, '').slice(0, 11);
    var out = d;
    if (d.length > 6) out = '(' + d.slice(0, 2) + ') ' + d.slice(2, d.length - 4) + '-' + d.slice(-4);
    else if (d.length > 2) out = '(' + d.slice(0, 2) + ') ' + d.slice(2);
    el.telefone.value = out;
  });

  // Validação ao sair do campo e correção em tempo real depois do primeiro erro
  campos.forEach(function (c) {
    var evt = (c === 'servico' || c === 'hora' || c === 'data' || c === 'consentimento') ? 'change' : 'blur';
    el[c].addEventListener(evt, function () { validarCampo(c); });
    el[c].addEventListener('input', function () {
      if (el[c].getAttribute('aria-invalid') === 'true') validarCampo(c);
    });
  });

  // Horários disponíveis conforme a data
  function resetHoras(msg) {
    el.hora.innerHTML = '';
    var o = document.createElement('option');
    o.value = ''; o.textContent = msg;
    el.hora.appendChild(o);
    el.hora.disabled = true;
  }
  function carregarHoras() {
    var data = el.data.value;
    var erro = validadores.data(data);
    setErro('data', erro);
    if (erro) { resetHoras('Escolha uma data válida'); return; }
    resetHoras('Carregando…');
    fetch('/api/horarios?data=' + encodeURIComponent(data))
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (!res.ok) { setErro('data', res.j.erro || 'Data indisponível.'); resetHoras('Escolha outra data'); return; }
        el.hora.innerHTML = '';
        var ph = document.createElement('option');
        ph.value = ''; ph.textContent = 'Selecione…';
        el.hora.appendChild(ph);
        var livres = 0;
        res.j.horarios.forEach(function (h) {
          var op = document.createElement('option');
          var ocupado = res.j.ocupados.indexOf(h) !== -1;
          op.value = h;
          op.textContent = ocupado ? h + ' (ocupado)' : h;
          op.disabled = ocupado;
          if (!ocupado) livres++;
          el.hora.appendChild(op);
        });
        el.hora.disabled = livres === 0;
        if (livres === 0) ph.textContent = 'Sem horários neste dia';
      })
      .catch(function () { resetHoras('Erro ao carregar horários'); });
  }
  el.data.addEventListener('change', carregarHoras);

  function mostrarStatus(msg, tipo) {
    statusEl.textContent = msg;
    statusEl.className = 'status' + (tipo ? ' status--' + tipo : '');
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    mostrarStatus('', '');
    var primeiroInvalido = null;
    campos.forEach(function (c) {
      if (!validarCampo(c) && !primeiroInvalido) primeiroInvalido = el[c];
    });
    if (primeiroInvalido) { primeiroInvalido.focus(); return; }

    var corpo = {
      nome: el.nome.value.trim(),
      telefone: el.telefone.value.replace(/\D/g, ''),
      email: el.email.value.trim(),
      servico: el.servico.value,
      data: el.data.value,
      hora: el.hora.value,
      observacao: el.observacao.value.trim(),
      consentimento: el.consentimento.checked,
      website: document.getElementById('website').value
    };

    btn.disabled = true;
    btn.textContent = 'Enviando…';
    fetch('/api/agendamentos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo)
    })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, j: j }; }); })
      .then(function (res) {
        if (res.status === 201) {
          form.reset();
          resetHoras('Escolha a data primeiro');
          campos.forEach(function (c) { setErro(c, ''); });
          mostrarStatus('', '');
          mostrarConfirmacao(corpo);
          return;
        }
        if (res.j && res.j.erros) {
          Object.keys(res.j.erros).forEach(function (c) { setErro(c, res.j.erros[c]); });
          if (res.status === 409) carregarHoras();
        }
        mostrarStatus((res.j && res.j.erro) || 'Não foi possível agendar. Tente novamente.', 'erro');
      })
      .catch(function () { mostrarStatus('Sem conexão. Verifique sua internet e tente de novo.', 'erro'); })
      .then(function () { btn.disabled = false; btn.textContent = 'Confirmar agendamento'; });
  });
})();
