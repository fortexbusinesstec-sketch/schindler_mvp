'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import ClientAdminLayout from '@/components/client-admin-layout';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { AlertTriangle, Wrench, Calendar, Search, Info, Pencil, Trash2, FileText } from 'lucide-react';
import { PageContainer, PageHeader, PageSection, CardContainer } from '@/components/ui/page-container';
import { ExecutionReportModal } from '@/components/admin/execution-report-modal';

interface WorkOrder {
  id: string;
  work_order_type: string;
  creation_source: string;
  client_id: string;
  cost_center_id: string;
  equipment_id: string;
  emergency_type: string | null;
  emergency_justification: string | null;
  corrective_justification: string | null;
  sap_order_id: string | null;
  assigned_technician_id: string;
  status: string;
  issued_by_notes: string | null;
  visit_date_time: string | null;
  client_name: string;
  cost_center_name: string;
  equipment_code: string;
  equipment_type: string;
  technician_name: string;
  technician_sap_id: string;
}

interface Client {
  id: string;
  name: string;
}

interface CostCenter {
  id: string;
  name: string;
}

interface Equipment {
  id: string;
  code_sap_equipment: string;
  type_description: string;
}

interface Technician {
  id: string;
  full_name: string;
  sap_employee_id: string;
}

interface Component {
  component_id: string;
  name: string;
  current_status: string;
  description: string;
  risks: string;
}

