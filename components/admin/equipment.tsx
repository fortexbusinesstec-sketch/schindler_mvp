"use client"

import { useState, useEffect } from "react"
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
  Wrench,
  Search,
  Box,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  Clock,
  XCircle,
  Plus,
  Trash2,
  Pencil,
} from "lucide-react"
import { toast } from "sonner"

interface Component {
  id: string
  equipment_id: string
  component_id: string
  installation_date: string
  current_status: string
  remaining_life_months: number | null
  last_inspection_date: string
  component_name: string
  component_model: string
  sap_part_code: string
  component_description: string
}

interface Equipment {
  id: string
  code_sap_equipment: string
  fabric_code: string
  cost_center_id: string
  type_equipment_id: string
  model_id: string
  operation_mode_id: string
  environment_id: string
  control_type_id: string
  capacity_kg: number | null
  speed_ms: number | null
  stops: number | null
  accesses: number | null
  floors: number | null
  basements: number | null
  status: string
  type_description: string
  model_description: string
  cost_center_name: string
  client_id: string
  client_name: string
  components: Component[]
}

interface Client {
  id: string
  name: string
}

interface AvailableComponent {
  id: string
  name: string
  model: string
  sap_part_code: string
}

function statusIcon(status: string) {
  switch (status) {
    case "OK": return <CheckCircle2 className="h-4 w-4 text-green-600" />
    case "WORN": return <AlertTriangle className="h-4 w-4 text-yellow-600" />
    case "CRITICAL": return <XCircle className="h-4 w-4 text-red-600" />
    case "REPLACED": return <Clock className="h-4 w-4 text-blue-600" />
    default: return <Box className="h-4 w-4 text-slate-400" />
  }
}

function statusText(status: string) {
  switch (status) {
    case "OK": return "Bueno"
    case "WORN": return "Desgastado"
    case "CRITICAL": return "Crítico"
    case "REPLACED": return "Reemplazado"
    default: return status
  }
}

function statusColor(status: string) {
  switch (status) {
    case "OK": return "bg-green-100 text-green-700"
    case "WORN": return "bg-yellow-100 text-yellow-700"
    case "CRITICAL": return "bg-red-100 text-red-700"
    case "REPLACED": return "bg-blue-100 text-blue-700"
    default: return "bg-slate-100 text-slate-700"
  }
}

