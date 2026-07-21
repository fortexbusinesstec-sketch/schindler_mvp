"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Plus, Pencil, Trash2, Layers, Search } from "lucide-react"
import { toast } from "sonner"

import { TaskTemplatesEditor } from "@/components/admin/task-templates-editor"

interface RefItem {
  id: string
  description: string
}

const tabs = [
  { value: "type_equipment", label: "Tipos de Equipos", apiKey: "type_equipment" },
  { value: "model", label: "Modelos", apiKey: "model" },
  { value: "operation_mode", label: "Modos de Operación", apiKey: "operation_mode" },
  { value: "environment", label: "Ambientes", apiKey: "environment" },
  { value: "control_type", label: "Tipos de Control", apiKey: "control_type" },
  { value: "task_templates", label: "Plantillas Tareas Móviles", apiKey: "task_templates" },
] as const

export function EquipmentTemplates() {
  const [selectedTab, setSelectedTab] = useState("type_equipment")
  const [data, setData] = useState<Record<string, RefItem[]>>({})
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<RefItem | null>(null)
  const [newDescription, setNewDescription] = useState("")

  const fetchData = useCallback(async () => {
    try {
      const refTabs = tabs.filter((t) => t.value !== "task_templates")
      const results = await Promise.all(
        refTabs.map(async (tab) => {
          const res = await fetch(`/api/references?table=${tab.apiKey}`)
          const json = await res.json()
          return { key: tab.apiKey, items: json.success ? json.data : [] }
        })
      )
      const obj: Record<string, RefItem[]> = {}
      results.forEach((r) => { obj[r.key] = r.items })
      setData(obj)
    } catch {
      toast.error("Error al cargar datos")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  function getCurrentItems(): RefItem[] {
    return data[selectedTab] || []
  }

  const currentItems = getCurrentItems().filter((item) =>
    item.description.toLowerCase().includes(searchTerm.toLowerCase())
  )

  function openCreate() {
    setNewDescription("")
    setIsCreateOpen(true)
  }

  function openEdit(item: RefItem) {
    setEditingItem(item)
    setNewDescription(item.description)
    setIsEditOpen(true)
  }

  async function handleCreate() {
    if (!newDescription.trim()) return
    try {
      const res = await fetch(`/api/references?table=${selectedTab}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: newDescription.trim() }),
      })
      const json = await res.json()
      if (json.success) {
        toast.success("Registro creado")
        setIsCreateOpen(false)
        setNewDescription("")
        fetchData()
      } else {
        toast.error(json.message || "Error al crear")
      }
    } catch {
      toast.error("Error al crear registro")
    }
  }

  async function handleEdit() {
    if (!newDescription.trim() || !editingItem) return
    try {
      const res = await fetch(`/api/references?table=${selectedTab}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editingItem.id, description: newDescription.trim() }),
      })
      const json = await res.json()
      if (json.success) {
        toast.success("Registro actualizado")
        setIsEditOpen(false)
        setEditingItem(null)
        setNewDescription("")
        fetchData()
      } else {
        toast.error(json.message || "Error al actualizar")
      }
    } catch {
      toast.error("Error al actualizar registro")
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/references?table=${selectedTab}&id=${id}`, {
        method: "DELETE",
      })
      const json = await res.json()
      if (json.success) {
        toast.success("Registro eliminado")
        fetchData()
      } else {
        toast.error(json.message || "Error al eliminar")
      }
    } catch {
      toast.error("Error al eliminar registro")
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Plantilla de Equipos</h1>
          <p className="text-sm text-slate-500 mt-1">
            Gestiona los catálogos de referencia para los equipos
          </p>
        </div>
        <p className="text-sm text-slate-400 py-8 text-center">Cargando...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Plantilla de Equipos</h1>
        <p className="text-sm text-slate-500 mt-1">
          Gestiona los catálogos de referencia para los equipos
        </p>
      </div>

      <Tabs value={selectedTab} onValueChange={(v) => { setSelectedTab(v); setSearchTerm("") }}>
        <TabsList className="w-full justify-start bg-transparent border-b rounded-none h-auto p-0 gap-0">
          {tabs.map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-red-600 data-[state=active]:bg-transparent data-[state=active]:shadow-none px-4 py-3 text-sm"
            >
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {tabs.map((tab) => (
          <TabsContent key={tab.value} value={tab.value} className="pt-6">
            {tab.value === "task_templates" ? (
              <TaskTemplatesEditor />
            ) : (
              <Card>
                <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Layers className="h-5 w-5 text-red-600" />
                    {tab.label}
                  </CardTitle>
                  <span className="text-sm text-slate-500">
                    {(data[tab.apiKey] || []).length} registros
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between mb-6">
                  <div className="relative max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input
                      placeholder={`Buscar en ${tab.label.toLowerCase()}...`}
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                  <Button onClick={openCreate} size="sm">
                    <Plus className="h-4 w-4 mr-1" />
                    Nuevo
                  </Button>
                </div>

                <div className="space-y-1">
                  {currentItems.length === 0 ? (
                    <p className="text-sm text-slate-500 py-8 text-center">
                      No se encontraron registros
                    </p>
                  ) : (
                    currentItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between px-4 py-3 rounded-lg hover:bg-slate-50 transition-colors group"
                      >
                        <span className="text-sm font-medium text-slate-900">
                          {item.description}
                        </span>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => openEdit(item)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(item.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
            )}
          </TabsContent>
        ))}
      </Tabs>

      {/* Create Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Nuevo registro</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Descripción</Label>
              <Input
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Ingrese la descripción"
                onKeyDown={(e) => e.key === "Enter" && handleCreate()}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setIsCreateOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleCreate} disabled={!newDescription.trim()}>
              Guardar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Editar registro</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Descripción</Label>
              <Input
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Ingrese la descripción"
                onKeyDown={(e) => e.key === "Enter" && handleEdit()}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setIsEditOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleEdit} disabled={!newDescription.trim()}>
              Guardar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
