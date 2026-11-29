
import json
import sys
import platform
from importlib.metadata import version, PackageNotFoundError
from pathlib import Path

from playwright.sync_api import sync_playwright


def health_check():
    """Verifica o ambiente Python e o Chromium."""

    try:
        playwright_version = version("playwright")
    except PackageNotFoundError:
        playwright_version = None

    chromium_installed = False

    if playwright_version:
        try:
            from playwright.sync_api import sync_playwright

            with sync_playwright() as playwright:
                chromium_path = Path(
                    playwright.chromium.executable_path
                )
                chromium_installed = chromium_path.is_file()
        except Exception:
            chromium_installed = False

    return {
        "success": True,
        "action": "health",
        "python_version": platform.python_version(),
        "playwright_version": playwright_version,
        "chromium_installed": chromium_installed,
        "message": "Diagnóstico do ambiente concluído."
    }


def browser_test():
    """Inicia o Chromium e testa uma página em branco."""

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
                "message": "Navegador iniciado e encerrado corretamente."
            }

        finally:
            browser.close()



def portal_test():
    """Testa a navegação até a página de login do Ibutumy."""

    portal_url = "https://ibutumy.iema.ma.gov.br/login"

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)

        try:
            page = browser.new_page()

            response = page.goto(
                portal_url,
                wait_until="domcontentloaded",
                timeout=30000
            )

            return {
                "success": True,
                "action": "portal_test",
                "url": page.url,
                "title": page.title(),
                "http_status": response.status if response else None,
                "message": "Navegação até o portal concluída."
            }

        finally:
            browser.close()




def inspect_login_page():
    """Inspeciona os formulários da página de login."""
    portal_url = "https://ibutumy.iema.ma.gov.br/login"

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)

        try:
            page = browser.new_page()

            response = page.goto(
                portal_url,
                wait_until="domcontentloaded",
                timeout=30000
            )

            page.wait_for_timeout(1500)

            avancar_info = page.evaluate("""
                () => ({
                    exists: typeof window.avancar === "function",
                    source: typeof window.avancar === "function"
                        ? window.avancar.toString()
                        : null,
                    scripts: Array.from(document.scripts)
                        .map(script => script.src)
                        .filter(src => src)
                })
            """)

            seleciona_info = page.evaluate("""
                () => ({
                    exists: typeof window.seleciona === "function",
                    source: typeof window.seleciona === "function"
                        ? window.seleciona.toString()
                        : null
                })
            """)

            forms = page.locator("form").evaluate_all("""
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
            """)

            return {
                "success": True,
                "seleciona_info": seleciona_info,
                "action": "inspect_login",
                "avancar_info": avancar_info,
                "url": page.url,
                "title": page.title(),
                "http_status": response.status if response else None,
                "forms": forms,
                "message": "Formulários inspecionados com sucesso."
            }

        finally:
            browser.close()


def inspect_dashboard():
    """Inspeciona a página inicial sem realizar alterações."""
    portal_url = "https://ibutumy.iema.ma.gov.br/index"

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)

        try:
            page = browser.new_page()

            response = page.goto(
                portal_url,
                wait_until="domcontentloaded",
                timeout=30000
            )

            page.wait_for_timeout(1500)

            return {
                "success": True,
                "action": "inspect_dashboard",
                "url": page.url,
                "title": page.title(),
                "http_status": response.status if response else None,
                "headings": page.locator(
                    "h1, h2, h3"
                ).all_text_contents(),
                "links": page.locator(
                    "a"
                ).evaluate_all("""
                    links => links
                        .filter(link => link.innerText.trim())
                        .slice(0, 30)
                        .map(link => ({
                            text: link.innerText.trim(),
                            href: link.getAttribute("href")
                        }))
                """),
                "message": "Página inicial inspecionada."
            }

        finally:
            browser.close()


def login_test(request):
    """Realiza autenticação no Ibutumy sem executar operações acadêmicas."""

    login = str(request.get("login", "")).strip()
    password = request.get("password", "")
    unit_index = request.get("unit_index")

    if not login or not isinstance(password, str) or not password:
        return {
            "success": False,
            "error": "Login e senha são obrigatórios."
        }

    portal_url = "https://ibutumy.iema.ma.gov.br/login"

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)

        try:
            page = browser.new_page()

            page.goto(
                portal_url,
                wait_until="domcontentloaded",
                timeout=30000
            )

            page.locator("#login").fill(login)
            page.locator("#senha").fill(password)

            with page.expect_response(
                lambda response:
                    "/pages/ajax/login.php" in response.url
                    and response.request.method == "POST",
                timeout=30000
            ) as response_info:
                page.locator("#btnEntrar").click()

            login_response = response_info.value
            result = login_response.json()

            if result.get("valido") is False:
                return {
                    "success": False,
                    "error": "O portal não reconheceu o login e a senha."
                }

            users = result.get("usuarios", [])

            if not users:
                return {
                    "success": False,
                    "error": "O portal não retornou nenhuma unidade."
                }

            if len(users) > 1 and unit_index is None:
                units = [
                    {
                        "index": index,
                        "name": user.get("unidade", {}).get(
                            "nome", "Unidade sem identificação"
                        )
                    }
                    for index, user in enumerate(users)
                ]

                return {
                    "success": True,
                    "action": "login_test",
                    "authenticated": False,
                    "selection_required": True,
                    "units": units,
                    "message": "Selecione a unidade para continuar."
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
                        "error": "Índice de unidade inválido."
                    }

                with page.expect_response(
                    lambda response:
                        "/pages/ajax/seleciona_usuario.php"
                        in response.url,
                    timeout=30000
                ):
                    page.locator(
                        f'.seleciona[data-od="{unit_index}"]'
                    ).click()

            # Com uma única unidade, o próprio JavaScript do portal
            # executa seleciona(0) automaticamente.
            page.wait_for_url(
                "**/index*",
                timeout=30000
            )

            authenticated = (
                "/index" in page.url
                and not page.get_by_text(
                    "Acesso restrito",
                    exact=True
                ).is_visible()
            )

            if not authenticated:
                return {
                    "success": False,
                    "error": "Não foi possível confirmar o acesso ao painel."
                }

            return {
                "success": True,
                "action": "login_test",
                "authenticated": True,
                "selection_required": False,
                "url": page.url,
                "title": page.title(),
                "message": "Autenticação realizada com sucesso."
            }

        finally:
            browser.close()


def process_request(request):
    """Processa uma solicitação recebida do Rust."""

    action = request.get("action")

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

    return {
        "success": False,
        "error": f"Ação desconhecida: {action}"
    }


def main():
    """Recebe solicitações JSON pela entrada padrão."""

    for line in sys.stdin:
        try:
            request = json.loads(line)
            response = process_request(request)

        except json.JSONDecodeError:
            response = {
                "success": False,
                "error": "Solicitação JSON inválida."
            }

        except Exception as error:
            response = {
                "success": False,
                "error": str(error)
            }

        print(json.dumps(response, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
