import type { Client } from '@libsql/client'
import { db } from '@/lib/db'

export interface AiSettings {
  id: string
  provider: 'openrouter' | 'openai'
  modelName: string
  apiKey: string
  systemPrompt: string
  temperature: number
  isActive: boolean
  updatedAt: string
}

export const DEFAULT_SYSTEM_PROMPT = `Eres un ingeniero especialista senior de Ascensores Schindler del Perú S.A.
Tu tarea es redactar y pulir las observaciones técnicas de terreno registradas en borrador por los técnicos de mantenimiento para el informe ejecutivo formal del cliente.

Instrucciones de redacción:
1. Mantén un tono técnico profesional, corporativo, preciso y educado.
2. Organiza las observaciones en párrafos claros explicando la causa del hallazgo, el componente afectado y las acciones de mantenimiento/reparación o recomendación de reemplazo.
3. No inventes datos que no estén presentes en las observaciones crudas del técnico.
4. Mantén la terminología corporativa oficial de Schindler.`

export async function runAiConfigMigration(client: Pick<Client, 'execute'> = db): Promise<void> {
  await client.execute(`
    CREATE TABLE IF NOT EXISTS ai_settings (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL CHECK(provider IN ('openrouter', 'openai')),
      model_name TEXT NOT NULL,
      api_key TEXT,
      system_prompt TEXT NOT NULL,
      temperature REAL NOT NULL DEFAULT 0.3,
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `)

  // Verificar si existe al menos un registro de configuración por defecto
  const existing = await client.execute('SELECT COUNT(*) as count FROM ai_settings')
  const count = Number(existing.rows[0]?.count ?? 0)

  if (count === 0) {
    await client.execute({
      sql: `INSERT INTO ai_settings (id, provider, model_name, api_key, system_prompt, temperature, is_active, updated_at)
            VALUES ('default-ai-config', 'openrouter', 'deepseek/deepseek-chat', '', ?, 0.3, 1, datetime('now'))`,
      args: [DEFAULT_SYSTEM_PROMPT],
    })
  }
}

export async function getActiveAiSettings(client: Pick<Client, 'execute'> = db): Promise<AiSettings> {
  await runAiConfigMigration(client)

  const result = await client.execute(`
    SELECT id, provider, model_name, api_key, system_prompt, temperature, is_active, updated_at
    FROM ai_settings
    WHERE is_active = 1
    LIMIT 1
  `)

  if (result.rows.length === 0) {
    return {
      id: 'default-ai-config',
      provider: 'openrouter',
      modelName: 'deepseek/deepseek-chat',
      apiKey: process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY || '',
      systemPrompt: DEFAULT_SYSTEM_PROMPT,
      temperature: 0.3,
      isActive: true,
      updatedAt: new Date().toISOString(),
    }
  }

  const row = result.rows[0]
  return {
    id: String(row.id),
    provider: (row.provider === 'openai' ? 'openai' : 'openrouter') as 'openrouter' | 'openai',
    modelName: String(row.model_name || 'deepseek/deepseek-chat'),
    apiKey: String(row.api_key || process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY || ''),
    systemPrompt: String(row.system_prompt || DEFAULT_SYSTEM_PROMPT),
    temperature: Number(row.temperature ?? 0.3),
    isActive: row.is_active === 1 || row.is_active === '1' || row.is_active === true,
    updatedAt: String(row.updated_at || new Date().toISOString()),
  }
}
