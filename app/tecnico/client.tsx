'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Wrench,
  Clock,
  MapPin,
  Building2,
  Settings,
  LogOut,
  ChevronRight,
  CheckCircle,
  XCircle,
  Play
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { logoutAction } from '@/app/login/actions';

interface Order {
  id: string;
  work_order_type: string;
  status: string;
  visit_date_time: string | null;
  emergency_type: string | null;
  action_type: string;
  client_name: string;
  cost_center_name: string;
  equipment_code: string;
  equipment_type: string;
  component_name: string;
}

interface TechnicianOrdersClientProps {
  orders: Order[];
  technicianName: string;
}

export function TechnicianOrdersClient({ orders, technicianName }: TechnicianOrdersClientProps) {
  const router = useRouter();
  const [activeFilter, setActiveFilter] = useState<'all' | 'EMERGENCY' | 'CORRECTIVE'>('all');

  const filteredOrders = orders.filter(order => {
    if (activeFilter === 'all') return true;
    return order.work_order_type === activeFilter;
  });

  const emergencies = orders.filter(o => o.work_order_type === 'EMERGENCY');
  const correctives = orders.filter(o => o.work_order_type === 'CORRECTIVE');

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'pending':
        return { label: 'Pendiente', color: 'bg-gray-100 text-gray-700', icon: Clock };
      case 'assigned':
        return { label: 'Asignada', color: 'bg-yellow-100 text-yellow-700', icon: Clock };
      case 'in_progress':
        return { label: 'En Progreso', color: 'bg-blue-100 text-blue-700', icon: Play };
      case 'completed':
        return { label: 'Completada', color: 'bg-green-100 text-green-700', icon: CheckCircle };
      case 'cancelled':
        return { label: 'Cancelada', color: 'bg-red-100 text-red-700', icon: XCircle };
      default:
        return { label: status, color: 'bg-gray-100 text-gray-700', icon: Clock };
    }
  };

  const formatDateTime = (dateStr: string | null) => {
    if (!dateStr) return 'Sin fecha';
    const date = new Date(dateStr);
    return date.toLocaleString('es-ES', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const handleLogout = async () => {
    await logoutAction();
    router.push('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="px-4 py-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-500">Bienvenido</p>
              <h1 className="text-lg font-semibold text-slate-900">{technicianName}</h1>
            </div>
            <div className="flex items-center gap-2">
              <button className="p-2 rounded-full hover:bg-slate-100 transition-colors">
                <Settings className="h-5 w-5 text-slate-600" />
              </button>
              <button 
                onClick={handleLogout}
                className="p-2 rounded-full hover:bg-slate-100 transition-colors"
              >
                <LogOut className="h-5 w-5 text-slate-600" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Summary Cards */}
      <div className="px-4 py-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-red-50 border border-red-100 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-1.5 bg-red-100 rounded-lg">
                <AlertTriangle className="h-4 w-4 text-red-600" />
              </div>
              <span className="text-xs font-medium text-red-700">Emergencias</span>
            </div>
            <p className="text-2xl font-bold text-red-700">{emergencies.length}</p>
          </div>

          <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-1.5 bg-blue-100 rounded-lg">
                <Wrench className="h-4 w-4 text-blue-600" />
              </div>
              <span className="text-xs font-medium text-blue-700">Correctivas</span>
            </div>
            <p className="text-2xl font-bold text-blue-700">{correctives.length}</p>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="px-4 mb-4">
        <div className="flex gap-2 bg-slate-100 p-1 rounded-lg">
          <button
            onClick={() => setActiveFilter('all')}
            className={`flex-1 py-2 px-3 rounded-md text-sm font-medium transition-all ${
              activeFilter === 'all'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Todas ({orders.length})
          </button>
          <button
            onClick={() => setActiveFilter('EMERGENCY')}
            className={`flex-1 py-2 px-3 rounded-md text-sm font-medium transition-all ${
              activeFilter === 'EMERGENCY'
                ? 'bg-white text-red-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Emergencias
          </button>
          <button
            onClick={() => setActiveFilter('CORRECTIVE')}
            className={`flex-1 py-2 px-3 rounded-md text-sm font-medium transition-all ${
              activeFilter === 'CORRECTIVE'
                ? 'bg-white text-blue-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Correctivas
          </button>
        </div>
      </div>

      {/* Orders List */}
      <div className="px-4 pb-24">
        <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">
          Mis Órdenes de Trabajo
        </h2>

        {filteredOrders.length === 0 ? (
          <div className="text-center py-12">
            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle className="h-8 w-8 text-slate-400" />
            </div>
            <p className="text-slate-500">No tienes órdenes asignadas</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredOrders.map(order => {
              const statusConfig = getStatusConfig(order.status);
              const StatusIcon = statusConfig.icon;

              return (
                <div
                  key={order.id}
                  className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm"
                >
                  {/* Card Header */}
                  <div className={`px-4 py-3 ${
                    order.work_order_type === 'EMERGENCY' ? 'bg-red-50' : 'bg-blue-50'
                  }`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {order.work_order_type === 'EMERGENCY' ? (
                          <AlertTriangle className="h-4 w-4 text-red-600" />
                        ) : (
                          <Wrench className="h-4 w-4 text-blue-600" />
                        )}
                        <span className={`text-xs font-semibold ${
                          order.work_order_type === 'EMERGENCY' ? 'text-red-700' : 'text-blue-700'
                        }`}>
                          {order.work_order_type === 'EMERGENCY' ? 'EMERGENCIA' : 'CORRECTIVA'}
                        </span>
                      </div>
                      <Badge className={statusConfig.color}>
                        <StatusIcon className="h-3 w-3 mr-1" />
                        {statusConfig.label}
                      </Badge>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="px-4 py-4">
                    <div className="space-y-3">
                      <div className="flex items-start gap-3">
                        <Building2 className="h-4 w-4 text-slate-400 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium text-slate-900">{order.client_name}</p>
                          <p className="text-xs text-slate-500">{order.cost_center_name}</p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <MapPin className="h-4 w-4 text-slate-400 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium text-slate-900">{order.equipment_code}</p>
                          <p className="text-xs text-slate-500">{order.equipment_type || 'Equipo'}</p>
                        </div>
                      </div>

                      <div className="flex items-start gap-3">
                        <Settings className="h-4 w-4 text-slate-400 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium text-slate-900">{order.component_name || 'Sin componente'}</p>
                          <p className="text-xs text-slate-500">{order.action_type || 'Tipo de servicio no especificado'}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <Clock className="h-4 w-4 text-slate-400" />
                        <p className="text-sm text-slate-700">{formatDateTime(order.visit_date_time)}</p>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="px-4 py-3 bg-slate-50 border-t border-slate-100">
                    <Button
                      variant="ghost"
                      className="w-full justify-between text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100"
                      onClick={() => router.push(`/tecnico/orden/${order.id}`)}
                    >
                      Ver detalles
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
