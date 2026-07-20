import { ComponentsList } from "@/components/admin/components-list"
import AdminLayout from "@/components/admin-layout"

export default function ComponentsPage() {
  return (
    <AdminLayout>
      <div className="flex-1 overflow-auto">
        <div className="max-w-6xl px-6 py-8">
          <ComponentsList />
        </div>
      </div>
    </AdminLayout>
  )
}
