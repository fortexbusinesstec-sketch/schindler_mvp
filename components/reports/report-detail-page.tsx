"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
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
  ArrowLeft,
} from "lucide-react"
import { AiRefinementCard } from "@/components/reports/ai-refinement-card"
import { toast } from "sonner"

export default function ReportDetailPage({ workOrderId }: { workOrderId: string }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [reportData, setReportData] = useState<any>(null)
  const [zoomScale, setZoomScale] = useState(100)
  const [activeTab, setActiveTab] = useState<"ai" | "edit" | "signature">("ai")

  const [senderName, setSenderName] = useState("Sr. Olegario Regalado\nSupervisor de Mantenimiento\nAscensores Schindler del Perú S.A.")
  const [recipientName, setRecipientName] = useState("Sr. Diomedes Zapata Muñoz\nPresidente de la Junta de Propietarios")
  const [clientName, setClientName] = useState("Jta. Prop. Condominio Santa Clara")
  const [clientAddress, setClientAddress] = useState("Agrup. Rural del Fundo La Estrella - Av. Central, Ate, Lima - Perú")
  const [contractType, setContractType] = useState("Estándar (SS)")
  const [equipmentType, setEquipmentType] = useState("Ascensor para pasajeros")
  const [equipmentCode, setEquipmentCode] = useState("10643033")
  const [equipmentModel, setEquipmentModel] = useState("")
  const [capacityKg, setCapacityKg] = useState<string | number>("")
  const [speedMs, setSpeedMs] = useState<string | number>("")
  const [equipmentStops, setEquipmentStops] = useState<string | number>("")
  const [equipmentAccesses, setEquipmentAccesses] = useState<string | number>("")
  const [equipmentFloors, setEquipmentFloors] = useState<string | number>("")
  const [equipmentBasements, setEquipmentBasements] = useState<string | number>("")
  const [fabricCode, setFabricCode] = useState("")
  const [operationMode, setOperationMode] = useState("")
  const [environment, setEnvironment] = useState("")
  const [controlType, setControlType] = useState("")

  const [serviceSummaryText, setServiceSummaryText] = useState("")
  const [observationsText, setObservationsText] = useState("")

  const [executiveName, setExecutiveName] = useState("Ing. Melvin Meza")
  const [executiveTitle, setExecutiveTitle] = useState("Ejecutivo Cuentas Clave / Supervisor")
  const [executiveSignatureUrl, setExecutiveSignatureUrl] = useState<string>("")
  const [equipmentLocation, setEquipmentLocation] = useState("")
  const [companyAddress, setCompanyAddress] = useState("")
  const [companyPhone, setCompanyPhone] = useState("")
  const [companyWebsite, setCompanyWebsite] = useState("")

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
        if (d.equipment?.modelName) setEquipmentModel(d.equipment.modelName)
        if (d.equipment?.capacityKg != null) setCapacityKg(Number(d.equipment.capacityKg))
        if (d.equipment?.speedMs != null) setSpeedMs(Number(d.equipment.speedMs))
        if (d.equipment?.stops != null) setEquipmentStops(Number(d.equipment.stops))
        if (d.equipment?.accesses != null) setEquipmentAccesses(Number(d.equipment.accesses))
        if (d.equipment?.floors != null) setEquipmentFloors(Number(d.equipment.floors))
        if (d.equipment?.basements != null) setEquipmentBasements(Number(d.equipment.basements))
        if (d.equipment?.fabricCode) setFabricCode(d.equipment.fabricCode)
        if (d.equipment?.operationMode) setOperationMode(d.equipment.operationMode)
        if (d.equipment?.environment) setEnvironment(d.equipment.environment)
        if (d.equipment?.controlType) setControlType(d.equipment.controlType)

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
        } else if (d.companyProfile?.adminSignatureUrl) {
          setExecutiveSignatureUrl(d.companyProfile.adminSignatureUrl)
        }
        if (d.companyProfile?.adminName) setExecutiveName(d.companyProfile.adminName)
        if (d.companyProfile?.adminTitle) setExecutiveTitle(d.companyProfile.adminTitle)
        if (d.order?.costCenterAddress) setEquipmentLocation(d.order.costCenterAddress)
        else if (d.client?.address) setEquipmentLocation(d.client.address)
        else if (d.order?.location?.address) setEquipmentLocation(d.order.location.address)
        if (d.companyProfile?.address) setCompanyAddress(d.companyProfile.address)
        if (d.companyProfile?.phone) setCompanyPhone(d.companyProfile.phone)
        if (d.companyProfile?.website) setCompanyWebsite(d.companyProfile.website)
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
    if (workOrderId) {
      fetchReportData(workOrderId)
    }
  }, [workOrderId, fetchReportData])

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

  const isEmergency = reportData?.order?.type === "EMERGENCY"

  return (
    <div className="h-full flex flex-col bg-white text-slate-900 font-sans">
      {/* Header Bar */}
      <div className="bg-[#F0F0F0] px-6 py-3 space-y-2 border-b border-[#a8aaa6] shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => router.push('/inventory/reports')}
            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-[#d0d2ce] transition-colors shrink-0"
            title="Volver"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="bg-white p-2 rounded-lg border border-[#a8aaa6] shrink-0">
            <FileText className="h-4 w-4 text-red-600" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-800 tracking-tight truncate">
                Informe Oficial Schindler — OT #{reportData?.order?.orderNumber || workOrderId?.slice(0, 8)}
              </span>
              <Badge variant="outline" className="bg-white text-slate-700 border-[#a8aaa6] text-[10px] font-medium shrink-0">
                {isEmergency ? "OT EMERGENCIA" : "OT CORRECTIVA"}
              </Badge>
            </div>
            <p className="text-[11px] text-slate-500 font-normal mt-0.5 truncate">
              Ascensores Schindler del Perú S.A. · Formato Oficial Corporativo
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 pl-10">
          <span className="text-[11px] font-medium text-slate-600 mr-1 shrink-0">Opciones:</span>
          <div className="flex items-center bg-white rounded-lg p-1 border border-[#a8aaa6] text-xs">
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 text-slate-600 hover:text-slate-900"
              onClick={() => setZoomScale((z) => Math.max(60, z - 10))}
              title="Alejar"
            >
              <ZoomOut className="h-3 w-3" />
            </Button>
            <span className="px-2 font-mono text-[11px] text-slate-700 font-medium">{zoomScale}%</span>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 text-slate-600 hover:text-slate-900"
              onClick={() => setZoomScale((z) => Math.min(140, z + 10))}
              title="Acercar"
            >
              <ZoomIn className="h-3 w-3" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 text-slate-600 hover:text-slate-900"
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
            className="bg-white hover:bg-gray-100 text-slate-700 border-[#a8aaa6] gap-1.5 text-xs font-medium rounded-lg"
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
      </div>

      {/* Content */}
      {loading ? (
        <div className="py-24 text-center text-slate-400 space-y-3 bg-slate-50 flex-1">
          <Sparkles className="h-7 w-7 text-purple-600 animate-spin mx-auto" />
          <p className="font-medium text-slate-600 text-xs">Cargando formato oficial de Schindler...</p>
        </div>
      ) : !reportData ? (
        <div className="py-24 text-center text-slate-400 bg-slate-50 flex-1 text-xs">No hay datos disponibles para esta orden.</div>
      ) : (
        <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12 bg-slate-50">
          {/* Left Panel: Tabs */}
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

              <TabsContent value="ai" className="space-y-4 pt-3">
                <AiRefinementCard
                  initialRawNotes={observationsText}
                  onApplyRefinedText={(refined) => setObservationsText(refined)}
                />
              </TabsContent>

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
                    <div className="space-y-1">
                      <Label className="text-slate-600 font-semibold text-[11px]">Paradas</Label>
                      <Input
                        value={equipmentStops}
                        onChange={(e) => setEquipmentStops(e.target.value)}
                        className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-slate-600 font-semibold text-[11px]">Accesos</Label>
                      <Input
                        value={equipmentAccesses}
                        onChange={(e) => setEquipmentAccesses(e.target.value)}
                        className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-slate-600 font-semibold text-[11px]">Pisos</Label>
                      <Input
                        value={equipmentFloors}
                        onChange={(e) => setEquipmentFloors(e.target.value)}
                        className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-slate-600 font-semibold text-[11px]">Sótanos</Label>
                      <Input
                        value={equipmentBasements}
                        onChange={(e) => setEquipmentBasements(e.target.value)}
                        className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-slate-600 font-semibold text-[11px]">Cód. Fabricante</Label>
                      <Input
                        value={fabricCode}
                        onChange={(e) => setFabricCode(e.target.value)}
                        className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-slate-600 font-semibold text-[11px]">Modo Operación</Label>
                      <Input
                        value={operationMode}
                        onChange={(e) => setOperationMode(e.target.value)}
                        className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-slate-600 font-semibold text-[11px]">Ambiente</Label>
                      <Input
                        value={environment}
                        onChange={(e) => setEnvironment(e.target.value)}
                        className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-slate-600 font-semibold text-[11px]">Control</Label>
                      <Input
                        value={controlType}
                        onChange={(e) => setControlType(e.target.value)}
                        className="bg-slate-50/60 border-slate-200 text-slate-900 font-normal text-xs rounded-lg"
                      />
                    </div>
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

          {/* Right Panel: PDF Preview */}
          <div className="lg:col-span-7 bg-slate-200/60 p-4 sm:p-8 overflow-y-auto flex justify-center items-start border-l border-slate-200/60">
            <div
              style={{
                transform: `scale(${zoomScale / 100})`,
                transformOrigin: "top center",
                transition: "transform 0.15s ease-out",
              }}
              className="bg-white text-slate-900 shadow-xl rounded-sm p-8 sm:p-12 w-full max-w-[210mm] min-h-[297mm] text-xs space-y-5 border border-slate-200/80 relative font-sans"
            >
              <div className="flex justify-between items-start mb-4">
                <div>
                  <p className="font-bold text-slate-800 text-xs">Ascensores Schindler del Perú S.A</p>
                </div>
                <img src="/schindler-logo.png" alt="Schindler Logo" className="h-10 object-contain" />
              </div>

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

              <div className="border-b border-slate-400 my-4" />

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

              <div className="space-y-3 pt-2">
                <h3 className="font-bold text-slate-900 text-xs tracking-tight">II.&nbsp;&nbsp;&nbsp;Características técnicas del ascensor</h3>
                <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-slate-900">
                  <div className="flex items-start">
                    <span className="font-bold w-32 text-slate-900 shrink-0">Tipo</span>
                    <span className="font-bold w-3 text-slate-900 shrink-0">:</span>
                    <input
                      value={equipmentType}
                      onChange={(e) => setEquipmentType(e.target.value)}
                      className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full min-w-0 px-1 py-0.5 rounded transition-all"
                    />
                  </div>
                  <div className="flex items-start">
                    <span className="font-bold w-32 text-slate-900 shrink-0">Modelo</span>
                    <span className="font-bold w-3 text-slate-900 shrink-0">:</span>
                    <input
                      value={equipmentModel}
                      onChange={(e) => setEquipmentModel(e.target.value)}
                      className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full min-w-0 px-1 py-0.5 rounded transition-all"
                    />
                  </div>
                  <div className="flex items-start">
                    <span className="font-bold w-32 text-slate-900 shrink-0">Carga Útil</span>
                    <span className="font-bold w-3 text-slate-900 shrink-0">:</span>
                    <input
                      value={capacityKg}
                      onChange={(e) => setCapacityKg(e.target.value)}
                      className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full min-w-0 px-1 py-0.5 rounded transition-all"
                      placeholder="kg"
                    />
                  </div>
                  <div className="flex items-start">
                    <span className="font-bold w-32 text-slate-900 shrink-0">Velocidad</span>
                    <span className="font-bold w-3 text-slate-900 shrink-0">:</span>
                    <input
                      value={speedMs}
                      onChange={(e) => setSpeedMs(e.target.value)}
                      className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full min-w-0 px-1 py-0.5 rounded transition-all"
                      placeholder="m/s"
                    />
                  </div>
                  <div className="flex items-start">
                    <span className="font-bold w-32 text-slate-900 shrink-0">Paradas</span>
                    <span className="font-bold w-3 text-slate-900 shrink-0">:</span>
                    <input
                      value={equipmentStops}
                      onChange={(e) => setEquipmentStops(e.target.value)}
                      className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full min-w-0 px-1 py-0.5 rounded transition-all"
                    />
                  </div>
                  <div className="flex items-start">
                    <span className="font-bold w-32 text-slate-900 shrink-0">Accesos</span>
                    <span className="font-bold w-3 text-slate-900 shrink-0">:</span>
                    <input
                      value={equipmentAccesses}
                      onChange={(e) => setEquipmentAccesses(e.target.value)}
                      className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full min-w-0 px-1 py-0.5 rounded transition-all"
                    />
                  </div>
                  <div className="flex items-start">
                    <span className="font-bold w-32 text-slate-900 shrink-0">Pisos</span>
                    <span className="font-bold w-3 text-slate-900 shrink-0">:</span>
                    <input
                      value={equipmentFloors}
                      onChange={(e) => setEquipmentFloors(e.target.value)}
                      className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full min-w-0 px-1 py-0.5 rounded transition-all"
                    />
                  </div>
                  <div className="flex items-start">
                    <span className="font-bold w-32 text-slate-900 shrink-0">Sótanos</span>
                    <span className="font-bold w-3 text-slate-900 shrink-0">:</span>
                    <input
                      value={equipmentBasements}
                      onChange={(e) => setEquipmentBasements(e.target.value)}
                      className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full min-w-0 px-1 py-0.5 rounded transition-all"
                    />
                  </div>
                  <div className="flex items-start">
                    <span className="font-bold w-32 text-slate-900 shrink-0">Cód. fabricante</span>
                    <span className="font-bold w-3 text-slate-900 shrink-0">:</span>
                    <input
                      value={fabricCode}
                      onChange={(e) => setFabricCode(e.target.value)}
                      className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full min-w-0 px-1 py-0.5 rounded transition-all"
                    />
                  </div>
                  <div className="flex items-start">
                    <span className="font-bold w-32 text-slate-900 shrink-0">Modo operación</span>
                    <span className="font-bold w-3 text-slate-900 shrink-0">:</span>
                    <input
                      value={operationMode}
                      onChange={(e) => setOperationMode(e.target.value)}
                      className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full min-w-0 px-1 py-0.5 rounded transition-all"
                    />
                  </div>
                  <div className="flex items-start">
                    <span className="font-bold w-32 text-slate-900 shrink-0">Ambiente</span>
                    <span className="font-bold w-3 text-slate-900 shrink-0">:</span>
                    <input
                      value={environment}
                      onChange={(e) => setEnvironment(e.target.value)}
                      className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full min-w-0 px-1 py-0.5 rounded transition-all"
                    />
                  </div>
                  <div className="flex items-start">
                    <span className="font-bold w-32 text-slate-900 shrink-0">Control</span>
                    <span className="font-bold w-3 text-slate-900 shrink-0">:</span>
                    <input
                      value={controlType}
                      onChange={(e) => setControlType(e.target.value)}
                      className="text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-[#DC0000] focus:bg-white outline-none w-full min-w-0 px-1 py-0.5 rounded transition-all"
                    />
                  </div>
                </div>
              </div>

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

              <div className="space-y-2 pt-2">
                <h3 className="font-bold text-slate-900 text-xs tracking-tight">IV.  Observaciones del equipo</h3>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-300">
                      <th className="font-bold text-slate-700 text-center py-1 px-2">Equipo</th>
                      <th className="font-bold text-slate-700 text-center py-1 px-2">Tipo</th>
                      <th className="font-bold text-slate-700 text-center py-1 px-2">Ubicación</th>
                      <th className="font-bold text-slate-700 text-center py-1 px-2">Observación</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="py-1 px-2 text-center align-middle">{equipmentCode || '-'}</td>
                      <td className="py-1 px-2 text-center align-middle">{equipmentType || '-'}</td>
                      <td className="py-1 px-2 text-center align-middle">{equipmentLocation || '-'}</td>
                      <td className="py-1 px-2">
                        <textarea
                          rows={4}
                          value={observationsText}
                          onChange={(e) => setObservationsText(e.target.value)}
                          className="w-full text-slate-900 bg-yellow-50 border border-yellow-200 outline-none p-1 rounded text-xs resize-y"
                        />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {reportData.attachments && reportData.attachments.length > 0 && (
                <div className="space-y-2 pt-2">
                  <h3 className="font-bold text-slate-900 text-xs tracking-tight">VII.   Panel Fotográfico de Evidencias</h3>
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

              <div className="space-y-2 pt-4 border-t border-slate-400">
                <h3 className="font-bold text-slate-900 text-xs tracking-tight">V.  Repuestos Originales Schindler</h3>
                <p className="text-[11px] text-slate-700 leading-relaxed">
                  Sin importar los años que tenga un ascensor siempre contará con los repuestos originales que necesite. Schindler mantiene alta disponibilidad de partes y componentes, listos para ser enviados al lugar donde se requiera.
                </p>
              </div>

              <div className="space-y-2 pt-2">
                <h3 className="font-bold text-slate-900 text-xs tracking-tight">VI.  Atención de Emergencia SAC</h3>
                <p className="text-[11px] text-slate-700 leading-relaxed">
                  En caso de que un equipo necesite atención puede contar con el SAC Schindler para responder rápida y profesionalmente (+51 01 253 5555). En cualquier momento del día, en cualquier día del año, con una sola llamada hará que la red de servicios Schindler entre en acción de inmediato.
                </p>
                <p className="text-slate-800 text-xs pt-1">
                  Sirva la presente para los fines que el cliente esté en cobertura.
                </p>
              </div>

              <div className="flex justify-start pt-6">
                <div className="text-center w-72 space-y-1">
                  {executiveSignatureUrl ? (
                    <img src={executiveSignatureUrl} alt="Firma Digital" className="h-20 object-contain mx-auto mb-1" />
                  ) : (
                    <div className="h-14 border border-dashed border-slate-300 rounded flex items-center justify-center text-[10px] text-slate-400 mb-1">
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

              <div className="border-t border-slate-300 pt-3 mt-6 text-[10px] text-slate-500 space-y-1">
                {companyAddress && <p><span className="font-semibold text-slate-600">Dirección:</span> {companyAddress}</p>}
                {companyPhone && <p><span className="font-semibold text-slate-600">Telf:</span> {companyPhone}</p>}
                {companyWebsite && <p><span className="font-semibold text-slate-600">Web:</span> {companyWebsite}</p>}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
