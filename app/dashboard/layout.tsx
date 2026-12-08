//* Components Imports
import { DashboardAuthGuard } from "./_components/dashboard-auth-guard";
import { DashboardSidebar } from "./_components/dashboard-sidebar";
import { AiProvider } from "./_components/ai-provider";
import { AiChat } from "./_components/ai-chat";

//* Types Imports
import type { ReactNode } from "react";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <DashboardAuthGuard>
      <AiProvider>
        <div className="flex min-h-screen flex-col bg-background text-foreground lg:flex-row">
          <aside className="w-full border-b bg-card px-4 py-3 lg:min-h-screen lg:w-60 lg:shrink-0 lg:border-r lg:border-b-0 lg:px-2 lg:py-0">
            <DashboardSidebar />
          </aside>
          <AiChat>{children}</AiChat>
        </div>
      </AiProvider>
    </DashboardAuthGuard>
  );
}