export default function WorkOrdersPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('all');
  
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [filteredOrders, setFilteredOrders] = useState<WorkOrder[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [filterCostCenters, setFilterCostCenters] = useState<CostCenter[]>([]);
  const [costCenters, setCostCenters] = useState<CostCenter[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  
  const [selectedClient, setSelectedClient] = useState('');
  const [selectedCostCenter, setSelectedCostCenter] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  
  const [emergencyModalOpen, setEmergencyModalOpen] = useState(false);
  const [correctiveModalOpen, setCorrectiveModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<WorkOrder | null>(null);
  const [selectedReportOrderId, setSelectedReportOrderId] = useState<string | null>(null);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  
  const [emergencyForm, setEmergencyForm] = useState({
    client_id: '',
    cost_center_id: '',
    equipment_id: '',
    emergency_type: 'ELEVATOR_STOPPED',
    emergency_justification: '',
    assigned_technician_id: '',
    issued_by_notes: '',
  });
  
  const [correctiveForm, setCorrectiveForm] = useState({
    client_id: '',
    cost_center_id: '',
    equipment_id: '',
    component_id: '',
    action_type: 'REPLACEMENT',
    corrective_justification: '',
    assigned_technician_id: '',
    sap_order_id: '',
  });
  
  const [components, setComponents] = useState<Component[]>([]);
  const [selectedComponent, setSelectedComponent] = useState<Component | null>(null);
  
  const [loading, setLoading] = useState(true);
  const [loadingDependencies, setLoadingDependencies] = useState(false);
  const [loadingCorrectiveDependencies, setLoadingCorrectiveDependencies] = useState(false);

  useEffect(() => {
    fetchWorkOrders();
    fetchClients();
    fetchTechnicians();
  }, []);

  useEffect(() => {
    filterWorkOrders();
  }, [activeTab, workOrders, selectedClient, selectedCostCenter, selectedStatus]);
  
  useEffect(() => {
    if (selectedClient) {
      fetchCostCentersForFilter(selectedClient);
    } else {
      setFilterCostCenters([]);
      setSelectedCostCenter('');
    }
  }, [selectedClient]);

  const fetchWorkOrders = async () => {
    try {
      const response = await fetch('/api/work-orders');
      const data = await response.json();
      setWorkOrders(data.workOrders || []);
    } catch (error) {
      console.error('Error fetching work orders:', error);
      toast.error('Error al cargar las órdenes de trabajo');
    } finally {
      setLoading(false);
    }
  };

  const fetchClients = async () => {
    try {
      const response = await fetch('/api/clients');
      const data = await response.json();
      setClients(data.clients || []);
    } catch (error) {
      console.error('Error fetching clients:', error);
    }
  };

  const fetchTechnicians = async () => {
    try {
      const response = await fetch('/api/technicians');
      const data = await response.json();
      setTechnicians(data.technicians || []);
    } catch (error) {
      console.error('Error fetching technicians:', error);
    }
  };

  const fetchCostCentersForFilter = async (clientId: string) => {
    try {
      const response = await fetch(`/api/cost-centers?clientId=${clientId}`);
      const data = await response.json();
      setFilterCostCenters(data.costCenters || []);
      setSelectedCostCenter('');
    } catch (error) {
      console.error('Error fetching cost centers for filter:', error);
    }
  };

  const fetchCostCenters = async (clientId: string, type: 'emergency' | 'corrective') => {
    if (type === 'emergency') {
      setLoadingDependencies(true);
    } else {
      setLoadingCorrectiveDependencies(true);
    }
    
    try {
      const response = await fetch(`/api/cost-centers?clientId=${clientId}`);
      const data = await response.json();
      
      if (type === 'emergency') {
        setCostCenters(data.costCenters || []);
        setEmergencyForm(prev => ({ ...prev, cost_center_id: '', equipment_id: '' }));
      } else {
        setCostCenters(data.costCenters || []);
        setCorrectiveForm(prev => ({ ...prev, cost_center_id: '', equipment_id: '', component_id: '' }));
      }
    } catch (error) {
      console.error('Error fetching cost centers:', error);
      toast.error('Error al cargar los centros de costo');
    } finally {
      if (type === 'emergency') {
        setLoadingDependencies(false);
      } else {
        setLoadingCorrectiveDependencies(false);
      }
    }
  };

  const fetchEquipment = async (costCenterId: string, type: 'emergency' | 'corrective') => {
    if (type === 'emergency') {
      setLoadingDependencies(true);
    } else {
      setLoadingCorrectiveDependencies(true);
    }
    
    try {
      const response = await fetch(`/api/equipment/list?cost_center_id=${costCenterId}`);
      const data = await response.json();
      
      if (type === 'emergency') {
        setEquipment(data.data?.equipment || []);
        setEmergencyForm(prev => ({ ...prev, equipment_id: '' }));
      } else {
        setEquipment(data.data?.equipment || []);
        setCorrectiveForm(prev => ({ ...prev, equipment_id: '', component_id: '' }));
      }
    } catch (error) {
      console.error('Error fetching equipment:', error);
      toast.error('Error al cargar el equipo');
    } finally {
      if (type === 'emergency') {
        setLoadingDependencies(false);
      } else {
        setLoadingCorrectiveDependencies(false);
      }
    }
  };

  const fetchComponents = async (equipmentId: string) => {
    setLoadingCorrectiveDependencies(true);
    
    try {
      const response = await fetch(`/api/equipment/${equipmentId}/components`);
      const data = await response.json();
      setComponents(data.components || []);
      setCorrectiveForm(prev => ({ ...prev, component_id: '' }));
      setSelectedComponent(null);
    } catch (error) {
      console.error('Error fetching components:', error);
      toast.error('Error al cargar los componentes');
    } finally {
      setLoadingCorrectiveDependencies(false);
    }
  };

  const filterWorkOrders = () => {
    let filtered = [...workOrders];
    
    if (activeTab === 'emergencies') {
      filtered = filtered.filter(wo => wo.work_order_type === 'EMERGENCY');
    } else if (activeTab === 'correctives') {
      filtered = filtered.filter(wo => wo.work_order_type === 'CORRECTIVE');
    }
    
    if (selectedClient) {
      filtered = filtered.filter(wo => wo.client_id === selectedClient);
    }
    
    if (selectedCostCenter) {
      filtered = filtered.filter(wo => wo.cost_center_id === selectedCostCenter);
    }
    
    if (selectedStatus) {
      filtered = filtered.filter(wo => wo.status === selectedStatus);
    }
    
    setFilteredOrders(filtered);
  };

  const createEmergencyWorkOrder = async () => {
    if (!emergencyForm.client_id || !emergencyForm.cost_center_id || !emergencyForm.equipment_id || !emergencyForm.assigned_technician_id) {
      toast.error('Por favor completa todos los campos requeridos');
      return;
    }
    
    if (!emergencyForm.emergency_justification.trim()) {
      toast.error('Por favor ingresa la justificación de la emergencia');
      return;
    }
    
    const now = new Date();
    let visitDateTime: Date;
    
    if (emergencyForm.emergency_type === 'TRAPPED_PERSONS') {
      visitDateTime = new Date(now.getTime() + 45 * 60 * 1000);
    } else if (emergencyForm.emergency_type === 'OTHER_INCIDENT') {
      visitDateTime = new Date(now.getTime() + 3 * 60 * 60 * 1000);
    } else {
      visitDateTime = new Date(now.getTime() + 30 * 60 * 1000);
    }
    
    try {
      const response = await fetch('/api/work-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...emergencyForm,
          work_order_type: 'EMERGENCY',
          creation_source: 'CALL_CENTER',
          status: 'pending',
          visit_date_time: visitDateTime.toISOString()
        })
      });
      
      if (response.ok) {
        toast.success('Emergencia creada exitosamente');
        setEmergencyModalOpen(false);
        resetEmergencyForm();
        fetchWorkOrders();
      } else {
        toast.error('Error al crear la emergencia');
      }
    } catch (error) {
      console.error('Error creating emergency:', error);
      toast.error('Error al crear la emergencia');
    }
  };

  const createCorrectiveWorkOrder = async () => {
    if (!correctiveForm.client_id || !correctiveForm.cost_center_id || !correctiveForm.equipment_id || 
        !correctiveForm.component_id || !correctiveForm.assigned_technician_id) {
      toast.error('Por favor completa todos los campos requeridos');
      return;
    }
    
    if (!correctiveForm.corrective_justification.trim()) {
      toast.error('Por favor ingresa la justificación de la correctiva');
      return;
    }
    
    const now = new Date();
    
    try {
      const response = await fetch('/api/work-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...correctiveForm,
          work_order_type: 'CORRECTIVE',
          creation_source: 'AHEAD',
          status: 'pending',
          visit_date_time: now.toISOString()
        })
      });
      
      if (response.ok) {
        toast.success('Correctiva creada exitosamente');
        setCorrectiveModalOpen(false);
        resetCorrectiveForm();
        fetchWorkOrders();
      } else {
        toast.error('Error al crear la correctiva');
      }
    } catch (error) {
      console.error('Error creating corrective:', error);
      toast.error('Error al crear la correctiva');
    }
  };

  const resetEmergencyForm = () => {
    setEmergencyForm({
      client_id: '',
      cost_center_id: '',
      equipment_id: '',
      emergency_type: 'ELEVATOR_STOPPED',
      emergency_justification: '',
      assigned_technician_id: '',
      issued_by_notes: '',
    });
  };

  const resetCorrectiveForm = () => {
    setCorrectiveForm({
      client_id: '',
      cost_center_id: '',
      equipment_id: '',
      component_id: '',
      action_type: 'REPLACEMENT',
      corrective_justification: '',
      assigned_technician_id: '',
      sap_order_id: '',
    });
    setComponents([]);
    setSelectedComponent(null);
  };

  const handleEdit = (order: WorkOrder) => {
    setSelectedOrder(order);
    setEditModalOpen(true);
  };

  const handleDelete = (order: WorkOrder) => {
    setSelectedOrder(order);
    setDeleteModalOpen(true);
  };

  const deleteWorkOrder = async () => {
    if (!selectedOrder) return;
    
    try {
      const response = await fetch(`/api/work-orders/${selectedOrder.id}`, {
        method: 'DELETE',
      });
      
      if (response.ok) {
        toast.success('Orden de trabajo eliminada exitosamente');
        setDeleteModalOpen(false);
        setSelectedOrder(null);
        fetchWorkOrders();
      } else {
        toast.error('Error al eliminar la orden de trabajo');
      }
    } catch (error) {
      console.error('Error deleting work order:', error);
      toast.error('Error al eliminar la orden de trabajo');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-gray-500';
      case 'assigned': return 'bg-yellow-500';
      case 'in_progress': return 'bg-blue-500';
      case 'completed': return 'bg-green-500';
      case 'cancelled': return 'bg-red-500';
      default: return 'bg-gray-500';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'pending': return 'Pendiente';
      case 'assigned': return 'Asignada';
      case 'in_progress': return 'En Progreso';
      case 'completed': return 'Completada';
      case 'cancelled': return 'Cancelada';
      default: return status;
    }
  };

  const getTypeBadge = (type: string) => {
    if (type === 'EMERGENCY') {
      return <Badge variant="destructive">EMERGENCIA</Badge>;
    }
    return <Badge variant="default" className="bg-blue-600 hover:bg-blue-700">CORRECTIVA</Badge>;
  };

  const getEmergencyTypeText = (type: string) => {
    switch (type) {
      case 'ELEVATOR_STOPPED': return 'Elevador Detenido';
      case 'TRAPPED_PERSONS': return 'Personas Atrapadas';
      case 'OTHER_INCIDENT': return 'Otro Incidente';
      default: return type;
    }
  };

  const getComponentStatusColor = (status: string) => {
    switch (status) {
      case 'OK': return 'text-green-600';
      case 'WORN': return 'text-yellow-600';
      case 'CRITICAL': return 'text-red-600';
      default: return 'text-gray-600';
    }
  };

  const formatRisks = (risks: string | null): string => {
    if (!risks) return '';
    
    try {
      const parsed = JSON.parse(risks);
      const parts: string[] = [];
      
      if (parsed.electrical) parts.push('Eléctrico');
      if (parsed.mechanical) parts.push('Mecánico');
      if (parsed.fire) parts.push('Incendio');
      
      let result = '';
      if (parts.length > 0) {
        result = `Riesgos: ${parts.join(', ')}`;
      }
      
      if (parsed.description) {
        result += (result ? '. ' : '') + parsed.description;
      }
      
      return result || risks;
    } catch {
      return risks;
    }
  };

  const emergencyCount = workOrders.filter(wo => wo.work_order_type === 'EMERGENCY').length;
  const correctiveCount = workOrders.filter(wo => wo.work_order_type === 'CORRECTIVE').length;

  return (
    <ClientAdminLayout>
      <PageContainer>
        <PageHeader 
          title="Órdenes de Trabajo"
          subtitle="Gestión y visualización de todas las órdenes de trabajo"
          action={
            <div className="flex gap-2">
              {activeTab === 'emergencies' && (
                <Button 
                  onClick={() => setEmergencyModalOpen(true)}
                  className="bg-red-600 hover:bg-red-700 text-white font-medium"
                >
                  <AlertTriangle className="mr-2 h-4 w-4" />
                  Nueva Emergencia
                </Button>
              )}
              {activeTab === 'correctives' && (
                <Button 
                  onClick={() => setCorrectiveModalOpen(true)}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-medium"
                >
                  <Wrench className="mr-2 h-4 w-4" />
                  Nueva Correctiva
                </Button>
              )}
            </div>
          }
        />

        <PageSection>
          <CardContainer>
            <div className="p-4 border-b border-slate-200">
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="h-8">
                  <TabsTrigger value="all" className="text-xs px-3 h-7">Todos ({workOrders.length})</TabsTrigger>
                  <TabsTrigger value="emergencies" className="text-xs px-3 h-7">Emergencias ({emergencyCount})</TabsTrigger>
                  <TabsTrigger value="correctives" className="text-xs px-3 h-7">Correctivas ({correctiveCount})</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </CardContainer>
        </PageSection>

        <PageSection>
          <CardContainer>
            <div className="p-6">
              <div className="grid md:grid-cols-3 gap-6">
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-slate-700">Cliente</Label>
                  <Select value={selectedClient} onValueChange={setSelectedClient}>
                    <SelectTrigger className="bg-white">
                      <SelectValue placeholder="Seleccionar cliente" />
                    </SelectTrigger>
                    <SelectContent>
                      {clients.map(client => (
                        <SelectItem key={client.id} value={client.id}>{client.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-slate-700">Centro de Costo</Label>
                  <Select value={selectedCostCenter} onValueChange={setSelectedCostCenter} disabled={!selectedClient}>
                    <SelectTrigger className="bg-white">
                      <SelectValue placeholder={selectedClient ? "Seleccionar centro" : "Selecciona un cliente"} />
                    </SelectTrigger>
                    <SelectContent>
                      {filterCostCenters.map(center => (
                        <SelectItem key={center.id} value={center.id}>{center.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-slate-700">Estado</Label>
                  <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                    <SelectTrigger className="bg-white">
                      <SelectValue placeholder="Seleccionar estado" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending">Pendiente</SelectItem>
                      <SelectItem value="assigned">Asignada</SelectItem>
                      <SelectItem value="in_progress">En Progreso</SelectItem>
                      <SelectItem value="completed">Completada</SelectItem>
                      <SelectItem value="cancelled">Cancelada</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </CardContainer>
        </PageSection>

        <PageSection>
          <CardContainer>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50">
                    <TableHead className="font-semibold text-slate-900">Tipo</TableHead>
                    <TableHead className="font-semibold text-slate-900">Cliente</TableHead>
                    <TableHead className="font-semibold text-slate-900">Centro de Costo</TableHead>
                    <TableHead className="font-semibold text-slate-900">Equipo</TableHead>
                    <TableHead className="font-semibold text-slate-900">Técnico</TableHead>
                    <TableHead className="font-semibold text-slate-900">Estado</TableHead>
                    <TableHead className="font-semibold text-slate-900">Fecha Visita</TableHead>
                    <TableHead className="font-semibold text-slate-900">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    Array(5).fill(0).map((_, i) => (
                      <TableRow key={i}>
                        <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                        <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                        <TableCell><Skeleton className="h-4 w-28" /></TableCell>
                        <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                        <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                        <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                        <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                        <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                      </TableRow>
                    ))
                  ) : filteredOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-12">
                        {clients.length === 0 ? (
                          <div className="max-w-md mx-auto space-y-4">
                            <Search className="h-14 w-14 text-slate-300 mx-auto mb-4" />
                            <h3 className="text-xl font-semibold text-slate-900">No hay datos disponibles</h3>
                            <p className="text-slate-600 mb-6">
                              Para crear órdenes de trabajo, primero debes inicializar los datos del sistema.
                            </p>
                            <Button 
                              onClick={async () => {
                                const res = await fetch('/api/seed-all');
                                const data = await res.json();
                                if (data.success) {
                                  toast.success('Datos iniciales creados exitosamente');
                                  fetchWorkOrders();
                                  fetchClients();
                                  fetchTechnicians();
                                }
                              }}
                              className="bg-red-600 hover:bg-red-700"
                            >
                              Inicializar Datos Demo
                            </Button>
                          </div>
                        ) : (
                          <div className="text-slate-500 py-8">
                            <Search className="h-10 w-10 mx-auto mb-4 text-slate-300" />
                            <p>No se encontraron órdenes de trabajo con los filtros actuales</p>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredOrders.map(wo => (
                      <TableRow key={wo.id} className="hover:bg-slate-50 transition-colors">
                        <TableCell>{getTypeBadge(wo.work_order_type)}</TableCell>
                        <TableCell className="font-medium">{wo.client_name}</TableCell>
                        <TableCell className="text-slate-700">{wo.cost_center_name}</TableCell>
                        <TableCell>
                          <div>
                            <span className="font-mono text-sm text-slate-900">{wo.equipment_code}</span>
                            {wo.equipment_type && (
                              <p className="text-xs text-slate-500 mt-1">{wo.equipment_type}</p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div>
                            <p className="font-medium text-slate-900">{wo.technician_name}</p>
                            {wo.technician_sap_id && (
                              <p className="text-xs text-slate-500 font-mono mt-1">{wo.technician_sap_id}</p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className={`w-2.5 h-2.5 rounded-full ${getStatusColor(wo.status)}`} />
                            <span className="text-sm font-medium">{getStatusText(wo.status)}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-slate-400" />
                            <span className="text-sm text-slate-700">
                              {wo.visit_date_time ? new Date(wo.visit_date_time).toLocaleString('es-ES', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit'
                              }) : '-'}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              className="hover:bg-blue-50 text-blue-600"
                              title="Reporte de Ejecución Móvil"
                              onClick={() => {
                                setSelectedReportOrderId(wo.id);
                                setIsReportModalOpen(true);
                              }}
                            >
                              <FileText className="h-4 w-4" />
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              className="hover:bg-slate-100"
                              onClick={() => handleEdit(wo)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              className="hover:bg-red-50 text-red-600"
                              onClick={() => handleDelete(wo)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContainer>
        </PageSection>

        {/* Emergency Modal */}
        <Dialog open={emergencyModalOpen} onOpenChange={setEmergencyModalOpen}>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold text-red-600 flex items-center gap-2">
                <div className="p-1.5 bg-red-100 rounded-lg">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                Nueva Orden de Emergencia
              </DialogTitle>
            </DialogHeader>
            
            <div className="space-y-4 py-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-slate-700">Cliente *</Label>
                  <Select value={emergencyForm.client_id} onValueChange={(value) => {
                      setEmergencyForm(prev => ({ ...prev, client_id: value }));
                      fetchCostCenters(value, 'emergency');
                    }}>
                    <SelectTrigger className="bg-white">
                      <SelectValue placeholder="Seleccionar cliente" />
                    </SelectTrigger>
                    <SelectContent>
                      {clients.map(client => (
                        <SelectItem key={client.id} value={client.id}>{client.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-slate-700">Centro de Costo *</Label>
                  <Select value={emergencyForm.cost_center_id} onValueChange={(value) => {
                      setEmergencyForm(prev => ({ ...prev, cost_center_id: value }));
                      fetchEquipment(value, 'emergency');
                    }} disabled={!emergencyForm.client_id || loadingDependencies}>
                    <SelectTrigger className="bg-white">
                      <SelectValue placeholder="Seleccionar centro" />
                    </SelectTrigger>
                    <SelectContent>
                      {costCenters.map(center => (
                        <SelectItem key={center.id} value={center.id}>{center.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-700">Equipo *</Label>
                <Select value={emergencyForm.equipment_id} onValueChange={(value) => setEmergencyForm(prev => ({ ...prev, equipment_id: value }))} disabled={!emergencyForm.cost_center_id || loadingDependencies}>
                  <SelectTrigger className="bg-white">
                    <SelectValue placeholder="Seleccionar equipo" />
                  </SelectTrigger>
                  <SelectContent>
                    {equipment.map(eq => (
                      <SelectItem key={eq.id} value={eq.id}>{eq.code_sap_equipment} - {eq.type_description}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-700">Tipo de Emergencia *</Label>
                <Select value={emergencyForm.emergency_type} onValueChange={(value) => setEmergencyForm(prev => ({ ...prev, emergency_type: value }))}>
                  <SelectTrigger className="bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ELEVATOR_STOPPED">Elevador Detenido</SelectItem>
                    <SelectItem value="TRAPPED_PERSONS">Personas Atrapadas</SelectItem>
                    <SelectItem value="OTHER_INCIDENT">Otro Incidente</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-700">Justificación de Emergencia *</Label>
                <Textarea placeholder="Describe por qué se genera esta emergencia..." value={emergencyForm.emergency_justification} onChange={(e) => setEmergencyForm(prev => ({ ...prev, emergency_justification: e.target.value }))} rows={4} className="resize-none" />
              </div>
              
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-700">Técnico Asignado *</Label>
                <Select value={emergencyForm.assigned_technician_id} onValueChange={(value) => setEmergencyForm(prev => ({ ...prev, assigned_technician_id: value }))}>
                  <SelectTrigger className="bg-white">
                    <SelectValue placeholder="Seleccionar técnico" />
                  </SelectTrigger>
                  <SelectContent>
                    {technicians.map(tech => (
                      <SelectItem key={tech.id} value={tech.id}>{tech.full_name} {tech.sap_employee_id && `(${tech.sap_employee_id})`}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-700">Notas del Reportante</Label>
                <Textarea placeholder="Información adicional del reportante..." value={emergencyForm.issued_by_notes} onChange={(e) => setEmergencyForm(prev => ({ ...prev, issued_by_notes: e.target.value }))} rows={3} className="resize-none" />
              </div>
            </div>
            
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-4 border-t border-slate-200">
              <Button variant="outline" onClick={() => setEmergencyModalOpen(false)} className="w-full sm:w-auto">Cancelar</Button>
              <Button onClick={createEmergencyWorkOrder} className="bg-red-600 hover:bg-red-700 w-full sm:w-auto" disabled={loadingDependencies}>
                {loadingDependencies ? 'Creando...' : 'Crear Emergencia'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Corrective Modal */}
        <Dialog open={correctiveModalOpen} onOpenChange={setCorrectiveModalOpen}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold text-blue-600 flex items-center gap-2">
                <div className="p-1.5 bg-blue-100 rounded-lg">
                  <Wrench className="h-5 w-5" />
                </div>
                Nueva Orden Correctiva
              </DialogTitle>
            </DialogHeader>
            
            <div className="space-y-6 py-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-slate-700">Cliente *</Label>
                  <Select value={correctiveForm.client_id} onValueChange={(value) => {
                      setCorrectiveForm(prev => ({ ...prev, client_id: value }));
                      fetchCostCenters(value, 'corrective');
                    }}>
                    <SelectTrigger className="bg-white">
                      <SelectValue placeholder="Seleccionar cliente" />
                    </SelectTrigger>
                    <SelectContent>
                      {clients.map(client => (
                        <SelectItem key={client.id} value={client.id}>{client.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-slate-700">Centro de Costo *</Label>
                  <Select value={correctiveForm.cost_center_id} onValueChange={(value) => {
                      setCorrectiveForm(prev => ({ ...prev, cost_center_id: value }));
                      fetchEquipment(value, 'corrective');
                    }} disabled={!correctiveForm.client_id || loadingCorrectiveDependencies}>
                    <SelectTrigger className="bg-white">
                      <SelectValue placeholder="Seleccionar centro" />
                    </SelectTrigger>
                    <SelectContent>
                      {costCenters.map(center => (
                        <SelectItem key={center.id} value={center.id}>{center.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-slate-700">Equipo *</Label>
                  <Select value={correctiveForm.equipment_id} onValueChange={(value) => {
                      setCorrectiveForm(prev => ({ ...prev, equipment_id: value }));
                      fetchComponents(value);
                    }} disabled={!correctiveForm.cost_center_id || loadingCorrectiveDependencies}>
                    <SelectTrigger className="bg-white">
                      <SelectValue placeholder="Seleccionar equipo" />
                    </SelectTrigger>
                    <SelectContent>
                      {equipment.map(eq => (
                        <SelectItem key={eq.id} value={eq.id}>{eq.code_sap_equipment} - {eq.type_description}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-slate-700">Componente *</Label>
                  <Select value={correctiveForm.component_id} onValueChange={(value) => {
                      setCorrectiveForm(prev => ({ ...prev, component_id: value }));
                      const comp = components.find(c => c.component_id === value);
                      setSelectedComponent(comp || null);
                    }} disabled={!correctiveForm.equipment_id || loadingCorrectiveDependencies}>
                    <SelectTrigger className="bg-white">
                      <SelectValue placeholder="Seleccionar componente" />
                    </SelectTrigger>
                    <SelectContent>
                      {components.map(comp => (
                        <SelectItem key={comp.component_id} value={comp.component_id}>
                          <span className="flex items-center gap-2">
                            {comp.name}
                            <span className={`text-xs font-semibold ${getComponentStatusColor(comp.current_status)}`}>({comp.current_status})</span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              
              {/* Detalles del Componente seleccionado */}
              {selectedComponent && (
                <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                  <div className="flex items-center gap-2 mb-3">
                    <Info className="h-4 w-4 text-blue-600" />
                    <h4 className="font-medium text-slate-900 text-sm">Detalles del Componente</h4>
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-xs text-slate-500">Nombre</p>
                      <p className="font-medium text-slate-900">{selectedComponent.name}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Estado</p>
                      <p className={`font-semibold ${getComponentStatusColor(selectedComponent.current_status)}`}>
                        {selectedComponent.current_status}
                      </p>
                    </div>
                  </div>
                  {selectedComponent.risks && (
                    <div className="mt-3 bg-red-50 rounded-lg p-2 border border-red-100">
                      <p className="text-xs font-semibold text-red-900">Riesgos</p>
                      <p className="text-xs text-red-700 mt-1">{formatRisks(selectedComponent.risks)}</p>
                    </div>
                  )}
                </div>
              )}
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-slate-700">Acción *</Label>
                  <Select value={correctiveForm.action_type} onValueChange={(value) => setCorrectiveForm(prev => ({ ...prev, action_type: value }))}>
                    <SelectTrigger className="bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="REPLACEMENT">Reemplazo</SelectItem>
                      <SelectItem value="REPAIR">Reparación</SelectItem>
                      <SelectItem value="SUPPLY">Suministro</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-slate-700">Orden SAP ID</Label>
                  <Input placeholder="ID de orden SAP (opcional)" value={correctiveForm.sap_order_id} onChange={(e) => setCorrectiveForm(prev => ({ ...prev, sap_order_id: e.target.value }))} />
                </div>
              </div>
              
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-700">Justificación de Correctiva *</Label>
                <Textarea placeholder="¿Por qué se realiza este mantenimiento? Ej: Vida útil agotada, fallo detectado, etc." 
                  value={correctiveForm.corrective_justification} 
                  onChange={(e) => setCorrectiveForm(prev => ({ ...prev, corrective_justification: e.target.value }))} 
                  rows={3} className="resize-none" />
              </div>
              
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-700">Técnico Asignado *</Label>
                <Select value={correctiveForm.assigned_technician_id} onValueChange={(value) => setCorrectiveForm(prev => ({ ...prev, assigned_technician_id: value }))}>
                  <SelectTrigger className="bg-white">
                    <SelectValue placeholder="Seleccionar técnico" />
                  </SelectTrigger>
                  <SelectContent>
                    {technicians.map(tech => (
                      <SelectItem key={tech.id} value={tech.id}>{tech.full_name} {tech.sap_employee_id && `(${tech.sap_employee_id})`}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-4 border-t border-slate-200">
              <Button variant="outline" onClick={() => setCorrectiveModalOpen(false)} className="w-full sm:w-auto">Cancelar</Button>
              <Button onClick={createCorrectiveWorkOrder} className="bg-blue-600 hover:bg-blue-700 w-full sm:w-auto" disabled={loadingCorrectiveDependencies}>
                {loadingCorrectiveDependencies ? 'Creando...' : 'Crear Correctiva'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Edit Modal */}
        <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold text-slate-900">
                Editar Orden de Trabajo
              </DialogTitle>
            </DialogHeader>
            
            {selectedOrder && (
              <div className="space-y-4 py-4">
                <div className="bg-slate-50 rounded-lg p-4 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm text-slate-500">Tipo:</span>
                    <span className="text-sm font-medium">{selectedOrder.work_order_type === 'EMERGENCY' ? 'Emergencia' : 'Correctiva'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-slate-500">Cliente:</span>
                    <span className="text-sm font-medium">{selectedOrder.client_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-slate-500">Equipo:</span>
                    <span className="text-sm font-medium">{selectedOrder.equipment_code}</span>
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-slate-700">Estado</Label>
                  <Select 
                    value={selectedOrder.status} 
                    onValueChange={(value) => setSelectedOrder({ ...selectedOrder, status: value })}
                  >
                    <SelectTrigger className="bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending">Pendiente</SelectItem>
                      <SelectItem value="assigned">Asignada</SelectItem>
                      <SelectItem value="in_progress">En Progreso</SelectItem>
                      <SelectItem value="completed">Completada</SelectItem>
                      <SelectItem value="cancelled">Cancelada</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <Label className="text-sm font-medium text-slate-700">Fecha y Hora de Visita</Label>
                  <input
                    type="datetime-local"
                    value={selectedOrder.visit_date_time ? new Date(selectedOrder.visit_date_time).toISOString().slice(0, 16) : ''}
                    onChange={(e) => setSelectedOrder({ ...selectedOrder, visit_date_time: new Date(e.target.value).toISOString() })}
                    className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg hover:border-slate-300 transition-colors text-sm"
                  />
                </div>
              </div>
            )}
            
            <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
              <Button variant="outline" onClick={() => setEditModalOpen(false)}>Cancelar</Button>
              <Button 
                onClick={async () => {
                  if (!selectedOrder) return;
                  
                  try {
                    const response = await fetch(`/api/work-orders/${selectedOrder.id}`, {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        status: selectedOrder.status,
                        visit_date_time: selectedOrder.visit_date_time,
                      }),
                    });
                    
                    if (response.ok) {
                      toast.success('Orden actualizada exitosamente');
                      setEditModalOpen(false);
                      setSelectedOrder(null);
                      fetchWorkOrders();
                    } else {
                      toast.error('Error al actualizar la orden');
                    }
                  } catch (error) {
                    console.error('Error updating work order:', error);
                    toast.error('Error al actualizar la orden');
                  }
                }}
              >
                Guardar Cambios
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Delete Modal */}
        <Dialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold text-red-600 flex items-center gap-2">
                <AlertTriangle className="h-5 w-5" />
                Confirmar Eliminación
              </DialogTitle>
            </DialogHeader>
            
            <div className="py-6">
              <p className="text-slate-700">
                ¿Estás seguro de que deseas eliminar esta orden de trabajo?
              </p>
              {selectedOrder && (
                <div className="mt-4 bg-slate-50 rounded-lg p-4 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm text-slate-500">Tipo:</span>
                    <span className="text-sm font-medium">{selectedOrder.work_order_type === 'EMERGENCY' ? 'Emergencia' : 'Correctiva'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-slate-500">Cliente:</span>
                    <span className="text-sm font-medium">{selectedOrder.client_name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-slate-500">Estado:</span>
                    <span className="text-sm font-medium">{getStatusText(selectedOrder.status)}</span>
                  </div>
                </div>
              )}
              <p className="mt-4 text-sm text-red-600 font-medium">
                Esta acción no se puede deshacer.
              </p>
            </div>
            
            <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
              <Button variant="outline" onClick={() => setDeleteModalOpen(false)}>Cancelar</Button>
              <Button onClick={deleteWorkOrder} className="bg-red-600 hover:bg-red-700">
                Eliminar
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        {/* Modal Reporte Móvil */}
        <ExecutionReportModal
          workOrderId={selectedReportOrderId}
          isOpen={isReportModalOpen}
          onClose={() => setIsReportModalOpen(false)}
        />
      </PageContainer>
    </ClientAdminLayout>
  );
}
