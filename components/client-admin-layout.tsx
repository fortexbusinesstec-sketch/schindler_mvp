'use client';

import { AppSidebar } from '@/components/app-sidebar';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { Separator } from '@/components/ui/separator';

interface ClientAdminLayoutProps {
  children: React.ReactNode;
}

export default function ClientAdminLayout({ children }: ClientAdminLayoutProps) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="bg-slate-50">
        <header className="bg-white border-b shrink-0 flex items-center gap-2 px-6 py-3">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="h-6" />
          <div className="flex-1 flex items-center gap-2">
            <span className="text-sm text-slate-600">
              Gestión de Órdenes de Trabajo
            </span>
          </div>
        </header>
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}