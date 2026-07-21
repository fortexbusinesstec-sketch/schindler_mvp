"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { AlertTriangle, CheckCircle2, XCircle, RefreshCw, User, Calendar, FileText, ArrowRight } from "lucide-react"
import { toast } from "sonner"

export interface ConflictItem {
  id: string
  workOrderId: string
  orderNumber: string
  orderStatus: string
  reviewStatus: string
  actionType: string | null
  mutationId: string | null
  clientRevision: number | null
  serverRevision: number | null
  conflictData: Record<string, unknown>
  resolvedAt: string | null
  createdAt: string
  technician: {
    id: string | null
    name: string | null
    email: string | null
  }
  clientName: string | null
}

export function ConflictsManager() {
  const [conflicts, setConflicts] = useState<ConflictItem[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState("pending")

  // Modal resolve state
  const [selectedConflict, setSelectedConflict] = useState<ConflictItem | null>(null)
  const [isResolveModalOpen, setIsResolveModalOpen] = useState(false)
  const [resolutionNotes, setResolutionNotes] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const fetchConflicts = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/admin/conflicts?status=${statusFilter}`)
      const json = await res.json()
      if (json.success) {
        setConflicts(json.data)
      } else {
        toast.error(json.message || "Error al obtener conflictos")
      }
    } catch {
      toast.error("Error de conexión al obtener conflictos")
    } finally {
      setLoading(false)
    }
  }, [statusFilter])

  useEffect(() => {
    fetchConflicts()
  }, [fetchConflicts])

  function openResolveModal(conflict: ConflictItem) {
    setSelectedConflict(conflict)
    setResolutionNotes("")
    setIsResolveModalOpen(true)
  }

  async function handleResolve(action: "ACCEPT_MOBILE_EXECUTION" | "DISMISS_CONFLICT") {
    if (!selectedConflict) return
    setSubmitting(true)
    try {
      const res = await fetch(`/api/admin/conflicts/${selectedConflict.id}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resolutionAction: action,
          notes: resolutionNotes.trim(),
        }),
      })
      const json = await res.json()
      if (json.success) {
        toast.success(
          action === "ACCEPT_MOBILE_EXECUTION"
            ? "Ejecución del técnico aceptada correctamente"
            : "Conflicto descartado"
        )
        setIsResolveModalOpen(false)
        fetchConflicts()
      } else {
        toast.error(json.message || "Error al resolver conflicto")
      }
    } catch {
      toast.error("Error al procesar resolución")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="h-6 w-6 text-amber-500" />
            Conflictos de Sincronización Móvil
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Revisa y resuelve ejecuciones enviadas offline por técnicos que colisionaron con cambios en el servidor.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pending">Pendientes</SelectItem>
              <SelectItem value="resolved">Resueltos</SelectItem>
              <SelectItem value="dismissed">Descartados</SelectItem>
              <SelectItem value="all">Todos</SelectItem>
            </SelectContent>
          </Select>

          <Button variant="outline" size="icon" onClick={fetchConflicts} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {loading ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Cargando lista de conflictos...
          </CardContent>
        </Card>
      ) : conflicts.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center text-muted-foreground flex flex-col items-center">
            <CheckCircle2 className="h-10 w-10 text-green-500 mb-2" />
            <p className="font-semibold text-slate-800">No hay conflictos {statusFilter === "pending" ? "pendientes" : ""}</p>
            <p className="text-xs text-slate-500 mt-1">Todas las sincronizaciones móviles están en orden.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {conflicts.map((conflict) => (
            <Card key={conflict.id} className="border border-border hover:shadow-md transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <CardTitle className="text-lg font-bold text-slate-900">
                      OT #{conflict.orderNumber || conflict.workOrderId.slice(0, 8)}
                    </CardTitle>
                    <Badge
                      className={
                        conflict.reviewStatus === "pending"
                          ? "bg-amber-500 text-white"
                          : conflict.reviewStatus === "resolved"
                          ? "bg-green-600 text-white"
                          : "bg-slate-500 text-white"
                      }
                    >
                      {conflict.reviewStatus.toUpperCase()}
                    </Badge>
                  </div>
                  <span className="text-xs text-slate-400">
                    {new Date(conflict.createdAt).toLocaleString()}
                  </span>
                </div>
                <CardDescription className="flex items-center gap-4 text-xs mt-1">
                  <span className="flex items-center gap-1">
                    <User className="h-3.5 w-3.5" />
                    Técnico: {conflict.technician.name || "No asignado"}
                  </span>
                  <span>•</span>
                  <span>Cliente: {conflict.clientName || "N/A"}</span>
                </CardDescription>
              </CardHeader>

              <CardContent className="pt-0 space-y-4">
                <div className="bg-amber-50 dark:bg-amber-950/20 p-3 rounded-md border border-amber-200 text-xs text-amber-900 dark:text-amber-200">
                  <span className="font-semibold">Causa del conflicto:</span>{" "}
                  {String(conflict.conflictData?.reason || conflict.conflictData?.message || "Revisión desactualizada o cambio de estado de OT")}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-slate-50 dark:bg-slate-900 p-3 rounded-md">
                  <div>
                    <span className="text-slate-400 block">Revisión App</span>
                    <span className="font-mono font-semibold">r{conflict.clientRevision ?? 0}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Revisión Servidor</span>
                    <span className="font-mono font-semibold">r{conflict.serverRevision ?? 0}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Estado Actual OT</span>
                    <Badge variant="outline" className="text-[10px]">
                      {conflict.orderStatus}
                    </Badge>
                  </div>
                  <div>
                    <span className="text-slate-400 block">ID Mutación</span>
                    <span className="font-mono text-[10px] truncate block">{conflict.mutationId || "N/A"}</span>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <Button
                    onClick={() => openResolveModal(conflict)}
                    className="bg-amber-600 hover:bg-amber-700 text-white gap-2 text-xs"
                  >
                    Revisar y Resolver Conflicto
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Modal de Resolución */}
      <Dialog open={isResolveModalOpen} onOpenChange={setIsResolveModalOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              Resolución de Conflicto — OT #{selectedConflict?.orderNumber}
            </DialogTitle>
          </DialogHeader>

          {selectedConflict && (
            <div className="space-y-4 py-2 text-sm">
              <div className="grid grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-900 p-3 rounded-md text-xs">
                <div>
                  <span className="text-slate-400 block">Técnico</span>
                  <span className="font-medium">{selectedConflict.technician.name}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Cliente</span>
                  <span className="font-medium">{selectedConflict.clientName}</span>
                </div>
              </div>

              <div>
                <h4 className="font-semibold mb-1 text-xs text-slate-700">Detalles de la Mutación Enviada</h4>
                <pre className="bg-slate-950 text-slate-100 p-3 rounded-md text-xs font-mono overflow-x-auto max-h-48">
                  {JSON.stringify(selectedConflict.conflictData, null, 2)}
                </pre>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-slate-700">Observaciones de Resolución</label>
                <Textarea
                  placeholder="Escribe una nota o justificación para la resolución de este conflicto..."
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  rows={3}
                />
              </div>
            </div>
          )}

          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={() => handleResolve("DISMISS_CONFLICT")}
              disabled={submitting}
              className="border-red-300 text-red-700 hover:bg-red-50"
            >
              <XCircle className="h-4 w-4 mr-1" />
              Descartar Conflicto
            </Button>
            <Button
              onClick={() => handleResolve("ACCEPT_MOBILE_EXECUTION")}
              disabled={submitting}
              className="bg-green-600 hover:bg-green-700 text-white"
            >
              <CheckCircle2 className="h-4 w-4 mr-1" />
              Aprobar Ejecución del Técnico
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
