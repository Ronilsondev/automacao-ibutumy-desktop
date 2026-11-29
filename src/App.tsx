
import { useState } from "react";

import MainLayout from "./layouts/MainLayout";
import Dashboard from "./pages/Dashboard";
import Planilhas from "./pages/Planilhas";
import PlaceholderPage from "./pages/PlaceholderPage";
import Configuracoes from "./pages/Configuracoes";
import Automacao from "./pages/Automacao";

import type { PageId } from "./types/navigation";

import "./App.css";

const pages: Record<
  PageId,
  { title: string; description: string }
> = {
  dashboard: {
    title: "Visão geral",
    description: "Painel de acompanhamento",
  },
  planilhas: {
    title: "Planilhas",
    description: "Importação e gerenciamento de arquivos Excel",
  },
  alunos: {
    title: "Alunos",
    description: "Consulta e organização dos alunos",
  },
  automacao: {
    title: "Automação",
    description: "Gerenciamento dos processos de lançamento de notas",
  },
  historico: {
    title: "Histórico",
    description: "Acompanhamento das operações realizadas",
  },
  configuracoes: {
    title: "Configurações",
    description: "Preferências e configurações do sistema",
  },
};

function App() {
  const [currentPage, setCurrentPage] =
    useState<PageId>("dashboard");

  const current = pages[currentPage];

  function renderPage() {
    switch (currentPage) {
      case "dashboard":
        return <Dashboard />;

      case "planilhas":
        return <Planilhas />;

      case "automacao":
        return <Automacao />;

      case "configuracoes":
        return <Configuracoes />;

      default:
        return (
          <PlaceholderPage
            title={current.title}
            description={current.description}
          />
        );
    }
  }

  return (
    <MainLayout
      title={current.title}
      description={current.description}
      currentPage={currentPage}
      onNavigate={setCurrentPage}
    >
      {renderPage()}
    </MainLayout>
  );
}

export default App;
