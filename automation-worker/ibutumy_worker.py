import json
import platform
import re
import sys
import unicodedata
from datetime import datetime
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

from playwright.sync_api import TimeoutError as PlaywrightTimeoutError
from playwright.sync_api import sync_playwright


PORTAL_LOGIN_URL = "https://ibutumy.iema.ma.gov.br/login"
PORTAL_INDEX_URL = "https://ibutumy.iema.ma.gov.br/index"

EVALUATIONS = {"AV1", "AV2"}
PERIODS = {"1", "2", "3", "4"}

PENDING_DIARY_RE = re.compile(
    r"Verifique\s+as\s+pend[eê]ncias\s+para\s+fechar\s+o\s+di[áa]rio"
    r"(?:\s*[:\-–]\s*([^\n\r]+))?",
    re.IGNORECASE,
)

CONTENT_FIELD_RE = re.compile(
    r"Detalhe\s+(?:o|do)\s+conte[úu]do\s+avaliado",
    re.IGNORECASE,
)

REPORT_TAB_RE = re.compile(
    r"^\s*Fechar\s+e\s+Gerar\s+Relat[óo]rio\s*$",
    re.IGNORECASE,
)

SAVE_AND_CLOSE_TEXT = "Salvar e Fechar"


class ReportStageError(RuntimeError):
    """Falha identificada em uma etapa do preenchimento do relatorio."""

    def __init__(self, etapa, detalhe):
        self.etapa = etapa
        super().__init__(f"Etapa '{etapa}' falhou: {detalhe}")


# ============================================================
# FUNCOES AUXILIARES
# ============================================================


def remover_acentos(texto):
    """Remove acentos do texto que sera enviado ao Ibutumy."""

    texto = str(texto)

    return "".join(
        caractere
        for caractere in unicodedata.normalize("NFD", texto)
        if unicodedata.category(caractere) != "Mn"
    )


def normalizar_nome(nome):
    """Normaliza nomes para comparacao (maiusculas, sem acentos)."""

    nome = remover_acentos(str(nome))
    nome = " ".join(nome.split())

    return nome.upper()


def formatar_nota(nota):
    """Converte 8.5 em 8,5 e 7.0 em 7, igual ao script original."""

    return (
        f"{float(nota):.2f}"
        .rstrip("0")
        .rstrip(".")
        .replace(".", ",")
    )


def _erro(mensagem, action=None, running=False):
    return {
        "success": False,
        "action": action,
        "running": running,
        "authenticated": False,
        "selection_required": False,
        "units": [],
        "students": [],
        "validation_errors": [],
        "message": mensagem,
        "error": mensagem,
    }


def _normalizar_alunos(alunos):
    """Valida a lista de alunos recebida do Rust antes de usar o portal."""

    if not isinstance(alunos, list) or not alunos:
        raise ValueError("Nenhum aluno foi informado para a avaliacao.")

    normalizados = []
    matriculas = set()

    for indice, aluno in enumerate(alunos, start=1):
        if not isinstance(aluno, dict):
            raise ValueError(f"Aluno invalido na posicao {indice}.")

        matricula = str(aluno.get("matricula", "")).strip()
        nome = str(aluno.get("nome", "")).strip()
        nota_bruta = aluno.get("nota")

        if not matricula:
            raise ValueError(f"Matricula ausente para o aluno {nome or indice}.")

        if not nome:
            raise ValueError(f"Nome ausente para a matricula {matricula}.")

        if matricula in matriculas:
            raise ValueError(f"Matricula duplicada na solicitacao: {matricula}.")

        try:
            nota = float(nota_bruta)
        except (TypeError, ValueError):
            raise ValueError(
                f"Nota invalida para o aluno {nome} ({matricula})."
            )

        if not 0 <= nota <= 10:
            raise ValueError(
                f"Nota fora do intervalo 0-10 para o aluno {nome} ({matricula})."
            )

        matriculas.add(matricula)
        normalizados.append(
            {
                "matricula": matricula,
                "nome": nome,
                "nota": nota,
            }
        )

    return normalizados


def _validar_configuracao(request):
    data = str(request.get("data", "")).strip()
    componente = str(request.get("componente", "")).strip()
    turma = str(request.get("turma", "")).strip()
    periodo = str(request.get("periodo", "")).strip()
    avaliacao = str(request.get("avaliacao", "")).strip().upper()
    conteudo = str(request.get("conteudo", "")).strip()

    if not data:
        raise ValueError("A data da avaliacao e obrigatoria.")

    try:
        datetime.strptime(data, "%d/%m/%Y")
    except ValueError:
        raise ValueError("A data da avaliacao deve estar no formato DD/MM/AAAA.")

    if not componente:
        raise ValueError("O componente curricular e obrigatorio.")

    if not turma:
        raise ValueError("A turma e obrigatoria.")

    if periodo not in PERIODS:
        raise ValueError("O periodo deve ser 1, 2, 3 ou 4.")

    if avaliacao not in EVALUATIONS:
        raise ValueError("A avaliacao deve ser AV1 ou AV2.")

    if not conteudo:
        raise ValueError("O conteudo avaliado e obrigatorio.")

    return {
        "data": data,
        "componente": componente,
        "turma": turma,
        "periodo": periodo,
        "avaliacao": avaliacao,
        "conteudo": conteudo,
    }


# ============================================================
# SELETORES E DIAGNOSTICO DA PAGINA
# ============================================================


def _nome_do_locator(nome):
    if isinstance(nome, re.Pattern):
        return nome.pattern

    return str(nome)


def _diagnostico_pagina(page):
    """Resume URL, titulo e botoes encontrados para mensagens de erro."""

    partes = []

    try:
        partes.append(f"URL: {page.url}")
    except Exception:
        pass

    try:
        partes.append(f"titulo: {page.title()}")
    except Exception:
        pass

    try:
        botoes = page.get_by_role("button").all_inner_texts()
        botoes = [
            " ".join(botao.split())
            for botao in botoes
            if botao and botao.strip()
        ]

        if botoes:
            partes.append("botoes encontrados: " + " | ".join(botoes[:15]))
    except Exception:
        pass

    return "; ".join(partes) or "sem diagnostico adicional"


