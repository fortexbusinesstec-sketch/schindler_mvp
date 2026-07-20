"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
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
  Building2,
  Plus,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Check,
  Search,
  Wrench,
  MapPin,
  Info,
  X,
  ChevronDown,
  ChevronRight as ChevronRightIcon,
} from "lucide-react"
import { toast } from "sonner"

interface CostCenter {
  name: string
  address: string
  district: string
  contact_phone: string
}

interface Client {
  id: string
  name: string
  billing_address: string
  billing_email: string
  status: string
  cost_center_count: number
}

interface Equipment {
  id: string
  code_sap_equipment: string
  fabric_code: string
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
  operation_mode_description: string
  environment_description: string
  control_type_description: string
}

interface ClientDetail {
  id: string
  name: string
  billing_address: string
  billing_email: string
  status: string
  cost_centers: {
    id: string
    name: string
    address: string
    district: string
    contact_phone: string
    equipment: Equipment[]
  }[]
}

interface ClientsListProps {
  clients: Client[]
}

export function ClientsList({ clients }: ClientsListProps) {
  const router = useRouter()
  const [searchTerm, setSearchTerm] = useState("")
  const [isWizardOpen, setIsWizardOpen] = useState(false)
  const [step, setStep] = useState(0)
  const [loading, setLoading] = useState(false)

  const [form, setForm] = useState({
    name: "",
    billing_address: "",
    billing_email: "",
  })

  const [hasCostCenters, setHasCostCenters] = useState<boolean | null>(null)
  const [costCenters, setCostCenters] = useState<CostCenter[]>([
    { name: "", address: "", district: "", contact_phone: "" },
  ])

  const [selectedClientId, setSelectedClientId] = useState<string | null>(null)
  const [clientDetail, setClientDetail] = useState<ClientDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [expandedCostCenter, setExpandedCostCenter] = useState<string | null>(null)
  const [addingEquipmentTo, setAddingEquipmentTo] = useState<string | null>(null)
  const [editingClient, setEditingClient] = useState(false)
  const [editForm, setEditForm] = useState({ name: "", billing_address: "", billing_email: "" })
  const [savingEdit, setSavingEdit] = useState(false)
  const [addingCostCenter, setAddingCostCenter] = useState(false)
  const [newCostCenterForm, setNewCostCenterForm] = useState({
    name: "",
    address: "",
    district: "",
    contact_phone: "",
  })
  const [savingCostCenter, setSavingCostCenter] = useState(false)
  const [editingCostCenterId, setEditingCostCenterId] = useState<string | null>(null)
  const [editingCostCenterForm, setEditingCostCenterForm] = useState({
    name: "",
    address: "",
    district: "",
    contact_phone: "",
  })
  const [savingCostCenterEdit, setSavingCostCenterEdit] = useState(false)
  const [equipmentTypes, setEquipmentTypes] = useState<{ id: string; description: string }[]>([])
  const [equipmentModels, setEquipmentModels] = useState<{ id: string; description: string }[]>([])
  const [operationModes, setOperationModes] = useState<{ id: string; description: string }[]>([])
  const [environments, setEnvironments] = useState<{ id: string; description: string }[]>([])
  const [controlTypes, setControlTypes] = useState<{ id: string; description: string }[]>([])
  const [equipmentForm, setEquipmentForm] = useState({
    code_sap_equipment: "",
    fabric_code: "",
    type_equipment_id: "",
    model_id: "",
    operation_mode_id: "",
    environment_id: "",
    control_type_id: "",
    capacity_kg: "",
    speed_ms: "",
    stops: "",
    accesses: "",
    floors: "",
    basements: "",
    status: "OPERATIVO",
  })
  const [savingEquipment, setSavingEquipment] = useState(false)
  const [editingEquipmentId, setEditingEquipmentId] = useState<string | null>(null)
  const [equipmentEditForm, setEquipmentEditForm] = useState({
    code_sap_equipment: "",
    fabric_code: "",
    type_equipment_id: "",
    model_id: "",
    operation_mode_id: "",
    environment_id: "",
    control_type_id: "",
    capacity_kg: "",
    speed_ms: "",
    stops: "",
    accesses: "",
    floors: "",
    basements: "",
    status: "OPERATIVO",
  })
  const [savingEquipmentEdit, setSavingEquipmentEdit] = useState(false)

  const filteredClients = clients.filter((client) =>
    client.name.toLowerCase().includes(searchTerm.toLowerCase())
  )

  function resetWizard() {
    setStep(0)
    setForm({ name: "", billing_address: "", billing_email: "" })
    setHasCostCenters(null)
    setCostCenters([{ name: "", address: "", district: "", contact_phone: "" }])
    setIsWizardOpen(false)
    setLoading(false)
  }

  function addCostCenter() {
    setCostCenters([...costCenters, { name: "", address: "", district: "", contact_phone: "" }])
  }

  function removeCostCenter(index: number) {
    setCostCenters(costCenters.filter((_, i) => i !== index))
  }

  function updateCostCenter(index: number, field: keyof CostCenter, value: string) {
    const updated = [...costCenters]
    updated[index][field] = value
    setCostCenters(updated)
  }

  function canGoNext(): boolean {
    if (step === 0) return form.name.trim().length > 0 && form.billing_address.trim().length > 0
    if (step === 1) return hasCostCenters !== null
    if (step === 2) return costCenters.every((cc) => cc.name.trim().length > 0 && cc.address.trim().length > 0)
    return true
  }

  async function handleSubmit() {
    setLoading(true)
    try {
      const body: any = {
        name: form.name.trim(),
        billing_address: form.billing_address.trim(),
        billing_email: form.billing_email.trim(),
      }

      if (hasCostCenters) {
        body.cost_centers = costCenters.map((cc) => ({
          name: cc.name.trim(),
          address: cc.address.trim(),
          district: cc.district.trim(),
          contact_phone: cc.contact_phone.trim(),
        }))
      }

      const res = await fetch("/api/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })

      const data = await res.json()

      if (data.success) {
        toast.success("Cliente creado exitosamente")
        resetWizard()
        setTimeout(() => router.refresh(), 500)
      } else {
        toast.error(data.message || "Error al crear cliente")
      }
    } catch {
      toast.error("Error al crear cliente")
    } finally {
      setLoading(false)
    }
  }

  async function openDetail(clientId: string) {
    setSelectedClientId(clientId)
    setLoadingDetail(true)
    setClientDetail(null)
    setExpandedCostCenter(null)
    setAddingEquipmentTo(null)
    setEditingClient(false)
    setAddingCostCenter(false)
    setEditingCostCenterId(null)
    try {
      const res = await fetch(`/api/clients/${clientId}`)
      const data = await res.json()
      if (data.success) {
        setClientDetail(data.data)
      } else {
        toast.error("Error al cargar detalle del cliente")
      }
    } catch {
      toast.error("Error al cargar detalle del cliente")
    } finally {
      setLoadingDetail(false)
    }
  }

  function closeDetail() {
    setSelectedClientId(null)
    setClientDetail(null)
    setExpandedCostCenter(null)
    setAddingEquipmentTo(null)
  }

  async function openEquipmentForm(costCenterId: string) {
    setAddingEquipmentTo(costCenterId)
    setEquipmentForm({
      code_sap_equipment: "",
      fabric_code: "",
      type_equipment_id: "",
      model_id: "",
      operation_mode_id: "",
      environment_id: "",
      control_type_id: "",
      capacity_kg: "",
      speed_ms: "",
      stops: "",
      accesses: "",
      floors: "",
      basements: "",
      status: "OPERATIVO",
    })
    try {
      const res = await fetch("/api/equipment")
      const data = await res.json()
      if (data.success) {
        setEquipmentTypes(data.data.types)
        setEquipmentModels(data.data.models)
        setOperationModes(data.data.operation_modes)
        setEnvironments(data.data.environments)
        setControlTypes(data.data.control_types)
      }
    } catch {
      toast.error("Error al cargar datos de equipos")
    }
  }

  async function saveEquipment() {
    if (!equipmentForm.code_sap_equipment || !equipmentForm.type_equipment_id || !equipmentForm.model_id) {
      toast.error("Completa los campos requeridos")
      return
    }
    setSavingEquipment(true)
    try {
      const res = await fetch("/api/equipment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cost_center_id: addingEquipmentTo,
          code_sap_equipment: equipmentForm.code_sap_equipment,
          fabric_code: equipmentForm.fabric_code,
          type_equipment_id: equipmentForm.type_equipment_id,
          model_id: equipmentForm.model_id,
          operation_mode_id: equipmentForm.operation_mode_id || null,
          environment_id: equipmentForm.environment_id || null,
          control_type_id: equipmentForm.control_type_id || null,
          capacity_kg: equipmentForm.capacity_kg ? Number(equipmentForm.capacity_kg) : null,
          speed_ms: equipmentForm.speed_ms ? Number(equipmentForm.speed_ms) : null,
          stops: equipmentForm.stops ? Number(equipmentForm.stops) : null,
          accesses: equipmentForm.accesses ? Number(equipmentForm.accesses) : null,
          floors: equipmentForm.floors ? Number(equipmentForm.floors) : null,
          basements: equipmentForm.basements ? Number(equipmentForm.basements) : null,
          status: equipmentForm.status,
        }),
      })
      const data = await res.json()
      if (data.success) {
        toast.success("Equipo agregado exitosamente")
        setAddingEquipmentTo(null)
        if (selectedClientId) openDetail(selectedClientId)
      } else {
        toast.error(data.message || "Error al crear equipo")
      }
    } catch {
      toast.error("Error al crear equipo")
    } finally {
      setSavingEquipment(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Clientes</h1>
          <p className="text-sm text-slate-500 mt-1">
            Gestiona los clientes y sus centros de costo
          </p>
        </div>
        <Button onClick={() => setIsWizardOpen(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Nuevo Cliente
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Building2 className="h-5 w-5 text-red-600" />
              Lista de Clientes
            </CardTitle>
            <span className="text-sm text-slate-500">
              {filteredClients.length} clientes
            </span>
          </div>
        </CardHeader>
        <CardContent>
          <div className="relative max-w-sm mb-6">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Buscar cliente..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Dirección</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Centros de Costo</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredClients.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-slate-500">
                      No se encontraron clientes
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredClients.map((client) => (
                    <TableRow
                      key={client.id}
                      className="cursor-pointer hover:bg-slate-50"
                      onClick={() => openDetail(client.id)}
                    >
                      <TableCell className="font-medium">{client.name}</TableCell>
                      <TableCell className="max-w-xs truncate">{client.billing_address}</TableCell>
                      <TableCell>{client.billing_email || "—"}</TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 text-sm text-red-600 font-medium">
                          <Building2 className="h-4 w-4" />
                          {client.cost_center_count}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex items-center gap-1.5 ${
                            client.status === "ACTIVO" ? "text-green-700" : "text-slate-400"
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              client.status === "ACTIVO" ? "bg-green-500" : "bg-slate-300"
                            }`}
                          />
                          {client.status === "ACTIVO" ? "Activo" : "Inactivo"}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Create Client Wizard */}
      <Dialog open={isWizardOpen} onOpenChange={(open) => !open && resetWizard()}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {step === 0 && "Información del Cliente"}
              {step === 1 && "Centros de Costo"}
              {step === 2 && "Detalles de Centros de Costo"}
            </DialogTitle>
          </DialogHeader>

          <div className="flex gap-1 mb-6">
            {[0, 1, 2].map((s) => (
              <div
                key={s}
                className={`flex-1 h-1.5 rounded-full transition-colors ${
                  s <= step ? "bg-red-600" : "bg-slate-200"
                }`}
              />
            ))}
          </div>

          {step === 0 && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Nombre del Cliente *</Label>
                <Input
                  id="name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ej: Inmobiliaria del Sur S.A."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="address">Dirección de Facturación *</Label>
                <Input
                  id="address"
                  value={form.billing_address}
                  onChange={(e) => setForm({ ...form, billing_address: e.target.value })}
                  placeholder="Ej: Av. Principal 1234"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email de Facturación</Label>
                <Input
                  id="email"
                  type="email"
                  value={form.billing_email}
                  onChange={(e) => setForm({ ...form, billing_email: e.target.value })}
                  placeholder="Ej: facturacion@cliente.com"
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600">
                ¿Este cliente tiene uno o más centros de costo?
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setHasCostCenters(true)}
                  className={`flex-1 p-4 rounded-xl border-2 text-center transition-all ${
                    hasCostCenters === true
                      ? "border-red-600 bg-red-50 text-red-700"
                      : "border-slate-200 hover:border-slate-300 text-slate-600"
                  }`}
                >
                  <Building2 className="h-6 w-6 mx-auto mb-2" />
                  <span className="font-medium">Sí, tiene centros de costo</span>
                </button>
                <button
                  onClick={() => setHasCostCenters(false)}
                  className={`flex-1 p-4 rounded-xl border-2 text-center transition-all ${
                    hasCostCenters === false
                      ? "border-red-600 bg-red-50 text-red-700"
                      : "border-slate-200 hover:border-slate-300 text-slate-600"
                  }`}
                >
                  <Check className="h-6 w-6 mx-auto mb-2" />
                  <span className="font-medium">No, solo facturación</span>
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600">
                Agrega los centros de costo para este cliente.
              </p>
              {costCenters.map((cc, i) => (
                <div key={i} className="p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-700">
                      Centro de Costo #{i + 1}
                    </span>
                    {costCenters.length > 1 && (
                      <button
                        onClick={() => removeCostCenter(i)}
                        className="text-red-500 hover:text-red-700 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Nombre *</Label>
                      <Input
                        value={cc.name}
                        onChange={(e) => updateCostCenter(i, "name", e.target.value)}
                        placeholder="Ej: Sucursal Centro"
                        className="h-9"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Dirección *</Label>
                      <Input
                        value={cc.address}
                        onChange={(e) => updateCostCenter(i, "address", e.target.value)}
                        placeholder="Ej: Calle 45 #67-89"
                        className="h-9"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Distrito</Label>
                      <Input
                        value={cc.district}
                        onChange={(e) => updateCostCenter(i, "district", e.target.value)}
                        placeholder="Ej: Miraflores"
                        className="h-9"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Teléfono</Label>
                      <Input
                        value={cc.contact_phone}
                        onChange={(e) => updateCostCenter(i, "contact_phone", e.target.value)}
                        placeholder="Ej: +51 999 888 777"
                        className="h-9"
                      />
                    </div>
                  </div>
                </div>
              ))}
              <Button variant="outline" onClick={addCostCenter} className="w-full">
                <Plus className="h-4 w-4 mr-2" />
                Agregar otro centro de costo
              </Button>
            </div>
          )}

          <div className="flex justify-between pt-4 border-t">
            <Button variant="ghost" onClick={() => setStep(step - 1)} disabled={step === 0}>
              <ChevronLeft className="h-4 w-4 mr-1" />
              Atrás
            </Button>
            {step < 2 ? (
              <Button onClick={() => setStep(step + 1)} disabled={!canGoNext()}>
                Siguiente
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            ) : (
              <Button onClick={handleSubmit} disabled={!canGoNext() || loading}>
                {loading ? "Guardando..." : "Finalizar"}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Client Detail Dialog */}
      <Dialog open={!!selectedClientId} onOpenChange={(open) => !open && closeDetail()}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-red-600" />
              Detalle del Cliente
            </DialogTitle>
          </DialogHeader>

          {loadingDetail ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600" />
            </div>
          ) : clientDetail ? (
            <div className="space-y-6">
              {/* Client Info */}
              <div className="bg-slate-50 rounded-xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-lg font-semibold text-slate-900">
                    {editingClient ? "Editar Cliente" : clientDetail.name}
                  </h3>
                  <div className="flex gap-2">
                    {editingClient ? (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => { setEditingClient(false); setEditForm({ name: "", billing_address: "", billing_email: "" }) }}
                        >
                          Cancelar
                        </Button>
                        <Button
                          size="sm"
                          disabled={savingEdit || !editForm.name.trim() || !editForm.billing_address.trim()}
                          onClick={async () => {
                            setSavingEdit(true)
                            try {
                              const res = await fetch(`/api/clients/${clientDetail.id}`, {
                                method: "PUT",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify(editForm),
                              })
                              const data = await res.json()
                              if (data.success) {
                                toast.success("Cliente actualizado")
                                setEditingClient(false)
                                router.refresh()
                                if (selectedClientId) openDetail(selectedClientId)
                              } else {
                                toast.error(data.message || "Error al actualizar")
                              }
                            } catch {
                              toast.error("Error al actualizar cliente")
                            } finally {
                              setSavingEdit(false)
                            }
                          }}
                        >
                          {savingEdit ? "Guardando..." : "Guardar"}
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditForm({
                            name: clientDetail.name,
                            billing_address: clientDetail.billing_address,
                            billing_email: clientDetail.billing_email,
                          })
                          setEditingClient(true)
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5 mr-1" />
                        Editar
                      </Button>
                    )}
                  </div>
                </div>

                {editingClient ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Nombre</Label>
                      <Input
                        value={editForm.name}
                        onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                        className="h-9"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Dirección</Label>
                      <Input
                        value={editForm.billing_address}
                        onChange={(e) => setEditForm({ ...editForm, billing_address: e.target.value })}
                        className="h-9"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Email</Label>
                      <Input
                        value={editForm.billing_email}
                        onChange={(e) => setEditForm({ ...editForm, billing_email: e.target.value })}
                        className="h-9"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-slate-500">Dirección:</span>
                      <p className="text-slate-700">{clientDetail.billing_address}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Email:</span>
                      <p className="text-slate-700">{clientDetail.billing_email || "—"}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Estado:</span>
                      <span
                        className={`ml-1 inline-flex items-center gap-1 ${
                          clientDetail.status === "ACTIVO" ? "text-green-700" : "text-slate-400"
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full ${
                            clientDetail.status === "ACTIVO" ? "bg-green-500" : "bg-slate-300"
                          }`}
                        />
                        {clientDetail.status === "ACTIVO" ? "Activo" : "Inactivo"}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Cost Centers */}
              <div>
                <h4 className="font-semibold text-slate-900 mb-3 flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-red-600" />
                  Centros de Costo ({clientDetail.cost_centers.length})
                </h4>

                {clientDetail.cost_centers.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4 text-center">
                    Este cliente no tiene centros de costo registrados
                  </p>
                ) : (
                  <div className="space-y-3">
                    {clientDetail.cost_centers.map((cc) => (
                      <div key={cc.id} className="border rounded-xl overflow-hidden">
                        <div className="p-4 space-y-3">
                          {editingCostCenterId === cc.id ? (
                            <div className="grid grid-cols-2 gap-3">
                              <div className="space-y-1.5">
                                <Label className="text-xs">Nombre *</Label>
                                <Input
                                  value={editingCostCenterForm.name}
                                  onChange={(e) => setEditingCostCenterForm({ ...editingCostCenterForm, name: e.target.value })}
                                  className="h-9"
                                />
                              </div>
                              <div className="space-y-1.5">
                                <Label className="text-xs">Dirección *</Label>
                                <Input
                                  value={editingCostCenterForm.address}
                                  onChange={(e) => setEditingCostCenterForm({ ...editingCostCenterForm, address: e.target.value })}
                                  className="h-9"
                                />
                              </div>
                              <div className="space-y-1.5">
                                <Label className="text-xs">Distrito</Label>
                                <Input
                                  value={editingCostCenterForm.district}
                                  onChange={(e) => setEditingCostCenterForm({ ...editingCostCenterForm, district: e.target.value })}
                                  className="h-9"
                                />
                              </div>
                              <div className="space-y-1.5">
                                <Label className="text-xs">Teléfono Contacto</Label>
                                <Input
                                  value={editingCostCenterForm.contact_phone}
                                  onChange={(e) => setEditingCostCenterForm({ ...editingCostCenterForm, contact_phone: e.target.value })}
                                  className="h-9"
                                />
                              </div>
                              <div className="col-span-2 flex justify-end gap-2 pt-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setEditingCostCenterId(null)}
                                >
                                  Cancelar
                                </Button>
                                <Button
                                  size="sm"
                                  disabled={savingCostCenterEdit || !editingCostCenterForm.name.trim() || !editingCostCenterForm.address.trim()}
                                  onClick={async () => {
                                    setSavingCostCenterEdit(true)
                                    try {
                                      const res = await fetch(`/api/cost-centers/${cc.id}`, {
                                        method: 'PUT',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify(editingCostCenterForm),
                                      })
                                      const data = await res.json()
                                      if (data.success) {
                                        toast.success('Centro de costo actualizado')
                                        setEditingCostCenterId(null)
                                        if (selectedClientId) openDetail(selectedClientId)
                                      } else {
                                        toast.error(data.message || 'Error al actualizar')
                                      }
                                    } catch {
                                      toast.error('Error al actualizar centro de costo')
                                    } finally {
                                      setSavingCostCenterEdit(false)
                                    }
                                  }}
                                >
                                  {savingCostCenterEdit ? 'Guardando...' : 'Guardar'}
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between">
                              <button
                                onClick={() =>
                                  setExpandedCostCenter(expandedCostCenter === cc.id ? null : cc.id)
                                }
                                className="flex items-center gap-3 text-left flex-1"
                              >
                                {expandedCostCenter === cc.id ? (
                                  <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                                ) : (
                                  <ChevronRightIcon className="h-4 w-4 text-slate-400 shrink-0" />
                                )}
                                <div>
                                  <span className="font-medium text-slate-900">{cc.name}</span>
                                  <p className="text-xs text-slate-500">{cc.address}</p>
                                </div>
                              </button>
                              <div className="flex items-center gap-3">
                                <span className="text-xs text-slate-500">
                                  {cc.district && `${cc.district} · `}
                                  {cc.equipment.length} equipo{cc.equipment.length !== 1 ? "s" : ""}
                                </span>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setEditingCostCenterForm({
                                      name: cc.name,
                                      address: cc.address,
                                      district: cc.district || "",
                                      contact_phone: cc.contact_phone || "",
                                    })
                                    setEditingCostCenterId(cc.id)
                                  }}
                                  className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={async (e) => {
                                    e.stopPropagation()
                                    if (!confirm(`¿Eliminar el centro de costo "${cc.name}" y todos sus equipos?`)) return
                                    try {
                                      const res = await fetch(`/api/cost-centers/${cc.id}`, { method: "DELETE" })
                                      const data = await res.json()
                                      if (data.success) {
                                        toast.success("Centro de costo eliminado")
                                        router.refresh()
                                        if (selectedClientId) openDetail(selectedClientId)
                                      } else {
                                        toast.error(data.message || "Error al eliminar")
                                      }
                                    } catch {
                                      toast.error("Error al eliminar centro de costo")
                                    }
                                  }}
                                  className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {expandedCostCenter === cc.id && (
                          <div className="border-t px-4 py-3 space-y-3">
                            {/* Equipment List */}
                            {cc.equipment.length > 0 && (
                              <div className="space-y-2">
                                {cc.equipment.map((eq) => (
                                  <div
                                    key={eq.id}
                                    className="flex items-center justify-between p-3 bg-slate-50 rounded-lg text-sm"
                                  >
                                    <div className="flex items-center gap-3">
                                      <Wrench className="h-4 w-4 text-slate-400" />
                                      <div>
                                        <span className="font-medium text-slate-900">
                                          {eq.code_sap_equipment}
                                        </span>
                                        <span className="text-slate-500 ml-2">
                                          {eq.type_description} · {eq.model_description}
                                        </span>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <span
                                        className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                                          eq.status === "OPERATIVO"
                                            ? "bg-green-100 text-green-700"
                                            : "bg-yellow-100 text-yellow-700"
                                        }`}
                                      >
                                        {eq.status === "OPERATIVO" ? "Operativo" : eq.status}
                                      </span>
                                      <button
                                        onClick={async (e) => {
                                        e.stopPropagation()
                                        setEditingEquipmentId(eq.id)
                                        try {
                                          const [equipRes, catalogRes] = await Promise.all([
                                            fetch(`/api/equipment/${eq.id}`),
                                            fetch("/api/equipment"),
                                          ])
                                          const equipData = await equipRes.json()
                                          const catalogData = await catalogRes.json()
                                          if (equipData.success) {
                                            const d = equipData.data
                                            setEquipmentEditForm({
                                              code_sap_equipment: d.code_sap_equipment,
                                              fabric_code: d.fabric_code || "",
                                              type_equipment_id: d.type_equipment_id,
                                              model_id: d.model_id,
                                              operation_mode_id: d.operation_mode_id,
                                              environment_id: d.environment_id,
                                              control_type_id: d.control_type_id,
                                              capacity_kg: d.capacity_kg?.toString() ?? "",
                                              speed_ms: d.speed_ms?.toString() ?? "",
                                              stops: d.stops?.toString() ?? "",
                                              accesses: d.accesses?.toString() ?? "",
                                              floors: d.floors?.toString() ?? "",
                                              basements: d.basements?.toString() ?? "",
                                              status: d.status,
                                            })
                                          }
                                          if (catalogData.success) {
                                            setEquipmentTypes(catalogData.data.types)
                                            setEquipmentModels(catalogData.data.models)
                                            setOperationModes(catalogData.data.operation_modes)
                                            setEnvironments(catalogData.data.environments)
                                            setControlTypes(catalogData.data.control_types)
                                          }
                                        } catch {
                                          toast.error("Error al cargar datos del equipo")
                                          setEditingEquipmentId(null)
                                        }
                                      }}
                                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Add Equipment Button */}
                            {addingEquipmentTo !== cc.id ? (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openEquipmentForm(cc.id)}
                              >
                                <Plus className="h-4 w-4 mr-1" />
                                Agregar Equipo
                              </Button>
                            ) : (
                              <div className="p-4 border rounded-xl bg-white space-y-3">
                                <div className="flex items-center justify-between">
                                  <span className="text-sm font-medium text-slate-700">
                                    Nuevo Equipo
                                  </span>
                                  <button
                                    onClick={() => setAddingEquipmentTo(null)}
                                    className="text-slate-400 hover:text-slate-600"
                                  >
                                    <X className="h-4 w-4" />
                                  </button>
                                </div>
                                {(() => {
                                  const allEquipment = clientDetail?.cost_centers?.flatMap(
                                    (c) => c.equipment.map(eq => ({ ...eq, cost_center_name: c.name }))
                                  ) ?? []
                                  if (allEquipment.length === 0) return null
                                  return (
                                    <div className="space-y-1.5">
                                      <Label className="text-xs">Copiar desde</Label>
                                      <select
                                        value=""
                                        onChange={(e) => {
                                          if (!e.target.value) return
                                          const source = allEquipment.find(eq => eq.id === e.target.value)
                                          if (!source) return
                                          setEquipmentForm({
                                            ...equipmentForm,
                                            type_equipment_id: source.type_equipment_id,
                                            model_id: source.model_id,
                                            operation_mode_id: source.operation_mode_id,
                                            environment_id: source.environment_id,
                                            control_type_id: source.control_type_id,
                                            capacity_kg: source.capacity_kg?.toString() ?? "",
                                            speed_ms: source.speed_ms?.toString() ?? "",
                                            stops: source.stops?.toString() ?? "",
                                            accesses: source.accesses?.toString() ?? "",
                                            floors: source.floors?.toString() ?? "",
                                            basements: source.basements?.toString() ?? "",
                                            status: source.status,
                                          })
                                        }}
                                        className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                                      >
                                        <option value="">Seleccionar equipo...</option>
                                        {allEquipment.map((eq) => (
                                          <option key={eq.id} value={eq.id}>
                                            [{eq.cost_center_name}] {eq.code_sap_equipment} - {eq.type_description} · {eq.model_description}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  )
                                })()}
                                <div className="grid grid-cols-3 gap-3">
                                  <div className="space-y-1.5">
                                    <Label className="text-xs">Código SAP *</Label>
                                    <Input
                                      value={equipmentForm.code_sap_equipment}
                                      onChange={(e) =>
                                        setEquipmentForm({ ...equipmentForm, code_sap_equipment: e.target.value })
                                      }
                                      placeholder="Ej: EQUIP-001"
                                      className="h-9"
                                    />
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label className="text-xs">Código Fabricación</Label>
                                    <Input
                                      value={equipmentForm.fabric_code}
                                      onChange={(e) =>
                                        setEquipmentForm({ ...equipmentForm, fabric_code: e.target.value })
                                      }
                                      placeholder="Ej: FAB-001"
                                      className="h-9"
                                    />
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label className="text-xs">Tipo de Equipo *</Label>
                                    <select
                                      value={equipmentForm.type_equipment_id}
                                      onChange={(e) =>
                                        setEquipmentForm({ ...equipmentForm, type_equipment_id: e.target.value })
                                      }
                                      className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                                    >
                                      <option value="">Seleccionar...</option>
                                      {equipmentTypes.map((t) => (
                                        <option key={t.id} value={t.id}>{t.description}</option>
                                      ))}
                                    </select>
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label className="text-xs">Modelo *</Label>
                                    <select
                                      value={equipmentForm.model_id}
                                      onChange={(e) =>
                                        setEquipmentForm({ ...equipmentForm, model_id: e.target.value })
                                      }
                                      className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                                    >
                                      <option value="">Seleccionar...</option>
                                      {equipmentModels.map((m) => (
                                        <option key={m.id} value={m.id}>{m.description}</option>
                                      ))}
                                    </select>
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label className="text-xs">Modo Operación</Label>
                                    <select
                                      value={equipmentForm.operation_mode_id}
                                      onChange={(e) =>
                                        setEquipmentForm({ ...equipmentForm, operation_mode_id: e.target.value })
                                      }
                                      className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                                    >
                                      <option value="">Seleccionar...</option>
                                      {operationModes.map((m) => (
                                        <option key={m.id} value={m.id}>{m.description}</option>
                                      ))}
                                    </select>
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label className="text-xs">Ambiente</Label>
                                    <select
                                      value={equipmentForm.environment_id}
                                      onChange={(e) =>
                                        setEquipmentForm({ ...equipmentForm, environment_id: e.target.value })
                                      }
                                      className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                                    >
                                      <option value="">Seleccionar...</option>
                                      {environments.map((e) => (
                                        <option key={e.id} value={e.id}>{e.description}</option>
                                      ))}
                                    </select>
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label className="text-xs">Tipo Control</Label>
                                    <select
                                      value={equipmentForm.control_type_id}
                                      onChange={(e) =>
                                        setEquipmentForm({ ...equipmentForm, control_type_id: e.target.value })
                                      }
                                      className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                                    >
                                      <option value="">Seleccionar...</option>
                                      {controlTypes.map((c) => (
                                        <option key={c.id} value={c.id}>{c.description}</option>
                                      ))}
                                    </select>
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label className="text-xs">Capacidad (kg)</Label>
                                    <Input
                                      type="number"
                                      value={equipmentForm.capacity_kg}
                                      onChange={(e) =>
                                        setEquipmentForm({ ...equipmentForm, capacity_kg: e.target.value })
                                      }
                                      placeholder="Ej: 1000"
                                      className="h-9"
                                    />
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label className="text-xs">Velocidad (m/s)</Label>
                                    <Input
                                      type="number"
                                      step="0.1"
                                      value={equipmentForm.speed_ms}
                                      onChange={(e) =>
                                        setEquipmentForm({ ...equipmentForm, speed_ms: e.target.value })
                                      }
                                      placeholder="Ej: 1.5"
                                      className="h-9"
                                    />
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label className="text-xs">Paradas</Label>
                                    <Input
                                      type="number"
                                      value={equipmentForm.stops}
                                      onChange={(e) =>
                                        setEquipmentForm({ ...equipmentForm, stops: e.target.value })
                                      }
                                      placeholder="Ej: 10"
                                      className="h-9"
                                    />
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label className="text-xs">Accesos</Label>
                                    <Input
                                      type="number"
                                      value={equipmentForm.accesses}
                                      onChange={(e) =>
                                        setEquipmentForm({ ...equipmentForm, accesses: e.target.value })
                                      }
                                      placeholder="Ej: 10"
                                      className="h-9"
                                    />
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label className="text-xs">Pisos</Label>
                                    <Input
                                      type="number"
                                      value={equipmentForm.floors}
                                      onChange={(e) =>
                                        setEquipmentForm({ ...equipmentForm, floors: e.target.value })
                                      }
                                      placeholder="Ej: 10"
                                      className="h-9"
                                    />
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label className="text-xs">Sótanos</Label>
                                    <Input
                                      type="number"
                                      value={equipmentForm.basements}
                                      onChange={(e) =>
                                        setEquipmentForm({ ...equipmentForm, basements: e.target.value })
                                      }
                                      placeholder="Ej: 1"
                                      className="h-9"
                                    />
                                  </div>
                                  <div className="space-y-1.5">
                                    <Label className="text-xs">Estado</Label>
                                    <select
                                      value={equipmentForm.status}
                                      onChange={(e) =>
                                        setEquipmentForm({ ...equipmentForm, status: e.target.value })
                                      }
                                      className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                                    >
                                      <option value="OPERATIVO">Operativo</option>
                                      <option value="INOPERATIVO">Inoperativo</option>
                                      <option value="EN_MANTENIMIENTO">En Mantenimiento</option>
                                    </select>
                                  </div>
                                </div>
                                <div className="flex justify-end gap-2 pt-2">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setAddingEquipmentTo(null)}
                                  >
                                    Cancelar
                                  </Button>
                                  <Button size="sm" onClick={saveEquipment} disabled={savingEquipment}>
                                    {savingEquipment ? "Guardando..." : "Guardar Equipo"}
                                  </Button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2">
                  {addingCostCenter ? (
                    <div className="border rounded-xl p-4 space-y-3 mt-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-slate-700">
                          Nuevo Centro de Costo
                        </span>
                        <button
                          onClick={() => { setAddingCostCenter(false); setNewCostCenterForm({ name: "", address: "", district: "", contact_phone: "" }) }}
                          className="text-slate-400 hover:text-slate-600"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs">Nombre *</Label>
                          <Input
                            value={newCostCenterForm.name}
                            onChange={(e) => setNewCostCenterForm({ ...newCostCenterForm, name: e.target.value })}
                            placeholder="Ej: Centro de Costo Principal"
                            className="h-9"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Dirección *</Label>
                          <Input
                            value={newCostCenterForm.address}
                            onChange={(e) => setNewCostCenterForm({ ...newCostCenterForm, address: e.target.value })}
                            placeholder="Ej: Av. Secundaria 567"
                            className="h-9"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Distrito</Label>
                          <Input
                            value={newCostCenterForm.district}
                            onChange={(e) => setNewCostCenterForm({ ...newCostCenterForm, district: e.target.value })}
                            placeholder="Ej: Miraflores"
                            className="h-9"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Teléfono Contacto</Label>
                          <Input
                            value={newCostCenterForm.contact_phone}
                            onChange={(e) => setNewCostCenterForm({ ...newCostCenterForm, contact_phone: e.target.value })}
                            placeholder="Ej: +51 999 888 777"
                            className="h-9"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2 pt-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => { setAddingCostCenter(false); setNewCostCenterForm({ name: "", address: "", district: "", contact_phone: "" }) }}
                        >
                          Cancelar
                        </Button>
                        <Button
                          size="sm"
                          disabled={savingCostCenter || !newCostCenterForm.name.trim() || !newCostCenterForm.address.trim()}
                          onClick={async () => {
                            setSavingCostCenter(true)
                            try {
                              const res = await fetch('/api/cost-centers', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  name: newCostCenterForm.name.trim(),
                                  address: newCostCenterForm.address.trim(),
                                  district: newCostCenterForm.district.trim(),
                                  contact_phone: newCostCenterForm.contact_phone.trim(),
                                  client_id: clientDetail.id,
                                }),
                              })
                              const data = await res.json()
                              if (data.success) {
                                toast.success('Centro de costo creado')
                                setAddingCostCenter(false)
                                setNewCostCenterForm({ name: "", address: "", district: "", contact_phone: "" })
                                if (selectedClientId) openDetail(selectedClientId)
                              } else {
                                toast.error(data.message || 'Error al crear')
                              }
                            } catch {
                              toast.error('Error al crear centro de costo')
                            } finally {
                              setSavingCostCenter(false)
                            }
                          }}
                        >
                          {savingCostCenter ? 'Guardando...' : 'Guardar'}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setAddingCostCenter(true)}
                    >
                      <Plus className="h-4 w-4 mr-1" />
                      Nuevo Centro de Costo
                    </Button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-400 p-3 bg-slate-50 rounded-lg">
                <Info className="h-3.5 w-3.5" />
                Haz clic en un centro de costo para ver y gestionar sus equipos
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Edit Equipment Dialog */}
      <Dialog open={editingEquipmentId !== null} onOpenChange={(open) => { if (!open) setEditingEquipmentId(null) }}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Editar Equipo</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Código SAP *</Label>
                <Input
                  value={equipmentEditForm.code_sap_equipment}
                  onChange={(e) => setEquipmentEditForm({ ...equipmentEditForm, code_sap_equipment: e.target.value })}
                  placeholder="Ej: EQUIP-001"
                  className="h-9"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Código Fabricación</Label>
                <Input
                  value={equipmentEditForm.fabric_code}
                  onChange={(e) => setEquipmentEditForm({ ...equipmentEditForm, fabric_code: e.target.value })}
                  placeholder="Ej: FAB-001"
                  className="h-9"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Tipo de Equipo *</Label>
                <select
                  value={equipmentEditForm.type_equipment_id}
                  onChange={(e) => setEquipmentEditForm({ ...equipmentEditForm, type_equipment_id: e.target.value })}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                >
                  <option value="">Seleccionar...</option>
                  {equipmentTypes.map((t) => (
                    <option key={t.id} value={t.id}>{t.description}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Modelo *</Label>
                <select
                  value={equipmentEditForm.model_id}
                  onChange={(e) => setEquipmentEditForm({ ...equipmentEditForm, model_id: e.target.value })}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                >
                  <option value="">Seleccionar...</option>
                  {equipmentModels.map((m) => (
                    <option key={m.id} value={m.id}>{m.description}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Modo Operación</Label>
                <select
                  value={equipmentEditForm.operation_mode_id}
                  onChange={(e) => setEquipmentEditForm({ ...equipmentEditForm, operation_mode_id: e.target.value })}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                >
                  <option value="">Seleccionar...</option>
                  {operationModes.map((m) => (
                    <option key={m.id} value={m.id}>{m.description}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Ambiente</Label>
                <select
                  value={equipmentEditForm.environment_id}
                  onChange={(e) => setEquipmentEditForm({ ...equipmentEditForm, environment_id: e.target.value })}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                >
                  <option value="">Seleccionar...</option>
                  {environments.map((e) => (
                    <option key={e.id} value={e.id}>{e.description}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Tipo Control</Label>
                <select
                  value={equipmentEditForm.control_type_id}
                  onChange={(e) => setEquipmentEditForm({ ...equipmentEditForm, control_type_id: e.target.value })}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                >
                  <option value="">Seleccionar...</option>
                  {controlTypes.map((c) => (
                    <option key={c.id} value={c.id}>{c.description}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Capacidad (kg)</Label>
                <Input
                  type="number"
                  value={equipmentEditForm.capacity_kg}
                  onChange={(e) => setEquipmentEditForm({ ...equipmentEditForm, capacity_kg: e.target.value })}
                  placeholder="Ej: 1000"
                  className="h-9"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Velocidad (m/s)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={equipmentEditForm.speed_ms}
                  onChange={(e) => setEquipmentEditForm({ ...equipmentEditForm, speed_ms: e.target.value })}
                  placeholder="Ej: 1.5"
                  className="h-9"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Paradas</Label>
                <Input
                  type="number"
                  value={equipmentEditForm.stops}
                  onChange={(e) => setEquipmentEditForm({ ...equipmentEditForm, stops: e.target.value })}
                  placeholder="Ej: 10"
                  className="h-9"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Accesos</Label>
                <Input
                  type="number"
                  value={equipmentEditForm.accesses}
                  onChange={(e) => setEquipmentEditForm({ ...equipmentEditForm, accesses: e.target.value })}
                  placeholder="Ej: 10"
                  className="h-9"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Pisos</Label>
                <Input
                  type="number"
                  value={equipmentEditForm.floors}
                  onChange={(e) => setEquipmentEditForm({ ...equipmentEditForm, floors: e.target.value })}
                  placeholder="Ej: 10"
                  className="h-9"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Sótanos</Label>
                <Input
                  type="number"
                  value={equipmentEditForm.basements}
                  onChange={(e) => setEquipmentEditForm({ ...equipmentEditForm, basements: e.target.value })}
                  placeholder="Ej: 1"
                  className="h-9"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Estado</Label>
                <select
                  value={equipmentEditForm.status}
                  onChange={(e) => setEquipmentEditForm({ ...equipmentEditForm, status: e.target.value })}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 py-1 text-sm shadow-sm transition-colors focus:border-red-400 focus:ring-2 focus:ring-red-500/10"
                >
                  <option value="OPERATIVO">Operativo</option>
                  <option value="INOPERATIVO">Inoperativo</option>
                  <option value="EN_MANTENIMIENTO">En Mantenimiento</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setEditingEquipmentId(null)}>
                Cancelar
              </Button>
              <Button
                size="sm"
                disabled={savingEquipmentEdit || !equipmentEditForm.code_sap_equipment || !equipmentEditForm.type_equipment_id || !equipmentEditForm.model_id}
                onClick={async () => {
                  setSavingEquipmentEdit(true)
                  try {
                    const res = await fetch(`/api/equipment/${editingEquipmentId}`, {
                      method: "PUT",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(equipmentEditForm),
                    })
                    const data = await res.json()
                    if (data.success) {
                      toast.success("Equipo actualizado")
                      setEditingEquipmentId(null)
                      if (selectedClientId) openDetail(selectedClientId)
                    } else {
                      toast.error(data.message || "Error al actualizar equipo")
                    }
                  } catch {
                    toast.error("Error al actualizar equipo")
                  } finally {
                    setSavingEquipmentEdit(false)
                  }
                }}
              >
                {savingEquipmentEdit ? "Guardando..." : "Guardar Cambios"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
