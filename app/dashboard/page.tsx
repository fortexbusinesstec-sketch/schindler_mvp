import { AlertTriangle, Activity, Clock, CheckCircle, XCircle, Building2, MapPin } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import AdminLayout from '@/components/admin-layout'
import { db } from '@/lib/db'
import { cn } from '@/lib/utils'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

interface OrderCounts {
  total: number
  emergency: number
  corrective: number
  pending: number
  assigned: number
  inProgress: number
}

interface EquipmentCounts {
  total: number
  operativos: number
  averia: number
  fueraServicio: number
}

async function getDashboardData() {
  try {
    // Contar órdenes activas
    const activeOrdersResult = await db.execute({
      sql: `
        SELECT 
          work_order_type,
          status,
          COUNT(*) as count
        FROM work_orders 
        WHERE status IN ('pending', 'assigned', 'in_progress')
        GROUP BY work_order_type, status
      `,
      args: []
    })

    const orderCounts: OrderCounts = {
      total: 0,
      emergency: 0,
      corrective: 0,
      pending: 0,
      assigned: 0,
      inProgress: 0
    }

    activeOrdersResult.rows.forEach((row: any) => {
      const count = Number(row.count)
      orderCounts.total += count
      
      if (row.work_order_type === 'EMERGENCY') {
        orderCounts.emergency += count
      } else if (row.work_order_type === 'CORRECTIVE') {
        orderCounts.corrective += count
      }

      if (row.status === 'pending') orderCounts.pending += count
      else if (row.status === 'assigned') orderCounts.assigned += count
      else if (row.status === 'in_progress') orderCounts.inProgress += count
    })

    // Contar equipos por estado
    const equipmentResult = await db.execute({
      sql: 'SELECT COUNT(*) as count FROM equipment',
      args: []
    })
    
    const equipmentAveriaResult = await db.execute({
      sql: "SELECT COUNT(DISTINCT equipment_id) as count FROM equipment_components WHERE current_status IN ('WORN', 'CRITICAL')",
      args: []
    })

    const equipmentCounts = {
      total: Number(equipmentResult.rows[0]?.count || 0),
      operativos: Number(equipmentResult.rows[0]?.count || 0) - Number(equipmentAveriaResult.rows[0]?.count || 0),
      averia: Number(equipmentAveriaResult.rows[0]?.count || 0),
      fueraServicio: 0
    }

    // Últimas 5 emergencias
    const recentEmergenciesResult = await db.execute({
      sql: `
        SELECT 
          wo.id,
          wo.work_order_type,
          c.name as client_name,
          cc.name as cost_center_name,
          e.code_sap_equipment as equipment_code,
          u.full_name as technician_name,
          wo.started_at,
          wo.status
        FROM work_orders wo
        LEFT JOIN client c ON wo.client_id = c.id
        LEFT JOIN cost_center cc ON wo.cost_center_id = cc.id
        LEFT JOIN equipment e ON wo.equipment_id = e.id
        LEFT JOIN users u ON wo.assigned_technician_id = u.id
        WHERE wo.work_order_type = 'EMERGENCY'
        ORDER BY wo.id DESC
        LIMIT 5
      `,
      args: []
    })

    const recentEmergencies = recentEmergenciesResult.rows.map((row: any) => ({
      id: row.id?.toString() || '',
      client_name: row.client_name?.toString() || 'N/A',
      cost_center_name: row.cost_center_name?.toString() || 'N/A',
      equipment_code: row.equipment_code?.toString() || 'N/A',
      technician_name: row.technician_name?.toString() || 'Sin asignar',
      started_at: row.started_at?.toString() || '',
      status: row.status?.toString() || 'pending'
    }))

    // Componentes críticos
    const criticalComponentsResult = await db.execute({
      sql: `
        SELECT 
          c.id,
          c.name,
          e.code_sap_equipment as equipment_code,
          ec.current_status,
          cc.name as cost_center_name
        FROM equipment_components ec
        JOIN components c ON ec.component_id = c.id
        JOIN equipment e ON ec.equipment_id = e.id
        JOIN cost_center cc ON e.cost_center_id = cc.id
        WHERE ec.current_status IN ('WORN', 'CRITICAL')
          AND c.is_active = 1
        ORDER BY 
          CASE ec.current_status 
            WHEN 'CRITICAL' THEN 1 
            WHEN 'WORN' THEN 2 
            ELSE 3 
          END
        LIMIT 10
      `,
      args: []
    })

    const criticalComponents = criticalComponentsResult.rows.map((row: any) => ({
      id: row.id?.toString() || '',
      name: row.name?.toString() || 'N/A',
      equipment_code: row.equipment_code?.toString() || 'N/A',
      current_status: row.current_status?.toString() || 'OK',
      cost_center_name: row.cost_center_name?.toString() || 'N/A'
    }))

    return {
      orderCounts,
      equipmentCounts,
      recentEmergencies,
      criticalComponents
    }
  } catch (error) {
    console.error('Error fetching dashboard data:', error)
    return {
      orderCounts: { total: 0, emergency: 0, corrective: 0, pending: 0, assigned: 0, inProgress: 0 },
      equipmentCounts: { total: 0, operativos: 0, averia: 0, fueraServicio: 0 },
      recentEmergencies: [],
      criticalComponents: []
    }
  }
}