def _localizar_botao_unico(page, nome, contexto):
    """Exige exatamente um botao correspondente, visivel e habilitado."""

    botoes = page.get_by_role("button", name=nome)
    quantidade = botoes.count()
    nome_descrito = _nome_do_locator(nome)

    if quantidade == 0:
        raise RuntimeError(
            f"{contexto}: botao '{nome_descrito}' nao encontrado. "
            f"{_diagnostico_pagina(page)}"
        )

    if quantidade > 1:
        raise RuntimeError(
            f"{contexto}: {quantidade} botoes correspondem a "
            f"'{nome_descrito}', mas era esperado exatamente 1. "
            f"{_diagnostico_pagina(page)}"
        )

    botao = botoes.first

    if not botao.is_visible():
        raise RuntimeError(
            f"{contexto}: botao '{nome_descrito}' encontrado, mas nao esta "
            f"visivel. {_diagnostico_pagina(page)}"
        )

    if not botao.is_enabled():
        raise RuntimeError(
            f"{contexto}: botao '{nome_descrito}' encontrado, mas esta "
            f"desabilitado. {_diagnostico_pagina(page)}"
        )

    return botao


def _validar_foco_salvar_e_fechar(info):
    """Valida o activeElement retornado pelo navegador antes do Enter."""

    if not info:
        raise RuntimeError(
            "Nenhum elemento estava focado apos os seis TABs. "
            "O Enter nao foi pressionado."
        )

    tag = str(info.get("tag") or "").lower()
    role = str(info.get("role") or "").lower()
    texto = " ".join(str(info.get("text") or "").split())
    visivel = bool(info.get("visible"))
    habilitado = bool(info.get("enabled"))

    if tag not in {"a", "button"}:
        raise RuntimeError(
            "O foco apos os seis TABs nao esta em um link <a> ou botao "
            f"<button> (tag={tag or 'desconhecida'}, "
            f"role={role or 'nenhum'}, texto='{texto}'). "
            "O Enter nao foi pressionado."
        )

    if texto != SAVE_AND_CLOSE_TEXT:
        raise RuntimeError(
            "O botao focado apos os seis TABs nao corresponde ao esperado. "
            f"Encontrado: '{texto}'. Esperado: '{SAVE_AND_CLOSE_TEXT}'. "
            "O Enter nao foi pressionado."
        )

    if not visivel:
        raise RuntimeError(
            f"O botao '{SAVE_AND_CLOSE_TEXT}' esta focado, mas nao esta "
            "visivel. O Enter nao foi pressionado."
        )

    if not habilitado:
        raise RuntimeError(
            f"O botao '{SAVE_AND_CLOSE_TEXT}' esta focado, mas nao esta "
            "habilitado. O Enter nao foi pressionado."
        )

    return texto


def _normalizar_conteudo(valor):
    return " ".join(str(valor or "").split())


def _conteudo_equivalente(valor, esperado):
    return _normalizar_conteudo(valor) == _normalizar_conteudo(esperado)


def _estado_campo_conteudo(campo):
    """Le valor, tipo e restricoes do campo diretamente no DOM."""

    return campo.evaluate(
        """
        el => ({
            value: el.value !== undefined
                ? String(el.value)
                : String(el.innerText || el.textContent || ""),
            tag: el.tagName ? el.tagName.toLowerCase() : "",
            type: el.type || "",
            readOnly: Boolean(el.readOnly),
            disabled: Boolean(el.disabled),
            maxLength: typeof el.maxLength === "number"
                ? el.maxLength
                : null,
            validationMessage: el.validationMessage || ""
        })
        """
    )


def _diagnostico_navegacao(page):
    """Lista os textos de abas, links e botoes da pagina."""

    partes = [_diagnostico_pagina(page)]

    for role in ("tab", "link", "button"):
        try:
            textos = page.get_by_role(role).all_inner_texts()
            textos = [
                " ".join(texto.split())
                for texto in textos
                if texto and texto.strip()
            ]

            if textos:
                partes.append(f"{role}s: " + " | ".join(textos[:15]))
        except Exception:
            pass

    return "; ".join(partes)


def _localizar_aba_relatorio(page):
    """Localiza a aba de relatorio sem aceitar elementos ambiguos."""

    encontrados = []

    for role in ("tab", "link", "button"):
        locator = page.get_by_role(role, name=REPORT_TAB_RE)
        quantidade = locator.count()

        for indice in range(quantidade):
            encontrados.append((role, locator.nth(indice)))

    if not encontrados:
        raise ReportStageError(
            "identificacao da aba Fechar e Gerar Relatorio",
            "Nenhuma aba, link ou botao com o nome exato foi encontrado. "
            + _diagnostico_navegacao(page),
        )

    if len(encontrados) > 1:
        descricao = ", ".join(role for role, _ in encontrados)
        raise ReportStageError(
            "identificacao da aba Fechar e Gerar Relatorio",
            f"{len(encontrados)} elementos correspondem ao nome "
            f"(tipos: {descricao}); era esperado exatamente 1. "
            + _diagnostico_navegacao(page),
        )

    role, aba = encontrados[0]

    if not aba.is_visible():
        raise ReportStageError(
            "identificacao da aba Fechar e Gerar Relatorio",
            f"O elemento encontrado como {role} nao esta visivel. "
            + _diagnostico_navegacao(page),
        )

    if not aba.is_enabled():
        raise ReportStageError(
            "identificacao da aba Fechar e Gerar Relatorio",
            f"O elemento encontrado como {role} esta desabilitado. "
            + _diagnostico_navegacao(page),
        )

    return aba


def _confirmar_aba_relatorio(page, aba):
    """Confirma que a aba ficou ativa e que o painel do relatorio abriu."""

    page.wait_for_timeout(300)

    try:
        ativa = aba.evaluate(
            """
            el => Boolean(
                el.getAttribute("aria-selected") === "true" ||
                el.classList.contains("active") ||
                (el.closest("li") &&
                    el.closest("li").classList.contains("active")) ||
                (el.closest(".nav-link") &&
                    el.closest(".nav-link").classList.contains("active"))
            )
            """
        )
    except Exception:
        ativa = False

    if ativa:
        return

    # Fallback para portais que nao marcam a aba com aria-selected/active.
    try:
        page.get_by_role(
            "textbox",
            name=CONTENT_FIELD_RE,
        ).first.wait_for(state="visible", timeout=5000)
    except Exception as error:
        raise ReportStageError(
            "confirmacao da aba Fechar e Gerar Relatorio",
            "A aba nao ficou marcada como ativa e o campo "
            "'Detalhe do conteudo avaliado' nao apareceu. "
            + _diagnostico_navegacao(page),
        ) from error


def _localizar_campo_conteudo(page):
    campos = page.get_by_role("textbox", name=CONTENT_FIELD_RE)
    quantidade = campos.count()

    if quantidade == 0:
        raise RuntimeError(
            "Campo 'Detalhe do conteudo avaliado' nao encontrado. "
            f"{_diagnostico_pagina(page)}"
        )

    if quantidade > 1:
        raise RuntimeError(
            f"{quantidade} campos 'Detalhe do conteudo avaliado' foram "
            "encontrados; era esperado exatamente 1. "
            f"{_diagnostico_pagina(page)}"
        )

    campo = campos.first
    campo.wait_for(state="visible", timeout=15000)

    if not campo.is_enabled():
        raise RuntimeError(
            "O campo 'Detalhe do conteudo avaliado' esta desabilitado. "
            f"{_diagnostico_pagina(page)}"
        )

    return campo


