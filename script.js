
"use strict";

// 01. CONFIGURAÇÕES GERAIS

// Identifica os dados armazenados no navegador.
const chave = "portaria-academica-v1";

// Atalho para localizar elementos HTML pelo ID.
const $ = id => document.getElementById(id);

// Retorna a data e hora atuais.
const agora = () => new Date().toISOString();

// Padroniza o código informado pelo usuário.
const limparCodigo = codigo => codigo.trim().toUpperCase();

// Formata a data no padrão brasileiro.
const formatarData = data => new Date(data).toLocaleString("pt-BR");


// 02. ARMAZENAMENTO LOCAL

// Recupera informações do navegador.
function carregar(chave, valorPadrao) {
    try {
        return JSON.parse(localStorage.getItem(chave)) ?? valorPadrao;
    } catch {
        return valorPadrao;
    }
}

// Armazena informações no formato JSON.
function armazenar(chave, valor) {
    try {
        localStorage.setItem(chave, JSON.stringify(valor));
        return true;
    } catch {
        console.warn("Armazenamento local indisponível.");
        return false;
    }
}


// 03. CRIAÇÃO DOS USUÁRIOS

// Cria um objeto com os atributos de cada usuário.
function criarUsuario(nome, codigo, perfil, autorizado = true) {
    return {
        nome,                   // Nome completo
        codigo,                 // Matrícula ou identificação
        perfil,                 // Categoria do usuário
        autorizado,             // Permissão para entrar
        local: "Portaria",      // Local autorizado
        inicio: "00:00",        // Início do horário permitido
        fim: "23:59",           // Fim do horário permitido
        acessibilidade: "",     // Orientações de atendimento
        presente: false,        // Situação de presença
        cadastro: agora(),      // Data de criação do cadastro
        ultimo: null            // Última movimentação
    };
}

// Dados fictícios para a demonstração inicial.
const dadosIniciais = {
    usuarios: [
        criarUsuario("Ana Exemplo", "A001", "Discente"),
        criarUsuario("Carlos Exemplo", "S001", "Servidor"),
        criarUsuario("Bruna Exemplo", "V001", "Visitante"),
        criarUsuario("Visitante sem autorização", "V002", "Visitante", false)
    ],
    historico: [],
    avisos: []
};

// Recupera os dados ou utiliza os exemplos iniciais.
let dados = carregar(chave, dadosIniciais);

// Evita problemas com dados antigos ou inválidos.
if (!dados ||
    !Array.isArray(dados.usuarios) ||
    !Array.isArray(dados.historico) ||
    !Array.isArray(dados.avisos)) {
    dados = dadosIniciais;
}

// Salva os dados do sistema.
function salvar() {
    return armazenar(chave, dados);
}


// 04. MENSAGENS DO SISTEMA

// Apresenta mensagens de sucesso ou erro.
function informar(texto, erro = false) {
    $("mensagem").textContent = texto;
    $("mensagem").classList.toggle("erro", erro);
}

// Adiciona um aviso caso o armazenamento esteja indisponível.
function mensagemSalva(texto, salvo) {
    return salvo
        ? texto
        : texto + " Dados mantidos apenas nesta sessão.";
}


// 05. NAVEGAÇÃO ENTRE AS TELAS

const titulos = {
    painel: "Visão geral",
    cadastro: "Usuários",
    acesso: "Registrar acesso",
    historico: "Histórico",
    avisos: "Notificações",
    ajuda: "Ajuda e acessibilidade"
};

// Exibe a página escolhida e esconde as demais.
function navegar(pagina) {
    if (!titulos[pagina]) return;

    pararLeitura();

    document.querySelectorAll(".page").forEach(secao => {
        secao.hidden = secao.id !== pagina;
    });

    // Atualiza o botão selecionado no menu.
    document.querySelectorAll("nav button").forEach(botao => {
        const ativo = botao.dataset.page === pagina;

        botao.classList.toggle("active", ativo);

        if (ativo) {
            botao.setAttribute("aria-current", "page");
        } else {
            botao.removeAttribute("aria-current");
        }
    });

    $("titulo").textContent = titulos[pagina];

    informar("");
    renderizar();

    // Direciona o leitor de tela para o título da nova página.
    $("titulo").focus();
}


