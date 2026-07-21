"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import { Plus, Pencil, Trash2, Layers, Search, Camera, CheckSquare } from "lucide-react"
import { toast } from "sonner"

export interface TaskTemplateItem {
  id: string
  scopeType: "COMPONENT" | "EMERGENCY_TYPE" | "WORK_ORDER_TYPE"
  scopeValue: string
  title: string
  responseType: "TEXT" | "BOOLEAN" | "NUMBER" | "SELECT"
  required: boolean
  optionsJson: string
  requiresPhoto: boolean
  photoCategory: string | null
  orderIndex: number
  templateVersion: number
  priority: number
  isActive: boolean
}

export function TaskTemplatesEditor() {
  const [templates, setTemplates] = useState<TaskTemplateItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [filterScopeType, setFilterScopeType] = useState<string>("ALL")

  // Modal State
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingTemplate, setEditingTemplate] = useState<TaskTemplateItem | null>(null)

  // Form State
  const [scopeType, setScopeType] = useState<"COMPONENT" | "EMERGENCY_TYPE" | "WORK_ORDER_TYPE">("WORK_ORDER_TYPE")
  const [scopeValue, setScopeValue] = useState("CORRECTIVE")
  const [title, setTitle] = useState("")
  const [responseType, setResponseType] = useState<"TEXT" | "BOOLEAN" | "NUMBER" | "SELECT">("TEXT")
  const [required, setRequired] = useState(false)
  const [optionsJson, setOptionsJson] = useState("")
  const [requiresPhoto, setRequiresPhoto] = useState(false)
  const [photoCategory, setPhotoCategory] = useState("")
  const [orderIndex, setOrderIndex] = useState(0)

  const fetchTemplates = useCallback(async () => {
    setLoading(true)
    try {
      let url = "/api/admin/task-templates"
      if (filterScopeType !== "ALL") {
        url += `?scopeType=${filterScopeType}`
      }
      const res = await fetch(url)
      const json = await res.json()
      if (json.success) {
        setTemplates(json.data)
      } else {
        toast.error(json.message || "Error al cargar plantillas")
      }
    } catch {
      toast.error("Error de conexión al cargar plantillas")
    } finally {
      setLoading(false)
    }
  }, [filterScopeType])

  useEffect(() => {
    fetchTemplates()
  }, [fetchTemplates])

  function openCreateModal() {
    setEditingTemplate(null)
    setScopeType("WORK_ORDER_TYPE")
    setScopeValue("CORRECTIVE")
    setTitle("")
    setResponseType("TEXT")
    setRequired(false)
    setOptionsJson("")
    setRequiresPhoto(false)
    setPhotoCategory("")
    setOrderIndex(templates.length + 1)
    setIsDialogOpen(true)
  }

  function openEditModal(template: TaskTemplateItem) {
    setEditingTemplate(template)
    setScopeType(template.scopeType)
    setScopeValue(template.scopeValue)
    setTitle(template.title)
    setResponseType(template.responseType)
    setRequired(template.required)
    setOptionsJson(template.optionsJson)
    setRequiresPhoto(template.requiresPhoto)
    setPhotoCategory(template.photoCategory ?? "")
    setOrderIndex(template.orderIndex)
    setIsDialogOpen(true)
  }

  async function handleSave() {
    if (!title.trim() || !scopeValue.trim()) {
      toast.error("Por favor completa los campos obligatorios")
      return
    }

    try {
      const payload = {
        scopeType,
        scopeValue,
        title: title.trim(),
        responseType,
        required,
        optionsJson: responseType === "SELECT" && optionsJson.trim() ? optionsJson : "[]",
        requiresPhoto,
        photoCategory: requiresPhoto && photoCategory.trim() ? photoCategory.trim() : null,
        orderIndex,
      }

      if (editingTemplate) {
        const res = await fetch(`/api/admin/task-templates/${editingTemplate.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
        const json = await res.json()
        if (json.success) {
          toast.success(`Plantilla actualizada (v${json.data.templateVersion})`)
          setIsDialogOpen(false)
          fetchTemplates()
        } else {
          toast.error(json.message || "Error al actualizar")
        }
      } else {
        const res = await fetch("/api/admin/task-templates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
        const json = await res.json()
        if (json.success) {
          toast.success("Nueva plantilla creada")
          setIsDialogOpen(false)
          fetchTemplates()
        } else {
          toast.error(json.message || "Error al crear")
        }
      }
    } catch {
      toast.error("Error al guardar plantilla")
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("¿Deseas desactivar esta plantilla de tarea?")) return
    try {
      const res = await fetch(`/api/admin/task-templates/${id}`, {
        method: "DELETE",
      })
      const json = await res.json()
      if (json.success) {
        toast.success("Plantilla desactivada")
        fetchTemplates()
      } else {
        toast.error(json.message || "Error al desactivar")
      }
    } catch {
      toast.error("Error al desactivar plantilla")
    }
  }

  const filteredTemplates = templates.filter(
    (t) =>
      t.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.scopeValue.toLowerCase().includes(searchTerm.toLowerCase())
  )

  return (
    <Card className="mt-6 border border-border shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between pb-4">
        <div>
          <CardTitle className="text-xl font-bold flex items-center gap-2">
            <Layers className="h-5 w-5 text-red-600" />
            Plantillas de Tareas Móviles
          </CardTitle>
          <CardDescription>
            Configura los checklists y requerimientos de evidencia (fotos/firmas) descargados por la app iOS.
          </CardDescription>
        </div>
        <Button onClick={openCreateModal} className="bg-red-600 hover:bg-red-700 text-white gap-2">
          <Plus className="h-4 w-4" />
          Nueva Tarea
        </Button>
      </CardHeader>

      <CardContent>
        {/* Filtros */}
        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por título o valor de alcance..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={filterScopeType} onValueChange={setFilterScopeType}>
            <SelectTrigger className="w-full sm:w-[220px]">
              <SelectValue placeholder="Filtrar Alcance" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Todos los Alcances</SelectItem>
              <SelectItem value="WORK_ORDER_TYPE">Tipo de OT</SelectItem>
              <SelectItem value="COMPONENT">Componente</SelectItem>
              <SelectItem value="EMERGENCY_TYPE">Tipo Emergencia</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* Tabla */}
        {loading ? (
          <div className="text-center py-8 text-muted-foreground">Cargando plantillas...</div>
        ) : filteredTemplates.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground border rounded-lg">
            No se encontraron plantillas de tareas.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted text-muted-foreground font-medium border-b">
                <tr>
                  <th className="px-4 py-3">Alcance</th>
                  <th className="px-4 py-3">Título de Tarea</th>
                  <th className="px-4 py-3">Tipo Respuesta</th>
                  <th className="px-4 py-3">Requeridos</th>
                  <th className="px-4 py-3 text-center">Versión</th>
                  <th className="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredTemplates.map((t) => (
                  <tr key={t.id} className="hover:bg-muted/50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex flex-col">
                        <Badge variant="outline" className="w-fit text-[11px]">
                          {t.scopeType}
                        </Badge>
                        <span className="font-semibold text-xs mt-1">{t.scopeValue}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium">{t.title}</td>
                    <td className="px-4 py-3">
                      <Badge variant="secondary">{t.responseType}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {t.required && (
                          <Badge className="bg-amber-600 text-white text-[10px]">Obligatoria</Badge>
                        )}
                        {t.requiresPhoto && (
                          <Badge className="bg-blue-600 text-white text-[10px] flex items-center gap-1">
                            <Camera className="h-3 w-3" />
                            {t.photoCategory || "Foto"}
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Badge variant="outline">v{t.templateVersion}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button variant="ghost" size="icon" onClick={() => openEditModal(t)}>
                          <Pencil className="h-4 w-4 text-muted-foreground" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => handleDelete(t.id)}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      {/* Modal Crear / Editar */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingTemplate ? "Editar Plantilla de Tarea" : "Nueva Plantilla de Tarea"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Tipo de Alcance</Label>
                <Select
                  value={scopeType}
                  onValueChange={(val: "COMPONENT" | "EMERGENCY_TYPE" | "WORK_ORDER_TYPE") => {
                    setScopeType(val)
                    if (val === "WORK_ORDER_TYPE") setScopeValue("CORRECTIVE")
                    else setScopeValue("")
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="WORK_ORDER_TYPE">Tipo de OT</SelectItem>
                    <SelectItem value="COMPONENT">Componente</SelectItem>
                    <SelectItem value="EMERGENCY_TYPE">Tipo Emergencia</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Valor del Alcance</Label>
                {scopeType === "WORK_ORDER_TYPE" ? (
                  <Select value={scopeValue} onValueChange={setScopeValue}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CORRECTIVE">CORRECTIVE</SelectItem>
                      <SelectItem value="EMERGENCY">EMERGENCY</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    placeholder="Ej. ID Componente o Código"
                    value={scopeValue}
                    onChange={(e) => setScopeValue(e.target.value)}
                  />
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Título de la Tarea</Label>
              <Input
                placeholder="Ej. Inspeccionar nivel de aceite del motor"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Tipo de Respuesta</Label>
                <Select
                  value={responseType}
                  onValueChange={(val: "TEXT" | "BOOLEAN" | "NUMBER" | "SELECT") => setResponseType(val)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="TEXT">Texto</SelectItem>
                    <SelectItem value="BOOLEAN">Sí / No (Booleano)</SelectItem>
                    <SelectItem value="NUMBER">Número</SelectItem>
                    <SelectItem value="SELECT">Selección Múltiple</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Orden de Presentación</Label>
                <Input
                  type="number"
                  value={orderIndex}
                  onChange={(e) => setOrderIndex(Number(e.target.value))}
                />
              </div>
            </div>

            {responseType === "SELECT" && (
              <div className="space-y-2">
                <Label>Opciones (JSON Array)</Label>
                <Input
                  placeholder='["Bueno", "Regular", "Malo"]'
                  value={optionsJson}
                  onChange={(e) => setOptionsJson(e.target.value)}
                />
              </div>
            )}

            <div className="flex items-center space-x-2 pt-2">
              <Checkbox id="required" checked={required} onCheckedChange={(c) => setRequired(!!c)} />
              <label htmlFor="required" className="text-sm font-medium leading-none cursor-pointer">
                Respuesta obligatoria para finalizar OT
              </label>
            </div>

            <div className="flex items-center space-x-2">
              <Checkbox
                id="requiresPhoto"
                checked={requiresPhoto}
                onCheckedChange={(c) => setRequiresPhoto(!!c)}
              />
              <label htmlFor="requiresPhoto" className="text-sm font-medium leading-none cursor-pointer">
                Requiere foto de evidencia en el iPhone
              </label>
            </div>

            {requiresPhoto && (
              <div className="space-y-2 pl-6">
                <Label>Categoría de Foto</Label>
                <Input
                  placeholder="Ej. ANTES_MANTENIMIENTO, DESPUES_MANTENIMIENTO"
                  value={photoCategory}
                  onChange={(e) => setPhotoCategory(e.target.value)}
                />
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSave} className="bg-red-600 hover:bg-red-700 text-white">
              Guardar Plantilla
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
