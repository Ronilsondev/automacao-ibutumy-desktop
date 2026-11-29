

import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ShieldCheck,
  LockKeyhole,
  Eye,
  EyeOff,
  Save,
  Trash2,
  LoaderCircle,
  CheckCircle2,
  CircleAlert,
} from "lucide-react";

export default function Configuracoes() {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function checkCredentials() {
    setLoading(true);
    setError(null);

    try {
      const status = await invoke<boolean>("credentials_status");
      setConfigured(status);
    } catch (err) {
      setError(String(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void checkCredentials();
  }, []);

  async function handleSave() {
    if (!login.trim() || !password) {
      setError("Informe o login e a senha.");
      return;
    }

    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      await invoke("save_credentials", {
        login: login.trim(),
        password,
      });

      setPassword("");
      setConfigured(true);
      setMessage("Credenciais armazenadas com segurança.");
    } catch (err) {
      setError(String(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    const confirmed = window.confirm(
      "Deseja realmente remover as credenciais armazenadas?"
    );

    if (!confirmed) return;

    setRemoving(true);
    setError(null);
    setMessage(null);

    try {
      await invoke("delete_credentials");

      setLogin("");
      setPassword("");
      setConfigured(false);
      setMessage("Credenciais removidas.");
    } catch (err) {
      setError(String(err));
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <section>
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-violet-500/20 bg-violet-500/10">
            <ShieldCheck className="h-5 w-5 text-violet-400" />
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white">
              Segurança e acesso
            </h2>
            <p className="text-sm text-zinc-400">
              Configure as credenciais utilizadas para acessar o Ibutumy.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-white/[0.07] bg-[#1c1d23] p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/[0.04]">
              <LockKeyhole className="h-5 w-5 text-violet-400" />
            </div>

            <div>
              <h3 className="font-medium text-zinc-100">
                Credenciais do Ibutumy
              </h3>
              <p className="mt-1 text-xs text-zinc-500">
                Login e senha para autenticação automática.
              </p>
            </div>
          </div>

          {!loading && (
            <span
              className={`rounded-full border px-3 py-1 text-xs ${
                configured
                  ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-300"
                  : "border-amber-500/20 bg-amber-500/5 text-amber-300"
              }`}
            >
              {configured ? "Configuradas" : "Não configuradas"}
            </span>
          )}
        </div>

        <div className="mt-6 space-y-4">
          <div>
            <label className="mb-2 block text-sm text-zinc-300">
              CPF ou matrícula
            </label>

            <input
              type="text"
              value={login}
              onChange={(event) => setLogin(event.target.value)}
              placeholder="Informe seu CPF ou matrícula"
              autoComplete="username"
              className="w-full rounded-lg border border-white/10 bg-[#15161b] px-3 py-2.5 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-violet-500/50"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm text-zinc-300">
              Senha
            </label>

            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={
                  configured
                    ? "Informe uma nova senha para atualizar"
                    : "Informe sua senha"
                }
                autoComplete="new-password"
                className="w-full rounded-lg border border-white/10 bg-[#15161b] px-3 py-2.5 pr-11 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-violet-500/50"
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 transition hover:text-zinc-200"
                aria-label={
                  showPassword ? "Ocultar senha" : "Mostrar senha"
                }
              >
                {showPassword ? (
                  <EyeOff size={17} />
                ) : (
                  <Eye size={17} />
                )}
              </button>
            </div>

            <p className="mt-2 text-xs text-zinc-500">
              A senha não será exibida novamente após ser armazenada.
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-500/20 bg-red-500/5 p-3">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <p className="text-sm text-red-300">{error}</p>
          </div>
        )}

        {message && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <p className="text-sm text-emerald-300">{message}</p>
          </div>
        )}

        <div className="mt-6 flex flex-wrap justify-between gap-3 border-t border-white/[0.06] pt-5">
          {configured ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={removing || saving || loading}
              className="inline-flex items-center gap-2 rounded-lg border border-red-500/20 px-4 py-2.5 text-sm text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"
            >
              {removing ? (
                <LoaderCircle size={16} className="animate-spin" />
              ) : (
                <Trash2 size={16} />
              )}
              Remover credenciais
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={handleSave}
            disabled={saving || removing || loading}
            className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? (
              <LoaderCircle size={16} className="animate-spin" />
            ) : (
              <Save size={16} />
            )}
            {saving ? "Salvando..." : "Salvar credenciais"}
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-white/[0.07] bg-[#1c1d23] p-5">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <h3 className="font-medium text-zinc-100">
            Armazenamento protegido
          </h3>
        </div>

        <p className="mt-3 text-sm leading-6 text-zinc-400">
          As credenciais são armazenadas pelo gerenciador de senhas do
          sistema operacional através do Secret Service. Elas não são
          gravadas em arquivos do projeto, planilhas ou banco de dados.
        </p>
      </section>
    </div>
  );
}
