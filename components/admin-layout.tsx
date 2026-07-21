import { redirect } from "next/navigation"
import { readWebSession } from "@/lib/auth/web-session"
import { AppSidebar } from "@/components/app-sidebar"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"

interface AdminLayoutProps {
  children: React.ReactNode
}

export default async function AdminLayout({ children }: AdminLayoutProps) {
  const session = await readWebSession()

  if (!session || session.role !== 'ADMIN') {
    redirect("/login")
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="bg-slate-50">
        <header className="bg-white border-b shrink-0 flex items-center gap-2 px-6 py-3">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="h-6" />
          <div className="flex-1 flex items-center gap-2">
            <span className="text-sm text-slate-600">
              Hola,{" "}
              <span className="font-medium text-slate-900">{session.fullName}</span>
              <span className="ml-1 px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-xs font-medium">
                Administrador
              </span>
            </span>
          </div>
        </header>
        {children}
      </SidebarInset>
    </SidebarProvider>
  )
}