// 06. CADASTRO DE USUÁRIOS

function cadastrarUsuario(evento) {
    // Impede o recarregamento da página.
    evento.preventDefault();

    const formulario = evento.currentTarget;
    const campos = new FormData(formulario);

    const nome = campos.get("nome").trim();
    const codigo = limparCodigo(campos.get("codigo"));
    const local = campos.get("local").trim();

    // Valida os campos obrigatórios.
    if (!nome || !codigo || !local) {
        return informar("Preencha os campos obrigatórios.", true);
    }

    // Impede que dois usuários tenham o mesmo código.
    const duplicado = dados.usuarios.some(u => u.codigo === codigo);

    if (duplicado) {
        return informar("Este código já está cadastrado.", true);
    }

    const usuario = criarUsuario(
        nome,
        codigo,
        campos.get("perfil"),
        campos.has("autorizado")
    );

    // Complementa os atributos com os valores do formulário.
    usuario.local = local;
    usuario.inicio = campos.get("inicio");
    usuario.fim = campos.get("fim");
    usuario.acessibilidade = campos.get("acessibilidade").trim();

    dados.usuarios.push(usuario);

    const salvo = salvar();

    formulario.reset();
    renderizar();

    informar(mensagemSalva("Usuário cadastrado com sucesso.", salvo));
}


// 07. REGRA DOS 45 DIAS

// Remove visitantes inativos sem apagar seu histórico.
function verificarInatividade() {
    const limite = 45 * 24 * 60 * 60 * 1000;
    const quantidadeAnterior = dados.usuarios.length;

    dados.usuarios = dados.usuarios.filter(usuario => {
        // Mantém servidores, discentes e visitantes presentes.
        if (usuario.perfil !== "Visitante" || usuario.presente) {
            return true;
        }

        const referencia = new Date(usuario.ultimo || usuario.cadastro);
        const tempoInativo = Date.now() - referencia.getTime();

        return tempoInativo < limite;
    });

    return quantidadeAnterior - dados.usuarios.length;
}

// Executada pelo botão de verificação dos visitantes.
function removerInativos() {
    const removidos = verificarInatividade();
    const salvo = salvar();

    renderizar();

    informar(mensagemSalva(
        `${removidos} visitante(s) removido(s). Histórico preservado.`,
        salvo
    ));
}


// 08. VALIDAÇÃO DE HORÁRIO

// Retorna o horário atual no formato HH:MM.
function horarioAtual() {
    const data = new Date();
    const hora = String(data.getHours()).padStart(2, "0");
    const minuto = String(data.getMinutes()).padStart(2, "0");

    return `${hora}:${minuto}`;
}

// Verifica se o usuário está dentro do horário autorizado.
function horarioPermitido(usuario) {
    const hora = horarioAtual();

    if (usuario.inicio <= usuario.fim) {
        return hora >= usuario.inicio && hora <= usuario.fim;
    }

    // Permite intervalos que atravessam a meia-noite.
    return hora >= usuario.inicio || hora <= usuario.fim;
}


// 09. VALIDAÇÃO DE ACESSO

// Retorna o motivo da negativa ou uma string vazia.
function validarAcesso(usuario, codigo, tipo, local) {
    if (!codigo || !local) return "Dados incompletos";

    if (!usuario) return "Identidade não localizada";

    if (tipo === "Saída" && !usuario.presente) {
        return "Usuário não está na instituição";
    }

    if (tipo === "Entrada") {
        if (usuario.presente) return "Entrada já registrada";
        if (!usuario.autorizado) return "Sem autorização";

        if (usuario.local.toLowerCase() !== local.toLowerCase()) {
            return "Local não permitido";
        }

        if (!horarioPermitido(usuario)) {
            return "Fora do horário permitido";
        }
    }

    return "";
}


// 10. REGISTRO DE ENTRADAS E SAÍDAS

