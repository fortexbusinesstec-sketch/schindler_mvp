"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Sparkles, Key, Cpu, Save, RefreshCw, CheckCircle2, Bot } from "lucide-react"
import { toast } from "sonner"

export function AiConfigManager() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)

  // Settings State
  const [provider, setProvider] = useState<"openrouter" | "openai">("openrouter")
  const [modelName, setModelName] = useState("deepseek/deepseek-chat")
  const [apiKey, setApiKey] = useState("")
  const [maskedApiKey, setMaskedApiKey] = useState("")
  const [systemPrompt, setSystemPrompt] = useState("")
  const [temperature, setTemperature] = useState(0.3)

  // Test Box State
  const [testNotes, setTestNotes] = useState("contactor malogrado, hace ruido al arrancar el motor")
  const [testResult, setTestResult] = useState<{ professional: string; client: string; modelUsed?: string } | null>(null)

  const fetchSettings = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/admin/ai-config")
      const json = await res.json()
      if (json.success) {
        setProvider(json.data.provider)
        setModelName(json.data.modelName)
        setMaskedApiKey(json.data.maskedApiKey)
        setSystemPrompt(json.data.systemPrompt)
        setTemperature(json.data.temperature)
      } else {
        toast.error(json.message || "Error al cargar configuración de IA")
      }
    } catch {
      toast.error("Error de conexión al cargar configuración de IA")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchSettings()
  }, [fetchSettings])

  async function handleSave() {
    setSaving(true)
    try {
      const res = await fetch("/api/admin/ai-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          modelName,
          apiKey,
          systemPrompt,
          temperature,
        }),
      })
      const json = await res.json()
      if (json.success) {
        toast.success("Configuración de Inteligencia Artificial guardada")
        setApiKey("")
        fetchSettings()
      } else {
        toast.error(json.message || "Error al guardar")
      }
    } catch {
      toast.error("Error de conexión al guardar")
    } finally {
      setSaving(false)
    }
  }

  async function handleTestRefinement() {
    if (!testNotes.trim()) return
    setTesting(true)
    setTestResult(null)
    try {
      const res = await fetch("/api/reports/refine-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawNotes: testNotes,
          overrideProvider: provider,
          overrideModel: modelName,
          customSystemPrompt: systemPrompt,
        }),
      })
      const json = await res.json()
      if (json.success) {
        setTestResult(json.data)
        toast.success("Prueba de refinamiento IA completada")
      } else {
        toast.error(json.message || "Error al probar refinamiento")
      }
    } catch {
      toast.error("Error de conexión al probar refinamiento")
    } finally {
      setTesting(false)
    }
  }

  const modelOptions =
    provider === "openrouter"
      ? [
          { value: "deepseek/deepseek-chat", label: "DeepSeek V3 (OpenRouter)" },
          { value: "deepseek/deepseek-r1", label: "DeepSeek R1 Reasoning (OpenRouter)" },
          { value: "openai/gpt-4o", label: "OpenAI GPT-4o (OpenRouter)" },
          { value: "openai/gpt-4o-mini", label: "OpenAI GPT-4o-mini (OpenRouter)" },
          { value: "anthropic/claude-3.5-sonnet", label: "Claude 3.5 Sonnet (OpenRouter)" },
        ]
      : [
          { value: "gpt-4o", label: "GPT-4o (OpenAI Directo)" },
          { value: "gpt-4o-mini", label: "GPT-4o-mini (OpenAI Directo)" },
          { value: "gpt-4-turbo", label: "GPT-4 Turbo (OpenAI Directo)" },
        ]

  if (loading) {
    return <div className="py-12 text-center text-muted-foreground">Cargando configuración de IA...</div>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-purple-600" />
            Configuración de Inteligencia Artificial
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Selecciona el proveedor, modelo de IA (DeepSeek / GPT) y personaliza las instrucciones de estilo para refinar los informes técnicos.
          </p>
        </div>

        <Button onClick={handleSave} disabled={saving} className="bg-purple-600 hover:bg-purple-700 text-white gap-2">
          <Save className="h-4 w-4" />
          {saving ? "Guardando..." : "Guardar Configuración"}
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Panel de Ajustes de Proveedor y Modelo */}
        <Card className="border border-border">
          <CardHeader>
            <CardTitle className="text-lg font-bold flex items-center gap-2">
              <Cpu className="h-5 w-5 text-purple-600" />
              Proveedor y Modelo Activo
            </CardTitle>
            <CardDescription>Elige entre OpenRouter v4 (DeepSeek V3/R1) o la API directa de OpenAI.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Proveedor de IA</Label>
              <Select
                value={provider}
                onValueChange={(val: "openrouter" | "openai") => {
                  setProvider(val)
                  if (val === "openrouter") setModelName("deepseek/deepseek-chat")
                  else setModelName("gpt-4o-mini")
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="openrouter">OpenRouter API v4 (DeepSeek & Multi-Modelos)</SelectItem>
                  <SelectItem value="openai">OpenAI Direct API</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Modelo de IA Seleccionado</Label>
              <Select value={modelName} onValueChange={setModelName}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {modelOptions.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <Key className="h-4 w-4 text-amber-500" />
                API Key ({provider === "openrouter" ? "OpenRouter" : "OpenAI"})
              </Label>
              <Input
                type="password"
                placeholder={maskedApiKey ? `Guardada (${maskedApiKey}) — Deja en blanco para mantener` : "sk-or-v1-..."}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
              />
              <p className="text-[11px] text-slate-400">
                Las claves de API están cifradas y nunca se exponen al cliente.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between">
                <Label>Temperatura (Creatividad vs Rigor)</Label>
                <span className="text-xs font-mono">{temperature}</span>
              </div>
              <Input
                type="number"
                min="0"
                max="1"
                step="0.1"
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
              />
            </div>
          </CardContent>
        </Card>

        {/* Editor de Prompt de Sistema */}
        <Card className="border border-border">
          <CardHeader>
            <CardTitle className="text-lg font-bold flex items-center gap-2">
              <Bot className="h-5 w-5 text-purple-600" />
              Prompt del Sistema Corporativo
            </CardTitle>
            <CardDescription>Instrucciones generales de tono, vocabulario y formato enviadas al modelo de IA.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Textarea
              rows={9}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              className="font-mono text-xs leading-relaxed"
            />
          </CardContent>
        </Card>
      </div>

      {/* Caja de Prueba en Tiempo Real */}
      <Card className="border border-purple-200 dark:border-purple-900 bg-purple-50/40 dark:bg-purple-950/20">
        <CardHeader>
          <CardTitle className="text-lg font-bold text-purple-900 dark:text-purple-300 flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-purple-600" />
            Probar Refinamiento en Tiempo Real
          </CardTitle>
          <CardDescription>Escribe una observación cruda de técnico para previsualizar el resultado generado por el modelo seleccionado.</CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs font-medium text-purple-900 dark:text-purple-200">
              Observación Cruda de Prueba
            </Label>
            <Input
              value={testNotes}
              onChange={(e) => setTestNotes(e.target.value)}
              placeholder="Ej. contactor malogrado, hace ruido al arrancar..."
            />
          </div>

          <Button
            onClick={handleTestRefinement}
            disabled={testing || !testNotes.trim()}
            className="bg-purple-600 hover:bg-purple-700 text-white gap-2"
          >
            <RefreshCw className={`h-4 w-4 ${testing ? "animate-spin" : ""}`} />
            {testing ? "Procesando con IA..." : "Probar Modelo Activo"}
          </Button>

          {testResult && (
            <div className="mt-4 space-y-3 bg-white dark:bg-slate-900 p-4 rounded-lg border border-purple-200 text-xs">
              <div className="flex items-center justify-between border-b pb-2">
                <Badge variant="outline" className="text-[10px] text-purple-700">
                  Modelo Utilizado: {testResult.modelUsed}
                </Badge>
                <span className="text-green-600 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Procesado con éxito
                </span>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Versión Profesional Ejecutiva (Para Informe Oficial)
                </h4>
                <p className="text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-2.5 rounded border">
                  {testResult.professional}
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 dark:text-slate-200 mb-1">
                  Versión Explicativa (Para Cliente)
                </h4>
                <p className="text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-2.5 rounded border">
                  {testResult.client}
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
