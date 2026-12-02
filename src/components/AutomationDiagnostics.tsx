

import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Activity,
  CheckCircle2,
  CircleAlert,
  Cpu,
  LoaderCircle,
  Play,
  RefreshCw,
  Terminal,
} from "lucide-react";

interface WorkerHealth {
  success: boolean;
  action: string;
  python_version: string;
  playwright_version: string | null;
  chromium_installed: boolean;
  message: string;
}

interface BrowserTest {
  success: boolean;
  action: string;
  browser: string;
  browser_version: string;
  page_title: string;
  page_url: string;
  headless: boolean;
  message: string;
}

interface PortalTest {
  success: boolean;
  action: string;
  url: string;
  title: string;
  http_status: number | null;
  message: string;
}

interface LoginTest {
  success: boolean;
  action: string;
  authenticated: boolean;
  selection_required: boolean;
  url?: string;
  title?: string;
  message: string;
  units?: {
    index: number;
    name: string;
  }[];
}

interface DashboardInspection {
  success: boolean;
  action: string;
  authenticated: boolean;
  selection_required?: boolean;

  dashboard_url?: string;
  dashboard_title?: string;

  diaries_url?: string;
  diaries_title?: string;

  headings?: string[];

  form_fields?: {
    tag: string;
    type: string | null;
    name: string | null;
    id: string;
    placeholder: string | null;
  }[];

  select_options?: {
    name: string | null;
    id: string;
    options: {
      text: string;
      value: string;
      selected: boolean;
      disabled: boolean;
    }[];
  }[];
  
  buttons?: {
    text: string;
    type: string | null;
  }[];

  table_headers?: {
    columns: string[];
  }[];

  units?: {
    index: number;
    name: string;
  }[];

  // Campos antigos, ainda utilizados pela interface atual
  url?: string;
  title?: string;

  links?: {
    text: string;
    href: string | null;
  }[];

  filter_diagnostics?: {
    name: string;
    id: string;
    class: string;
    onchange: string | null;
    attributes: {
      name: string;
      value: string;
    }[];
    html: string;
  }[];

  script_sources?: string[];
  
  message: string;
}

