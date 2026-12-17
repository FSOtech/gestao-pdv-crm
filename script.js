const STORAGE_KEY = "saas_pdv_erp_claro_v4";
const MENSALIDADE = 99.90;
const DIAS_TESTE_GRATIS = 20;
const META_ABORDAGENS_DIA = 5;
const ORDEM_STATUS = [
  "Abordado",
  "Viu Demo",
  "Teste 20 Dias",
  "Cliente Ativo",
  "Recusou"
];

let estado = {
  metaClientes: 10,
  abordagensHoje: 0,
  ultimaData: obterDataHoje(),
  lojas: []
};

let filtroAcaoAtual = "todas";
let filtroCrmAtual = "Todos";
let termoBusca = "";

function obterDataHoje() {
  const d = new Date();
  const ano = d.getFullYear();
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const dia = String(d.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

function obterMesAnoAtual() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function diferencaDias(dataIsoInicio, dataIsoFim) {
  const [y1, m1, d1] = dataIsoInicio.split("-").map(Number);
  const [y2, m2, d2] = dataIsoFim.split("-").map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.floor((t2 - t1) / 86400000);
}

function formatarMoeda(valor) {
  return valor.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

function carregarDados() {
  const salvo = localStorage.getItem(STORAGE_KEY);
  if (salvo) {
    try {
      const parsed = JSON.parse(salvo);
      estado = {
        metaClientes: parsed.metaClientes || 10,
        abordagensHoje: parsed.abordagensHoje || 0,
        ultimaData: parsed.ultimaData || obterDataHoje(),
        lojas: Array.isArray(parsed.lojas) ? parsed.lojas : []
      };
    } catch (e) {
      console.error("Erro ao carregar dados:", e);
    }
  }
  verificarViradaDia();
}
function verificarViradaDia() {
  const hoje = obterDataHoje();
  if (estado.ultimaData !== hoje) {
    estado.abordagensHoje = 0;
    estado.ultimaData = hoje;
    salvarDados();
  }
}

function salvarDados() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(estado));
}

function analisarLoja(loja) {
  const hoje = obterDataHoje();
  const diaHoje = new Date().getDate();
  const mesAnoAtual = obterMesAnoAtual();
  const saudacao = loja.dono ? `Olá ${loja.dono}` : `Olá, tudo bem`;

  // 1. CLIENTE ATIVO: cobra se o mês atual ainda não estiver pago
  if (loja.status === "Cliente Ativo" && loja.diaVencimento && loja.ultimoMesPago !== mesAnoAtual) {
    const venc = parseInt(loja.diaVencimento, 10);
    const diffVenc = venc - diaHoje;

    if (diffVenc < 0 && diffVenc >= -15) {
      const atraso = Math.abs(diffVenc);
      return {
        categoria: "cobrar",
        urgencia: "alta",
        cor: "danger",
        selo: "Vencido",
        detalhe: `Atrasado há ${atraso} dia(s) • Venc. dia ${venc}`,
        prazoTexto: `Venceu dia ${venc}`,
        valorTexto: formatarMoeda(MENSALIDADE),
        wppTexto: `${saudacao}! Tudo certo por aí? Passando para lembrar da mensalidade do sistema PDV & Cardápio Digital (R$ 99,90) que venceu dia ${venc}. Segue a chave Pix!`
      };
    }
    if (diffVenc === 0) {
      return {
        categoria: "cobrar",
        urgencia: "alta",
        cor: "danger",
        selo: "Vence Hoje",
        detalhe: `Mensalidade vence hoje (Dia ${venc})`,
        prazoTexto: `Hoje (Dia ${venc})`,
        valorTexto: formatarMoeda(MENSALIDADE),
        wppTexto: `${saudacao}! Passando para lembrar que a mensalidade do seu sistema PDV & Cardápio Digital (R$ 99,90) vence hoje (dia ${venc}). Vou te mandar a chave Pix!`
      };
    }
    if (diffVenc > 0 && diffVenc <= 2) {
      return {
        categoria: "cobrar",
        urgencia: "media",
        cor: "warning",
        selo: "Em Breve",
        detalhe: `Vence em ${diffVenc} dia(s) (Dia ${venc})`,
        prazoTexto: `Dia ${venc}`,
        valorTexto: formatarMoeda(MENSALIDADE),
        wppTexto: `${saudacao}! Tudo bem? Só passando para lembrar que a mensalidade do sistema da ${loja.nome} (R$ 99,90) vence no dia ${venc}. Qualquer dúvida estou à disposição!`
      };
    }
  }

  // 2. TESTE 20 DIAS
  if (loja.status === "Teste 20 Dias") {
    const inicio = loja.dataInicioTeste || hoje;
    const diasPassados = Math.max(0, diferencaDias(inicio, hoje));
    const diasRestantes = Math.max(0, DIAS_TESTE_GRATIS - diasPassados);
    const pct = Math.min(100, Math.round((diasPassados / DIAS_TESTE_GRATIS) * 100));

    if (diasPassados >= DIAS_TESTE_GRATIS) {
      return {
        categoria: "teste",
        urgencia: "alta",
        cor: "danger",
        selo: "Teste Encerrou",
        detalhe: `Fechar assinatura mensal agora`,
        progressoTeste: { diasPassados: DIAS_TESTE_GRATIS, diasRestantes: 0, pct: 100 },
        valorTexto: formatarMoeda(MENSALIDADE),
        wppTexto: `${saudacao}! Os 20 dias de teste grátis do sistema na ${loja.nome} concluíram hoje. Vamos ativar sua assinatura (R$ 99,90/mês) para não interromper seu cardápio e PDV?`
      };
    }
    if (diasRestantes <= 5) {
      return {
        categoria: "teste",
        urgencia: "media",
        cor: "warning",
        selo: `Faltam ${diasRestantes}d`,
        detalhe: `Reta final do teste • Preparar fechamento`,
        progressoTeste: { diasPassados, diasRestantes, pct },
        valorTexto: formatarMoeda(MENSALIDADE),
        wppTexto: `${saudacao}! Faltam ${diasRestantes} dias para fechar o período de teste na ${loja.nome}. Como está sendo a experiência? Já posso deixar sua assinatura ativa preparada?`
      };
    }
    return {
      categoria: "teste",
      urgencia: "normal",
      cor: "info",
      selo: `Faltam ${diasRestantes}d`,
      detalhe: `Em adaptação no sistema`,
      progressoTeste: { diasPassados, diasRestantes, pct },
      valorTexto: formatarMoeda(MENSALIDADE),
      wppTexto: `${saudacao}! Passando para saber como está a adaptação com o PDV e Cardápio Digital na ${loja.nome}. Precisa de ajuda para cadastrar algum item?`
    };
  }
  // 3. EM NEGOCIAÇÃO (Abordado / Viu Demo)
  if (loja.status === "Abordado" || loja.status === "Viu Demo") {
    const retornoVencido = loja.retorno && loja.retorno <= hoje;
    const diasSemContato = loja.ultimaInteracao ? diferencaDias(loja.ultimaInteracao, hoje) : 0;

    if (retornoVencido || diasSemContato >= 3) {
      const isHoje = loja.retorno === hoje;
      const detalhe = retornoVencido
        ? (isHoje ? "Retorno agendado para hoje" : `Retorno atrasado (${loja.retorno.split("-").reverse().join("/")})`)
        : `Sem contato há ${diasSemContato} dia(s)`;

      return {
        categoria: "abordar",
        urgencia: retornoVencido ? "alta" : "media",
        cor: retornoVencido ? "danger" : "warning",
        selo: "Abordar",
        detalhe,
        prazoTexto: loja.retorno ? loja.retorno.split("-").reverse().join("/") : `${diasSemContato}d parado`,
        valorTexto: formatarMoeda(MENSALIDADE),
        wppTexto: loja.status === "Viu Demo"
          ? `${saudacao}! O que achou da demonstração do sistema para a ${loja.nome}? Vamos liberar seus 20 dias grátis hoje para você testar na prática?`
          : `${saudacao}! Passando para retomar nossa conversa sobre o sistema de PDV e Cardápio Digital para a ${loja.nome}. Podemos liberar seus 20 dias grátis hoje?`
      };
    }
  }

  return null;
}

function atualizarPainelTopo(urgentesHoje, todasEmTeste) {
  const ativos = estado.lojas.filter(l => l.status === "Cliente Ativo").length;
  const emTeste = todasEmTeste.length;
  const mrrAtual = ativos * MENSALIDADE;
  const mrrMeta = estado.metaClientes * MENSALIDADE;
  const pctMeta = Math.min(100, Math.round((ativos / estado.metaClientes) * 100)) || 0;

  document.getElementById("headerAbordagens").textContent = `${estado.abordagensHoje}/${META_ABORDAGENS_DIA}`;
  document.getElementById("sidebarMetaValor").textContent = formatarMoeda(mrrMeta);
  document.getElementById("sidebarMetaClientes").textContent = `${ativos} de ${estado.metaClientes} clientes ativos (${pctMeta}%)`;
  document.getElementById("sidebarBarraMeta").style.width = `${pctMeta}%`;

  document.getElementById("kpiMrr").textContent = formatarMoeda(mrrAtual);
  document.getElementById("kpiAtivosSub").textContent = `${ativos} de ${estado.metaClientes} clientes (${pctMeta}%)`;

  document.getElementById("kpiTestes").textContent = `${emTeste} loja(s)`;
  document.getElementById("kpiPotencial").textContent = `Potencial: ${formatarMoeda(emTeste * MENSALIDADE)}/mês`;

  const qtdCobrar = urgentesHoje.filter(a => a.diag.categoria === "cobrar").length;
  const qtdTestesVenc = urgentesHoje.filter(a => a.diag.categoria === "teste").length;
  const qtdAbordar = urgentesHoje.filter(a => a.diag.categoria === "abordar").length;

  document.getElementById("kpiHojeTotal").textContent = `${urgentesHoje.length} ação(ões)`;
  document.getElementById("kpiHojeSub").textContent =
    `${qtdCobrar} cobrança(s) • ${qtdTestesVenc} teste(s) • ${qtdAbordar} follow-up(s)`;

  document.getElementById("kpiCobrarValor").textContent = formatarMoeda(qtdCobrar * MENSALIDADE);
  document.getElementById("kpiCobrarSub").textContent = `${qtdCobrar} mensalidade(s) vencendo`;

  const badge = document.getElementById("badgeTotalAcoes");
  badge.textContent = urgentesHoje.length;
  badge.classList.toggle("hidden", urgentesHoje.length === 0);

  const elAssist = document.getElementById("assistantMessage");
  const faltamAbord = Math.max(0, META_ABORDAGENS_DIA - estado.abordagensHoje);

  if (qtdCobrar > 0) {
    elAssist.textContent = `Você tem ${qtdCobrar} mensalidade(s) vencendo ou atrasadas para cobrar hoje (${formatarMoeda(qtdCobrar * MENSALIDADE)}). Clique em "✓ Pago" após receber.`;
  } else if (qtdTestesVenc > 0) {
    elAssist.textContent = `Atenção: ${qtdTestesVenc} loja(s) na reta final dos 20 dias de teste grátis! Entre em contato hoje para fechar.`;
  } else if (faltamAbord > 0) {
    elAssist.textContent = `Nenhuma cobrança vencendo hoje. Faltam ${faltamAbord} abordagem(ns) para bater sua meta diária de ${META_ABORDAGENS_DIA}!`;
  } else {
    elAssist.textContent = `Tudo em dia e meta diária batida! Você tem ${emTeste} loja(s) testando (${formatarMoeda(emTeste * MENSALIDADE)}/mês em potencial).`;
  }
}
function confirmarPagamento(id) {
  const loja = estado.lojas.find(l => l.id === id);
  if (!loja) return;
  loja.ultimoMesPago = obterMesAnoAtual();
  loja.ultimaInteracao = obterDataHoje();
  salvarDados();
  renderizarSistema();
}

function gerarLinkWpp(whatsapp, mensagem) {
  const limpo = whatsapp.replace(/\D/g, "");
  const ddi = limpo.startsWith("55") ? limpo : `55${limpo}`;
  return `https://wa.me{ddi}?text=${encodeURIComponent(mensagem)}`;
}

function criarLinhaTabelaAcao(loja, diag) {
  const classeStatus = `status-${loja.status.replace(/\s+/g, "-")}`;
  const saudacao = loja.dono ? `Olá ${loja.dono}` : `Olá, tudo bem`;
  const linkWpp = gerarLinkWpp(loja.whatsapp, diag.wppTexto || `${saudacao}! Tudo bem na ${loja.nome}?`);

  let colunaPrazo = `<span>${diag.prazoTexto || "-"}</span>`;
  if (diag.progressoTeste) {
    const { diasPassados, pct } = diag.progressoTeste;
    colunaPrazo = `
      <div><strong>Dia ${diasPassados}</strong> de ${DIAS_TESTE_GRATIS}</div>
      <div class="mini-progress-bg">
        <div class="mini-progress-fill" style="width: ${pct}%"></div>
      </div>
    `;
  }

  const botaoPagoHtml = diag.categoria === "cobrar"
    ? `<button class="btn-xs btn-pago" onclick="confirmarPagamento('${loja.id}')" title="Marcar mensalidade deste mês como paga">✓ Pago</button>`
    : "";

  return `
    <tr>
      <td><span class="status-pill ${classeStatus}">${loja.status}</span></td>
      <td class="loja-title-cell">
        <strong>${loja.nome}</strong>
        <small>${loja.nicho}${loja.dono ? ` • ${loja.dono}` : ""}</small>
      </td>
      <td>
        <span class="badge-urgencia ${diag.cor}">${diag.selo}</span>
        <span>${diag.detalhe}</span>
      </td>
      <td>${colunaPrazo}</td>
      <td><strong>${diag.valorTexto}</strong></td>
      <td>
        <div class="row-actions">
          ${botaoPagoHtml}
          <a href="${linkWpp}" target="_blank" rel="noopener" onclick="registrarContato('${loja.id}')" class="btn-xs btn-wpp">WhatsApp</a>
          <button class="btn-xs btn-table-action" onclick="avancarStatus('${loja.id}')" title="Avançar status">↻</button>
          <button class="btn-xs btn-table-action" onclick="editarLoja('${loja.id}')">Editar</button>
        </div>
      </td>
    </tr>
  `;
}

function criarLinhaTabelaGeral(loja) {
  const diag = analisarLoja(loja);
  const classeStatus = `status-${loja.status.replace(/\s+/g, "-")}`;
  const saudacao = loja.dono ? `Olá ${loja.dono}` : `Olá, tudo bem`;
  const linkWpp = gerarLinkWpp(loja.whatsapp, diag ? diag.wppTexto : `${saudacao}! Tudo certo na ${loja.nome}?`);

  let situacaoHtml = `<span style="color: var(--text-muted)">Aguardando</span>`;
  if (diag) {
    situacaoHtml = `<span class="badge-urgencia ${diag.cor}">${diag.selo}</span> ${diag.detalhe}`;
  } else if (loja.status === "Cliente Ativo" && loja.diaVencimento) {
    const pago = loja.ultimoMesPago === obterMesAnoAtual();
    situacaoHtml = `<span class="badge-urgencia success">${pago ? "Pago" : "Em dia"}</span> Vence dia ${loja.diaVencimento}`;
  }

  return `
    <tr>
      <td><span class="status-pill ${classeStatus}">${loja.status}</span></td>
      <td class="loja-title-cell">
        <strong>${loja.nome}</strong>
        <small>${loja.nicho}${loja.dono ? ` • ${loja.dono}` : ""}</small>
      </td>
      <td>${situacaoHtml}</td>
      <td><small style="color: var(--text-muted)">${loja.observacao || "-"}</small></td>
      <td><strong>${formatarMoeda(MENSALIDADE)}</strong></td>
      <td>
        <div class="row-actions">
          <a href="${linkWpp}" target="_blank" rel="noopener" onclick="registrarContato('${loja.id}')" class="btn-xs btn-wpp">WhatsApp</a>
          <button class="btn-xs btn-table-action" onclick="avancarStatus('${loja.id}')" title="Avançar status">↻</button>
          <button class="btn-xs btn-table-action" onclick="editarLoja('${loja.id}')">Editar</button>
          <button class="btn-xs btn-table-action" onclick="excluirLoja('${loja.id}')" title="Excluir">✕</button>
        </div>
      </td>
    </tr>
  `;
}

function renderizarSistema() {
  const pesoUrgencia = { alta: 1, media: 2, normal: 3 };
  const todasAnalisadas = estado.lojas
    .map(loja => ({ loja, diag: analisarLoja(loja) }))
    .filter(item => item.diag !== null)
    .sort((a, b) => pesoUrgencia[a.diag.urgencia] - pesoUrgencia[b.diag.urgencia]);

  // "Para Fazer Hoje" mostra cobranças, follow-ups e testes apenas nos últimos 5 dias ou vencidos
  const urgentesHoje = todasAnalisadas.filter(i => {
    if (i.diag.categoria === "teste") return i.diag.urgencia !== "normal";
    return true;
  });

  const cobrarList = todasAnalisadas.filter(i => i.diag.categoria === "cobrar");
  const testeList = todasAnalisadas.filter(i => i.diag.categoria === "teste");
  const abordarList = todasAnalisadas.filter(i => i.diag.categoria === "abordar");

  atualizarPainelTopo(urgentesHoje, testeList);

  document.getElementById("countTodas").textContent = urgentesHoje.length;
  document.getElementById("countCobrar").textContent = cobrarList.length;
  document.getElementById("countTeste").textContent = testeList.length;
  document.getElementById("countAbordar").textContent = abordarList.length;

  let exibidasAcao = urgentesHoje;
  if (filtroAcaoAtual === "cobrar") exibidasAcao = cobrarList;
  if (filtroAcaoAtual === "teste") exibidasAcao = testeList;
  if (filtroAcaoAtual === "abordar") exibidasAcao = abordarList;

  const tbodyAcoes = document.getElementById("tabelaAcoesBody");
  tbodyAcoes.innerHTML = exibidasAcao.length
    ? exibidasAcao.map(i => criarLinhaTabelaAcao(i.loja, i.diag)).join("")
    : `<tr><td colspan="6" class="empty-cell">Nenhuma pendência nesta categoria hoje!</td></tr>`;

  const filtradasCrm = estado.lojas.filter(loja => {
    const bateBusca =
      loja.nome.toLowerCase().includes(termoBusca) ||
      (loja.dono && loja.dono.toLowerCase().includes(termoBusca));
    if (!bateBusca) return false;
    if (filtroCrmAtual === "Todos") return true;
    if (filtroCrmAtual === "Negociacao") {
      return loja.status === "Abordado" || loja.status === "Viu Demo";
    }
    return loja.status === filtroCrmAtual;
  });

  const tbodyTodas = document.getElementById("tabelaTodasBody");
  tbodyTodas.innerHTML = filtradasCrm.length
    ? filtradasCrm.map(l => criarLinhaTabelaGeral(l)).join("")
    : `<tr><td colspan="6" class="empty-cell">Nenhuma loja cadastrada ou encontrada.</td></tr>`;
}

function atualizarCamposDinamicosModal() {
  const status = document.getElementById("statusLoja").value;
  document.getElementById("grupoInicioTeste").classList.toggle("hidden", status !== "Teste 20 Dias");
  document.getElementById("grupoDiaVencimento").classList.toggle("hidden", status !== "Cliente Ativo");

  if (status === "Teste 20 Dias" && !document.getElementById("dataInicioTeste").value) {
    document.getElementById("dataInicioTeste").value = obterDataHoje();
  }
  if (status === "Cliente Ativo" && !document.getElementById("diaVencimento").value) {
    document.getElementById("diaVencimento").value = new Date().getDate();
  }
}

function abrirModalNovaLoja() {
  document.getElementById("lojaForm").reset();
  document.getElementById("lojaId").value = "";
  document.getElementById("modalTitulo").textContent = "Cadastrar Nova Loja";
  document.getElementById("btnSalvarLoja").textContent = "Salvar Loja";
  atualizarCamposDinamicosModal();
  document.getElementById("modalLoja").classList.remove("hidden");
}

function fecharModalLoja() {
  document.getElementById("modalLoja").classList.add("hidden");
}

function editarLoja(id) {
  const loja = estado.lojas.find(l => l.id === id);
  if (!loja) return;

  document.getElementById("lojaId").value = loja.id;
  document.getElementById("nomeLoja").value = loja.nome;
  document.getElementById("nichoLoja").value = loja.nicho;
  document.getElementById("nomeDono").value = loja.dono || "";
  document.getElementById("whatsappLoja").value = loja.whatsapp;
  document.getElementById("statusLoja").value = loja.status;
  document.getElementById("dataRetorno").value = loja.retorno || "";
  document.getElementById("dataInicioTeste").value = loja.dataInicioTeste || obterDataHoje();
  document.getElementById("diaVencimento").value = loja.diaVencimento || "";
  document.getElementById("observacaoLoja").value = loja.observacao || "";

  document.getElementById("modalTitulo").textContent = `Editar: ${loja.nome}`;
  document.getElementById("btnSalvarLoja").textContent = "Atualizar Loja";
  atualizarCamposDinamicosModal();
  document.getElementById("modalLoja").classList.remove("hidden");
}

function salvarLojaForm(e) {
  e.preventDefault();
  const idEdicao = document.getElementById("lojaId").value;
  const status = document.getElementById("statusLoja").value;
  const hoje = obterDataHoje();

  const dadosLoja = {
    id: idEdicao || Date.now().toString(),
    nome: document.getElementById("nomeLoja").value.trim(),
    nicho: document.getElementById("nichoLoja").value,
    dono: document.getElementById("nomeDono").value.trim(),
    whatsapp: document.getElementById("whatsappLoja").value.trim(),
    status,
    retorno: document.getElementById("dataRetorno").value,
    dataInicioTeste: status === "Teste 20 Dias" ? (document.getElementById("dataInicioTeste").value || hoje) : null,
    diaVencimento: status === "Cliente Ativo" ? (document.getElementById("diaVencimento").value || new Date().getDate()) : null,
    observacao: document.getElementById("observacaoLoja").value.trim(),
    ultimaInteracao: hoje
  };

  if (idEdicao) {
    const idx = estado.lojas.findIndex(l => l.id === idEdicao);
    if (idx !== -1) estado.lojas[idx] = { ...estado.lojas[idx], ...dadosLoja };
  } else {
    estado.lojas.unshift(dadosLoja);
  }

  fecharModalLoja();
  salvarDados();
  renderizarSistema();
}

function registrarContato(id) {
  const loja = estado.lojas.find(l => l.id === id);
  if (!loja) return;
  loja.ultimaInteracao = obterDataHoje();
  salvarDados();
}

function avancarStatus(id) {
  const loja = estado.lojas.find(l => l.id === id);
  if (!loja) return;
  const hoje = obterDataHoje();
  const idx = ORDEM_STATUS.indexOf(loja.status);
  const novoStatus = ORDEM_STATUS[(idx + 1) % ORDEM_STATUS.length];

  loja.status = novoStatus;
  loja.ultimaInteracao = hoje;
  if (novoStatus === "Teste 20 Dias" && !loja.dataInicioTeste) loja.dataInicioTeste = hoje;
  if (novoStatus === "Cliente Ativo" && !loja.diaVencimento) loja.diaVencimento = new Date().getDate();

  salvarDados();
  renderizarSistema();
}

function excluirLoja(id) {
  if (!confirm("Remover esta loja do sistema?")) return;
  estado.lojas = estado.lojas.filter(l => l.id !== id);
  salvarDados();
  renderizarSistema();
}

function exportarBackup() {
  const blob = new Blob([JSON.stringify(estado, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `backup-gestao-pdv-${obterDataHoje()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importarBackup(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const dados = JSON.parse(ev.target.result);
      if (!Array.isArray(dados.lojas)) throw new Error("Inválido");
      estado = {
        metaClientes: dados.metaClientes || 10,
        abordagensHoje: dados.abordagensHoje || 0,
        ultimaData: dados.ultimaData || obterDataHoje(),
        lojas: dados.lojas
      };
      verificarViradaDia();
      salvarDados();
      renderizarSistema();
      alert("Backup restaurado com sucesso!");
    } catch {
      alert("Arquivo JSON inválido.");
    }
    e.target.value = "";
  };
  reader.readAsText(file);
}

document.addEventListener("DOMContentLoaded", () => {
  carregarDados();
  renderizarSistema();

  document.querySelectorAll(".nav-item").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      const view = btn.dataset.view;
      document.querySelectorAll(".view-section").forEach(s => {
        s.classList.toggle("active", s.id === `view-${view}`);
      });
    });
  });

  document.querySelectorAll(".action-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".action-tab").forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      filtroAcaoAtual = tab.dataset.actionFilter;
      renderizarSistema();
    });
  });

  document.querySelectorAll("#crmStatusTabs .tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#crmStatusTabs .tab-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      filtroCrmAtual = btn.dataset.filter;
      renderizarSistema();
    });
  });

  document.getElementById("buscaLoja").addEventListener("input", e => {
    termoBusca = e.target.value.toLowerCase().trim();
    renderizarSistema();
  });

  document.getElementById("btnAddAbordagem").addEventListener("click", () => {
    verificarViradaDia();
    estado.abordagensHoje += 1;
    salvarDados();
    renderizarSistema();
  });

  document.getElementById("btnEditarMeta").addEventListener("click", () => {
    const nova = parseInt(prompt("Qual sua meta de clientes ativos?", estado.metaClientes), 10);
    if (nova && nova > 0) {
      estado.metaClientes = nova;
      salvarDados();
      renderizarSistema();
    }
  });

  document.getElementById("btnAbrirModalLoja").addEventListener("click", abrirModalNovaLoja);
  document.getElementById("btnFecharModal").addEventListener("click", fecharModalLoja);
  document.getElementById("btnCancelarModal").addEventListener("click", fecharModalLoja);
  document.getElementById("statusLoja").addEventListener("change", atualizarCamposDinamicosModal);
  document.getElementById("lojaForm").addEventListener("submit", salvarLojaForm);

document.getElementById("btnExportar").addEventListener("click", exportarBackup);
document.getElementById("inputImportar").addEventListener("change", importarBackup);
});