def _disparar_eventos_conteudo(campo):
    campo.evaluate(
        """
        el => {
            el.dispatchEvent(new Event("input", { bubbles: true }));
            el.dispatchEvent(new Event("change", { bubbles: true }));
        }
        """
    )


def _digitar_conteudo(campo, texto):
    """Preenche por teclado e confirma que o formulario registrou o valor."""

    if not _normalizar_conteudo(texto):
        raise RuntimeError("O conteudo avaliado esta vazio.")

    inicial = _estado_campo_conteudo(campo)

    if inicial.get("readOnly") or inicial.get("disabled"):
        raise RuntimeError(
            "O campo 'Detalhe do conteudo avaliado' nao aceita digitacao "
            f"(readonly={inicial.get('readOnly')}, "
            f"disabled={inicial.get('disabled')})."
        )

    # Reproduz a digitacao real: keydown, insercao, input e keyup.
    campo.click()
    campo.press("ControlOrMeta+a")
    campo.press("Backspace")
    campo.press_sequentially(texto)

    # Garante que handlers ligados a input/change reconhecam a alteracao.
    _disparar_eventos_conteudo(campo)

    estado = _estado_campo_conteudo(campo)
    valor = estado.get("value") or ""
    limite = estado.get("maxLength")

    if not _conteudo_equivalente(valor, texto):
        detalhes = [
            f"esperado={len(texto)} caractere(s)",
            f"inserido={len(valor)} caractere(s)",
        ]

        if isinstance(limite, int) and limite > 0:
            detalhes.append(f"maxlength={limite}")

        if estado.get("validationMessage"):
            detalhes.append(
                f"validacao={estado.get('validationMessage')}"
            )

        raise RuntimeError(
            "O portal nao registrou integralmente o conteudo no campo "
            "'Detalhe do conteudo avaliado'. "
            + ", ".join(detalhes)
            + ". O Enter nao foi pressionado."
        )

    return estado


def _confirmar_conteudo_avaliado(page, esperado):
    """Revalida o conteudo persistido imediatamente antes do salvamento."""

    campo = _localizar_campo_conteudo(page)

    # Reemite os eventos para o formulario recalcular a pendencia.
    _disparar_eventos_conteudo(campo)

    estado = _estado_campo_conteudo(campo)
    valor = estado.get("value") or ""

    if not _conteudo_equivalente(valor, esperado):
        raise RuntimeError(
            "O conteudo avaliado nao permaneceu no campo antes do "
            f"salvamento (esperado={len(esperado)} caractere(s), "
            f"encontrado={len(valor)} caractere(s)). "
            "O Enter nao foi pressionado."
        )

    return campo


def _focar_botao_salvar_e_fechar(page):
    """Refoca o conteudo, avanca seis TABs e valida o botao final."""

    campo = _localizar_campo_conteudo(page)

    campo.focus()

    for _ in range(6):
        page.keyboard.press("Tab")
        page.wait_for_timeout(50)

    info = page.evaluate(
        """
        () => {
            const el = document.activeElement;

            if (!el) {
                return null;
            }

            const texto = (el.innerText || el.textContent || "")
                .replace(/\\s+/g, " ")
                .trim();
            const estilo = window.getComputedStyle(el);
            const visivel = Boolean(
                el.getClientRects().length > 0 &&
                estilo.visibility !== "hidden" &&
                estilo.display !== "none"
            );
            const desabilitado = Boolean(
                el.disabled ||
                el.hasAttribute("disabled") ||
                el.getAttribute("aria-disabled") === "true" ||
                el.classList.contains("disabled")
            );
            const habilitado = !desabilitado;

            return {
                tag: el.tagName ? el.tagName.toLowerCase() : "",
                role: el.getAttribute("role"),
                text: texto,
                visible: visivel,
                enabled: habilitado
            };
        }
        """
    )

    try:
        return _validar_foco_salvar_e_fechar(info)
    except RuntimeError as error:
        raise RuntimeError(
            f"{error} {_diagnostico_pagina(page)}"
        ) from error


def _fechar_modal_se_existir(page):
    """Fecha a etapa extra apenas se houver um unico botao 'Fechar'."""

    try:
        botoes = page.get_by_role(
            "button",
            name=re.compile(r"^\s*Fechar\s*$", re.IGNORECASE),
        )

        if botoes.count() != 1:
            return False

        botao = botoes.first

        if not botao.is_visible() or not botao.is_enabled():
            return False

        botao.click()
        return True
    except Exception:
        return False


def _extrair_pendencia_diario(texto):
    """Retorna a pendencia do diario encontrada no texto da pagina."""

    if not texto:
        return None

    encontrado = PENDING_DIARY_RE.search(str(texto))

    if not encontrado:
        return None

    detalhe = " ".join((encontrado.group(1) or "").split())
    mensagem = "Verifique as pendencias para fechar o diario"

    if detalhe:
        mensagem += f": {detalhe}"

    return mensagem


def _verificar_pendencia_diario(page, etapa):
    """Interrompe o fluxo quando o portal aponta pendencias no diario."""

    try:
        texto = page.locator("body").inner_text(timeout=5000)
    except Exception:
        return

    pendencia = _extrair_pendencia_diario(texto)

    if not pendencia:
        return

    raise RuntimeError(
        f"O portal indicou pendencias para fechar o diario ({etapa}): "
        f"{pendencia}. Essa e uma validacao do proprio diario e nao foi "
        "ignorada. O campo 'Detalhe o conteudo avaliado' do relatorio nao "
        "substitui essa exigencia. Nenhum campo adicional foi preenchido "
        "automaticamente com valor inventado. Ajuste o conteudo do diario "
        "no portal antes de tentar novamente."
    )


# ============================================================
# DIAGNOSTICO (acoes preservadas)
# ============================================================


def health_check():
    """Verifica o ambiente Python e o Chromium."""

    try:
        playwright_version = version("playwright")
    except PackageNotFoundError:
        playwright_version = None

    chromium_installed = False

    if playwright_version:
        try:
            with sync_playwright() as playwright:
                chromium_path = Path(playwright.chromium.executable_path)
                chromium_installed = chromium_path.is_file()
        except Exception:
            chromium_installed = False

    return {
        "success": True,
        "action": "health",
        "python_version": platform.python_version(),
        "playwright_version": playwright_version,
        "chromium_installed": chromium_installed,
        "message": "Diagnostico do ambiente concluido.",
    }


