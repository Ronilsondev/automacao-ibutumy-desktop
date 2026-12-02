import importlib.util
import json
import subprocess
import sys
import unittest
from pathlib import Path


WORKER_PATH = Path(__file__).resolve().parents[1] / "ibutumy_worker.py"


def load_worker():
    spec = importlib.util.spec_from_file_location(
        "ibutumy_worker",
        WORKER_PATH,
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


worker = load_worker()


class HelperTests(unittest.TestCase):
    def test_remove_accents(self):
        self.assertEqual(
            worker.remover_acentos("João da Conceição"),
            "Joao da Conceicao",
        )

    def test_normalize_name(self):
        self.assertEqual(
            worker.normalizar_nome("  joão   da silva "),
            "JOAO DA SILVA",
        )

    def test_format_grade(self):
        self.assertEqual(worker.formatar_nota(8.5), "8,5")
        self.assertEqual(worker.formatar_nota(7.0), "7")
        self.assertEqual(worker.formatar_nota(10), "10")
        self.assertEqual(worker.formatar_nota(6.75), "6,75")

    def test_normalize_students_rejects_duplicates(self):
        with self.assertRaises(ValueError):
            worker._normalizar_alunos(
                [
                    {"matricula": "1", "nome": "A", "nota": 8},
                    {"matricula": "1", "nome": "B", "nota": 9},
                ]
            )

    def test_normalize_students_rejects_invalid_grade(self):
        with self.assertRaises(ValueError):
            worker._normalizar_alunos(
                [{"matricula": "1", "nome": "A", "nota": 11}]
            )

    def test_normalize_students_rejects_empty_fields(self):
        with self.assertRaises(ValueError):
            worker._normalizar_alunos(
                [{"matricula": "", "nome": "A", "nota": 8}]
            )

        with self.assertRaises(ValueError):
            worker._normalizar_alunos(
                [{"matricula": "1", "nome": "", "nota": 8}]
            )

    def test_validate_configuration(self):
        valid = {
            "data": "01/04/2026",
            "componente": "Matemática",
            "turma": "100",
            "periodo": "1",
            "avaliacao": "av1",
            "conteudo": "Frações",
        }

        config = worker._validar_configuracao(valid)
        self.assertEqual(config["avaliacao"], "AV1")

        invalid_period = dict(valid, periodo="5")
        with self.assertRaises(ValueError):
            worker._validar_configuracao(invalid_period)

        invalid_date = dict(valid, data="2026-04-01")
        with self.assertRaises(ValueError):
            worker._validar_configuracao(invalid_date)

    def test_unknown_action_returns_error(self):
        response = worker.process_request({"action": "acao_inexistente"})
        self.assertFalse(response["success"])
        self.assertIn("desconhecida", response["error"])

    def test_session_status_without_session(self):
        response = worker.process_request({"action": "session_status"})
        self.assertTrue(response["success"])
        self.assertFalse(response["running"])
        self.assertEqual(response["status"], "closed")


class FakeButton:
    def __init__(self, visible=True, enabled=True, text="Fechar"):
        self.visible = visible
        self.enabled = enabled
        self.text = text
        self.clicks = 0

    def is_visible(self):
        return self.visible

    def is_enabled(self):
        return self.enabled

    def click(self):
        self.clicks += 1


class FakeButtonCollection:
    def __init__(self, buttons):
        self.buttons = buttons

    def count(self):
        return len(self.buttons)

    @property
    def first(self):
        return self.buttons[0]

    def all_inner_texts(self):
        return [button.text for button in self.buttons]


class FakeButtonPage:
    url = "https://ibutumy.iema.ma.gov.br/pesquisa.diarios"
    title = "Diarios"

    def __init__(self, buttons):
        self.buttons = buttons

    def get_by_role(self, role, name=None):
        if role != "button":
            raise AssertionError(f"role inesperado: {role}")

        return FakeButtonCollection(self.buttons)


class FakeReportTab:
    def __init__(self, text, visible=True, enabled=True, active=False):
        self.text = text
        self.visible = visible
        self.enabled = enabled
        self.active = active
        self.clicks = 0

    def is_visible(self):
        return self.visible

    def is_enabled(self):
        return self.enabled

    def click(self):
        self.clicks += 1

    def evaluate(self, script):
        if "aria-selected" in script:
            return self.active

        raise AssertionError("script inesperado")


class FakeReportTabCollection:
    def __init__(self, tabs):
        self.tabs = tabs

    def count(self):
        return len(self.tabs)

    def nth(self, index):
        return self.tabs[index]

    def all_inner_texts(self):
        return [tab.text for tab in self.tabs]


class FakeReportPage:
    url = "https://ibutumy.iema.ma.gov.br/pesquisa.diarios"
    title = "Diarios"

    def __init__(self, roles):
        self.roles = roles

    def get_by_role(self, role, name=None):
        return FakeReportTabCollection(self.roles.get(role, []))


class ReportTabLookupTests(unittest.TestCase):
    def test_finds_unique_tab(self):
        tab = FakeReportTab("Fechar e Gerar Relatório")
        page = FakeReportPage({"tab": [tab]})

        encontrado = worker._localizar_aba_relatorio(page)

        self.assertIs(encontrado, tab)

    def test_finds_unique_link(self):
        link = FakeReportTab("Fechar e Gerar Relatório")
        page = FakeReportPage({"link": [link]})

        self.assertIs(worker._localizar_aba_relatorio(page), link)

    def test_finds_unique_button(self):
        button = FakeReportTab("Fechar e Gerar Relatório")
        page = FakeReportPage({"button": [button]})

        self.assertIs(worker._localizar_aba_relatorio(page), button)

    def test_rejects_ambiguous_elements_across_roles(self):
        page = FakeReportPage(
            {
                "link": [FakeReportTab("Fechar e Gerar Relatório")],
                "button": [FakeReportTab("Fechar e Gerar Relatório")],
            }
        )

        with self.assertRaisesRegex(worker.ReportStageError, "exatamente 1"):
            worker._localizar_aba_relatorio(page)

    def test_rejects_missing_tab(self):
        page = FakeReportPage({})

        with self.assertRaisesRegex(worker.ReportStageError, "Nenhuma"):
            worker._localizar_aba_relatorio(page)

    def test_rejects_hidden_or_disabled_tab(self):
        page = FakeReportPage(
            {"tab": [FakeReportTab("Fechar e Gerar Relatório", visible=False)]}
        )

        with self.assertRaisesRegex(worker.ReportStageError, "nao esta visivel"):
            worker._localizar_aba_relatorio(page)

        page = FakeReportPage(
            {"tab": [FakeReportTab("Fechar e Gerar Relatório", enabled=False)]}
        )

        with self.assertRaisesRegex(worker.ReportStageError, "desabilitado"):
            worker._localizar_aba_relatorio(page)


class FakeBody:
    def __init__(self, text):
        self.text = text

    def inner_text(self, timeout=None):
        return self.text


class FakeTextPage:
    def __init__(self, text):
        self.text = text

    def locator(self, selector):
        if selector != "body":
            raise AssertionError(f"selector inesperado: {selector}")

        return FakeBody(self.text)


class ButtonLookupTests(unittest.TestCase):
    def test_returns_single_visible_enabled_button(self):
        button = FakeButton()
        page = FakeButtonPage([button])

        encontrado = worker._localizar_botao_unico(
            page,
            "Fechar",
            "Teste",
        )

        self.assertIs(encontrado, button)

    def test_raises_when_button_is_missing(self):
        page = FakeButtonPage([])

        with self.assertRaisesRegex(RuntimeError, "nao encontrado"):
            worker._localizar_botao_unico(
                page,
                "Salvar e Fechar",
                "Salvamento da avaliacao",
            )

    def test_raises_when_more_than_one_button_matches(self):
        page = FakeButtonPage(
            [FakeButton(), FakeButton()],
        )

        with self.assertRaisesRegex(RuntimeError, "exatamente 1"):
            worker._localizar_botao_unico(page, "Fechar", "Teste")

    def test_raises_when_button_is_hidden(self):
        page = FakeButtonPage([FakeButton(visible=False)])

        with self.assertRaisesRegex(RuntimeError, "nao esta visivel"):
            worker._localizar_botao_unico(page, "Fechar", "Teste")

    def test_raises_when_button_is_disabled(self):
        page = FakeButtonPage([FakeButton(enabled=False)])

        with self.assertRaisesRegex(RuntimeError, "desabilitado"):
            worker._localizar_botao_unico(page, "Fechar", "Teste")


class FakeContentField:
    def __init__(
        self,
        read_only=False,
        disabled=False,
        persist=True,
        forced_value=None,
    ):
        self.value = "conteudo antigo"
        self.read_only = read_only
        self.disabled = disabled
        self.persist = persist
        self.forced_value = forced_value
        self.calls = []

    def click(self):
        self.calls.append(("click",))

    def press(self, key):
        self.calls.append(("press", key))

        if key == "Backspace":
            self.value = ""

    def press_sequentially(self, text):
        self.calls.append(("type", text))

        if self.persist:
            self.value = text
        elif self.forced_value is not None:
            self.value = self.forced_value

    def evaluate(self, script):
        if "dispatchEvent" in script:
            self.calls.append(("events",))
            return None

        return {
            "value": self.value,
            "tag": "textarea",
            "type": "textarea",
            "readOnly": self.read_only,
            "disabled": self.disabled,
            "maxLength": -1,
            "validationMessage": "",
        }


class ContentFieldTests(unittest.TestCase):
    def test_content_comparison_ignores_line_breaks_and_extra_spaces(self):
        self.assertTrue(
            worker._conteudo_equivalente(
                "Fracoes\n equivalentes ",
                "Fracoes equivalentes",
            )
        )
        self.assertFalse(
            worker._conteudo_equivalente("Fracoes", "Fracoes equivalentes")
        )

    def test_typing_uses_keyboard_and_dispatches_form_events(self):
        field = FakeContentField()

        estado = worker._digitar_conteudo(
            field,
            "Fracoes equivalentes e simplificacao",
        )

        self.assertEqual(
            estado["value"],
            "Fracoes equivalentes e simplificacao",
        )
        self.assertIn(
            ("type", "Fracoes equivalentes e simplificacao"),
            field.calls,
        )
        self.assertIn(("events",), field.calls)

    def test_typing_fails_when_field_does_not_register_value(self):
        field = FakeContentField(persist=False, forced_value="")

        with self.assertRaisesRegex(RuntimeError, "nao registrou"):
            worker._digitar_conteudo(field, "Fracoes equivalentes")

    def test_typing_rejects_readonly_field(self):
        field = FakeContentField(read_only=True)

        with self.assertRaisesRegex(RuntimeError, "nao aceita digitacao"):
            worker._digitar_conteudo(field, "Fracoes equivalentes")


class FocusValidationTests(unittest.TestCase):
    def make_info(self, **changes):
        info = {
            "tag": "button",
            "role": None,
            "text": "Salvar e Fechar",
            "visible": True,
            "enabled": True,
        }
        info.update(changes)
        return info

    def test_accepts_expected_visible_enabled_button(self):
        self.assertEqual(
            worker._validar_foco_salvar_e_fechar(self.make_info()),
            "Salvar e Fechar",
        )

    def test_accepts_expected_visible_enabled_link(self):
        self.assertEqual(
            worker._validar_foco_salvar_e_fechar(
                self.make_info(tag="a", role="link"),
            ),
            "Salvar e Fechar",
        )

    def test_rejects_when_focus_is_not_a_link_or_button(self):
        with self.assertRaisesRegex(RuntimeError, "link <a> ou botao"):
            worker._validar_foco_salvar_e_fechar(
                self.make_info(tag="input", role=None),
            )

    def test_rejects_when_button_text_is_different(self):
        with self.assertRaisesRegex(RuntimeError, "nao corresponde"):
            worker._validar_foco_salvar_e_fechar(
                self.make_info(text="Salvar"),
            )

    def test_rejects_when_button_is_not_visible(self):
        with self.assertRaisesRegex(RuntimeError, "nao esta visivel"):
            worker._validar_foco_salvar_e_fechar(
                self.make_info(visible=False),
            )

    def test_rejects_when_button_is_disabled(self):
        with self.assertRaisesRegex(RuntimeError, "nao esta habilitado"):
            worker._validar_foco_salvar_e_fechar(
                self.make_info(enabled=False),
            )

    def test_rejects_when_there_is_no_focused_element(self):
        with self.assertRaisesRegex(RuntimeError, "Nenhum elemento"):
            worker._validar_foco_salvar_e_fechar(None)


class DiaryPendingTests(unittest.TestCase):
    def test_extracts_pending_diary_message(self):
        texto = (
            "Aviso\nVerifique as pendências para fechar o diário: "
            "Detalhar o conteúdo segundo a importância do tema\n"
            "Outra informacao"
        )

        pendencia = worker._extrair_pendencia_diario(texto)

        self.assertIn("Detalhar o conteúdo", pendencia)

    def test_returns_none_when_there_is_no_pending_diary(self):
        self.assertIsNone(
            worker._extrair_pendencia_diario("Pagina sem pendencias."),
        )

    def test_verification_raises_with_clear_diagnostic(self):
        page = FakeTextPage(
            "Verifique as pendências para fechar o diário: "
            "Detalhar o conteúdo segundo a importância do tema"
        )

        with self.assertRaisesRegex(RuntimeError, "pendencias"):
            worker._verificar_pendencia_diario(page, "antes de salvar")


class PrepareEvaluationTests(unittest.TestCase):
    def test_report_failure_preserves_page_and_does_not_return_home(self):
        session = worker.PortalSession()
        session._require_authenticated = lambda: None
        session._open_launch = lambda **kwargs: None
        session._fill_notes = lambda alunos, avaliacao: (
            [
                {
                    "matricula": "1",
                    "nome": "Aluno Teste",
                    "nota": 8.0,
                    "status": "preenchido",
                    "detail": None,
                }
            ],
            True,
        )

        def falhar_no_relatorio(conteudo):
            raise worker.ReportStageError(
                "preenchimento do campo Detalhe do conteudo avaliado",
                "falha simulada",
            )

        session._fill_report = falhar_no_relatorio

        chamadas_home = []
        session.home = lambda: chamadas_home.append(True)

        request = {
            "data": "01/04/2026",
            "componente": "Matematica",
            "turma": "100",
            "periodo": "1",
            "avaliacao": "AV1",
            "conteudo": "Fracoes equivalentes",
            "alunos": [
                {
                    "matricula": "1",
                    "nome": "Aluno Teste",
                    "nota": 8.0,
                }
            ],
        }

        with self.assertRaisesRegex(
            worker.ReportStageError,
            "preenchimento do campo",
        ):
            session.prepare_evaluation(request)

        self.assertEqual(chamadas_home, [])
        self.assertIsNone(session.current_evaluation)


class FakeTextBox:
    def __init__(self, value=None):
        self.value = value

    def count(self):
        return 1

    def fill(self, value):
        self.value = value


class FakeRow:
    def __init__(self, text, textbox_count=1):
        self.text = text
        self.textbox = FakeTextBox()
        self.textbox_count = textbox_count

    def inner_text(self):
        return self.text

    def get_by_role(self, role):
        if role != "textbox":
            raise AssertionError(f"role inesperado: {role}")

        return FakeTextBoxCollection(
            self.textbox,
            self.textbox_count,
        )


class FakeTextBoxCollection:
    def __init__(self, textbox, count_value):
        self.textbox = textbox
        self.count_value = count_value

    def count(self):
        return self.count_value

    def fill(self, value):
        self.textbox.fill(value)


class FakeRowCollection:
    def __init__(self, rows):
        self.rows = rows

    def count(self):
        return len(self.rows)

    def inner_text(self):
        return self.rows[0].inner_text()

    def get_by_role(self, role):
        return self.rows[0].get_by_role(role)


class FakeRows:
    def __init__(self, rows):
        self.rows = rows

    def filter(self, has_text):
        return FakeRowCollection(
            [row for row in self.rows if has_text in row.text]
        )


class FakePage:
    def __init__(self, rows):
        self.rows = rows

    def get_by_role(self, role):
        if role != "row":
            raise AssertionError(f"role inesperado: {role}")

        return FakeRows(self.rows)


class FillNotesTests(unittest.TestCase):
    def make_session(self, rows):
        session = worker.PortalSession()
        session.page = FakePage(rows)
        return session

    def test_fills_notes_when_enrollment_and_name_match(self):
        rows = [
            FakeRow("2026-1 JOAO DA SILVA 8,0", textbox_count=1),
            FakeRow("2026-2 MARIA SOUZA 6,5", textbox_count=1),
        ]
        session = self.make_session(rows)

        resultados, sucesso = session._fill_notes(
            [
                {"matricula": "2026-1", "nome": "João da Silva", "nota": 8.0},
                {"matricula": "2026-2", "nome": "Maria Souza", "nota": 6.5},
            ],
            "AV1",
        )

        self.assertTrue(sucesso)
        self.assertTrue(
            all(item["status"] == "preenchido" for item in resultados)
        )
        self.assertEqual(rows[0].textbox.value, "8")
        self.assertEqual(rows[1].textbox.value, "6,5")

    def test_blocks_when_enrollment_is_missing(self):
        rows = [FakeRow("2026-2 MARIA SOUZA 6,5")]
        session = self.make_session(rows)

        resultados, sucesso = session._fill_notes(
            [{"matricula": "2026-1", "nome": "João", "nota": 8.0}],
            "AV1",
        )

        self.assertFalse(sucesso)
        self.assertEqual(
            resultados[0]["status"],
            "matricula_nao_encontrada",
        )
        self.assertEqual(rows[0].textbox.value, None)

    def test_blocks_when_enrollment_is_duplicated(self):
        rows = [
            FakeRow("2026-1 JOAO 8,0"),
            FakeRow("2026-1 JOAO 8,0"),
        ]
        session = self.make_session(rows)

        resultados, sucesso = session._fill_notes(
            [{"matricula": "2026-1", "nome": "João", "nota": 8.0}],
            "AV1",
        )

        self.assertFalse(sucesso)
        self.assertEqual(resultados[0]["status"], "matricula_duplicada")
        self.assertEqual(rows[0].textbox.value, None)
        self.assertEqual(rows[1].textbox.value, None)

    def test_blocks_when_name_does_not_match(self):
        rows = [FakeRow("2026-1 OUTRA PESSOA 8,0")]
        session = self.make_session(rows)

        resultados, sucesso = session._fill_notes(
            [{"matricula": "2026-1", "nome": "João da Silva", "nota": 8.0}],
            "AV1",
        )

        self.assertFalse(sucesso)
        self.assertEqual(resultados[0]["status"], "nome_divergente")
        self.assertEqual(rows[0].textbox.value, None)

    def test_one_invalid_student_prevents_all_fills(self):
        rows = [
            FakeRow("2026-1 JOAO DA SILVA 8,0"),
            FakeRow("2026-3 OUTRA PESSOA 9,0"),
        ]
        session = self.make_session(rows)

        resultados, sucesso = session._fill_notes(
            [
                {"matricula": "2026-1", "nome": "João da Silva", "nota": 8.0},
                {"matricula": "2026-3", "nome": "Maria Souza", "nota": 9.0},
            ],
            "AV1",
        )

        self.assertFalse(sucesso)
        self.assertEqual(rows[0].textbox.value, None)
        self.assertEqual(rows[1].textbox.value, None)
        self.assertTrue(
            any(item["status"] != "validado" for item in resultados)
        )


class ProtocolTests(unittest.TestCase):
    def test_worker_keeps_process_alive_between_requests(self):
        process = subprocess.Popen(
            [sys.executable, str(WORKER_PATH)],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            bufsize=1,
        )

        try:
            for _ in range(2):
                process.stdin.write(
                    json.dumps({"action": "session_status"}) + "\n"
                )
                process.stdin.flush()

                line = process.stdout.readline()
                response = json.loads(line)

                self.assertTrue(response["success"])
                self.assertFalse(response["running"])

            process.stdin.write("invalido\n")
            process.stdin.flush()

            response = json.loads(process.stdout.readline())
            self.assertFalse(response["success"])

            # O processo continua vivo depois de uma linha invalida.
            process.stdin.write(
                json.dumps({"action": "session_status"}) + "\n"
            )
            process.stdin.flush()

            response = json.loads(process.stdout.readline())
            self.assertTrue(response["success"])
        finally:
            process.stdin.close()
            process.wait(timeout=10)
            process.stdout.close()
            process.stderr.close()


if __name__ == "__main__":
    unittest.main()
