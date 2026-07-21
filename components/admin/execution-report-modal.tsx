"use client"

import { useState, useEffect, useCallback } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  FileText,
  CheckCircle2,
  Camera,
  PenTool,
  Wrench,
  MapPin,
  User,
  Calendar,
  AlertTriangle,
  ExternalLink,
  ShieldCheck,
} from "lucide-react"
import { toast } from "sonner"

export interface ExecutionReportData {
  order: {
    id: string
    orderNumber: string
    type: string
    status: string
    reviewStatus: string
    componentId: string | null
    actionType: string | null
    startTime: string | null
    endTime: string | null
    location: {
      latitude: number | null
      longitude: number | null
      address: string | null
      notes: string | null
      justification: string | null
    }
    createdAt: string
    updatedAt: string
  }
  technician: {
    id: string | null
    name: string | null
    email: string | null
  }
  client: {
    name: string | null
  }
  equipment: {
    description: string | null
    serialNumber: string | null
  }
  tasks: Array<{
    id: string
    title: string
    responseType: string
    required: boolean
    optionsJson: string
    requiresPhoto: boolean
    photoCategory: string | null
    orderIndex: number
    taskStatus: string
    response: {
      id: string
      deviceId: string | null
      value: unknown
      notes: string | null
      completedAt: string | null
    } | null
  }>
  attachments: Array<{
    id: string
    workOrderTaskId: string | null
    r2Key: string
    contentType: string | null
    fileSize: number | null
    category: string
    confirmedAt: string | null
    url: string | null
  }>
  signature: {
    id: string
    signerName: string
    signerRole: string
    signatureR2Key: string
    signedAt: string
    url: string | null
  } | null
  materials: Array<{
    id: string
    componentId: string | null
    componentName: string | null
    sapPartCode: string | null
    actionType: string | null
    description: string
    quantity: number
    unit: string | null
    observation: string | null
    createdAt: string
  }>
}

interface ExecutionReportModalProps {
  workOrderId: string | null
  isOpen: boolean
  onClose: () => void
}

