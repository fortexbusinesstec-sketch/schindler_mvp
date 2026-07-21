"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Sparkles, CheckCircle2, RefreshCw } from "lucide-react"
import { toast } from "sonner"

interface AiRefinementCardProps {
  initialRawNotes: string
  onApplyRefinedText: (refinedText: string) => void
}

export function AiRefinementCard({ initialRawNotes, onApplyRefinedText }: AiRefinementCardProps) {
  const [rawNotes, setRawNotes] = useState(initialRawNotes)
  const [isProcessing, setIsProcessing] = useState(false)
  const [result, setResult] = useState<{ professional: string; client: string; modelUsed?: string } | null>(null)
  const [selectedVariant, setSelectedVariant] = useState<"professional" | "client">("professional")

  async function handleProcessAI() {
    if (!rawNotes.trim()) return
    setIsProcessing(true)
    try {
      const res = await fetch("/api/reports/refine-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawNotes }),
      })
      const json = await res.json()
      if (json.success) {
        setResult(json.data)
        toast.success("Observaciones refinadas con Inteligencia Artificial")
      } else {
        toast.error(json.message || "Error al refinar observaciones")
      }
    } catch {
      toast.error("Error de conexión con la IA")
    } finally {
      setIsProcessing(false)
    }
  }

  function handleApply() {
    if (!result) return
    const textToApply = selectedVariant === "professional" ? result.professional : result.client
    onApplyRefinedText(textToApply)
    toast.success("Texto refinado aplicado al informe final")
  }

  return (
    <Card className="border border-slate-200/90 bg-white text-slate-900 shadow-sm rounded-xl overflow-hidden font-sans">
      <CardHeader className="pb-3 pt-4 px-4 border-b border-slate-100 bg-slate-50/50">
        <div className="flex items-center justify-between">
          <CardTitle className="text-xs font-bold text-slate-900 flex items-center gap-2">
            <div className="p-1 rounded-md bg-purple-50 text-purple-600 border border-purple-100">
              <Sparkles className="h-3.5 w-3.5" />
            </div>
            Refinamiento de Observaciones con IA
          </CardTitle>
          {result?.modelUsed && (
            <Badge variant="outline" className="text-[10px] bg-slate-100 text-slate-600 border-slate-200 font-medium">
              {result.modelUsed}
            </Badge>
          )}
        </div>
        <CardDescription className="text-[11px] text-slate-500 font-normal mt-1">
          Convierte las notas crudas del técnico en una redacción técnica corporativa para el cliente.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3.5 p-4">
        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold text-slate-600">
            Notas Crudas del Técnico en Terreno
          </label>
          <Textarea
            value={rawNotes}
            onChange={(e) => setRawNotes(e.target.value)}
            placeholder="Ej. contactor desgastado, hace ruido..."
            rows={3}
            className="text-xs bg-slate-50/60 border-slate-200 text-slate-900 placeholder:text-slate-400 font-normal rounded-lg shadow-2xs focus-visible:ring-purple-600 focus-visible:bg-white"
          />
        </div>

        <Button
          onClick={handleProcessAI}
          disabled={isProcessing || !rawNotes.trim()}
          className="bg-purple-600 hover:bg-purple-700 text-white font-medium text-xs gap-2 w-full sm:w-auto rounded-lg shadow-sm"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isProcessing ? "animate-spin" : ""}`} />
          {isProcessing ? "Refinando con IA..." : "Refinar con IA ✨"}
        </Button>

        {result && (
          <div className="space-y-3 pt-2 bg-slate-50 p-3 rounded-lg border border-slate-200">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-900">
                Selecciona la versión a incluir:
              </span>
              <Button onClick={handleApply} size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs gap-1 rounded-md">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Aplicar al Informe
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div
                onClick={() => setSelectedVariant("professional")}
                className={`p-3 rounded-lg border cursor-pointer transition-all ${
                  selectedVariant === "professional"
                    ? "border-purple-600 bg-purple-50/50 ring-1 ring-purple-600"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-[11px] text-purple-950">
                    Profesional Ejecutiva
                  </span>
                  {selectedVariant === "professional" && (
                    <Badge className="bg-purple-600 text-white text-[9px] font-medium">Seleccionada</Badge>
                  )}
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed">
                  {result.professional}
                </p>
              </div>

              <div
                onClick={() => setSelectedVariant("client")}
                className={`p-3 rounded-lg border cursor-pointer transition-all ${
                  selectedVariant === "client"
                    ? "border-purple-600 bg-purple-50/50 ring-1 ring-purple-600"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-[11px] text-purple-950">
                    Explicativa Cliente
                  </span>
                  {selectedVariant === "client" && (
                    <Badge className="bg-purple-600 text-white text-[9px] font-medium">Seleccionada</Badge>
                  )}
                </div>
                <p className="text-[11px] text-slate-700 leading-relaxed">
                  {result.client}
                </p>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
