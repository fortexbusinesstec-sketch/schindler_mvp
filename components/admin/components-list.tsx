"use client"

import { useState, useEffect, useCallback } from "react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Box,
  Plus,
  Pencil,
  Trash2,
  Search,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  DollarSign,
} from "lucide-react"
import { toast } from "sonner"

interface Component {
  id: string
  name: string
  model: string
  sap_part_code: string
  description: string
  functionality: string
  maintenance_criteria: any
  risks: any
  is_critical: boolean
  estimated_cost: number | null
  brand: string
  is_active: boolean
}

interface Model {
  id: string
  description: string
}

interface MaintenanceCriteria {
  warning_signs: string[]
  standard_lifespan: {
    description: string
  }
}

const defaultMaintenance: MaintenanceCriteria = {
  warning_signs: [],
  standard_lifespan: { description: "" },
}

const defaultRisks = {
  electrical: false,
  mechanical: false,
  fire: false,
  description: "",
}

function initForm(c?: Component) {
  return {
    name: c?.name ?? "",
    model: c?.model ?? "",
    sap_part_code: c?.sap_part_code ?? "",
    description: c?.description ?? "",
    functionality: c?.functionality ?? "",
    is_critical: c?.is_critical ?? false,
    estimated_cost: c?.estimated_cost?.toString() ?? "",
    maintenance_criteria: c?.maintenance_criteria ? { ...defaultMaintenance, ...c.maintenance_criteria, standard_lifespan: { ...defaultMaintenance.standard_lifespan, ...(c.maintenance_criteria.standard_lifespan || {}) }, warning_signs: Array.isArray(c.maintenance_criteria.warning_signs) ? c.maintenance_criteria.warning_signs : [] } : { ...defaultMaintenance },
    risks: c?.risks ? { ...defaultRisks, ...c.risks } : { ...defaultRisks },
  }
}

type FormType = ReturnType<typeof initForm>