export function ExecutionReportModal({ workOrderId, isOpen, onClose }: ExecutionReportModalProps) {
  const [data, setData] = useState<ExecutionReportData | null>(null)
  const [loading, setLoading] = useState(false)
  const [selectedTab, setSelectedTab] = useState("tasks")

  const fetchReport = useCallback(async (id: string) => {
    setLoading(true)
    try {
      const res = await fetch(`/api/admin/work-orders/${id}/execution-report`)
      const json = await res.json()
      if (json.success) {
        setData(json.data)
      } else {
        toast.error(json.message || "Error al cargar reporte de ejecución")
      }
    } catch {
      toast.error("Error al obtener reporte móvil")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isOpen && workOrderId) {
      fetchReport(workOrderId)
    } else {
      setData(null)
    }
  }, [isOpen, workOrderId, fetchReport])

  if (!isOpen) return null

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="border-b pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <DialogTitle className="text-xl font-bold flex items-center gap-2">
                <ShieldCheck className="h-6 w-6 text-red-600" />
                Reporte de Ejecución Móvil — OT #{data?.order.orderNumber || workOrderId?.slice(0, 8)}
              </DialogTitle>
              <p className="text-xs text-slate-500 mt-1">
                Datos de ejecución en terreno recolectados por la app nativa Schindler Field.
              </p>
            </div>
            {data?.order.reviewStatus && (
              <Badge
                className={
                  data.order.reviewStatus === "resolved"
                    ? "bg-green-600 text-white"
                    : data.order.reviewStatus === "pending"
                    ? "bg-amber-500 text-white"
                    : "bg-slate-600 text-white"
                }
              >
                Revisión: {data.order.reviewStatus.toUpperCase()}
              </Badge>
            )}
          </div>
        </DialogHeader>

        {loading ? (
          <div className="py-12 text-center text-muted-foreground">Cargando datos de ejecución...</div>
        ) : !data ? (
          <div className="py-12 text-center text-muted-foreground">No hay datos disponibles para esta OT.</div>
        ) : (
          <div className="space-y-6 pt-2">
            {/* Header Metadata */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-900 p-4 rounded-lg text-xs">
              <div>
                <span className="text-slate-400 block flex items-center gap-1">
                  <User className="h-3.5 w-3.5" /> Técnico
                </span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {data.technician.name || "N/A"}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block">Cliente / Ubicación</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {data.client.name || "N/A"}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block">Equipo</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {data.equipment.description || "N/A"} ({data.equipment.serialNumber || "S/N"})
                </span>
              </div>

              <div>
                <span className="text-slate-400 block flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" /> Coordenadas GPS
                </span>
                {data.order.location.latitude ? (
                  <span className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                    {data.order.location.latitude.toFixed(4)}, {data.order.location.longitude?.toFixed(4)}
                  </span>
                ) : (
                  <span className="text-slate-400">Sin capturar</span>
                )}
                {data.order.location.justification && (
                  <Badge variant="outline" className="text-[9px] border-amber-400 text-amber-700 block mt-1">
                    Justificado: {data.order.location.justification}
                  </Badge>
                )}
              </div>
            </div>

            {/* Sub-Navegación por Pestañas */}
            <Tabs value={selectedTab} onValueChange={setSelectedTab}>
              <TabsList className="grid grid-cols-4 w-full">
                <TabsTrigger value="tasks" className="gap-1 text-xs">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Tareas ({data.tasks.length})
                </TabsTrigger>
                <TabsTrigger value="evidence" className="gap-1 text-xs">
                  <Camera className="h-3.5 w-3.5" />
                  Fotos ({data.attachments.length})
                </TabsTrigger>
                <TabsTrigger value="signature" className="gap-1 text-xs">
                  <PenTool className="h-3.5 w-3.5" />
                  Firma {data.signature ? "✓" : ""}
                </TabsTrigger>
                <TabsTrigger value="materials" className="gap-1 text-xs">
                  <Wrench className="h-3.5 w-3.5" />
                  Repuestos ({data.materials.length})
                </TabsTrigger>
              </TabsList>

              {/* Tab 1: Tareas */}
              <TabsContent value="tasks" className="pt-4 space-y-3">
                {data.tasks.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">No hay tareas asociadas.</p>
                ) : (
                  data.tasks.map((task) => (
                    <Card key={task.id} className="border border-border">
                      <CardContent className="p-3 flex items-start justify-between gap-4">
                        <div className="space-y-1 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm">{task.title}</span>
                            {task.required && (
                              <Badge className="bg-amber-600 text-white text-[9px]">Obligatoria</Badge>
                            )}
                          </div>

                          <div className="text-xs text-slate-500">
                            Respuesta:{" "}
                            {task.response ? (
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                {typeof task.response.value === "object"
                                  ? JSON.stringify(task.response.value)
                                  : String(task.response.value ?? "Completada")}
                              </span>
                            ) : (
                              <span className="italic text-slate-400">Sin responder</span>
                            )}
                          </div>

                          {task.response?.notes && (
                            <p className="text-xs text-slate-600 bg-slate-100 p-2 rounded">
                              Nota: {task.response.notes}
                            </p>
                          )}
                        </div>

                        <Badge
                          variant={task.taskStatus === "completed" ? "default" : "outline"}
                          className={task.taskStatus === "completed" ? "bg-green-600 text-white" : ""}
                        >
                          {task.taskStatus}
                        </Badge>
                      </CardContent>
                    </Card>
                  ))
                )}
              </TabsContent>

              {/* Tab 2: Galería de Fotos */}
              <TabsContent value="evidence" className="pt-4">
                {data.attachments.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">No se registraron fotografías de evidencia.</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    {data.attachments.map((att) => (
                      <Card key={att.id} className="overflow-hidden border border-border">
                        <div className="aspect-video bg-slate-100 dark:bg-slate-800 relative flex items-center justify-center">
                          {att.url ? (
                            <img
                              src={att.url}
                              alt={att.category}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Camera className="h-8 w-8 text-slate-400" />
                          )}
                          <Badge className="absolute bottom-2 left-2 bg-slate-900/80 text-white text-[10px]">
                            {att.category}
                          </Badge>
                        </div>
                        {att.url && (
                          <div className="p-2 text-right">
                            <a
                              href={att.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-red-600 hover:underline flex items-center justify-end gap-1"
                            >
                              Ver tamaño completo <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        )}
                      </Card>
                    ))}
                  </div>
                )}
              </TabsContent>

              {/* Tab 3: Firma Digital */}
              <TabsContent value="signature" className="pt-4">
                {!data.signature ? (
                  <p className="text-xs text-muted-foreground text-center py-6">No se ha registrado firma digital.</p>
                ) : (
                  <Card className="border border-border p-4 space-y-4">
                    <div className="flex items-center justify-between text-xs border-b pb-2">
                      <div>
                        <span className="text-slate-400 block">Firmante</span>
                        <span className="font-bold text-sm text-slate-800">{data.signature.signerName}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Rol / Cargo</span>
                        <Badge variant="outline">{data.signature.signerRole || "Cliente"}</Badge>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Fecha de Firma</span>
                        <span>{new Date(data.signature.signedAt).toLocaleString()}</span>
                      </div>
                    </div>

                    {data.signature.url ? (
                      <div className="bg-white p-4 border rounded-md flex justify-center">
                        <img
                          src={data.signature.url}
                          alt="Firma Digital"
                          className="max-h-40 object-contain"
                        />
                      </div>
                    ) : (
                      <div className="bg-slate-100 p-8 rounded-md text-center text-xs text-slate-400">
                        Firma registrada en R2 ({data.signature.signatureR2Key})
                      </div>
                    )}
                  </Card>
                )}
              </TabsContent>

              {/* Tab 4: Repuestos / Materiales */}
              <TabsContent value="materials" className="pt-4">
                {data.materials.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">No se registraron repuestos o componentes utilizados.</p>
                ) : (
                  <div className="overflow-x-auto border rounded-lg">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-muted text-muted-foreground font-medium border-b">
                        <tr>
                          <th className="px-3 py-2">Componente / Repuesto</th>
                          <th className="px-3 py-2">Código SAP</th>
                          <th className="px-3 py-2">Acción</th>
                          <th className="px-3 py-2 text-right">Cantidad</th>
                          <th className="px-3 py-2">Observación</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {data.materials.map((mat) => (
                          <tr key={mat.id}>
                            <td className="px-3 py-2 font-medium">{mat.description}</td>
                            <td className="px-3 py-2 font-mono text-[11px]">{mat.sapPartCode || "N/A"}</td>
                            <td className="px-3 py-2">
                              <Badge variant="secondary" className="text-[10px]">
                                {mat.actionType || "INSTALADO"}
                              </Badge>
                            </td>
                            <td className="px-3 py-2 text-right font-semibold">
                              {mat.quantity} {mat.unit || "unid"}
                            </td>
                            <td className="px-3 py-2 text-slate-500">{mat.observation || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
