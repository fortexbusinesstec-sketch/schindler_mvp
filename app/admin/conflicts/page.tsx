import { ConflictsManager } from "@/components/admin/conflicts-manager"
import AdminLayout from "@/components/admin-layout"

export default async function ConflictsPage() {
  return (
    <AdminLayout>
      <div className="flex-1 overflow-auto">
        <div className="max-w-6xl px-6 py-8">
          <ConflictsManager />
        </div>
      </div>
    </AdminLayout>
  )
}