def browser_test():
    """Inicia o Chromium e testa uma pagina em branco."""

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)

        try:
            page = browser.new_page()
            page.goto("about:blank")

            return {
                "success": True,
                "action": "browser_test",
                "browser": "Chromium",
                "browser_version": browser.version,
                "page_title": page.title(),
                "page_url": page.url,
                "headless": True,
                "message": "Navegador iniciado e encerrado corretamente.",
            }

        finally:
            browser.close()


def portal_test():
    """Testa a navegacao ate a pagina de login do Ibutumy."""

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)

        try:
            page = browser.new_page()

            response = page.goto(
                PORTAL_LOGIN_URL,
                wait_until="domcontentloaded",
                timeout=30000,
            )

            return {
                "success": True,
                "action": "portal_test",
                "url": page.url,
                "title": page.title(),
                "http_status": response.status if response else None,
                "message": "Navegacao ate o portal concluida.",
            }

        finally:
            browser.close()


def inspect_login_page():
    """Inspeciona os formularios da pagina de login."""

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)

        try:
            page = browser.new_page()

            response = page.goto(
                PORTAL_LOGIN_URL,
                wait_until="domcontentloaded",
                timeout=30000,
            )

            page.wait_for_timeout(1500)

            avancar_info = page.evaluate(
                """
                () => ({
                    exists: typeof window.avancar === "function",
                    source: typeof window.avancar === "function"
                        ? window.avancar.toString()
                        : null,
                    scripts: Array.from(document.scripts)
                        .map(script => script.src)
                        .filter(src => src)
                })
                """
            )

            seleciona_info = page.evaluate(
                """
                () => ({
                    exists: typeof window.seleciona === "function",
                    source: typeof window.seleciona === "function"
                        ? window.seleciona.toString()
                        : null
                })
                """
            )

            forms = page.locator("form").evaluate_all(
                """
                forms => forms.map((form, index) => ({
                    index: index,
                    id: form.id,
                    name: form.getAttribute("name"),
                    action: form.getAttribute("action"),
                    method: form.method,
                    onsubmit: form.getAttribute("onsubmit"),
                    html: form.outerHTML,
                    visible: form.getClientRects().length > 0,
                    fields: Array.from(form.querySelectorAll("input"))
                        .map(input => ({
                            type: input.type,
                            name: input.name,
                            id: input.id,
                            placeholder: input.placeholder,
                            visible: input.getClientRects().length > 0
                        })),
                    buttons: Array.from(
                        form.querySelectorAll(
                            "button, input[type=submit]"
                        )
                    ).map(button => ({
                        type: button.type,
                        onclick: button.getAttribute("onclick"),
                        id: button.id,
                        text: (
                            button.innerText ||
                            button.value ||
                            ""
                        ).trim(),
                        visible: button.getClientRects().length > 0
                    }))
                }))
                """
            )

            return {
                "success": True,
                "seleciona_info": seleciona_info,
                "action": "inspect_login",
                "avancar_info": avancar_info,
                "url": page.url,
                "title": page.title(),
                "http_status": response.status if response else None,
                "forms": forms,
                "message": "Formularios inspecionados com sucesso.",
            }

        finally:
            browser.close()


def inspect_dashboard():
    """Inspeciona a pagina inicial sem realizar alteracoes."""

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)

        try:
            page = browser.new_page()

            response = page.goto(
                PORTAL_INDEX_URL,
                wait_until="domcontentloaded",
                timeout=30000,
            )

            page.wait_for_timeout(1500)

            return {
                "success": True,
                "action": "inspect_dashboard",
                "url": page.url,
                "title": page.title(),
                "http_status": response.status if response else None,
                "headings": page.locator("h1, h2, h3").all_text_contents(),
                "links": page.locator("a").evaluate_all(
                    """
                    links => links
                        .filter(link => link.innerText.trim())
                        .slice(0, 30)
                        .map(link => ({
                            text: link.innerText.trim(),
                            href: link.getAttribute("href")
                        }))
                    """
                ),
                "message": "Pagina inicial inspecionada.",
            }

        finally:
            browser.close()


def _login_com_playwright(page, login, password):
    """Executa o login AJAX e devolve os usuarios/unidades do portal."""

    page.goto(
        PORTAL_LOGIN_URL,
        wait_until="domcontentloaded",
        timeout=30000,
    )

    page.locator("#login").fill(login)
    page.locator("#senha").fill(password)

    with page.expect_response(
        lambda response: (
            "/pages/ajax/login.php" in response.url
            and response.request.method == "POST"
        ),
        timeout=30000,
    ) as response_info:
        page.locator("#btnEntrar").click()

    result = response_info.value.json()

    if result.get("valido") is False:
        raise RuntimeError("O portal nao reconheceu o login e a senha.")

    users = result.get("usuarios", [])

    if not users:
        raise RuntimeError("O portal nao retornou nenhuma unidade.")

    return users


def _selecionar_unidade(page, unit_index):
    with page.expect_response(
        lambda response: "/pages/ajax/seleciona_usuario.php" in response.url,
        timeout=30000,
    ):
        page.locator(f'.seleciona[data-od="{unit_index}"]').click()


def _usuarios_para_unidades(users):
    return [
        {
            "index": index,
            "name": user.get("unidade", {}).get(
                "nome", "Unidade sem identificacao"
            ),
        }
        for index, user in enumerate(users)
    ]


def login_test(request):
    """Realiza autenticacao no Ibutumy sem executar operacoes academicas."""

    login = str(request.get("login", "")).strip()
    password = request.get("password", "")
    unit_index = request.get("unit_index")

    if not login or not isinstance(password, str) or not password:
        return {
            "success": False,
            "error": "Login e senha sao obrigatorios.",
        }

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)

        try:
            page = browser.new_page()
            users = _login_com_playwright(page, login, password)

            if len(users) > 1 and unit_index is None:
                return {
                    "success": True,
                    "action": "login_test",
                    "authenticated": False,
                    "selection_required": True,
                    "units": _usuarios_para_unidades(users),
                    "message": "Selecione a unidade para continuar.",
                }

            if len(users) > 1:
                if (
                    not isinstance(unit_index, int)
                    or isinstance(unit_index, bool)
                    or unit_index < 0
                    or unit_index >= len(users)
                ):
                    return {
                        "success": False,
                        "error": "Indice de unidade invalido.",
                    }

                _selecionar_unidade(page, unit_index)

            # Com uma unica unidade, o proprio JavaScript do portal
            # executa seleciona(0) automaticamente.
            page.wait_for_url("**/index*", timeout=30000)

            authenticated = (
                "/index" in page.url
                and not page.get_by_text(
                    "Acesso restrito", exact=True
                ).is_visible()
            )

            if not authenticated:
                return {
                    "success": False,
                    "error": "Nao foi possivel confirmar o acesso ao painel.",
                }

            return {
                "success": True,
                "action": "login_test",
                "authenticated": True,
                "selection_required": False,
                "url": page.url,
                "title": page.title(),
                "message": "Autenticacao realizada com sucesso.",
            }

        finally:
            browser.close()


