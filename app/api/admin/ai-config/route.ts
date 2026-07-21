import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireAdminRequest } from '@/lib/auth/guards'
import { getActiveAiSettings, runAiConfigMigration, DEFAULT_SYSTEM_PROMPT } from '@/lib/db/ai-config-schema'

export async function GET(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response

  try {
    const settings = await getActiveAiSettings(db)
    // Ocultar parcialmente la clave API por seguridad en la UI
    const maskedKey = settings.apiKey
      ? `${settings.apiKey.slice(0, 4)}...${settings.apiKey.slice(-4)}`
      : ''

    return NextResponse.json({
      success: true,
      data: {
        ...settings,
        maskedApiKey: maskedKey,
        hasApiKey: Boolean(settings.apiKey),
      },
    })
  } catch (error) {
    console.error('Error fetching AI settings:', error)
    return NextResponse.json(
      { success: false, message: 'Error al obtener configuración de IA' },
      { status: 500 }
    )
  }
}

export async function POST(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response

  try {
    await runAiConfigMigration(db)
    const body = await request.json()
    const { provider, modelName, apiKey, systemPrompt, temperature } = body

    if (!provider || !['openrouter', 'openai'].includes(provider)) {
      return NextResponse.json(
        { success: false, message: 'El proveedor debe ser openrouter o openai' },
        { status: 400 }
      )
    }

    if (!modelName) {
      return NextResponse.json(
        { success: false, message: 'Debes seleccionar un modelo' },
        { status: 400 }
      )
    }

    const now = new Date().toISOString()
    const promptValue = typeof systemPrompt === 'string' && systemPrompt.trim() ? systemPrompt.trim() : DEFAULT_SYSTEM_PROMPT
    const tempValue = typeof temperature === 'number' && !isNaN(temperature) ? temperature : 0.3

    // Si se pasa apiKey vacía, mantener la existente si había una
    let keyToSave = apiKey !== undefined ? apiKey.trim() : ''
    if (!keyToSave) {
      const current = await getActiveAiSettings(db)
      keyToSave = current.apiKey
    }

    await db.execute({
      sql: `UPDATE ai_settings SET
        provider = ?,
        model_name = ?,
        api_key = ?,
        system_prompt = ?,
        temperature = ?,
        updated_at = ?
      WHERE id = 'default-ai-config'`,
      args: [provider, modelName, keyToSave, promptValue, tempValue, now],
    })

    return NextResponse.json({
      success: true,
      message: 'Configuración de IA guardada correctamente',
      data: { provider, modelName, hasApiKey: Boolean(keyToSave) },
    })
  } catch (error) {
    console.error('Error saving AI settings:', error)
    return NextResponse.json(
      { success: false, message: 'Error al guardar configuración de IA' },
      { status: 500 }
    )
  }
}
