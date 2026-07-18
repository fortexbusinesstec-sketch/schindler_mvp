import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { Building2, Wrench, ClipboardList, Users, TrendingUp, Activity, Clock, CheckCircle } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

async function getDashboardData() {
  try {
    const baseUrl = process.env.NEXT_PUBLIC_URL || 'http://localhost:3000'
    const response = await fetch(`${baseUrl}/api/dashboard`, {
      cache: 'no-store'
    });
    
    if (!response.ok) {
      console.error('Error fetching dashboard data:', response.status);
      return null;
    }
    
    const data = await response.json();
    return data.success && data.data ? data.data : null;
  } catch (error) {
    console.error('Error fetching dashboard data:', error);
    return null;
  }
}

export default async function DashboardPage() {
  const cookieStore = await cookies()
  const userId = cookieStore.get('user_id')?.value
  const userRole = cookieStore.get('user_role')?.value
  const userName = cookieStore.get('user_name')?.value

  if (!userId) {
    redirect('/login')
  }

  const dashboardData = await getDashboardData();

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Building2 className="h-8 w-8 text-red-600" />
            <span className="text-xl font-bold text-slate-900">Schindler Center</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-slate-600">
              Hola, <span className="font-medium">{userName || 'Usuario'}</span>
            </span>
            <span className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-xs font-medium">
              {userRole === 'ADMIN' ? 'Administrador' : 'Técnico'}
            </span>
          </div>
        </div>
      </header>

      {/* Dashboard Content */}
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">
            Panel de Control
          </h1>
          <p className="text-slate-600">
            Resumen de operaciones y estado del sistema
          </p>
        </div>

        {dashboardData ? (
          <>
            {/* Stats Cards */}
            <div className="grid md:grid-cols-4 gap-6 mb-8">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600">
                    Equipos Activos
                  </CardTitle>
                  <Wrench className="h-4 w-4 text-red-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{dashboardData.kpis.totalEquipment}</div>
                  <p className="text-xs text-slate-500 mt-1">
                    Total de equipos registrados
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600">
                    Órdenes Activas
                  </CardTitle>
                  <ClipboardList className="h-4 w-4 text-green-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{dashboardData.kpis.activeWorkOrders}</div>
                  <p className="text-xs text-slate-500 mt-1">
                    {dashboardData.kpis.completedWorkOrders} completadas este mes
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600">
                    Clientes
                  </CardTitle>
                  <Activity className="h-4 w-4 text-purple-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{dashboardData.kpis.totalClients}</div>
                  <p className="text-xs text-slate-500 mt-1">
                    {dashboardData.kpis.totalCostCenters} centros de costo
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600">
                    Usuarios Activos
                  </CardTitle>
                  <Users className="h-4 w-4 text-orange-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{dashboardData.kpis.totalUsers}</div>
                  <p className="text-xs text-slate-500 mt-1">
                    Personal disponible
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Secondary Stats */}
            <div className="grid md:grid-cols-3 gap-6 mb-8">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600">
                    Componentes
                  </CardTitle>
                  <CheckCircle className="h-4 w-4 text-cyan-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{dashboardData.kpis.totalComponents}</div>
                  <p className="text-xs text-slate-500 mt-1">
                    En catálogo activo
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600">
                    Completadas Mes
                  </CardTitle>
                  <Clock className="h-4 w-4 text-green-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{dashboardData.kpis.completedWorkOrders}</div>
                  <p className="text-xs text-slate-500 mt-1">
                    Órdenes finalizadas
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600">
                    Centros de Costo
                  </CardTitle>
                  <Building2 className="h-4 w-4 text-slate-600" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{dashboardData.kpis.totalCostCenters}</div>
                  <p className="text-xs text-slate-500 mt-1">
                Ubicaciones activas
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Recent Work Orders */}
            {dashboardData.recentWorkOrders.length > 0 && (
              <Card className="mb-8">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <ClipboardList className="h-5 w-5 text-red-600" />
                    Últimas Órdenes de Trabajo
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {dashboardData.recentWorkOrders.map((order: any) => (
                      <div key={order.id} className="flex items-center justify-between p-4 bg-slate-50 rounded-lg">
                        <div className="flex items-center gap-3">
                          <div className={`w-2 h-2 rounded-full ${
                            order.status === 'completed' ? 'bg-green-500' :
                            order.status === 'in_progress' ? 'bg-blue-500' :
                            order.status === 'assigned' ? 'bg-yellow-500' :
                            'bg-gray-500'
                          }`} />
                          <div>
                            <p className="font-medium text-sm">
                              {order.work_order_type} - {order.status_text}
                            </p>
                            <p className="text-xs text-slate-500">
                              {order.technician_name ? `Asignado a: ${order.technician_name}` : 'Sin asignar'}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs text-slate-400">
                          {new Date(order.created_at).toLocaleDateString('es-ES')}
                        </span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Equipment Types Distribution */}
            {dashboardData.equipmentTypes.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Wrench className="h-5 w-5 text-red-600" />
                    Distribución de Equipos por Tipo
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {dashboardData.equipmentTypes.map((type: any) => (
                      <div key={type.description} className="flex items-center justify-between">
                        <span className="text-sm font-medium">
                          {type.description}
                        </span>
                        <div className="flex items-center gap-2">
                          <div className="w-24 bg-slate-200 rounded-full h-2">
                            <div 
                              className="bg-red-600 h-2 rounded-full" 
                              style={{ width: `${(type.count / dashboardData.kpis.totalEquipment) * 100}%` }}
                            />
                          </div>
                          <span className="text-sm text-slate-600 font-medium">
                            {type.count}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </>
        ) : (
          <>
            {/* Empty State */}
            <Card>
              <CardContent className="p-8 text-center">
                <div className="max-w-md mx-auto">
                  <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <TrendingUp className="h-8 w-8 text-slate-400" />
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 mb-2">
                    No hay datos disponibles
                  </h3>
                  <p className="text-sm text-slate-600 mb-4">
                    Para ver las estadísticas, primero debes inicializar la base de datos.
                  </p>
                  <div className="p-4 bg-red-50 rounded-xl border border-red-200">
                    <h4 className="font-semibold text-red-900 mb-2">
                      Pasos para configurar:
                    </h4>
                    <ol className="text-sm text-red-700 text-left space-y-1 list-decimal list-inside">
                      <li>Visita <code className="bg-red-100 px-1 rounded">/api/init-db</code> para crear las tablas</li>
                      <li>Visita <code className="bg-red-100 px-1 rounded">/api/create-users</code> para crear usuarios</li>
                      <li>Visita <code className="bg-red-100 px-1 rounded">/api/seed-db</code> para datos de prueba</li>
                    </ol>
                  </div>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  )
}