def inspect_authenticated_dashboard(request):
    """Autentica e inspeciona o painel na mesma sessao do navegador."""

    login = str(request.get("login", "")).strip()
    password = request.get("password", "")
    unit_index = request.get("unit_index")

    if not login or not isinstance(password, str) or not password:
        return {
            "success": False,
            "error": "Login e senha sao obrigatorios.",
        }

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)

        try:
            page = browser.new_page()
            users = _login_com_playwright(page, login, password)

            if len(users) > 1 and unit_index is None:
                return {
                    "success": True,
                    "action": "inspect_authenticated_dashboard",
                    "authenticated": False,
                    "selection_required": True,
                    "units": _usuarios_para_unidades(users),
                    "message": "Selecione a unidade para continuar.",
                }

            if len(users) > 1:
                if (
                    not isinstance(unit_index, int)
                    or isinstance(unit_index, bool)
                    or unit_index < 0
                    or unit_index >= len(users)
                ):
                    return {
                        "success": False,
                        "error": "Indice de unidade invalido.",
                    }

                _selecionar_unidade(page, unit_index)

            page.wait_for_url("**/index*", timeout=30000)

            if "/index" not in page.url:
                return {
                    "success": False,
                    "error": "Nao foi possivel acessar o painel.",
                }

            page.wait_for_load_state("domcontentloaded", timeout=15000)

            dashboard_url = page.url
            dashboard_title = page.title()

            page.goto(
                "https://ibutumy.iema.ma.gov.br/pesquisa.diarios",
                wait_until="domcontentloaded",
                timeout=30000,
            )

            page.wait_for_load_state("networkidle", timeout=15000)

            if "/login" in page.url:
                return {
                    "success": False,
                    "error": "A sessao nao foi mantida ao acessar os diarios.",
                }

            headings = page.locator("h1, h2, h3").evaluate_all(
                """
                elements => elements
                    .map(element => element.innerText.trim())
                    .filter(text => text)
                """
            )

            form_fields = page.locator("input, select, textarea").evaluate_all(
                """
                elements => elements.map(element => ({
                    tag: element.tagName.toLowerCase(),
                    type: element.getAttribute("type"),
                    name: element.getAttribute("name"),
                    id: element.id,
                    placeholder: element.getAttribute("placeholder")
                }))
                """
            )

            select_options = page.locator("select").evaluate_all(
                """
                elements => elements.map(select => {
                    const parent = select.closest(
                        ".form-group, .form-row, .form-item"
                    );

                    const select2 = select.nextElementSibling;

                    return {
                        name: select.getAttribute("name"),
                        id: select.id,
                        class: select.className,

                        labels: Array.from(
                            select.labels || []
                        ).map(label => label.innerText.trim()),

                        visible_text: (
                            select2?.classList.contains("select2")
                                ? select2.innerText.trim()
                                : ""
                        ),

                        parent_text: parent
                            ? parent.innerText.trim()
                            : "",

                        options: Array.from(select.options).map(option => ({
                            text: option.text.trim(),
                            text_content: option.textContent.trim(),
                            value: option.value,
                            selected: option.selected,
                            disabled: option.disabled,
                            title: option.getAttribute("title"),
                            data: { ...option.dataset }
                        }))
                    };
                })
                """
            )

            filter_diagnostics = page.locator(
                'select[name="diario->periodo->idperiodo"], '
                'select[name="diario->turma->idturma"]'
            ).evaluate_all(
                """
                elements => elements.map(select => ({
                    name: select.name,
                    id: select.id,
                    class: select.className,
                    onchange: select.getAttribute("onchange"),
                    attributes: Array.from(select.attributes).map(attr => ({
                        name: attr.name,
                        value: attr.value
                    })),
                    html: select.outerHTML
                }))
                """
            )

            script_sources = page.locator("script[src]").evaluate_all(
                """
                elements => elements.map(script => script.src)
                """
            )

            buttons = page.locator(
                "button, input[type='submit'], input[type='button']"
            ).evaluate_all(
                """
                elements => elements.map(element => ({
                    text: (
                        element.innerText
                        || element.value
                        || element.getAttribute("aria-label")
                        || ""
                    ).trim(),
                    type: element.getAttribute("type")
                }))
                """
            )

            table_headers = page.locator("table thead").evaluate_all(
                """
                elements => elements.map(table => ({
                    columns: Array.from(
                        table.querySelectorAll("th")
                    ).map(th => th.innerText.trim())
                }))
                """
            )

            table_rows = page.locator("table tbody tr").evaluate_all(
                """
                rows => rows.map(row => ({
                    cells: Array.from(
                        row.querySelectorAll("td")
                    ).map(cell => cell.innerText.trim()),

                    links: Array.from(
                        row.querySelectorAll("a")
                    ).map(link => ({
                        text: link.innerText.trim(),
                        href: link.getAttribute("href")
                    }))
                }))
                """
            )

            return {
                "success": True,
                "action": "inspect_authenticated_dashboard",
                "authenticated": True,
                "dashboard_url": dashboard_url,
                "dashboard_title": dashboard_title,
                "diaries_url": page.url,
                "diaries_title": page.title(),
                "headings": headings,
                "form_fields": form_fields,
                "select_options": select_options,
                "buttons": buttons,
                "table_headers": table_headers,
                "table_rows": table_rows,
                "filter_diagnostics": filter_diagnostics,
                "script_sources": script_sources,
                "message": "Pagina de diarios inspecionada com sucesso.",
            }

        finally:
            browser.close()


# ============================================================
# SESSAO PERSISTENTE DO PORTAL
# ============================================================


