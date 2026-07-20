import { EquipmentView } from "@/components/admin/equipment"
import AdminLayout from "@/components/admin-layout"

export default function EquipmentPage() {
  return (
    <AdminLayout>
      <div className="flex-1 overflow-auto">
        <div className="max-w-6xl px-6 py-8">
          <EquipmentView />
        </div>
      </div>
    </AdminLayout>
  )
}