function registrarAcesso(evento) {
    evento.preventDefault();

    verificarInatividade();

    const campos = new FormData(evento.currentTarget);
    const codigo = limparCodigo(campos.get("codigo"));
    const tipo = campos.get("tipo");
    const local = campos.get("local").trim();

    // Procura o usuário na lista de cadastrados.
    const usuario = dados.usuarios.find(u => u.codigo === codigo);

    const motivo = validarAcesso(usuario, codigo, tipo, local);

    // Cria um registro mesmo quando o acesso é negado.
    const registro = {
        data: agora(),
        nome: usuario ? usuario.nome : "Desconhecido",
        codigo,
        tipo,
        local,
        metodo: campos.get("metodo"),
        status: motivo ? "Negado" : "Permitido",
        motivo
    };

    dados.historico.unshift(registro);

    // Atualiza a presença somente quando o acesso é permitido.
    if (!motivo) {
        usuario.presente = tipo === "Entrada";
        usuario.ultimo = registro.data;

        if (usuario.perfil === "Discente") {
            criarNotificacao(usuario, registro);
        }
    }

    let texto = motivo
        ? `Acesso negado: ${motivo}.`
        : `${tipo} permitida: ${usuario.nome}.`;

    // Apresenta orientações especiais quando cadastradas.
    if (!motivo && usuario.acessibilidade) {
        texto += ` Orientação de acessibilidade: ${usuario.acessibilidade}.`;
    }

    $("resultado").textContent = texto;

    const salvo = salvar();

    renderizar();
    informar(mensagemSalva(texto, salvo), Boolean(motivo));
}


// 11. NOTIFICAÇÕES SIMULADAS

// Cria um aviso para o responsável pelo discente.
function criarNotificacao(usuario, registro) {
    dados.avisos.unshift({
        data: registro.data,
        texto: `${usuario.nome}: ${registro.tipo.toLowerCase()} registrada.`,
        lida: false
    });
}

// Atualiza a lista de notificações.
function atualizarNotificacoes() {
    const lista = $("lista-avisos");
    lista.replaceChildren();

    if (dados.avisos.length === 0) {
        lista.textContent = "Nenhuma notificação registrada.";
        return;
    }

    dados.avisos.forEach(aviso => {
        const caixa = document.createElement("div");
        const texto = document.createElement("p");
        const informacao = document.createElement("p");

        caixa.className = "notice";
        texto.textContent = aviso.texto;

        informacao.textContent =
            formatarData(aviso.data) +
            (aviso.lida ? " — Lida" : " — Não lida");

        caixa.append(texto, informacao);

        // Mostra o botão somente quando o aviso não foi lido.
        if (!aviso.lida) {
            const botao = document.createElement("button");

            botao.className = "secondary";
            botao.textContent = "Marcar como lida";

            botao.addEventListener("click", () => {
                aviso.lida = true;

                salvar();
                atualizarNotificacoes();

                $("ler-todas").focus();
                informar("Notificação marcada como lida.");
            });

            caixa.append(botao);
        }

        lista.append(caixa);
    });
}

// Marca todos os avisos como lidos.
function lerTodasNotificacoes() {
    dados.avisos.forEach(aviso => aviso.lida = true);

    salvar();
    atualizarNotificacoes();
    informar("Todas as notificações foram marcadas como lidas.");
}


// 12. PREENCHIMENTO DAS TABELAS

// Função reutilizável para criar linhas e células.
function preencherTabela(id, linhas, colunas) {
    const tabela = $(id);

    tabela.replaceChildren();

    if (!linhas.length) {
        const celula = tabela.insertRow().insertCell();

        celula.colSpan = colunas;
        celula.textContent = "Nenhum registro encontrado.";

        return;
    }

    linhas.forEach(linha => {
        const tr = tabela.insertRow();

        linha.forEach(valor => {
            const td = tr.insertCell();

            // Evita interpretar dados digitados como código HTML.
            td.textContent = valor;

            if (["Permitido", "Autorizado"].includes(valor)) {
                td.className = "ok";
            }

            if (["Negado", "Não autorizado"].includes(valor)) {
                td.className = "bad";
            }
        });
    });
}


// 13. ATUALIZAÇÃO DO PAINEL

