"use client"

import * as React from "react"
import { useRouter, usePathname } from "next/navigation"
import Image from "next/image"
import {
  Building2,
  Users,
  ClipboardList,
  LogOut,
  LayoutDashboard,
  Box,
  Layers,
  FileText,
  Wrench,
  Settings,
  AlertTriangle,
  Sparkles,
} from "lucide-react"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { logoutAction } from "@/app/login/actions"

export function AppSidebar() {
  const router = useRouter()
  const pathname = usePathname()

  const navigate = (path: string) => {
    router.push(path)
  }

  const logout = async () => {
    await logoutAction()
    router.push('/login')
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex justify-center px-2 py-2">
          <Image
            src="/schindler-logo.png"
            alt="Schindler"
            width={140}
            height={40}
            style={{ width: "auto", height: "auto" }}
            className="group-data-[collapsible=icon]:hidden"
            priority
          />
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Gestión Operativa</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={pathname === "/dashboard"}
                  onClick={() => navigate("/dashboard")}
                  tooltip="Dashboard"
                >
                  <LayoutDashboard />
                  <span>Dashboard</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={pathname === "/admin/clients"}
                  onClick={() => navigate("/admin/clients")}
                  tooltip="Clientes"
                >
                  <Building2 />
                  <span>Clientes</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={pathname === "/admin/work-orders"}
                  onClick={() => navigate("/admin/work-orders")}
                  tooltip="Órdenes de Trabajo"
                >
                  <ClipboardList />
                  <span>Órdenes de Trabajo</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={pathname === "/inventory/reports"}
                  onClick={() => navigate("/inventory/reports")}
                  tooltip="Informes"
                >
                  <FileText />
                  <span>Informes</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Administración</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={pathname.startsWith("/admin/equipment") && !pathname.includes("equipment-templates")}
                  onClick={() => navigate("/admin/equipment")}
                  tooltip="Equipos"
                >
                  <Wrench />
                  <span>Equipos</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={pathname === "/admin/equipment-templates"}
                  onClick={() => navigate("/admin/equipment-templates")}
                  tooltip="Plantilla de Equipos"
                >
                  <Layers />
                  <span>Plantilla de Equipos</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={pathname === "/admin/components"}
                  onClick={() => navigate("/admin/components")}
                  tooltip="Componentes"
                >
                  <Box />
                  <span>Componentes</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={pathname === "/admin/conflicts"}
                  onClick={() => navigate("/admin/conflicts")}
                  tooltip="Conflictos Móviles"
                >
                  <AlertTriangle className="text-amber-500" />
                  <span>Conflictos Móviles</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={pathname === "/admin/ai-config"}
                  onClick={() => navigate("/admin/ai-config")}
                  tooltip="Configuración IA"
                >
                  <Sparkles className="text-purple-500" />
                  <span>Configuración IA</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={pathname === "/admin/users"}
                  onClick={() => navigate("/admin/users")}
                  tooltip="Usuarios"
                >
                  <Users />
                  <span>Usuarios</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={pathname === "/admin/company"}
                  onClick={() => navigate("/admin/company")}
                  tooltip="Compañía"
                >
                  <Settings />
                  <span>Compañía</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={logout}
              tooltip="Cerrar Sesión"
            >
              <LogOut />
              <span>Cerrar Sesión</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
