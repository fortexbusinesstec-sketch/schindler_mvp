import { UsersList } from "@/components/admin/users"
import AdminLayout from "@/components/admin-layout"
import { db } from "@/lib/db"

export default async function UsersPage() {
  const result = await db.execute({
    sql: 'SELECT id, full_name, email, phone, role, sap_employee_id, is_active FROM users ORDER BY full_name ASC',
    args: []
  })

  const users = result.rows.map((row: any) => ({
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone || '',
    role: row.role,
    sap_employee_id: row.sap_employee_id || '',
    is_active: Boolean(row.is_active),
  }))

  return (
    <AdminLayout>
      <div className="flex-1 overflow-auto">
        <div className="max-w-6xl px-6 py-8">
          <UsersList users={users} />
        </div>
      </div>
    </AdminLayout>
  )
}