export default function AutomationDiagnostics() {
  const [health, setHealth] = useState<WorkerHealth | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [browserResult, setBrowserResult] =
  useState<BrowserTest | null>(null);

  const [browserLoading, setBrowserLoading] = useState(false);

  const [browserError, setBrowserError] = useState<string | null>(null);

  const [portalResult, setPortalResult] =
  useState<PortalTest | null>(null);

  const [portalLoading, setPortalLoading] = useState(false);

  const [portalError, setPortalError] = useState<string | null>(null);

  const [loginResult, setLoginResult] = useState<LoginTest | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [dashboardResult, setDashboardResult] =
    useState<DashboardInspection | null>(null);

  const [dashboardLoading, setDashboardLoading] = useState(false);

  const [dashboardError, setDashboardError] =
    useState<string | null>(null);

  async function testBrowser() {
    setBrowserLoading(true);
    setBrowserError(null);
    setBrowserResult(null);

    try {
      const result = await invoke<BrowserTest>(
        "test_automation_browser"
      );

      setBrowserResult(result);
    } catch (err) {
      setBrowserError(String(err));
    } finally {
      setBrowserLoading(false);
    }
  }

  async function checkEnvironment() {
    setLoading(true);
    setError(null);

    try {
      const result = await invoke<WorkerHealth>(
        "check_automation_environment"
      );

      setHealth(result);
    } catch (err) {
      setError(String(err));
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }

  async function testPortal() {
    setPortalLoading(true);
    setPortalError(null);
    setPortalResult(null);

    try {
      const result = await invoke<PortalTest>(
        "test_automation_portal"
      );

      setPortalResult(result);
    } catch (err) {
      setPortalError(String(err));
    } finally {
      setPortalLoading(false);
    }
  }

  async function testLogin() {
    setLoginLoading(true);
    setLoginError(null);
    setLoginResult(null);

    try {
      const result = await invoke<LoginTest>(
        "test_automation_login"
      );

      setLoginResult(result);
    } catch (err) {
      setLoginError(String(err));
    } finally {
      setLoginLoading(false);
    }
  }

  async function inspectDashboard() {
    setDashboardLoading(true);
    setDashboardError(null);
    setDashboardResult(null);

    try {
      const result = await invoke<DashboardInspection>(
        "inspect_authenticated_dashboard"
      );

      setDashboardResult(result);
    } catch (err) {
      setDashboardError(String(err));
    } finally {
      setDashboardLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <section>
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-violet-500/20 bg-violet-500/10">
            <Activity className="h-5 w-5 text-violet-400" />
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white">
              Ambiente de automação
            </h2>
            <p className="text-sm text-zinc-400">
              Diagnóstico dos componentes responsáveis pela automação.
            </p>
          </div>
        </div>
      </section>


      <section className="rounded-xl border border-white/[0.07] bg-[#1c1d23] p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-violet-400" />
              <h3 className="font-medium text-zinc-100">
                Inicialização do navegador
              </h3>
            </div>

            <p className="mt-1 text-sm text-zinc-400">
              Teste a abertura e o encerramento do Chromium.
            </p>
          </div>

          <button
            onClick={testBrowser}
            disabled={browserLoading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:bg-white/[0.08] disabled:opacity-50"
          >
            
            {browserLoading ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" />
                Iniciando...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Testar navegador
              </>
            )}
          </button>
        </div>

        {browserError && (
          <div className="mt-4 rounded-lg border border-red-500/20 bg-red-500/5 p-3">
            <p className="text-sm text-red-300">
              {browserError}
            </p>
          </div>
        )}

        {browserResult && (
          <div className="mt-4 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />

              <span className="text-sm font-medium text-emerald-300">
                {browserResult.message}
              </span>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs text-zinc-500">Navegador</p>
                <p className="mt-1 text-sm text-zinc-200">
                  {browserResult.browser}
                </p>
              </div>

              <div>
                <p className="text-xs text-zinc-500">Versão</p>
                <p className="mt-1 text-sm text-zinc-200">
                  {browserResult.browser_version}
                </p>
              </div>

              <div>
                <p className="text-xs text-zinc-500">Endereço de teste</p>
                <p className="mt-1 text-sm text-zinc-200">
                  {browserResult.page_url}
                </p>
              </div>

              <div>
                <p className="text-xs text-zinc-500">Modo de execução</p>
                <p className="mt-1 text-sm text-zinc-200">
                  {browserResult.headless ? "Headless" : "Visível"}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>


      <section className="rounded-xl border border-white/[0.07] bg-[#1c1d23] p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-violet-400" />
              <h3 className="font-medium text-zinc-100">
                Conectividade com o portal
              </h3>
            </div>

            <p className="mt-1 text-sm text-zinc-400">
              Verifique se o navegador consegue acessar o Ibutumy.
            </p>
          </div>

          <button
            onClick={testPortal}
            disabled={portalLoading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:bg-white/[0.08] disabled:opacity-50"
          >
            {portalLoading ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" />
                Acessando...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Testar conexão
              </>
            )}
          </button>
        </div>

        {portalError && (
          <div className="mt-4 rounded-lg border border-red-500/20 bg-red-500/5 p-3">
            <p className="text-sm text-red-300">{portalError}</p>
          </div>
        )}

        {portalResult && (
          <div className="mt-4 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              <span className="text-sm font-medium text-emerald-300">
                {portalResult.message}
              </span>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs text-zinc-500">Portal</p>
                <p className="mt-1 break-all text-sm text-zinc-200">
                  {portalResult.url}
                </p>
              </div>

              <div>
                <p className="text-xs text-zinc-500">Título da página</p>
                <p className="mt-1 text-sm text-zinc-200">
                  {portalResult.title}
                </p>
              </div>

              <div>
                <p className="text-xs text-zinc-500">Resposta HTTP</p>
                <p className="mt-1 text-sm text-zinc-200">
                  {portalResult.http_status ?? "Indisponível"}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>


      {/* Teste de autenticação */}
      <section className="rounded-xl border border-white/[0.07] bg-[#1c1d23] p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-violet-400" />
              <h3 className="font-medium text-zinc-100">
                Autenticação no Ibutumy
              </h3>
            </div>

            <p className="mt-1 text-sm text-zinc-400">
              Verifique o acesso utilizando as credenciais salvas em Configurações.
            </p>
          </div>

          <button
            onClick={testLogin}
            disabled={loginLoading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:bg-white/[0.08] disabled:opacity-50"
          >
            {loginLoading ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" />
                Autenticando...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Testar autenticação
              </>
            )}
          </button>
        </div>

        {loginError && (
          <div className="mt-4 rounded-lg border border-red-500/20 bg-red-500/5 p-3">
            <p className="text-sm text-red-300">{loginError}</p>
          </div>
        )}

        {loginResult && (
          <div className="mt-4 rounded-lg border border-white/[0.07] bg-white/[0.02] p-4">
            <div className="flex items-center gap-2">
              {loginResult.authenticated ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              ) : (
                <CircleAlert className="h-5 w-5 text-amber-400" />
              )}

              <span className="text-sm font-medium text-zinc-200">
                {loginResult.message}
              </span>
            </div>

            {loginResult.selection_required && (
              <div className="mt-4">
                <p className="mb-2 text-sm text-zinc-400">
                  O portal encontrou mais de uma unidade:
                </p>

                <div className="space-y-2">
                  {loginResult.units?.map((unit) => (
                    <div
                      key={unit.index}
                      className="rounded-lg border border-white/[0.07] px-3 py-2 text-sm text-zinc-300"
                    >
                      {unit.name}
                    </div>
                  ))}
                </div>

                <p className="mt-3 text-xs text-amber-300/80">
                  A seleção da unidade será implementada na próxima etapa.
                </p>
              </div>
            )}

            {loginResult.authenticated && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-zinc-500">Portal</p>
                  <p className="mt-1 break-all text-sm text-zinc-200">
                    {loginResult.url}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-zinc-500">Página</p>
                  <p className="mt-1 text-sm text-zinc-200">
                    {loginResult.title}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Inspeção do painel autenticado */}
      <section className="rounded-xl border border-white/[0.07] bg-[#1c1d23] p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-violet-400" />
              <h3 className="font-medium text-zinc-100">
                Painel do Ibutumy
              </h3>
            </div>

            <p className="mt-1 text-sm text-zinc-400">
              Acesse e inspecione o painel utilizando suas credenciais salvas.
            </p>
          </div>

          <button
            onClick={inspectDashboard}
            disabled={dashboardLoading}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {dashboardLoading ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" />
                Inspecionando...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Inspecionar painel
              </>
            )}
          </button>
        </div>

        {dashboardError && (
          <div className="mt-4 rounded-lg border border-red-500/20 bg-red-500/5 p-3">
            <p className="text-sm text-red-300">
              {dashboardError}
            </p>
          </div>
        )}

        {dashboardResult && (
          <div className="mt-4 rounded-lg border border-white/[0.07] bg-white/[0.02] p-4">
            <div className="flex items-center gap-2">
              {dashboardResult.authenticated ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-400" />
              ) : (
                <CircleAlert className="h-5 w-5 text-amber-400" />
              )}

              <span className="text-sm font-medium text-zinc-200">
                {dashboardResult.message}
              </span>
            </div>

            {dashboardResult.selection_required && (
              <div className="mt-4">
                <p className="mb-2 text-sm text-zinc-400">
                  Selecione uma unidade:
                </p>

                <div className="space-y-2">
                  {dashboardResult.units?.map((unit) => (
                    <div
                      key={unit.index}
                      className="rounded-lg border border-white/[0.07] px-3 py-2 text-sm text-zinc-300"
                    >
                      {unit.name}
                    </div>
                  ))}
                </div>

                <p className="mt-3 text-xs text-amber-300/80">
                  A seleção da unidade será disponibilizada em uma próxima etapa.
                </p>
              </div>
            )}

            {dashboardResult.authenticated && (
              <>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-zinc-500">
                      Painel autenticado
                    </p>
                    <p className="mt-1 break-all text-sm text-zinc-200">
                      {dashboardResult.dashboard_url}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      {dashboardResult.dashboard_title}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-zinc-500">
                      Página de diários
                    </p>
                    <p className="mt-1 break-all text-sm text-zinc-200">
                      {dashboardResult.diaries_url}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      {dashboardResult.diaries_title}
                    </p>
                  </div>
                </div>

                {dashboardResult.headings &&
                  dashboardResult.headings.length > 0 && (
                    <div className="mt-5">
                      <h4 className="mb-2 text-sm font-medium text-zinc-200">
                        Títulos da página
                      </h4>

                      <div className="space-y-2">
                        {dashboardResult.headings.map((heading, index) => (
                          <div
                            key={index}
                            className="rounded-lg border border-white/[0.07] px-3 py-2 text-sm text-zinc-300"
                          >
                            {heading}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {dashboardResult.form_fields &&
                  dashboardResult.form_fields.length > 0 && (
                    <div className="mt-5">
                      <h4 className="mb-2 text-sm font-medium text-zinc-200">
                        Campos encontrados ({dashboardResult.form_fields.length})
                      </h4>

                      <div className="max-h-64 space-y-2 overflow-y-auto">
                        {dashboardResult.form_fields.map((field, index) => (
                          <div
                            key={index}
                            className="rounded-lg border border-white/[0.07] px-3 py-2"
                          >
                            <p className="text-sm text-zinc-200">
                              {field.name || field.id || "Campo sem identificação"}
                            </p>

                            <p className="mt-1 text-xs text-zinc-500">
                              Elemento: {field.tag}
                              {field.type && ` · Tipo: ${field.type}`}
                            </p>

                            {field.placeholder && (
                              <p className="mt-1 text-xs text-zinc-400">
                                {field.placeholder}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                {dashboardResult.select_options &&
                  dashboardResult.select_options.length > 0 && (
                    <div className="mt-5">
                      <h4 className="mb-2 text-sm font-medium text-zinc-200">
                        Opções dos filtros
                      </h4>

                      <div className="space-y-3">
                        {dashboardResult.select_options.map((select, index) => (
                          <div
                            key={index}
                            className="rounded-lg border border-white/[0.07] p-3"
                          >
                            <p className="mb-2 text-sm font-medium text-zinc-200">
                              {select.name || select.id || `Filtro ${index + 1}`}
                            </p>

                            <div className="space-y-2">
                              {select.options.map((option, optionIndex) => (
                                <div
                                  key={optionIndex}
                                  className="flex items-center justify-between gap-3 rounded-md bg-white/[0.03] px-3 py-2"
                                >
                                  <span className="text-sm text-zinc-200">
                                    {option.text || "(sem descrição)"}
                                    {option.selected && " · Atual"}
                                    {option.disabled && " · Desabilitada"}
                                  </span>

                                  <span className="font-mono text-xs text-violet-300">
                                    ID: {option.value}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                {dashboardResult.filter_diagnostics &&
                  dashboardResult.filter_diagnostics.length > 0 && (
                    <div className="mt-5">
                      <h4 className="mb-2 text-sm font-medium text-zinc-200">
                        Diagnóstico dos filtros
                      </h4>

                      <div className="space-y-3">
                        {dashboardResult.filter_diagnostics.map((filter, index) => (
                          <div
                            key={index}
                            className="rounded-lg border border-white/[0.07] p-3"
                          >
                            <p className="text-sm font-medium text-zinc-200">
                              {filter.name}
                            </p>

                            <p className="mt-1 text-xs text-zinc-400">
                              ID: {filter.id || "Não informado"}
                            </p>

                            <p className="mt-1 text-xs text-zinc-400">
                              onchange: {filter.onchange || "Não definido"}
                            </p>

                            <details className="mt-3">
                              <summary className="cursor-pointer text-xs text-violet-300">
                                Ver atributos HTML
                              </summary>

                              <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all rounded-md bg-black/20 p-2 text-xs text-zinc-400">
                                {JSON.stringify(filter.attributes, null, 2)}
                              </pre>
                            </details>

                            <details className="mt-2">
                              <summary className="cursor-pointer text-xs text-violet-300">
                                Ver HTML completo
                              </summary>

                              <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-md bg-black/20 p-2 text-xs text-zinc-400">
                                {filter.html}
                              </pre>
                            </details>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {dashboardResult.script_sources &&
                  dashboardResult.script_sources.length > 0 && (
                    <div className="mt-5">
                      <h4 className="mb-2 text-sm font-medium text-zinc-200">
                        Scripts JavaScript carregados
                      </h4>

                      <div className="max-h-64 space-y-2 overflow-y-auto">
                        {dashboardResult.script_sources.map((source, index) => (
                          <div
                            key={index}
                            className="break-all rounded-md bg-white/[0.03] px-3 py-2 text-xs text-zinc-400"
                          >
                            {source}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {dashboardResult.buttons &&
                  dashboardResult.buttons.length > 0 && (
                    <div className="mt-5">
                      <h4 className="mb-2 text-sm font-medium text-zinc-200">
                        Botões encontrados
                      </h4>

                      <div className="flex flex-wrap gap-2">
                        {dashboardResult.buttons.map((button, index) => (
                          <span
                            key={index}
                            className="rounded-lg border border-white/[0.07] px-3 py-2 text-xs text-zinc-300"
                          >
                            {button.text || "Sem texto"}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                {dashboardResult.table_headers &&
                  dashboardResult.table_headers.length > 0 && (
                    <div className="mt-5">
                      <h4 className="mb-2 text-sm font-medium text-zinc-200">
                        Estrutura das tabelas
                      </h4>

                      <div className="space-y-3">
                        {dashboardResult.table_headers.map((table, index) => (
                          <div
                            key={index}
                            className="rounded-lg border border-white/[0.07] p-3"
                          >
                            <p className="mb-2 text-xs text-zinc-500">
                              Tabela {index + 1}
                            </p>

                            <div className="flex flex-wrap gap-2">
                              {table.columns.map((column, columnIndex) => (
                                <span
                                  key={columnIndex}
                                  className="rounded-md bg-white/[0.04] px-2 py-1 text-xs text-zinc-300"
                                >
                                  {column}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                {!dashboardResult.form_fields?.length &&
                  !dashboardResult.buttons?.length &&
                  !dashboardResult.table_headers?.length && (
                    <p className="mt-5 text-sm text-zinc-500">
                      Nenhum campo, botão ou cabeçalho de tabela foi identificado.
                    </p>
                  )}
              </>
            )}
          </div>
        )}
      </section>
      
      <section className="rounded-xl border border-white/[0.07] bg-[#1c1d23] p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-violet-400" />
              <h3 className="font-medium text-zinc-100">
                Worker Python
              </h3>
            </div>

            <p className="mt-1 text-sm text-zinc-400">
              Verifique a comunicação entre Rust e Python.
            </p>
          </div>

          <button
            onClick={checkEnvironment}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" />
                Verificando...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Testar ambiente
              </>
            )}
          </button>
        </div>
      </section>

      {error && (
        <section className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/5 p-4">
          <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />

          <div>
            <h3 className="text-sm font-medium text-red-300">
              Falha no diagnóstico
            </h3>
            <p className="mt-1 break-all text-sm text-red-300/70">
              {error}
            </p>
          </div>
        </section>
      )}

      {health && (
        <>
          <section className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />

              <div>
                <h3 className="text-sm font-medium text-emerald-300">
                  Comunicação estabelecida
                </h3>
                <p className="mt-1 text-xs text-emerald-300/70">
                  {health.message}
                </p>
              </div>
            </div>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-medium text-zinc-200">
                Componentes detectados
              </h3>

              <button
                onClick={checkEnvironment}
                disabled={loading}
                className="flex items-center gap-2 text-xs text-zinc-400 transition hover:text-white disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Atualizar
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <ComponentCard
                title="Python"
                value={health.python_version}
                description="Interpretador ativo"
                available={true}
                icon={<Terminal className="h-5 w-5" />}
              />

              <ComponentCard
                title="Playwright"
                value={health.playwright_version ?? "Não instalado"}
                description="Biblioteca de automação"
                available={Boolean(health.playwright_version)}
                icon={<Activity className="h-5 w-5" />}
              />

              <ComponentCard
                title="Chromium"
                value={health.chromium_installed ? "Instalado" : "Não encontrado"}
                description="Navegador de automação"
                available={health.chromium_installed}
                icon={<Cpu className="h-5 w-5" />}
              />

              <ComponentCard
                title="Worker Python"
                value="Conectado"
                description="Comunicação com Rust"
                available={health.success}
                icon={<CheckCircle2 className="h-5 w-5" />}
              />
            </div>
          </section>
        </>
      )}

      {!health && !error && (
        <section className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/10 px-6 py-12 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.04]">
            <Terminal className="h-5 w-5 text-zinc-500" />
          </div>

          <h3 className="text-sm font-medium text-zinc-300">
            Nenhum diagnóstico realizado
          </h3>

          <p className="mt-1 max-w-sm text-xs text-zinc-500">
            Execute o teste para verificar se os componentes de automação
            estão disponíveis.
          </p>
        </section>
      )}
    </div>
  );
}

interface ComponentCardProps {
  title: string;
  value: string;
  description: string;
  available: boolean;
  icon: React.ReactNode;
}

function ComponentCard({
  title,
  value,
  description,
  available,
  icon,
}: ComponentCardProps) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-[#1c1d23] p-4">
      <div className="flex items-start justify-between">
        <div className="text-zinc-400">{icon}</div>

        {available ? (
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
        ) : (
          <CircleAlert className="h-4 w-4 text-amber-400" />
        )}
      </div>

      <p className="mt-4 text-xs text-zinc-500">{title}</p>
      <p className="mt-1 text-base font-semibold text-zinc-100">
        {value}
      </p>
      <p className="mt-1 text-xs text-zinc-500">{description}</p>
    </div>
  );
}