function atualizarPainel() {
    // Seleciona os usuários presentes.
    const presentes = dados.usuarios.filter(u => u.presente);

    const dataHoje = new Date().toDateString();

    // Seleciona as movimentações registradas hoje.
    const hoje = dados.historico.filter(registro =>
        new Date(registro.data).toDateString() === dataHoje
    );

    $("presentes").textContent = presentes.length;

    $("entradas").textContent = hoje.filter(r =>
        r.tipo === "Entrada" && r.status === "Permitido"
    ).length;

    $("saidas").textContent = hoje.filter(r =>
        r.tipo === "Saída" && r.status === "Permitido"
    ).length;

    $("negados").textContent = hoje.filter(r =>
        r.status === "Negado"
    ).length;

    // Atualiza a lista de presença ativa.
    preencherTabela("lista-presenca", presentes.map(u => [
        u.nome, u.perfil, u.codigo
    ]), 3);
}


// 14. LISTAGEM DE USUÁRIOS

function atualizarUsuarios() {
    preencherTabela("lista-usuarios", dados.usuarios.map(u => [
        u.nome,
        u.codigo,
        u.perfil,
        u.autorizado ? "Autorizado" : "Não autorizado"
    ]), 4);
}


// 15. HISTÓRICO E FILTROS

function atualizarHistorico() {
    const busca = $("busca").value.toLowerCase().trim();
    const filtro = $("filtro").value;

    // Filtra os registros por nome, código e resultado.
    const registros = dados.historico.filter(registro => {
        const texto = `${registro.nome} ${registro.codigo}`.toLowerCase();

        return texto.includes(busca) &&
               (!filtro || registro.status === filtro);
    });

    preencherTabela("lista-historico", registros.map(r => [
        formatarData(r.data),
        `${r.nome} / ${r.codigo}`,
        `${r.tipo} / ${r.local}`,
        r.status,
        r.motivo || "—"
    ]), 5);

    $("total-registros").textContent =
        `${registros.length} registro(s) encontrado(s).`;
}


// 16. ATUALIZAÇÃO GERAL

// Reúne todas as funções que atualizam a interface.
function renderizar() {
    atualizarPainel();
    atualizarUsuarios();
    atualizarHistorico();
    atualizarNotificacoes();
}


// 17. CONFIGURAÇÕES DE ACESSIBILIDADE

const chaveAcessibilidade = "portaria-acessibilidade";

const preferenciasPadrao = {
    fonte: 100,        // Tamanho original dos textos
    contraste: false,  // Alto contraste
    escuro: false,     // Tema escuro
    destacar: false    // Destaque de controles
};

let preferencias = {
    ...preferenciasPadrao,
    ...carregar(chaveAcessibilidade, {})
};

// Garante que a fonte esteja dentro dos limites definidos.
preferencias.fonte = Math.min(
    200, Math.max(90, Number(preferencias.fonte) || 100)
);

// Aplica as configurações na interface.
function aplicarAcessibilidade() {
    const html = document.documentElement;

    html.style.fontSize = preferencias.fonte + "%";

    html.classList.toggle("contraste", preferencias.contraste);
    html.classList.toggle("escuro", preferencias.escuro);
    html.classList.toggle("destacar", preferencias.destacar);

    // Comunica aos leitores de tela o estado dos botões.
    $("contraste").setAttribute("aria-pressed", preferencias.contraste);
    $("tema").setAttribute("aria-pressed", preferencias.escuro);
    $("destacar").setAttribute("aria-pressed", preferencias.destacar);

    $("tema").textContent = preferencias.escuro
        ? "Tema claro"
        : "Tema escuro";

    armazenar(chaveAcessibilidade, preferencias);
}


// 18. AUMENTAR E DIMINUIR FONTE

function alterarFonte(valor) {
    // Limita o tamanho entre 90% e 200%.
    preferencias.fonte = Math.min(
        200, Math.max(90, preferencias.fonte + valor)
    );

    aplicarAcessibilidade();

    informar(`Tamanho da fonte: ${preferencias.fonte}%.`);
}


// 19. ALTO CONTRASTE

function alternarContraste() {
    preferencias.contraste = !preferencias.contraste;

    if (preferencias.contraste) preferencias.escuro = false;

    aplicarAcessibilidade();

    informar(preferencias.contraste
        ? "Alto contraste ativado."
        : "Alto contraste desativado.");
}