export function ComponentsList() {
  const [components, setComponents] = useState<Component[]>([])
  const [models, setModels] = useState<Model[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormType>(initForm())
  const [saving, setSaving] = useState(false)
  const [mcExpanded, setMcExpanded] = useState(false)

  async function fetchComponents() {
    setLoading(true)
    try {
      const res = await fetch("/api/components")
      const data = await res.json()
      if (data.success) {
        setComponents(data.data.components)
        setModels(data.data.models)
      }
    } catch {
      toast.error("Error al cargar componentes")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchComponents()
  }, [])

  function openCreate() {
    setEditingId(null)
    setForm(initForm())
    setMcExpanded(false)
    setDialogOpen(true)
  }

  function openEdit(comp: Component) {
    setEditingId(comp.id)
    setForm(initForm(comp))
    setMcExpanded(true)
    setDialogOpen(true)
  }

  function updateField<K extends keyof FormType>(key: K, value: FormType[K]) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function updateMc<K extends keyof MaintenanceCriteria>(key: K, value: MaintenanceCriteria[K]) {
    setForm((prev) => ({
      ...prev,
      maintenance_criteria: { ...prev.maintenance_criteria, [key]: value },
    }))
  }

  function addWarningSign() {
    setForm((prev) => ({
      ...prev,
      maintenance_criteria: {
        ...prev.maintenance_criteria,
        warning_signs: [...prev.maintenance_criteria.warning_signs, ""],
      },
    }))
  }

  function updateWarningSign(index: number, value: string) {
    setForm((prev) => {
      const signs = [...prev.maintenance_criteria.warning_signs]
      signs[index] = value
      return {
        ...prev,
        maintenance_criteria: { ...prev.maintenance_criteria, warning_signs: signs },
      }
    })
  }

  function removeWarningSign(index: number) {
    setForm((prev) => ({
      ...prev,
      maintenance_criteria: {
        ...prev.maintenance_criteria,
        warning_signs: prev.maintenance_criteria.warning_signs.filter((_: string, i: number) => i !== index),
      },
    }))
  }

  async function handleSave() {
    if (!form.name.trim() || !form.model) {
      toast.error("Nombre y modelo son requeridos")
      return
    }
    setSaving(true)
    try {
      const payload = {
        ...form,
        estimated_cost: form.estimated_cost ? Number(form.estimated_cost) : null,
        brand: "Schindler",
      }
      const url = editingId ? `/api/components/${editingId}` : "/api/components"
      const method = editingId ? "PUT" : "POST"
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (data.success) {
        toast.success(editingId ? "Componente actualizado" : "Componente creado")
        setDialogOpen(false)
        fetchComponents()
      } else {
        toast.error(data.message || "Error al guardar")
      }
    } catch {
      toast.error("Error al guardar componente")
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string, name: string) {
    if (!confirm(`¿Eliminar el componente "${name}"?`)) return
    try {
      const res = await fetch(`/api/components/${id}`, { method: "DELETE" })
      const data = await res.json()
      if (data.success) {
        toast.success("Componente eliminado")
        fetchComponents()
      } else {
        toast.error(data.message || "Error al eliminar")
      }
    } catch {
      toast.error("Error al eliminar componente")
    }
  }

  const filtered = components.filter((c) =>
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.model.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.sap_part_code.toLowerCase().includes(searchTerm.toLowerCase())
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Componentes</h1>
          <p className="text-sm text-slate-500 mt-1">
            Gestiona los componentes, criterios de mantenimiento y riesgos
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4 mr-2" />
          Nuevo Componente
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Box className="h-5 w-5 text-red-600" />
            Lista de Componentes
            {!loading && (
              <span className="text-sm font-normal text-slate-500">
                ({filtered.length} componentes)
              </span>
            )}
          </CardTitle>
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Buscar componente..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center py-8 text-slate-500">Cargando...</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              No se encontraron componentes
            </div>
          ) : (
            <div className="rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nombre</TableHead>
                    <TableHead>Modelo</TableHead>
                    <TableHead>Código SAP</TableHead>
                    <TableHead>Crítico</TableHead>
                    <TableHead>Costo Est.</TableHead>
                    <TableHead className="w-24">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((comp) => (
                    <TableRow key={comp.id}>
                      <TableCell className="font-medium">{comp.name}</TableCell>
                      <TableCell>{comp.model}</TableCell>
                      <TableCell className="text-xs font-mono">{comp.sap_part_code || "—"}</TableCell>
                      <TableCell>
                        {comp.is_critical ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                            <AlertTriangle className="h-3 w-3" />
                            Crítico
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">No</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        {comp.estimated_cost != null ? `S/ ${comp.estimated_cost.toFixed(2)}` : "—"}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => openEdit(comp)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(comp.id, comp.name)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? "Editar Componente" : "Nuevo Componente"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {/* Basic fields */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Nombre *</Label>
                <Input
                  value={form.name}
                  onChange={(e) => updateField("name", e.target.value)}
                  placeholder="Ej: Motor Principal"
                  className="h-9"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Modelo *</Label>
                <select
                  value={form.model}
                  onChange={(e) => updateField("model", e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                >
                  <option value="">Seleccionar modelo...</option>
                  {models.map((m) => (
                    <option key={m.id} value={m.description}>{m.description}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Código SAP</Label>
                <Input
                  value={form.sap_part_code}
                  onChange={(e) => updateField("sap_part_code", e.target.value)}
                  placeholder="Ej: MTR-001"
                  className="h-9"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Costo Estimado (S/)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.estimated_cost}
                  onChange={(e) => updateField("estimated_cost", e.target.value)}
                  placeholder="Ej: 1500.00"
                  className="h-9"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Descripción</Label>
              <Input
                value={form.description}
                onChange={(e) => updateField("description", e.target.value)}
                placeholder="Descripción del componente"
                className="h-9"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Funcionalidad</Label>
              <textarea
                value={form.functionality}
                onChange={(e) => updateField("functionality", e.target.value)}
                placeholder="Describe la funcionalidad del componente"
                rows={2}
                className="flex w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10 resize-none"
              />
            </div>

            {/* is_critical */}
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="is_critical"
                checked={form.is_critical}
                onChange={(e) => updateField("is_critical", e.target.checked)}
                className="rounded border-slate-300 text-red-600 focus:ring-red-500 h-4 w-4"
              />
              <Label htmlFor="is_critical" className="text-xs cursor-pointer">
                Componente crítico (requiere atención prioritaria)
              </Label>
            </div>

            {/* Maintenance Criteria */}
            <div className="border rounded-lg">
              <button
                type="button"
                onClick={() => setMcExpanded(!mcExpanded)}
                className="flex items-center gap-2 w-full px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-lg"
              >
                {mcExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                Criterio de Correctivo
              </button>
              {mcExpanded && (
                <div className="px-4 pb-4 space-y-3 border-t pt-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Descripción de Vida Útil</Label>
                    <Input
                      value={form.maintenance_criteria.standard_lifespan.description}
                      onChange={(e) => updateMc("standard_lifespan", { ...form.maintenance_criteria.standard_lifespan, description: e.target.value })}
                      placeholder="Ej: Vida útil estándar bajo condiciones normales"
                      className="h-9"
                    />
                  </div>

                  {/* Warning Signs */}
                  <div className="border rounded-lg p-3 space-y-2 bg-slate-50">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-700">Señales de Advertencia</span>
                      <Button variant="ghost" size="sm" onClick={addWarningSign} className="h-7 text-xs">
                        <Plus className="h-3 w-3 mr-1" />
                        Agregar
                      </Button>
                    </div>
                    {form.maintenance_criteria.warning_signs.length === 0 ? (
                      <p className="text-xs text-slate-400">No hay señales registradas</p>
                    ) : (
                      form.maintenance_criteria.warning_signs.map((sign: string, i: number) => (
                        <div key={i} className="flex items-center gap-2">
                          <Input
                            value={sign}
                            onChange={(e) => updateWarningSign(i, e.target.value)}
                            placeholder="Ej: Vibración excesiva"
                            className="h-8 text-sm flex-1"
                          />
                          <button
                            onClick={() => removeWarningSign(i)}
                            className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Risks */}
            <div className="border rounded-lg p-3 space-y-3">
              <span className="text-sm font-medium text-slate-700 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-yellow-600" />
                Riesgos
              </span>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.risks.electrical}
                    onChange={(e) => setForm((prev) => ({ ...prev, risks: { ...prev.risks, electrical: e.target.checked } }))}
                    className="rounded border-slate-300 text-red-600 focus:ring-red-500 h-4 w-4"
                  />
                  Eléctrico
                </label>
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.risks.mechanical}
                    onChange={(e) => setForm((prev) => ({ ...prev, risks: { ...prev.risks, mechanical: e.target.checked } }))}
                    className="rounded border-slate-300 text-red-600 focus:ring-red-500 h-4 w-4"
                  />
                  Mecánico
                </label>
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.risks.fire}
                    onChange={(e) => setForm((prev) => ({ ...prev, risks: { ...prev.risks, fire: e.target.checked } }))}
                    className="rounded border-slate-300 text-red-600 focus:ring-red-500 h-4 w-4"
                  />
                  Incendio
                </label>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Descripción de Riesgos</Label>
                <textarea
                  value={form.risks.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, risks: { ...prev.risks, description: e.target.value } }))}
                  placeholder="Describe los riesgos asociados al componente"
                  rows={2}
                  className="flex w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10 resize-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <Button variant="ghost" size="sm" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button size="sm" onClick={handleSave} disabled={saving}>
                {saving ? "Guardando..." : editingId ? "Guardar Cambios" : "Crear Componente"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
