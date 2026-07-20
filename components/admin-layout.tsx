import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { AppSidebar } from "@/components/app-sidebar"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"
import { Separator } from "@/components/ui/separator"

interface AdminLayoutProps {
  children: React.ReactNode
}

export default async function AdminLayout({ children }: AdminLayoutProps) {
  const cookieStore = await cookies()
  const userId = cookieStore.get("user_id")?.value
  const userRole = cookieStore.get("user_role")?.value
  const userName = cookieStore.get("user_name")?.value

  if (!userId) {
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
              <span className="font-medium text-slate-900">{userName || "Usuario"}</span>
              <span className="ml-1 px-2 py-0.5 bg-red-100 text-red-700 rounded-full text-xs font-medium">
                {userRole === "ADMIN" ? "Administrador" : "Técnico"}
              </span>
            </span>
          </div>
        </header>
        {children}
      </SidebarInset>
    </SidebarProvider>
  )
}