// 20. TEMA ESCURO

function alternarTema() {
    preferencias.escuro = !preferencias.escuro;

    if (preferencias.escuro) preferencias.contraste = false;

    aplicarAcessibilidade();

    informar(preferencias.escuro
        ? "Tema escuro ativado."
        : "Tema claro ativado.");
}


// 21. DESTAQUE DE CONTROLES

function alternarDestaque() {
    preferencias.destacar = !preferencias.destacar;

    aplicarAcessibilidade();

    informar(preferencias.destacar
        ? "Destaque de controles ativado."
        : "Destaque de controles desativado.");
}


// 22. LEITURA EM VOZ ALTA

// Mantém a referência da leitura durante a execução.
let leituraAtual = null;

// Utiliza a síntese de voz disponibilizada pelo navegador.
function lerConteudo() {
    if (!("speechSynthesis" in window) ||
        !("SpeechSynthesisUtterance" in window)) {
        return informar("Leitura indisponível neste navegador.", true);
    }

    pararLeitura();

    const secao = document.querySelector(".page:not([hidden])");

    if (!secao) return;

    // Lê somente o conteúdo da página selecionada.
    const texto = $("titulo").textContent + ". " + secao.innerText;

    leituraAtual = new SpeechSynthesisUtterance(texto);

    leituraAtual.lang = "pt-BR";
    leituraAtual.rate = 0.9;
    leituraAtual.pitch = 1;
    leituraAtual.volume = 1;

    // Procura uma voz brasileira instalada no dispositivo.
    const vozes = window.speechSynthesis.getVoices();

    const voz = vozes.find(item =>
        item.lang.toLowerCase().replace("_", "-") === "pt-br"
    );

    if (voz) leituraAtual.voice = voz;

    leituraAtual.onerror = evento => {
        if (!["interrupted", "canceled"].includes(evento.error)) {
            informar("Não foi possível realizar a leitura.", true);
        }
    };

    window.speechSynthesis.speak(leituraAtual);

    informar("Leitura solicitada.");
}

// Interrompe a leitura em andamento.
function pararLeitura() {
    if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
    }

    leituraAtual = null;
}


// 23. RESTAURAR ACESSIBILIDADE

function restaurarAcessibilidade() {
    preferencias = { ...preferenciasPadrao };

    pararLeitura();
    aplicarAcessibilidade();

    informar("Configurações de acessibilidade restauradas.");
}


// 24. EVENTOS DOS BOTÕES E FORMULÁRIOS

// Navegação entre páginas.
document.querySelectorAll("[data-page]").forEach(botao => {
    botao.addEventListener("click", () => navegar(botao.dataset.page));
});

// Cadastro e controle de acesso.
$("form-cadastro").addEventListener("submit", cadastrarUsuario);
$("form-acesso").addEventListener("submit", registrarAcesso);

// Verificação dos visitantes.
$("inativos").addEventListener("click", removerInativos);

// Histórico e pesquisa.
$("busca").addEventListener("input", atualizarHistorico);
$("filtro").addEventListener("change", atualizarHistorico);

// Notificações.
$("ler-todas").addEventListener("click", lerTodasNotificacoes);

// Controles de acessibilidade.
$("aumentar-fonte").addEventListener("click", () => alterarFonte(10));
$("diminuir-fonte").addEventListener("click", () => alterarFonte(-10));

$("contraste").addEventListener("click", alternarContraste);
$("tema").addEventListener("click", alternarTema);
$("destacar").addEventListener("click", alternarDestaque);

$("leitura").addEventListener("click", lerConteudo);

$("parar-leitura").addEventListener("click", () => {
    pararLeitura();
    informar("Leitura interrompida.");
});

$("restaurar").addEventListener("click", restaurarAcessibilidade);

// Interrompe a leitura ao sair da página.
window.addEventListener("pagehide", pararLeitura);


// 25. INICIALIZAÇÃO DO SISTEMA

// Executa automaticamente quando o HTML termina de carregar.
verificarInatividade();
salvar();
renderizar();
aplicarAcessibilidade();
