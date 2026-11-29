
import type { ReactNode } from "react";

import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import type { PageId } from "../types/navigation";

interface MainLayoutProps {
  children: ReactNode;
  title: string;
  description?: string;
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
}

export default function MainLayout({
  children,
  title,
  description,
  currentPage,
  onNavigate,
}: MainLayoutProps) {
  return (
    <div className="flex h-screen overflow-hidden bg-[#17181D]">
      <Sidebar
        activePage={currentPage}
        onNavigate={onNavigate}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          title={title}
          description={description}
        />

        <main className="flex-1 overflow-y-auto px-8 py-7">
          {children}
        </main>
      </div>
    </div>
  );
}
