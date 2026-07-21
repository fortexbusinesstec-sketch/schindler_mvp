import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdminRequest } from '@/lib/auth/guards'
import { getActiveAiSettings } from '@/lib/db/ai-config-schema'

export async function POST(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response

  try {
    const { rawNotes, customSystemPrompt, overrideModel, overrideProvider } = await request.json()

    if (!rawNotes || typeof rawNotes !== 'string' || !rawNotes.trim()) {
      return NextResponse.json(
        { success: false, message: 'Se requieren observaciones para refinar' },
        { status: 400 }
      )
    }

    const settings = await getActiveAiSettings(db)
    const provider = overrideProvider || settings.provider
    const model = overrideModel || settings.modelName
    const apiKey = settings.apiKey || process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY || ''
    const systemPrompt = customSystemPrompt || settings.systemPrompt

    if (!apiKey) {
      // Fallback local formateado si no se ha configurado clave API
      return NextResponse.json({
        success: true,
        data: {
          professional: `Durante la inspección de terreno, el técnico registró las siguientes observaciones: "${rawNotes.trim()}". Se requiere verificación de cumplimiento técnico y seguimiento preventivo de componentes.`,
          client: `En la revisión del equipo se constató: "${rawNotes.trim()}". El equipo permanece bajo supervisión operativa.`,
          modelUsed: `${model} (Modo Demostración / Sin API Key)`,
          providerUsed: provider,
        },
      })
    }

    const endpoint =
      provider === 'openrouter'
        ? 'https://openrouter.ai/api/v1/chat/completions'
        : 'https://api.openai.com/v1/chat/completions'

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    }

    if (provider === 'openrouter') {
      headers['HTTP-Referer'] = 'https://schindler.pe'
      headers['X-Title'] = 'Schindler Field MVP'
    }

    const promptText = `
${systemPrompt}

Observaciones crudas ingresadas por el técnico en terreno:
"""
${rawNotes.trim()}
"""

Genera una respuesta en formato JSON estrictamente válido con la siguiente estructura:
{
  "professional": "Redacción técnica formal, elegante y corporativa para el informe cliente oficial de Schindler del Perú S.A.",
  "client": "Resumen claro y conciso en lenguaje sencillo orientado al cliente."
}
`

    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: 'Eres un asistente experto en redacción técnica corporativa de ascensores. Responde únicamente en formato JSON válido.' },
          { role: 'user', content: promptText },
        ],
        temperature: settings.temperature ?? 0.3,
        response_format: { type: 'json_object' },
      }),
    })

    if (!response.ok) {
      const errText = await response.text()
      console.error('AI API Error:', response.status, errText)
      throw new Error(`Error en API de IA (${response.status})`)
    }

    const json = await response.json()
    const content = json.choices?.[0]?.message?.content || '{}'

    let parsed = { professional: '', client: '' }
    try {
      parsed = JSON.parse(content)
    } catch {
      parsed = {
        professional: content,
        client: content,
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        professional: parsed.professional || content,
        client: parsed.client || content,
        modelUsed: model,
        providerUsed: provider,
      },
    })
  } catch (error) {
    console.error('Error in AI notes refinement:', error)
    return NextResponse.json(
      { success: false, message: 'Error al procesar refinamiento de IA' },
      { status: 500 }
    )
  }
}
