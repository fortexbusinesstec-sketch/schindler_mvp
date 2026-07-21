"use client"

import { useState, useEffect, useCallback } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  FileText,
  Download,
  Printer,
  Sparkles,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Sliders,
  PenTool,
  Edit3,
  Image as ImageIcon,
  X,
} from "lucide-react"
import { AiRefinementCard } from "@/components/reports/ai-refinement-card"
import { toast } from "sonner"

interface ReportViewerModalProps {
  workOrderId: string | null
  isOpen: boolean
  onClose: () => void
}

export function ReportViewerModal({ workOrderId, isOpen, onClose }: ReportViewerModalProps) {
  const [loading, setLoading] = useState(false)
  const [reportData, setReportData] = useState<any>(null)
  const [zoomScale, setZoomScale] = useState(100)
  const [activeTab, setActiveTab] = useState<"ai" | "edit" | "signature">("ai")

  // Campos editables del documento completo según formato oficial Schindler
  const [senderName, setSenderName] = useState("Sr. Olegario Regalado\nSupervisor de Mantenimiento\nAscensores Schindler del Perú S.A.")
  const [recipientName, setRecipientName] = useState("Sr. Diomedes Zapata Muñoz\nPresidente de la Junta de Propietarios")
  const [clientName, setClientName] = useState("Jta. Prop. Condominio Santa Clara")
  const [clientAddress, setClientAddress] = useState("Agrup. Rural del Fundo La Estrella - Av. Central, Ate, Lima - Perú")
  const [contractType, setContractType] = useState("Estándar (SS)")
  const [equipmentType, setEquipmentType] = useState("Ascensor para pasajeros")
  const [equipmentCode, setEquipmentCode] = useState("10643033")
  const [equipmentModel, setEquipmentModel] = useState("VVVF Biodyn 12")
  const [capacityKg, setCapacityKg] = useState<string | number>("630 Kg")
  const [speedMs, setSpeedMs] = useState<string | number>("1.0 metro / segundo")
  const [powerVoltage, setPowerVoltage] = useState("220 voltios")

  // Resumen del Servicio & Observaciones
  const [serviceSummaryText, setServiceSummaryText] = useState("")
  const [observationsText, setObservationsText] = useState("")

  // Firma
  const [executiveName, setExecutiveName] = useState("Ing. Melvin Meza")
  const [executiveTitle, setExecutiveTitle] = useState("Ejecutivo Cuentas Clave / Supervisor")
  const [executiveSignatureUrl, setExecutiveSignatureUrl] = useState<string>("")

  const fetchReportData = useCallback(async (id: string) => {
    setLoading(true)
    try {
      const res = await fetch(`/api/admin/work-orders/${id}/execution-report`)
      const json = await res.json()
      if (json.success) {
        const d = json.data
        setReportData(d)
        if (d.client?.name) setRecipientName(`Sr. ${d.client.name}\nPresidente de la Junta de Propietarios`)
        setClientName(d.client?.name || "Jta. Prop. Condominio Santa Clara")
        setClientAddress(d.equipment?.description || d.client?.address || "Agrup. Rural del Fundo La Estrella - Av. Central, Ate, Lima - Perú")
        setEquipmentType(d.equipment?.description || "Ascensor para pasajeros")
        setEquipmentCode(d.equipment?.serialNumber || d.order?.orderNumber || "10643033")
        if (d.equipment?.model) setEquipmentModel(`VVVF ${d.equipment.model}`)

        const isEmg = d.order?.type === "EMERGENCY"
        setServiceSummaryText(
          isEmg
            ? "Hemos realizado la atención prioritaria de emergencia debido a que este componente sirve para asegurar el funcionamiento del equipo y la movilidad segura de los usuarios."
            : "Hemos realizado el mantenimiento correctivo de tipo suministro asegurando la continuidad operativa del equipo conforme a los más altos estándares de calidad."
        )

        const initialNotes = d.tasks?.map((t: any) => t.response?.notes).filter(Boolean).join("; ")
        setObservationsText(initialNotes || "Inspección técnica realizada conforme a normas de seguridad Schindler del Perú S.A.")

        if (d.signature?.url) {
          setExecutiveSignatureUrl(d.signature.url)
        } else if (d.companyProfile?.admin_signature_url) {
          setExecutiveSignatureUrl(d.companyProfile.admin_signature_url)
        }
      } else {
        toast.error("Error al cargar datos del informe")
      }
    } catch {
      toast.error("Error al obtener datos del servidor")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isOpen && workOrderId) {
      fetchReportData(workOrderId)
    } else {
      setReportData(null)
    }
  }, [isOpen, workOrderId, fetchReportData])

  async function handleDownloadPdf() {
    if (!workOrderId) return
    try {
      const res = await fetch(`/api/reports/${workOrderId}/pdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          senderName,
          recipientName,
          clientName,
          clientAddress,
          contractType,
          equipmentType,
          equipmentCode,
          equipmentModel,
          capacityKg,
          speedMs,
          serviceSummaryText,
          observationsText,
          executiveName,
          executiveTitle,
          executiveSignatureUrl,
        }),
      })

      if (!res.ok) throw new Error("Error al compilar PDF")

      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = `Informe_Schindler_OT_${equipmentCode || workOrderId.slice(0, 8)}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      toast.success("PDF generado y descargado con éxito")
    } catch {
      toast.error("Error al descargar el archivo PDF")
    }
  }

  function handlePrint() {
    window.print()
  }

  function handleSignatureFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (evt) => {
      if (evt.target?.result) {
        setExecutiveSignatureUrl(String(evt.target.result))
        toast.success("Firma cargada correctamente")
      }
    }
    reader.readAsDataURL(file)
  }

  if (!isOpen) return null

  const isEmergency = reportData?.order?.type === "EMERGENCY"

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[96vw] xl:max-w-7xl max-h-[95vh] p-0 overflow-hidden flex flex-col bg-white text-slate-900 shadow-2xl border-slate-200 font-sans">
        {/* Header Bar Minimalista con Botón 'X' Amplio en la Esquina */}
        <div className="bg-slate-900 px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 shadow-sm relative pr-16">
          <div className="flex items-center gap-3">
            <div className="bg-slate-800 p-2 rounded-lg border border-slate-700">
              <FileText className="h-4 w-4 text-red-500" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <DialogTitle className="text-sm font-semibold text-white tracking-tight">
                  Informe Oficial Schindler — OT #{reportData?.order?.orderNumber || workOrderId?.slice(0, 8)}
                </DialogTitle>
                <Badge variant="outline" className="bg-slate-800 text-slate-300 border-slate-700 text-[10px] font-medium">
                  {isEmergency ? "OT EMERGENCIA" : "OT CORRECTIVA"}
                </Badge>
              </div>
              <p className="text-[11px] text-slate-400 font-normal mt-0.5">
                Ascensores Schindler del Perú S.A. · Formato Oficial Corporativo
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Controles de Zoom */}
            <div className="hidden md:flex items-center bg-slate-800 rounded-lg p-1 border border-slate-700 text-xs mr-2">
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-slate-300 hover:text-white"
                onClick={() => setZoomScale((z) => Math.max(60, z - 10))}
                title="Alejar"
              >
                <ZoomOut className="h-3 w-3" />
              </Button>
              <span className="px-2 font-mono text-[11px] text-slate-300 font-medium">{zoomScale}%</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-slate-300 hover:text-white"
                onClick={() => setZoomScale((z) => Math.min(140, z + 10))}
                title="Acercar"
              >
                <ZoomIn className="h-3 w-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-slate-300 hover:text-white"
                onClick={() => setZoomScale(100)}
                title="Restablecer"
              >
                <Maximize2 className="h-3 w-3" />
              </Button>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={handlePrint}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700 gap-1.5 text-xs font-medium rounded-lg"
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir
            </Button>

            <Button
              onClick={handleDownloadPdf}
              className="bg-[#DC0000] hover:bg-[#b30000] text-white font-semibold gap-1.5 text-xs rounded-lg shadow-sm border-0"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar PDF Oficial
            </Button>
          </div>

          {/* Botón X de Cierre Independiente y bien posicionado */}
          <button
            onClick={onClose}
            className="absolute right-4 top-3.5 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Cerrar ventana"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Carga o Contenido Split Screen */}
        {loading ? (
          <div className="py-24 text-center text-slate-400 space-y-3 bg-slate-50">
            <Sparkles className="h-7 w-7 text-purple-600 animate-spin mx-auto" />
            <p className="font-medium text-slate-600 text-xs">Cargando formato oficial de Schindler...</p>
          </div>
        ) : !reportData ? (
          <div className="py-24 text-center text-slate-400 bg-slate-50 text-xs">No hay datos disponibles para esta orden.</div>
        ) : (
          <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12 bg-slate-50">
            {/* Panel Izquierdo: Tabs Minimalistas (5 Cols) */}
            <div className="lg:col-span-5 p-4 sm:p-5 overflow-y-auto border-r border-slate-200 space-y-4 bg-slate-50/70">
              <Tabs value={activeTab} onValueChange={(val: any) => setActiveTab(val)} className="w-full">
                <TabsList className="grid grid-cols-3 bg-white border border-slate-200 p-1 rounded-xl h-auto text-xs shadow-2xs">
                  <TabsTrigger value="ai" className="gap-1 font-semibold text-xs py-1.5 rounded-lg data-[state=active]:bg-purple-50 data-[state=active]:text-purple-700 data-[state=active]:font-bold">
                    <Sparkles className="h-3.5 w-3.5 text-purple-600" />
                    IA ✨
                  </TabsTrigger>
                  <TabsTrigger value="edit" className="gap-1 font-semibold text-xs py-1.5 rounded-lg data-[state=active]:bg-slate-100 data-[state=active]:text-slate-900 data-[state=active]:font-bold">
                    <Edit3 className="h-3.5 w-3.5 text-slate-700" />
                    Editar
                  </TabsTrigger>
                  <TabsTrigger value="signature" className="gap-1 font-semibold text-xs py-1.5 rounded-lg data-[state=active]:bg-slate-100 data-[state=active]:text-slate-900 data-[state=active]:font-bold">
                    <PenTool className="h-3.5 w-3.5 text-slate-700" />
                    Firma
                  </TabsTrigger>
                </TabsList>

                {/* Tab 1: Refinamiento IA */}
                <TabsContent value="ai" className="space-y-4 pt-3">
                  <AiRefinementCard
                    initialRawNotes={observationsText}
                    onApplyRefinedText={(refined) => setObservationsText(refined)}
                  />
                </TabsContent>

                {/* Tab 2: Editor Completo */}
                <TabsContent value="edit" className="space-y-4 pt-3">
                  <div className="bg-white p-4 rounded-xl border border-slate-200/90 space-y-3.5 text-xs shadow-sm">
                    <h3 className="font-bold text-slate-900 text-xs flex items-center gap-2 border-b border-slate-100 pb-2">
                      <Sliders className="h-4 w-4 text-slate-700" />
                      Edición del Formato Schindler
                    </h3>

                    <div className="space-y-1">
                      <Label className="text-slate-600 font-semibold text-[11px]">De (Remitente)</Label>
                      <Textarea
                        rows={2}
                        value={senderName}
                        onChange={(e) => setSenderName(e.target.value)}
                        className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-slate-600 font-semibold text-[11px]">Para (Destinatario)</Label>
                      <Textarea
                        rows={2}
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-slate-600 font-semibold text-[11px]">Razón Social (Sección I)</Label>
                      <Input
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-slate-600 font-semibold text-[11px]">Dirección (Sección I)</Label>
                      <Input
                        value={clientAddress}
                        onChange={(e) => setClientAddress(e.target.value)}
                        className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label className="text-slate-600 font-semibold text-[11px]">Tipo de Contrato</Label>
                        <Input
                          value={contractType}
                          onChange={(e) => setContractType(e.target.value)}
                          className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-slate-600 font-semibold text-[11px]">Código del Ascensor</Label>
                        <Input
                          value={equipmentCode}
                          onChange={(e) => setEquipmentCode(e.target.value)}
                          className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label className="text-slate-600 font-semibold text-[11px]">Carga Útil (Sección II)</Label>
                        <Input
                          value={capacityKg}
                          onChange={(e) => setCapacityKg(e.target.value)}
                          className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-slate-600 font-semibold text-[11px]">Velocidad (Sección II)</Label>
                        <Input
                          value={speedMs}
                          onChange={(e) => setSpeedMs(e.target.value)}
                          className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-slate-600 font-semibold text-[11px]">Sistema de Tracción (Sección II)</Label>
                      <Input
                        value={equipmentModel}
                        onChange={(e) => setEquipmentModel(e.target.value)}
                        className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-slate-600 font-semibold text-[11px]">Resumen del Servicio (Sección III)</Label>
                      <Textarea
                        rows={3}
                        value={serviceSummaryText}
                        onChange={(e) => setServiceSummaryText(e.target.value)}
                        className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-slate-600 font-semibold text-[11px]">Observaciones del Equipo (Sección IV)</Label>
                      <Textarea
                        rows={4}
                        value={observationsText}
                        onChange={(e) => setObservationsText(e.target.value)}
                        className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                      />
                    </div>
                  </div>
                </TabsContent>

                {/* Tab 3: Firma Digital */}
                <TabsContent value="signature" className="space-y-4 pt-3">
                  <div className="bg-white p-4 rounded-xl border border-slate-200/90 space-y-3.5 text-xs shadow-sm">
                    <h3 className="font-bold text-slate-900 text-xs flex items-center gap-2 border-b border-slate-100 pb-2">
                      <PenTool className="h-4 w-4 text-slate-700" />
                      Configuración de Firma Digital
                    </h3>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label className="text-slate-600 font-semibold text-[11px]">Nombre del Firmante</Label>
                        <Input
                          value={executiveName}
                          onChange={(e) => setExecutiveName(e.target.value)}
                          className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-slate-600 font-semibold text-[11px]">Cargo del Firmante</Label>
                        <Input
                          value={executiveTitle}
                          onChange={(e) => setExecutiveTitle(e.target.value)}
                          className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-slate-600 font-semibold text-[11px]">Vista Previa de Firma Digital</Label>
                      <div className="border border-dashed border-slate-200 rounded-lg p-3 bg-slate-50/50 flex flex-col items-center justify-center min-h-[90px]">
                        {executiveSignatureUrl ? (
                          <div className="space-y-1.5 text-center">
                            <img src={executiveSignatureUrl} alt="Firma Digital" className="h-14 object-contain mx-auto" />
                            <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-medium">
                              Firma Activa Cargada
                            </Badge>
                          </div>
                        ) : (
                          <div className="text-center text-slate-400 text-xs space-y-1">
                            <ImageIcon className="h-6 w-6 text-slate-300 mx-auto" />
                            <p className="text-[11px]">Sin firma asignada aún</p>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-slate-600 font-semibold text-[11px]">Cargar Imagen de Firma</Label>
                      <Input
                        type="file"
                        accept="image/*"
                        onChange={handleSignatureFileUpload}
                        className="bg-slate-50/60 border-slate-200 text-xs file:bg-slate-200 file:text-slate-800 file:border-0 file:rounded-md file:px-2 file:py-1 file:font-semibold hover:file:bg-slate-300"
                      />
                    </div>
                  </div>
                </TabsContent>
              </Tabs>
            </div>

            {/* Panel Derecho: Formato Oficial Exacto Schindler Perú sobre Hoja A4 */}
            <div className="lg:col-span-7 bg-slate-200/60 p-4 sm:p-8 overflow-y-auto flex justify-center items-start border-l border-slate-200/60">
              <div
                style={{
                  transform: `scale(${zoomScale / 100})`,
                  transformOrigin: "top center",
                  transition: "transform 0.15s ease-out",
                }}
                className="bg-white text-slate-900 shadow-xl rounded-sm p-8 sm:p-12 w-full max-w-[210mm] min-h-[297mm] text-xs space-y-5 border border-slate-200/80 relative font-sans"
              >
                {/* Logo Schindler Superior Derecho */}
                <div className="flex justify-end mb-4">
                  <img src="/schindler-logo.png" alt="Schindler Logo" className="h-10 object-contain" />
                </div>

                {/* Bloque De / Para Formateado con Dos Puntos Alineados */}
                <div className="space-y-2 text-xs text-slate-900">
                  <div className="flex items-start">
                    <span className="font-bold w-16 text-slate-900 shrink-0">De</span>
                    <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                    <textarea
                      rows={2}
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      className="font-bold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full px-1 py-0.5 rounded transition-all resize-y"
                    />
                  </div>
                  <div className="flex items-start">
                    <span className="font-bold w-16 text-slate-900 shrink-0">Para</span>
                    <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                    <textarea
                      rows={2}
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      className="font-bold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full px-1 py-0.5 rounded transition-all resize-y"
                    />
                  </div>
                </div>

                {/* Línea Divisoria Completa */}
                <div className="border-b border-slate-400 my-4" />

                {/* I. Información del cliente */}
                <div className="space-y-2">
                  <h3 className="font-bold text-slate-900 text-xs tracking-tight mb-3">I.&nbsp;&nbsp;&nbsp;&nbsp;Información del cliente</h3>

                  <div className="space-y-1.5 text-xs text-slate-900">
                    <div className="flex items-start">
                      <span className="font-bold w-40 text-slate-900 shrink-0">Razón social</span>
                      <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                      <input
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full px-1 py-0.5 rounded transition-all"
                      />
                    </div>

                    <div className="flex items-start">
                      <span className="font-bold w-40 text-slate-900 shrink-0">Dirección</span>
                      <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                      <input
                        value={clientAddress}
                        onChange={(e) => setClientAddress(e.target.value)}
                        className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full px-1 py-0.5 rounded transition-all"
                      />
                    </div>

                    <div className="flex items-start">
                      <span className="font-bold w-40 text-slate-900 shrink-0">Tipo de contrato</span>
                      <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                      <input
                        value={contractType}
                        onChange={(e) => setContractType(e.target.value)}
                        className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full px-1 py-0.5 rounded transition-all"
                      />
                    </div>

                    <div className="flex items-start">
                      <span className="font-bold w-40 text-slate-900 shrink-0">Código del ascensor</span>
                      <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                      <input
                        value={equipmentCode}
                        onChange={(e) => setEquipmentCode(e.target.value)}
                        className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full px-1 py-0.5 rounded transition-all"
                      />
                    </div>
                  </div>
                </div>

                {/* II. Características técnicas del ascensor */}
                <div className="space-y-3 pt-2">
                  <h3 className="font-bold text-slate-900 text-xs tracking-tight">II.&nbsp;&nbsp;&nbsp;Características técnicas del ascensor</h3>

                  <p className="text-[11px] text-slate-800 leading-relaxed text-justify">
                    El ascensor ha sido fabricado por Schindler cumpliendo los estándares internacionales señalados en la norma EN81 (Norma Europea, publicada por el Comité Européenne de Normalisation, Vestion 1998) por lo tanto, todos los dispositivos que conforman este equipos han sido sometidos a las más exigentes pruebas de control de calidad. A continuación detallamos las características del equipo instalado en el edificio.
                  </p>

                  <div className="space-y-1.5 text-xs text-slate-900">
                    <div className="flex items-start">
                      <span className="font-bold w-40 text-slate-900 shrink-0">Tipo</span>
                      <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                      <input
                        value={equipmentType}
                        onChange={(e) => setEquipmentType(e.target.value)}
                        className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full px-1 py-0.5 rounded transition-all"
                      />
                    </div>

                    <div className="flex items-start">
                      <span className="font-bold w-40 text-slate-900 shrink-0">Carga Útil</span>
                      <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                      <input
                        value={capacityKg}
                        onChange={(e) => setCapacityKg(e.target.value)}
                        className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full px-1 py-0.5 rounded transition-all"
                      />
                    </div>

                    <div className="flex items-start">
                      <span className="font-bold w-40 text-slate-900 shrink-0">Velocidad</span>
                      <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                      <input
                        value={speedMs}
                        onChange={(e) => setSpeedMs(e.target.value)}
                        className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full px-1 py-0.5 rounded transition-all"
                      />
                    </div>

                    <div className="flex items-start">
                      <span className="font-bold w-40 text-slate-900 shrink-0">Fuerza motriz</span>
                      <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                      <input
                        value={powerVoltage}
                        onChange={(e) => setPowerVoltage(e.target.value)}
                        className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full px-1 py-0.5 rounded transition-all"
                      />
                    </div>

                    <div className="flex items-start">
                      <span className="font-bold w-40 text-slate-900 shrink-0">Sistema de tracción</span>
                      <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                      <input
                        value={equipmentModel}
                        onChange={(e) => setEquipmentModel(e.target.value)}
                        className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full px-1 py-0.5 rounded transition-all"
                      />
                    </div>
                  </div>
                </div>

                {/* III. Resumen del Servicio / Dispositivos de Seguridad */}
                <div className="space-y-2 pt-2">
                  <h3 className="font-bold text-slate-900 text-xs tracking-tight">
                    {isEmergency ? "III.  Resumen de Servicios de Atención de Emergencia" : "III. Características - Dispositivos de seguridad"}
                  </h3>

                  {!isEmergency && (
                    <div className="space-y-1.5 text-xs text-slate-900">
                      <div className="flex items-start">
                        <span className="font-bold w-40 text-slate-900 shrink-0">Limitador de velocidad</span>
                        <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                        <span className="text-slate-900">GBP</span>
                      </div>
                      <div className="flex items-start">
                        <span className="font-bold w-40 text-slate-900 shrink-0">Cable de limitador</span>
                        <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                        <span className="text-slate-900">6 mm de diámetro</span>
                      </div>
                      <div className="flex items-start">
                        <span className="font-bold w-40 text-slate-900 shrink-0">Cables suspensión</span>
                        <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                        <span className="text-slate-900">02 fajas de 30 cables c/u.</span>
                      </div>
                      <div className="flex items-start">
                        <span className="font-bold w-40 text-slate-900 shrink-0">Freno de Seguridad</span>
                        <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                        <span className="text-slate-900">GED 15 para riel de 9 mm</span>
                      </div>
                    </div>
                  )}

                  <div className="flex items-start text-xs pt-1">
                    <span className="font-bold w-40 text-slate-900 shrink-0">Detalle del servicio</span>
                    <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                    <textarea
                      rows={3}
                      value={serviceSummaryText}
                      onChange={(e) => setServiceSummaryText(e.target.value)}
                      className="w-full text-slate-800 bg-transparent border border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none p-1 rounded transition-all resize-y"
                    />
                  </div>
                </div>

                {/* IV. Observaciones del equipo */}
                <div className="space-y-2 pt-2">
                  <h3 className="font-bold text-slate-900 text-xs tracking-tight">IV.  Observaciones del equipo</h3>
                  <div className="flex items-start text-xs">
                    <span className="font-bold w-40 text-slate-900 shrink-0">Observaciones</span>
                    <span className="font-bold w-4 text-slate-900 shrink-0">:</span>
                    <textarea
                      rows={3}
                      value={observationsText}
                      onChange={(e) => setObservationsText(e.target.value)}
                      className="w-full text-slate-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none p-1 rounded transition-all resize-y"
                    />
                  </div>
                </div>

                {/* V. Panel Fotográfico */}
                {reportData.attachments && reportData.attachments.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <h3 className="font-bold text-slate-900 text-xs tracking-tight">V.   Panel Fotográfico de Evidencias</h3>
                    <div className="grid grid-cols-2 gap-4">
                      {reportData.attachments.slice(0, 4).map((att: any) => (
                        <div key={att.id} className="border border-slate-200 rounded p-2 text-center bg-slate-50">
                          {att.url ? (
                            <img src={att.url} alt={att.category} className="h-32 w-full object-cover rounded" />
                          ) : (
                            <div className="h-32 bg-slate-200 flex items-center justify-center text-slate-400">Sin vista previa</div>
                          )}
                          <span className="text-[11px] font-medium text-slate-600 mt-1 block">{att.category || "Evidencia de Terreno"}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Cierre Estándar Schindler */}
                <div className="pt-4 border-t border-slate-400 space-y-3 text-[11px] text-slate-700 leading-relaxed">
                  <div>
                    <h4 className="font-bold text-slate-900">Repuestos Originales Schindler</h4>
                    <p>
                      Sin importar los años que tenga un ascensor siempre contará con los repuestos originales que necesite. Schindler mantiene alta disponibilidad de partes y componentes, listos para ser enviados al lugar donde se requiera.
                    </p>
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900">Atención de Emergencia SAC</h4>
                    <p>
                      En caso de que un equipo necesite atención puede contar con el SAC Schindler para responder rápida y profesionalmente (+51 01 253 5555). En cualquier momento del día, en cualquier día del año, con una sola llamada hará que la red de servicios Schindler entre en acción de inmediato.
                    </p>
                  </div>
                  <p className="font-bold text-[#DC0000] italic text-center text-xs pt-1">
                    Sirva la presente para los fines que el cliente esté en cobertura.
                  </p>
                </div>

                {/* Firma Digital */}
                <div className="flex justify-end pt-6">
                  <div className="text-center border-t border-slate-900 pt-2 w-64 space-y-1">
                    {executiveSignatureUrl ? (
                      <img src={executiveSignatureUrl} alt="Firma Digital" className="h-14 object-contain mx-auto mb-1" />
                    ) : (
                      <div className="h-10 border border-dashed border-slate-300 rounded flex items-center justify-center text-[10px] text-slate-400 mb-1">
                        Sin firma asignada aún
                      </div>
                    )}
                    <input
                      value={executiveName}
                      onChange={(e) => setExecutiveName(e.target.value)}
                      className="font-bold text-slate-900 text-xs text-center bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full px-1 py-0.5 rounded transition-all"
                    />
                    <input
                      value={executiveTitle}
                      onChange={(e) => setExecutiveTitle(e.target.value)}
                      className="text-[11px] text-slate-500 font-medium text-center bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full px-1 py-0.5 rounded transition-all"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