class PortalSession:
    """Mantem Playwright, navegador, contexto, pagina e autenticacao."""

    def __init__(self):
        self.playwright = None
        self.browser = None
        self.context = None
        self.page = None
        self.authenticated = False
        self.units = []
        self.pending_unit_selection = False
        self.current_evaluation = None

    # --------------------------------------------------------
    # ESTADO
    # --------------------------------------------------------

    def _is_alive(self):
        if self.page is None:
            return False

        try:
            if self.page.is_closed():
                return False

            return bool(self.browser and self.browser.is_connected())
        except Exception:
            return False

    def _state(self, action, status=None, **extra):
        alive = self._is_alive()

        if not alive:
            self.authenticated = False

        url = None
        title = None

        if alive:
            try:
                url = self.page.url
                title = self.page.title()
            except Exception:
                url = None
                title = None

        if status is None:
            if not alive:
                status = "closed"
            elif self.authenticated:
                status = "authenticated"
            elif self.pending_unit_selection:
                status = "selection_required"
            else:
                status = "open"

        payload = {
            "success": True,
            "action": action,
            "running": alive,
            "authenticated": self.authenticated,
            "selection_required": self.pending_unit_selection,
            "units": self.units,
            "url": url,
            "title": title,
            "status": status,
            "message": "",
            "students": [],
            "validation_errors": [],
        }

        payload.update(extra)

        return payload

    def status(self):
        if not self._is_alive():
            return self._state(
                "session_status",
                status="closed",
                message="Nenhum navegador ativo nesta sessao.",
            )

        return self._state(
            "session_status",
            message="Sessao de automacao ativa.",
        )

    # --------------------------------------------------------
    # INICIO E LOGIN
    # --------------------------------------------------------

    def start(self, login, password, unit_index=None):
        self.close()

        if not login or not isinstance(password, str) or not password:
            raise ValueError("Login e senha sao obrigatorios.")

        self.playwright = sync_playwright().start()
        self.browser = self.playwright.chromium.launch(
            headless=False,
            args=["--start-maximized"],
        )
        # Usa o tamanho real da janela maximizada, sem viewport fixa.
        self.context = self.browser.new_context(no_viewport=True)
        self.page = self.context.new_page()

        try:
            return self._login(login, password, unit_index)
        except Exception:
            self.close()
            raise

    def _login(self, login, password, unit_index):
        users = _login_com_playwright(self.page, login, password)
        self.units = _usuarios_para_unidades(users)

        if len(users) > 1 and unit_index is None:
            self.pending_unit_selection = True
            self.authenticated = False

            return self._state(
                "session_start",
                status="selection_required",
                message=(
                    "Login realizado. Selecione a unidade para continuar."
                ),
            )

        if len(users) > 1:
            return self._select_unit_index(
                unit_index,
                action="session_start",
            )

        self.pending_unit_selection = False

        try:
            self.page.wait_for_url("**/index*", timeout=30000)
        except PlaywrightTimeoutError:
            if "/index" not in self.page.url:
                raise RuntimeError(
                    "Nao foi possivel confirmar o acesso ao painel."
                )

        self.authenticated = True

        return self._state(
            "session_start",
            status="authenticated",
            message="Autenticacao realizada com sucesso.",
        )

    def _select_unit_index(self, unit_index, action="session_select_unit"):
        if (
            not isinstance(unit_index, int)
            or isinstance(unit_index, bool)
            or unit_index < 0
            or unit_index >= len(self.units)
        ):
            raise ValueError("Indice de unidade invalido.")

        _selecionar_unidade(self.page, unit_index)

        try:
            self.page.wait_for_url("**/index*", timeout=30000)
        except PlaywrightTimeoutError:
            if "/index" not in self.page.url:
                raise RuntimeError(
                    "Nao foi possivel confirmar o acesso ao painel."
                )

        self.authenticated = True
        self.pending_unit_selection = False

        return self._state(
            action,
            status="authenticated",
            message="Unidade selecionada e sessao autenticada.",
        )

    def select_unit(self, unit_index):
        self._require_alive()

        if self.authenticated:
            return self._state(
                "session_select_unit",
                status="authenticated",
                message="A sessao ja esta autenticada.",
            )

        if not self.pending_unit_selection:
            raise RuntimeError("Nao existe selecao de unidade pendente.")

        return self._select_unit_index(unit_index)

    def _require_alive(self):
        if not self._is_alive():
            raise RuntimeError(
                "O navegador da automacao nao esta mais ativo. "
                "Inicie uma nova sessao."
            )

    def _require_authenticated(self):
        self._require_alive()

        if not self.authenticated:
            raise RuntimeError(
                "A sessao nao esta autenticada no portal. "
                "Selecione a unidade ou inicie uma nova sessao."
            )

    # --------------------------------------------------------
    # NAVEGACAO
    # --------------------------------------------------------

    def home(self):
        self._require_alive()

        try:
            link = self.page.get_by_role("link", name="Início")

            if link.count() > 0:
                link.first.click(timeout=10000)
                self.page.wait_for_timeout(700)
                return self._state(
                    "session_home",
                    status="authenticated" if self.authenticated else None,
                    message="Retornou a pagina inicial.",
                )
        except Exception:
            pass

        try:
            self.page.goto(
                PORTAL_INDEX_URL,
                wait_until="domcontentloaded",
                timeout=30000,
            )
            self.page.wait_for_timeout(700)
        except Exception as error:
            raise RuntimeError(
                f"Nao foi possivel retornar a pagina inicial: {error}"
            )

        return self._state(
            "session_home",
            status="authenticated" if self.authenticated else None,
            message="Retornou a pagina inicial.",
        )

    def _open_launch(self, data, componente, turma, periodo, avaliacao):
        page = self.page

        page.get_by_role(
            "link",
            name="Registrar Aula/Avaliação",
        ).click()
        page.wait_for_timeout(500)

        page.get_by_role(
            "button",
            name="Lançar Nota",
        ).first.click()
        page.wait_for_timeout(500)

        campo_data = page.get_by_role("textbox", name="Data")
        campo_data.click()
        campo_data.press("ControlOrMeta+a")
        campo_data.fill(data)
        campo_data.press("Enter")

        page.get_by_role(
            "button",
            name="Componente curricular",
        ).click()
        page.get_by_role(
            "listbox",
        ).get_by_role(
            "option",
            name=componente,
            exact=True,
        ).click()

        page.get_by_role(
            "button",
            name="Turma",
        ).click()
        page.get_by_role(
            "listbox",
        ).get_by_role(
            "option",
            name=turma,
            exact=True,
        ).click()

        page.get_by_role(
            "button",
            name="Período",
        ).click()
        page.get_by_role(
            "listbox",
        ).get_by_role(
            "option",
            name=periodo,
            exact=True,
        ).click()

        page.get_by_role(
            "button",
            name=f"{avaliacao} Lançar Notas",
        ).click()

        page.wait_for_timeout(1000)

    def _validar_linhas(self, alunos):
        """Primeira passada: localiza e confere matricula/nome de todos."""

        page = self.page
        resultados = []
        linhas = []

        for aluno in alunos:
            matricula = aluno["matricula"]
            nome = aluno["nome"]

            linha = page.get_by_role("row").filter(has_text=matricula)
            quantidade = linha.count()

            if quantidade == 0:
                resultados.append(
                    {
                        "matricula": matricula,
                        "nome": nome,
                        "nota": aluno["nota"],
                        "status": "matricula_nao_encontrada",
                        "detail": "Matricula nao encontrada na pagina.",
                    }
                )
                continue

            if quantidade > 1:
                resultados.append(
                    {
                        "matricula": matricula,
                        "nome": nome,
                        "nota": aluno["nota"],
                        "status": "matricula_duplicada",
                        "detail": "Matricula encontrada mais de uma vez.",
                    }
                )
                continue

            texto_linha = linha.inner_text()
            nome_normalizado = normalizar_nome(nome)
            texto_normalizado = normalizar_nome(texto_linha)

            if nome_normalizado not in texto_normalizado:
                resultados.append(
                    {
                        "matricula": matricula,
                        "nome": nome,
                        "nota": aluno["nota"],
                        "status": "nome_divergente",
                        "detail": (
                            "Nome do aluno nao corresponde ao registro "
                            f"do portal: {texto_linha.strip()}"
                        ),
                    }
                )
                continue

            campo = linha.get_by_role("textbox")

            if campo.count() != 1:
                resultados.append(
                    {
                        "matricula": matricula,
                        "nome": nome,
                        "nota": aluno["nota"],
                        "status": "campo_nota_invalido",
                        "detail": (
                            "Nao foi possivel identificar um unico campo "
                            "de nota para o aluno."
                        ),
                    }
                )
                continue

            resultados.append(
                {
                    "matricula": matricula,
                    "nome": nome,
                    "nota": aluno["nota"],
                    "status": "validado",
                    "detail": None,
                }
            )
            linhas.append((aluno, linha))

        return resultados, linhas

    def _fill_notes(self, alunos, avaliacao):
        """Valida todos por matricula+nome antes de preencher qualquer nota."""

        resultados, linhas = self._validar_linhas(alunos)
        invalidos = [item for item in resultados if item["status"] != "validado"]

        # Regra critica: nenhuma nota e preenchida se qualquer aluno falhar.
        if invalidos:
            return resultados, False

        for aluno, linha in linhas:
            nota = formatar_nota(aluno["nota"])
            linha.get_by_role("textbox").fill(nota)

        for item in resultados:
            item["status"] = "preenchido"

        return resultados, True

    def _fill_report(self, conteudo):
        page = self.page

        try:
            page.evaluate("window.scrollTo(0, 0)")
        except Exception as error:
            raise ReportStageError(
                "posicionamento da pagina do diario",
                str(error),
            ) from error

        try:
            aba_relatorio = _localizar_aba_relatorio(page)
        except ReportStageError:
            raise
        except Exception as error:
            raise ReportStageError(
                "identificacao da aba Fechar e Gerar Relatorio",
                str(error),
            ) from error

        try:
            aba_relatorio.click()
        except Exception as error:
            raise ReportStageError(
                "abertura da aba Fechar e Gerar Relatorio",
                str(error),
            ) from error

        _confirmar_aba_relatorio(page, aba_relatorio)

        try:
            campo_conteudo = _localizar_campo_conteudo(page)
        except Exception as error:
            raise ReportStageError(
                "localizacao do campo Detalhe do conteudo avaliado",
                str(error),
            ) from error

        try:
            conteudo_sem_acentos = remover_acentos(conteudo)
            _digitar_conteudo(campo_conteudo, conteudo_sem_acentos)
        except Exception as error:
            raise ReportStageError(
                "preenchimento do campo Detalhe do conteudo avaliado",
                str(error),
            ) from error

        return conteudo_sem_acentos

    # --------------------------------------------------------
    # AVALIACOES
    # --------------------------------------------------------

    def prepare_evaluation(self, request):
        self._require_authenticated()

        if (
            self.current_evaluation
            and self.current_evaluation.get("status") in {"prepared", "saving"}
        ):
            raise RuntimeError(
                "Ja existe uma avaliacao preparada. "
                "Salve ou cancele antes de iniciar outra."
            )

        config = _validar_configuracao(request)
        alunos = _normalizar_alunos(request.get("alunos"))

        try:
            self._open_launch(
                data=config["data"],
                componente=config["componente"],
                turma=config["turma"],
                periodo=config["periodo"],
                avaliacao=config["avaliacao"],
            )

            resultados, sucesso = self._fill_notes(
                alunos,
                config["avaliacao"],
            )

            invalidos = [
                item for item in resultados if item["status"] != "preenchido"
            ]

            if not sucesso or invalidos:
                self.current_evaluation = None

                erros = [
                    (
                        f"{item['matricula']} - {item['nome']} - "
                        f"{item['status']}: {item['detail'] or ''}"
                    ).strip()
                    for item in invalidos
                ]

                return self._state(
                    "session_prepare_evaluation",
                    status="blocked",
                    success=False,
                    turma=config["turma"],
                    avaliacao=config["avaliacao"],
                    total_students=len(alunos),
                    filled_students=0,
                    students=resultados,
                    validation_errors=erros,
                    message=(
                        "Validacao interrompida. Nenhuma nota foi preenchida "
                        "e o salvamento esta bloqueado."
                    ),
                )

            conteudo_sem_acentos = self._fill_report(config["conteudo"])

            self.current_evaluation = {
                "status": "prepared",
                "turma": config["turma"],
                "avaliacao": config["avaliacao"],
                "conteudo": conteudo_sem_acentos,
                "total_students": len(alunos),
                "filled_students": len(alunos),
            }

            return self._state(
                "session_prepare_evaluation",
                status="prepared",
                turma=config["turma"],
                avaliacao=config["avaliacao"],
                total_students=len(alunos),
                filled_students=len(alunos),
                students=resultados,
                content=conteudo_sem_acentos,
                message=(
                    f"{config['avaliacao']} da turma {config['turma']} "
                    "preenchida e pronta para confirmacao."
                ),
            )
        except ReportStageError:
            # Falha no relatorio: preserva a pagina e o diario abertos
            # para diagnostico e recuperacao manual, sem salvar nada.
            self.current_evaluation = None
            raise
        except Exception:
            # Falhas anteriores ao relatorio mantem o comportamento de
            # limpeza, sem salvar, para nao deixar notas pendentes na tela.
            self.current_evaluation = None

            try:
                self.home()
            except Exception:
                pass

            raise

    def save_evaluation(self):
        self._require_authenticated()

        current = self.current_evaluation

        if not current or current.get("status") != "prepared":
            raise RuntimeError(
                "Nenhuma avaliacao validada esta pronta para salvamento."
            )

        page = self.page

        # Confirma que o texto permaneceu no campo e reemite input/change,
        # permitindo ao formulario recalcular as pendencias.
        _confirmar_conteudo_avaliado(page, current.get("conteudo") or "")

        # Navega com seis TABs; o blur/change do campo tambem e disparado aqui.
        _focar_botao_salvar_e_fechar(page)

        # So confirma depois que o portal processou o conteudo e o foco.
        _verificar_pendencia_diario(
            page,
            "apos preencher o conteudo e navegar por teclado",
        )

        # Marca antes do Enter: uma falha incerta NAO deve ser repetida
        # automaticamente pelo aplicativo.
        current["status"] = "saving"

        page.keyboard.press("Enter")

        page.wait_for_timeout(1000)

        _verificar_pendencia_diario(page, "apos solicitar o salvamento")

        _fechar_modal_se_existir(page)

        page.wait_for_timeout(700)

        turma = current["turma"]
        avaliacao = current["avaliacao"]
        total = current["total_students"]
        preenchidos = current["filled_students"]

        current["status"] = "saved"
        self.current_evaluation = None

        try:
            self.home()
        except Exception:
            # O salvamento ja foi executado; nao tentamos novamente.
            pass

        return self._state(
            "session_save_evaluation",
            status="saved",
            turma=turma,
            avaliacao=avaliacao,
            total_students=total,
            filled_students=preenchidos,
            message=f"{avaliacao} da turma {turma} salva e fechada.",
        )

    def cancel_evaluation(self):
        self._require_alive()

        current = self.current_evaluation

        if current and current.get("status") == "saving":
            raise RuntimeError(
                "O salvamento ja foi iniciado e nao pode ser cancelado "
                "automaticamente. Verifique o portal."
            )

        turma = current.get("turma") if current else None
        avaliacao = current.get("avaliacao") if current else None

        if current:
            current["status"] = "cancelled"

        self.current_evaluation = None

        try:
            self.home()
        except Exception:
            pass

        return self._state(
            "session_cancel_evaluation",
            status="cancelled",
            turma=turma,
            avaliacao=avaliacao,
            message="Avaliacao cancelada sem salvamento.",
        )

    def close(self):
        try:
            if self.context is not None:
                self.context.close()
        except Exception:
            pass

        try:
            if self.browser is not None:
                self.browser.close()
        except Exception:
            pass

        try:
            if self.playwright is not None:
                self.playwright.stop()
        except Exception:
            pass

        self.playwright = None
        self.browser = None
        self.context = None
        self.page = None
        self.authenticated = False
        self.units = []
        self.pending_unit_selection = False
        self.current_evaluation = None