function getStatusBadgeClasses(status: string) {
  switch (status) {
    case 'pending': return 'bg-gray-100 text-gray-800 hover:bg-gray-200'
    case 'assigned': return 'bg-yellow-100 text-yellow-800 hover:bg-yellow-200'
    case 'in_progress': return 'bg-blue-100 text-blue-800 hover:bg-blue-200'
    case 'completed': return 'bg-green-100 text-green-800 hover:bg-green-200'
    case 'cancelled': return 'bg-red-100 text-red-800 hover:bg-red-200'
    default: return 'bg-gray-100 text-gray-800 hover:bg-gray-200'
  }
}

function getComponentStatusBadge(status: string) {
  switch (status) {
    case 'CRITICAL': return 'bg-red-100 text-red-800 hover:bg-red-200'
    case 'WORN': return 'bg-yellow-100 text-yellow-800 hover:bg-yellow-200'
    default: return 'bg-gray-100 text-gray-800 hover:bg-gray-200'
  }
}

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const userRole = cookieStore.get('user_role')?.value;

  if (userRole === 'TECHNICIAN') {
    redirect('/tecnico');
  }

  const data = await getDashboardData()

  return (
    <AdminLayout>
      <div className="flex-1 overflow-auto">
        <div className="container mx-auto px-6 py-6">
          {/* Header minimalista */}
          <div className="mb-6">
            <div>
              <h1 className="text-2xl font-semibold text-slate-900">
                Centro de Informes
              </h1>
              <p className="text-sm text-slate-500">
                Mantenimiento Correctivos y Emergencias
              </p>
            </div>
          </div>

          <Separator className="mb-6" />

          {/* Widgets operativos */}
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-4 gap-6 mb-6">
            {/* Órdenes Activas */}
            <div className="lg:col-span-1">
              <Card className="border border-gray-200 rounded-lg shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <Activity className="h-5 w-5 text-blue-600" />
                    Órdenes Activas
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="mb-4">
                    <div className="text-3xl font-bold text-slate-900">
                      {data.orderCounts.total}
                    </div>
                    <div className="text-sm text-slate-500">Total activas</div>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-600">Emergencias</span>
                      <Badge className={cn(getStatusBadgeClasses('cancelled'), 'text-xs')}>
                        {data.orderCounts.emergency}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-600">Correctivas</span>
                      <Badge className={cn(getStatusBadgeClasses('in_progress'), 'text-xs')}>
                        {data.orderCounts.corrective}
                      </Badge>
                    </div>
                    <Separator className="my-2" />
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Pendientes</span>
                      <span>{data.orderCounts.pending}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>Asignadas</span>
                      <span>{data.orderCounts.assigned}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>En Progreso</span>
                      <span>{data.orderCounts.inProgress}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Equipos por Estado */}
            <div className="lg:col-span-1">
              <Card className="border border-gray-200 rounded-lg shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <CheckCircle className="h-5 w-5 text-green-600" />
                    Equipos por Estado
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="mb-4">
                    <div className="text-3xl font-bold text-slate-900">
                      {data.equipmentCounts.total}
                    </div>
                    <div className="text-sm text-slate-500">Total equipos</div>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-600">Operativos</span>
                      <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-200 text-xs">
                        {data.equipmentCounts.operativos}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-600">Con Avería</span>
                      <Badge className="bg-yellow-100 text-yellow-800 hover:bg-yellow-200 text-xs">
                        {data.equipmentCounts.averia}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-slate-600">Fuera Servicio</span>
                      <Badge className="bg-red-100 text-red-800 hover:bg-red-200 text-xs">
                        {data.equipmentCounts.fueraServicio}
                      </Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Últimas Emergencias */}
            <div className="lg:col-span-1 xl:col-span-1">
              <Card className="border border-gray-200 rounded-lg shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-red-600" />
                    Últimas Emergencias
                  </CardTitle>
                </CardHeader>
                <CardContent className="max-h-80 overflow-y-auto">
                  {data.recentEmergencies.length === 0 ? (
                    <div className="text-center py-8 text-slate-400 text-sm">
                      No hay emergencias registradas
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {data.recentEmergencies.map(order => (
                        <div key={order.id} className="border border-slate-200 rounded-md p-3 hover:bg-slate-50 transition-colors">
                          <div className="flex items-start justify-between mb-2">
                            <span className="text-sm font-mono font-medium text-slate-900">{order.id}</span>
                            <Badge className={cn(getStatusBadgeClasses(order.status), 'text-xs')}>
                              {order.status.replace('_', ' ')}
                            </Badge>
                          </div>
                          <div className="space-y-1 text-sm">
                            <div className="flex items-center gap-2">
                              <Building2 className="h-3 w-3 text-slate-400" />
                              <span className="text-slate-700 truncate">{order.client_name}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <MapPin className="h-3 w-3 text-slate-400" />
                              <span className="text-slate-500 truncate">{order.cost_center_name}</span>
                            </div>
                            <div className="flex items-center gap-2 text-xs text-slate-500 mt-2">
                              <Clock className="h-3 w-3" />
                              <span className="truncate">
                                {order.started_at ? new Date(order.started_at).toLocaleString('es-ES', {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                }) : 'Sin fecha'}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Componentes Críticos */}
            <div className="lg:col-span-1 xl:col-span-1">
              <Card className="border border-gray-200 rounded-lg shadow-sm">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <XCircle className="h-5 w-5 text-yellow-600" />
                    Componentes Críticos
                  </CardTitle>
                </CardHeader>
                <CardContent className="max-h-80 overflow-y-auto">
                  {data.criticalComponents.length === 0 ? (
                    <div className="text-center py-8 text-slate-400 text-sm">
                      No hay componentes críticos
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {data.criticalComponents.map(comp => (
                        <div key={comp.id} className="border border-slate-200 rounded-md p-3 hover:bg-slate-50 transition-colors">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-sm font-medium text-slate-900 truncate">{comp.name}</span>
                            <Badge className={cn(getComponentStatusBadge(comp.current_status), 'text-xs')}>
                              {comp.current_status === 'CRITICAL' ? 'Crítico' : 'Desgastado'}
                            </Badge>
                          </div>
                          <div className="text-xs text-slate-600 truncate">
                            {comp.equipment_code} • {comp.cost_center_name}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  )
}