export function EquipmentView() {
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [selectedClientId, setSelectedClientId] = useState("")
  const [selectedCostCenterId, setSelectedCostCenterId] = useState("")
  const [costCenters, setCostCenters] = useState<{ id: string; name: string; client_id: string }[]>([])
  const [expandedEquipment, setExpandedEquipment] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [loading, setLoading] = useState(true)

  const [manageDialogEquipment, setManageDialogEquipment] = useState<string | null>(null)
  const [availableComponents, setAvailableComponents] = useState<AvailableComponent[]>([])
  const [editingComponentId, setEditingComponentId] = useState<string | null>(null)
  const [copyFromEquipmentId, setCopyFromEquipmentId] = useState("")
  const [inlineEditId, setInlineEditId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState({
    installation_date: "",
    current_status: "OK",
    remaining_life_months: "",
    last_inspection_date: "",
  })

  async function fetchEquipment(clientId: string, costCenterId: string) {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (costCenterId) params.set("cost_center_id", costCenterId)
      else if (clientId) params.set("client_id", clientId)

      const res = await fetch(`/api/equipment/list?${params.toString()}`)
      const data = await res.json()
      if (data.success) {
        setEquipment(data.data.equipment)
        setClients(data.data.clients)
      }
    } catch {
      // silent
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchEquipment("", "")
  }, [])

  useEffect(() => {
    if (!selectedClientId) {
      setCostCenters([])
      setSelectedCostCenterId("")
      fetchEquipment("", "")
      return
    }

    async function loadCostCenters() {
      try {
        const res = await fetch(`/api/clients/${selectedClientId}`)
        const data = await res.json()
        if (data.success) {
          setCostCenters(
            data.data.cost_centers.map((cc: any) => ({
              id: cc.id,
              name: cc.name,
              client_id: selectedClientId,
            }))
          )
        }
      } catch {
        // silent
      }
    }

    setSelectedCostCenterId("")
    loadCostCenters()
    fetchEquipment(selectedClientId, "")
  }, [selectedClientId])

  useEffect(() => {
    fetchEquipment(selectedClientId, selectedCostCenterId)
  }, [selectedCostCenterId])

  async function openManageComponents(equipmentId: string, componentToEdit?: Component) {
    setManageDialogEquipment(equipmentId)
    setCopyFromEquipmentId("")
    try {
      const res = await fetch("/api/components")
      const data = await res.json()
      if (data.success) {
        setAvailableComponents(data.data.components)
      }
    } catch {
      toast.error("Error al cargar componentes")
    }
    if (componentToEdit) {
      setEditingComponentId(componentToEdit.id)
      setEditForm({
        installation_date: componentToEdit.installation_date || "",
        current_status: componentToEdit.current_status || "OK",
        remaining_life_months: componentToEdit.remaining_life_months?.toString() ?? "",
        last_inspection_date: componentToEdit.last_inspection_date || "",
      })
    } else {
      setEditingComponentId(null)
    }
  }

  const currentEquipment = equipment.find((eq) => eq.id === manageDialogEquipment)
  const linkedComponentIds = new Set(currentEquipment?.components.map((c) => c.component_id) ?? [])

  async function handleAddComponent(componentId: string) {
    if (!manageDialogEquipment) return
    try {
      const res = await fetch("/api/equipment-components", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ equipment_id: manageDialogEquipment, component_id: componentId }),
      })
      const data = await res.json()
      if (data.success) {
        toast.success("Componente vinculado")
        fetchEquipment(selectedClientId, selectedCostCenterId)
      } else {
        toast.error(data.message || "Error al vincular")
      }
    } catch {
      toast.error("Error al vincular componente")
    }
  }

  async function handleCopyComponents() {
    if (!copyFromEquipmentId || !manageDialogEquipment) return
    const source = equipment.find((eq) => eq.id === copyFromEquipmentId)
    if (!source || source.components.length === 0) {
      toast.error("El equipo seleccionado no tiene componentes")
      return
    }
    let copied = 0
    for (const comp of source.components) {
      if (linkedComponentIds.has(comp.component_id)) continue
      try {
        const res = await fetch("/api/equipment-components", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            equipment_id: manageDialogEquipment,
            component_id: comp.component_id,
            installation_date: comp.installation_date || null,
            current_status: comp.current_status || "OK",
            remaining_life_months: comp.remaining_life_months ?? null,
            last_inspection_date: comp.last_inspection_date || null,
          }),
        })
        const data = await res.json()
        if (data.success) copied++
      } catch {
        // silent
      }
    }
    if (copied > 0) {
      toast.success(`${copied} componente(s) copiado(s) desde ${source.code_sap_equipment}`)
      setCopyFromEquipmentId("")
      fetchEquipment(selectedClientId, selectedCostCenterId)
    } else {
      toast.info("No se copiaron componentes nuevos (ya estaban vinculados)")
    }
  }

  async function handleRemoveComponent(ecId: string) {
    if (!confirm("¿Remover este componente del equipo?")) return
    try {
      const res = await fetch(`/api/equipment-components?id=${ecId}`, { method: "DELETE" })
      const data = await res.json()
      if (data.success) {
        toast.success("Componente removido")
        fetchEquipment(selectedClientId, selectedCostCenterId)
      } else {
        toast.error(data.message || "Error al remover")
      }
    } catch {
      toast.error("Error al remover componente")
    }
  }

  async function handleSaveEdit() {
    if (!editingComponentId) return
    try {
      const res = await fetch("/api/equipment-components", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingComponentId,
          installation_date: editForm.installation_date || null,
          current_status: editForm.current_status,
          remaining_life_months: editForm.remaining_life_months ? Number(editForm.remaining_life_months) : null,
          last_inspection_date: editForm.last_inspection_date || null,
        }),
      })
      const data = await res.json()
      if (data.success) {
        toast.success("Componente actualizado")
        setEditingComponentId(null)
        fetchEquipment(selectedClientId, selectedCostCenterId)
      } else {
        toast.error(data.message || "Error al actualizar")
      }
    } catch {
      toast.error("Error al actualizar componente")
    }
  }

  const filteredEquipment = equipment.filter((eq) =>
    eq.code_sap_equipment.toLowerCase().includes(searchTerm.toLowerCase()) ||
    eq.type_description.toLowerCase().includes(searchTerm.toLowerCase()) ||
    eq.model_description.toLowerCase().includes(searchTerm.toLowerCase()) ||
    eq.cost_center_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    eq.client_name.toLowerCase().includes(searchTerm.toLowerCase())
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Equipos</h1>
          <p className="text-sm text-slate-500 mt-1">
            Visualiza equipos por cliente y centro de costo, con sus componentes asociados
          </p>
        </div>
        <Wrench className="h-8 w-8 text-red-600" />
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Cliente</Label>
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
              >
                <option value="">Todos los clientes</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Centro de Costo</Label>
              <select
                value={selectedCostCenterId}
                onChange={(e) => setSelectedCostCenterId(e.target.value)}
                disabled={!selectedClientId}
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10 disabled:opacity-50"
              >
                <option value="">Todos los centros</option>
                {costCenters.map((cc) => (
                  <option key={cc.id} value={cc.id}>{cc.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Buscar</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Código, tipo, modelo..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 h-9"
                />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Equipment Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Wrench className="h-5 w-5 text-red-600" />
            Lista de Equipos
            {!loading && (
              <span className="text-sm font-normal text-slate-500">
                ({filteredEquipment.length} equipos)
              </span>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center py-8 text-slate-500">Cargando...</div>
          ) : filteredEquipment.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              No se encontraron equipos
            </div>
          ) : (
            <div className="rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8"></TableHead>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Centro de Costo</TableHead>
                    <TableHead>Código SAP</TableHead>
                    <TableHead>Tipo / Modelo</TableHead>
                    <TableHead>Componentes</TableHead>
                    <TableHead>Estado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredEquipment.map((eq) => (
                    <>
                      <TableRow
                        key={eq.id}
                        className="cursor-pointer hover:bg-slate-50"
                        onClick={() => setExpandedEquipment(expandedEquipment === eq.id ? null : eq.id)}
                      >
                        <TableCell>
                          {expandedEquipment === eq.id ? (
                            <ChevronDown className="h-4 w-4 text-slate-400" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-slate-400" />
                          )}
                        </TableCell>
                        <TableCell className="font-medium">{eq.client_name}</TableCell>
                        <TableCell>{eq.cost_center_name}</TableCell>
                        <TableCell>{eq.code_sap_equipment}</TableCell>
                        <TableCell>
                          {eq.type_description} · {eq.model_description}
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                            <Box className="h-3 w-3" />
                            {eq.components.length}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${
                              eq.status === "OPERATIVO"
                                ? "bg-green-100 text-green-700"
                                : "bg-yellow-100 text-yellow-700"
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${
                              eq.status === "OPERATIVO" ? "bg-green-500" : "bg-yellow-500"
                            }`} />
                            {eq.status === "OPERATIVO" ? "Operativo" : eq.status}
                          </span>
                        </TableCell>
                      </TableRow>
                      {expandedEquipment === eq.id && (
                        <TableRow key={`${eq.id}-components`}>
                          <TableCell colSpan={7} className="bg-slate-50 p-0">
                            <div className="px-6 py-4 space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                                  Componentes
                                </span>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openManageComponents(eq.id)}
                                >
                                  <Plus className="h-3.5 w-3.5 mr-1" />
                                  Gestionar Componentes
                                </Button>
                              </div>
                              {eq.components.length === 0 ? (
                                <div className="text-sm text-slate-500">
                                  Este equipo no tiene componentes registrados
                                </div>
                              ) : (
                                <div className="grid grid-cols-1 gap-2">
                                  {eq.components.map((comp) => (
                                    inlineEditId === comp.id ? (
                                      <div key={comp.id} className="p-3 bg-white rounded-lg border space-y-3">
                                        <div className="flex items-center justify-between">
                                          <span className="font-medium text-sm text-slate-900">
                                            {comp.component_name}
                                          </span>
                                          <button
                                            onClick={() => setInlineEditId(null)}
                                            className="text-slate-400 hover:text-slate-600"
                                          >
                                            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
                                          </button>
                                        </div>
                                        <div className="grid grid-cols-2 gap-3">
                                          <div className="space-y-1.5">
                                            <Label className="text-xs">Fecha Instalación</Label>
                                            <Input
                                              type="date"
                                              value={editForm.installation_date}
                                              onChange={(e) => setEditForm({ ...editForm, installation_date: e.target.value })}
                                              className="h-9"
                                            />
                                          </div>
                                          <div className="space-y-1.5">
                                            <Label className="text-xs">Estado</Label>
                                            <select
                                              value={editForm.current_status}
                                              onChange={(e) => setEditForm({ ...editForm, current_status: e.target.value })}
                                              className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                                            >
                                              <option value="OK">Bueno</option>
                                              <option value="WORN">Desgastado</option>
                                              <option value="CRITICAL">Crítico</option>
                                              <option value="REPLACED">Reemplazado</option>
                                            </select>
                                          </div>
                                          <div className="space-y-1.5">
                                            <Label className="text-xs">Vida Restante (meses)</Label>
                                            <Input
                                              type="number"
                                              value={editForm.remaining_life_months}
                                              onChange={(e) => setEditForm({ ...editForm, remaining_life_months: e.target.value })}
                                              placeholder="Ej: 24"
                                              className="h-9"
                                            />
                                          </div>
                                          <div className="space-y-1.5">
                                            <Label className="text-xs">Última Inspección</Label>
                                            <Input
                                              type="date"
                                              value={editForm.last_inspection_date}
                                              onChange={(e) => setEditForm({ ...editForm, last_inspection_date: e.target.value })}
                                              className="h-9"
                                            />
                                          </div>
                                        </div>
                                        <div className="flex justify-end gap-2 pt-1">
                                          <Button variant="ghost" size="sm" onClick={() => setInlineEditId(null)}>
                                            Cancelar
                                          </Button>
                                          <Button size="sm" onClick={async () => {
                                            try {
                                              const res = await fetch("/api/equipment-components", {
                                                method: "PUT",
                                                headers: { "Content-Type": "application/json" },
                                                body: JSON.stringify({
                                                  id: comp.id,
                                                  installation_date: editForm.installation_date || null,
                                                  current_status: editForm.current_status,
                                                  remaining_life_months: editForm.remaining_life_months ? Number(editForm.remaining_life_months) : null,
                                                  last_inspection_date: editForm.last_inspection_date || null,
                                                }),
                                              })
                                              const data = await res.json()
                                              if (data.success) {
                                                toast.success("Componente actualizado")
                                                setInlineEditId(null)
                                                fetchEquipment(selectedClientId, selectedCostCenterId)
                                              } else {
                                                toast.error(data.message || "Error al actualizar")
                                              }
                                            } catch {
                                              toast.error("Error al actualizar componente")
                                            }
                                          }}>
                                            Guardar
                                          </Button>
                                        </div>
                                      </div>
                                    ) : (
                                      <div
                                        key={comp.id}
                                        className="flex items-center justify-between p-3 bg-white rounded-lg border text-sm"
                                      >
                                        <div className="flex items-center gap-3 min-w-0">
                                          {statusIcon(comp.current_status)}
                                          <div className="min-w-0">
                                            <span className="font-medium text-slate-900">
                                              {comp.component_name}
                                            </span>
                                            {comp.sap_part_code && (
                                              <span className="text-slate-500 ml-2 text-xs">
                                                {comp.sap_part_code}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                        <div className="flex items-center gap-3 shrink-0">
                                          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${statusColor(comp.current_status)}`}>
                                            {statusText(comp.current_status)}
                                          </span>
                                          {comp.remaining_life_months !== null && (
                                            <span className="text-xs text-slate-500">
                                              {comp.remaining_life_months} meses
                                            </span>
                                          )}
                                          <button
                                            onClick={() => {
                                              setInlineEditId(comp.id)
                                              setEditForm({
                                                installation_date: comp.installation_date || "",
                                                current_status: comp.current_status || "OK",
                                                remaining_life_months: comp.remaining_life_months?.toString() ?? "",
                                                last_inspection_date: comp.last_inspection_date || "",
                                              })
                                            }}
                                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                                          >
                                            <Pencil className="h-3.5 w-3.5" />
                                          </button>
                                          <button
                                            onClick={() => handleRemoveComponent(comp.id)}
                                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </button>
                                        </div>
                                      </div>
                                    )
                                  ))}
                                </div>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Manage Components Dialog */}
      <Dialog open={manageDialogEquipment !== null} onOpenChange={(open) => { if (!open) { setManageDialogEquipment(null); setEditingComponentId(null) } }}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Gestionar Componentes
              {currentEquipment && (
                <span className="text-sm font-normal text-slate-500 ml-2">
                  — {currentEquipment.code_sap_equipment}
                </span>
              )}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {/* Copy from another equipment */}
            {currentEquipment && (
              <div className="flex items-end gap-3">
                <div className="space-y-1.5 flex-1">
                  <Label className="text-xs">Copiar componentes desde otro equipo</Label>
                  <select
                    value={copyFromEquipmentId}
                    onChange={(e) => setCopyFromEquipmentId(e.target.value)}
                    className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                  >
                    <option value="">Seleccionar equipo...</option>
                    {equipment
                      .filter((eq) => eq.id !== currentEquipment.id && eq.client_id === currentEquipment.client_id)
                      .map((eq) => (
                        <option key={eq.id} value={eq.id}>
                          {eq.code_sap_equipment} — {eq.cost_center_name} ({eq.components.length} cmp)
                        </option>
                      ))
                    }
                  </select>
                </div>
                <Button
                  size="sm"
                  className="h-9"
                  disabled={!copyFromEquipmentId}
                  onClick={handleCopyComponents}
                >
                  Copiar
                </Button>
              </div>
            )}

            <div className="border rounded-lg divide-y">
              {availableComponents.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-slate-500">
                  No hay componentes disponibles. Crea componentes primero en la sección Componentes.
                </div>
              ) : (
                availableComponents.map((ac) => {
                  const isLinked = linkedComponentIds.has(ac.id)
                  return (
                    <div key={ac.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                      <div>
                        <span className="font-medium text-slate-900">{ac.name}</span>
                        <span className="text-slate-500 ml-2 text-xs">{ac.model}</span>
                        {ac.sap_part_code && (
                          <span className="text-slate-400 ml-2 text-xs font-mono">{ac.sap_part_code}</span>
                        )}
                      </div>
                      <Button
                        variant={isLinked ? "ghost" : "outline"}
                        size="sm"
                        className="h-8 text-xs"
                        disabled={isLinked}
                        onClick={() => handleAddComponent(ac.id)}
                      >
                        {isLinked ? "Vinculado" : "Vincular"}
                      </Button>
                    </div>
                  )
                })
              )}
            </div>

            {/* Edit linked component */}
            {editingComponentId && (
              <div className="border rounded-lg p-4 space-y-3 bg-slate-50">
                <span className="text-sm font-medium text-slate-700">Editar Componente Vinculado</span>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Fecha de Instalación</Label>
                    <Input
                      type="date"
                      value={editForm.installation_date}
                      onChange={(e) => setEditForm({ ...editForm, installation_date: e.target.value })}
                      className="h-9"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Estado Actual</Label>
                    <select
                      value={editForm.current_status}
                      onChange={(e) => setEditForm({ ...editForm, current_status: e.target.value })}
                      className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                    >
                      <option value="OK">Bueno</option>
                      <option value="WORN">Desgastado</option>
                      <option value="CRITICAL">Crítico</option>
                      <option value="REPLACED">Reemplazado</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Vida Útil Restante (meses)</Label>
                    <Input
                      type="number"
                      value={editForm.remaining_life_months}
                      onChange={(e) => setEditForm({ ...editForm, remaining_life_months: e.target.value })}
                      placeholder="Ej: 24"
                      className="h-9"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Última Inspección</Label>
                    <Input
                      type="date"
                      value={editForm.last_inspection_date}
                      onChange={(e) => setEditForm({ ...editForm, last_inspection_date: e.target.value })}
                      className="h-9"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <Button variant="ghost" size="sm" onClick={() => setEditingComponentId(null)}>
                    Cancelar
                  </Button>
                  <Button size="sm" onClick={handleSaveEdit}>
                    Guardar
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