_SESSION = None


def _session_required(action):
    if _SESSION is None:
        return _erro(
            "Nenhuma sessao de automacao ativa. Inicie a sessao primeiro.",
            action=action,
            running=False,
        )

    return None


def _start_session(request):
    global _SESSION

    login = str(request.get("login", "")).strip()
    password = request.get("password", "")
    unit_index = request.get("unit_index")

    if _SESSION is not None:
        _SESSION.close()
        _SESSION = None

    session = PortalSession()
    _SESSION = session

    try:
        return session.start(login, password, unit_index)
    except Exception as error:
        session.close()
        _SESSION = None
        return _erro(
            str(error),
            action="session_start",
            running=False,
        )


def _status_session():
    if _SESSION is None:
        return {
            "success": True,
            "action": "session_status",
            "running": False,
            "authenticated": False,
            "selection_required": False,
            "units": [],
            "students": [],
            "validation_errors": [],
            "status": "closed",
            "message": "Nenhuma sessao de automacao ativa.",
        }

    return _SESSION.status()


def _close_session():
    global _SESSION

    if _SESSION is None:
        return {
            "success": True,
            "action": "session_close",
            "running": False,
            "authenticated": False,
            "selection_required": False,
            "units": [],
            "students": [],
            "validation_errors": [],
            "status": "closed",
            "message": "Sessao ja estava encerrada.",
        }

    _SESSION.close()
    _SESSION = None

    return {
        "success": True,
        "action": "session_close",
        "running": False,
        "authenticated": False,
        "selection_required": False,
        "units": [],
        "students": [],
        "validation_errors": [],
        "status": "closed",
        "message": "Sessao de automacao encerrada.",
    }


