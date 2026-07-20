import { ClientsList } from "@/components/admin/clients"
import AdminLayout from "@/components/admin-layout"
import { db } from "@/lib/db"

export default async function ClientsPage() {
  const result = await db.execute({
    sql: `
      SELECT 
        c.id,
        c.name,
        c.billing_address,
        c.billing_email,
        c.status,
        COUNT(cc.id) as cost_center_count
      FROM client c
      LEFT JOIN cost_center cc ON cc.client_id = c.id
      GROUP BY c.id
      ORDER BY c.name ASC
    `,
    args: []
  })

  const clients = result.rows.map((row: any) => ({
    id: row.id,
    name: row.name,
    billing_address: row.billing_address || '',
    billing_email: row.billing_email || '',
    status: row.status,
    cost_center_count: Number(row.cost_center_count),
  }))

  return (
    <AdminLayout>
      <div className="flex-1 overflow-auto">
        <div className="max-w-6xl px-6 py-8">
          <ClientsList clients={clients} />
        </div>
      </div>
    </AdminLayout>
  )
}
