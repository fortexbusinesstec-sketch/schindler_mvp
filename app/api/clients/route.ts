import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import crypto from 'crypto'
import { requireAdminRequest } from '@/lib/auth/guards'

export async function GET(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const result = await db.execute({
      sql: "SELECT id, name, billing_address, billing_email, status FROM client WHERE status = 'ACTIVO' ORDER BY name ASC",
      args: []
    })
    
    return NextResponse.json({ clients: result.rows });
  } catch (error) {
    console.error('Error fetching clients:', error);
    return NextResponse.json(
      { error: 'Failed to fetch clients' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const access = await requireAdminRequest(request)
  if (!access.ok) return access.response
  try {
    const { name, billing_address, billing_email, cost_centers } = await request.json()

    if (!name || !billing_address) {
      return NextResponse.json(
        { success: false, message: 'Nombre y dirección son requeridos' },
        { status: 400 }
      )
    }

    const clientId = crypto.randomUUID()

    await db.execute({
      sql: 'INSERT INTO client (id, name, billing_address, billing_email, status) VALUES (?, ?, ?, ?, ?)',
      args: [clientId, name, billing_address, billing_email || null, 'ACTIVO']
    })

    if (cost_centers && cost_centers.length > 0) {
      for (const cc of cost_centers) {
        const ccId = crypto.randomUUID()
        await db.execute({
          sql: 'INSERT INTO cost_center (id, client_id, name, address, district, latitude, longitude, contact_phone) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          args: [
            ccId,
            clientId,
            cc.name,
            cc.address,
            cc.district || null,
            cc.latitude || null,
            cc.longitude || null,
            cc.contact_phone || null,
          ]
        })
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Cliente creado exitosamente',
      data: { id: clientId }
    })
  } catch (error) {
    console.error('Error creating client:', error)
    return NextResponse.json(
      {
        success: false,
        message: 'Error al crear cliente',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}