def _run_session_action(action, callback):
    missing = _session_required(action)

    if missing is not None:
        return missing

    try:
        return callback(_SESSION)
    except Exception as error:
        return _erro(
            str(error),
            action=action,
            running=_SESSION._is_alive() if _SESSION else False,
        )


# ============================================================
# PROTOCOLO JSON
# ============================================================


def process_request(request):
    """Processa uma solicitacao recebida do Rust."""

    if not isinstance(request, dict):
        return _erro("Solicitacao JSON invalida.")

    action = request.get("action")

    # Diagnostico
    if action == "inspect_dashboard":
        return inspect_dashboard()

    if action == "portal_test":
        return portal_test()

    if action == "health":
        return health_check()

    if action == "browser_test":
        return browser_test()

    if action == "inspect_login":
        return inspect_login_page()

    if action == "login_test":
        return login_test(request)

    if action == "inspect_authenticated_dashboard":
        return inspect_authenticated_dashboard(request)

    # Sessao persistente
    if action == "session_start":
        return _start_session(request)

    if action == "session_status":
        return _status_session()

    if action == "session_select_unit":
        return _run_session_action(
            action,
            lambda session: session.select_unit(request.get("unit_index")),
        )

    if action == "session_prepare_evaluation":
        return _run_session_action(
            action,
            lambda session: session.prepare_evaluation(request),
        )

    if action == "session_save_evaluation":
        return _run_session_action(
            action,
            lambda session: session.save_evaluation(),
        )

    if action == "session_cancel_evaluation":
        return _run_session_action(
            action,
            lambda session: session.cancel_evaluation(),
        )

    if action == "session_home":
        return _run_session_action(
            action,
            lambda session: session.home(),
        )

    if action == "session_close":
        return _close_session()

    return _erro(f"Acao desconhecida: {action}", action=action)


def main():
    """Recebe solicitacoes JSON pela entrada padrao (uma por linha)."""

    try:
        for line in sys.stdin:
            line = line.strip()

            if not line:
                continue

            try:
                request = json.loads(line)
                response = process_request(request)

            except json.JSONDecodeError:
                response = _erro("Solicitacao JSON invalida.")

            except Exception as error:
                action = None

                try:
                    action = json.loads(line).get("action")
                except Exception:
                    pass

                response = _erro(
                    str(error),
                    action=action,
                    running=_SESSION._is_alive() if _SESSION else False,
                )

            print(json.dumps(response, ensure_ascii=False), flush=True)

    finally:
        if _SESSION is not None:
            _SESSION.close()


if __name__ == "__main__":
    main()
