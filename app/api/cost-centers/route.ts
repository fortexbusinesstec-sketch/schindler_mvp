import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import crypto from 'crypto'
import { requireAdminRequest } from '@/lib/auth/guards'

export async function GET(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { searchParams } = new URL(request.url)
    const clientId = searchParams.get('clientId')

    let sql = 'SELECT id, name FROM cost_center WHERE 1=1'
    const params: any[] = []

    if (clientId) {
      sql += ' AND client_id = ?'
      params.push(clientId)
    }

    sql += ' ORDER BY name ASC'

    const result = await db.execute({ sql, args: params })
    
    return NextResponse.json({ costCenters: result.rows })
  } catch (error) {
    console.error('Error fetching cost centers:', error)
    return NextResponse.json(
      { error: 'Failed to fetch cost centers' },
      { status: 500 }
    )
  }
}

export async function POST(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { name, address, district, contact_phone, client_id } = await request.json()

    if (!name || !address || !client_id) {
      return NextResponse.json(
        { success: false, message: 'Nombre, dirección y cliente son requeridos' },
        { status: 400 }
      )
    }

    const id = crypto.randomUUID()

    await db.execute({
      sql: 'INSERT INTO cost_center (id, name, address, district, contact_phone, client_id) VALUES (?, ?, ?, ?, ?, ?)',
      args: [id, name, address, district || null, contact_phone || null, client_id]
    })

    return NextResponse.json({
      success: true,
      message: 'Centro de costo creado exitosamente',
      data: { id }
    })
  } catch (error) {
    console.error('Error creating cost center:', error)
    return NextResponse.json(
      {
        success: false,
        message: 'Error al crear centro de costo',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}
