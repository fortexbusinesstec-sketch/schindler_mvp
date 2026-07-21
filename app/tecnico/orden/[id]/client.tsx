'use client';

import { useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  AlertTriangle,
  Wrench,
  Clock,
  MapPin,
  Building2,
  User,
  Play,
  CheckCircle,
  FileText,
  LogOut,
  Camera,
  X,
  MessageSquare,
  Save,
  XCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { logoutAction } from '@/app/login/actions';

interface Order {
  id: string;
  work_order_type: string;
  status: string;
  visit_date_time: string | null;
  emergency_type: string | null;
  emergency_justification: string | null;
  corrective_justification: string | null;
  technician_observations: string | null;
  client_name: string;
  cost_center_name: string;
  equipment_code: string;
  equipment_type: string;
  technician_name: string;
}

interface Attachment {
  id: string;
  work_order_id: string;
  file_url: string;
  file_type: string;
  category: string;
  description: string | null;
  uploaded_at: string;
}

interface OrderDetailClientProps {
  order: Order;
  attachments: Attachment[];
  technicianName: string;
}

export function OrderDetailClient({ order, attachments: initialAttachments, technicianName }: OrderDetailClientProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [currentStatus, setCurrentStatus] = useState(order.status);
  const [observations, setObservations] = useState(order.technician_observations || '');
  const [attachments, setAttachments] = useState<Attachment[]>(initialAttachments);
  
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [pendingCategory, setPendingCategory] = useState<string>('');
  const [photoDescription, setPhotoDescription] = useState('');
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'pending':
        return { label: 'Pendiente', color: 'bg-gray-100 text-gray-700' };
      case 'assigned':
        return { label: 'Asignada', color: 'bg-yellow-100 text-yellow-700' };
      case 'in_progress':
        return { label: 'En Progreso', color: 'bg-blue-100 text-blue-700' };
      case 'completed':
        return { label: 'Completada', color: 'bg-green-100 text-green-700' };
      case 'cancelled':
        return { label: 'Cancelada', color: 'bg-red-100 text-red-700' };
      default:
        return { label: status, color: 'bg-gray-100 text-gray-700' };
    }
  };

  const formatDateTime = (dateStr: string | null) => {
    if (!dateStr) return 'Sin fecha asignada';
    const date = new Date(dateStr);
    return date.toLocaleString('es-ES', {
      weekday: 'long',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getEmergencyTypeLabel = (type: string | null) => {
    switch (type) {
      case 'ELEVATOR_STOPPED':
        return 'Elevador Detenido';
      case 'TRAPPED_PERSONS':
        return 'Personas Atrapadas';
      case 'OTHER_INCIDENT':
        return 'Otro Incidente';
      default:
        return type;
    }
  };

  const getCategoryLabel = (category: string) => {
    switch (category) {
      case 'EMERGENCY_EVIDENCE':
        return 'Evidencia';
      case 'BEFORE':
        return 'Antes';
      case 'AFTER':
        return 'Después';
      case 'DURING':
        return 'Durante';
      default:
        return category;
    }
  };

  const updateStatus = async (newStatus: string) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/work-orders/${order.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          status: newStatus, 
          visit_date_time: order.visit_date_time,
          technician_observations: observations
        }),
      });

      if (response.ok) {
        setCurrentStatus(newStatus);
        toast.success(`Estado actualizado a "${getStatusConfig(newStatus).label}"`);
      } else {
        toast.error('Error al actualizar el estado');
      }
    } catch (error) {
      console.error('Error updating status:', error);
      toast.error('Error al actualizar el estado');
    } finally {
      setLoading(false);
    }
  };

  const saveObservations = async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/work-orders/${order.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          status: currentStatus, 
          visit_date_time: order.visit_date_time,
          technician_observations: observations
        }),
      });

      if (response.ok) {
        toast.success('Observaciones guardadas');
      } else {
        toast.error('Error al guardar observaciones');
      }
    } catch (error) {
      console.error('Error saving observations:', error);
      toast.error('Error al guardar observaciones');
    } finally {
      setLoading(false);
    }
  };

  const openPhotoModal = (category: string) => {
    setPendingCategory(category);
    setPhotoDescription('');
    setShowPhotoModal(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('work_order_id', order.id);
    formData.append('file', file);
    formData.append('category', pendingCategory);
    if (photoDescription) {
      formData.append('description', photoDescription);
    }

    try {
      const response = await fetch('/api/attachments', {
        method: 'POST',
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        setAttachments([
          {
            id: data.id,
            work_order_id: order.id,
            file_url: data.file_url,
            file_type: 'IMAGE',
            category: pendingCategory,
            description: photoDescription || null,
            uploaded_at: new Date().toISOString()
          },
          ...attachments
        ]);
        toast.success('Foto agregada');
        setShowPhotoModal(false);
      } else {
        toast.error('Error al subir foto');
      }
    } catch (error) {
      console.error('Error uploading photo:', error);
      toast.error('Error al subir foto');
    }
    
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const deleteAttachment = async (attachmentId: string) => {
    try {
      const response = await fetch(`/api/attachments?id=${attachmentId}`, {
        method: 'DELETE',
      });

      if (response.ok) {
        setAttachments(attachments.filter(a => a.id !== attachmentId));
        toast.success('Foto eliminada');
      } else {
        toast.error('Error al eliminar foto');
      }
    } catch (error) {
      console.error('Error deleting attachment:', error);
      toast.error('Error al eliminar foto');
    }
  };

  const handleLogout = async () => {
    await logoutAction();
    router.push('/login');
  };

  const statusConfig = getStatusConfig(currentStatus);

  const isEmergency = order.work_order_type === 'EMERGENCY';
  
  const emergencyPhotos = attachments.filter(a => a.category === 'EMERGENCY_EVIDENCE');
  const beforePhotos = attachments.filter(a => a.category === 'BEFORE');
  const afterPhotos = attachments.filter(a => a.category === 'AFTER');

  return (
    <div className="min-h-screen bg-slate-50">
      <input
        type="file"
        ref={fileInputRef}
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handlePhotoUpload}
      />

      {/* Photo Modal */}
      {showPhotoModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end justify-center">
          <div className="bg-white w-full max-w-md rounded-t-2xl p-6 animate-in slide-in-from-bottom duration-300">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-900">Agregar Foto</h3>
              <button
                onClick={() => setShowPhotoModal(false)}
                className="p-2 hover:bg-slate-100 rounded-full"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            
            <div className="mb-4">
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Descripción breve
              </label>
              <input
                type="text"
                placeholder="Ej: Estado del cable, Daño en la puerta..."
                value={photoDescription}
                onChange={(e) => setPhotoDescription(e.target.value)}
                className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>

            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={() => setShowPhotoModal(false)}
                className="flex-1"
              >
                Cancelar
              </Button>
              <Button
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 bg-blue-600 hover:bg-blue-700"
              >
                <Camera className="h-4 w-4 mr-2" />
                Tomar Foto
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => router.push('/tecnico')}
                className="p-2 -ml-2 rounded-full hover:bg-slate-100 transition-colors"
              >
                <ArrowLeft className="h-5 w-5 text-slate-700" />
              </button>
              <div>
                <h1 className="text-base font-semibold text-slate-900">Detalle de Orden</h1>
                <p className="text-xs text-slate-500">{technicianName}</p>
              </div>
            </div>
            <button 
              onClick={handleLogout}
              className="p-2 rounded-full hover:bg-slate-100 transition-colors"
            >
              <LogOut className="h-5 w-5 text-slate-600" />
            </button>
          </div>
        </div>
      </header>

      <div className="px-4 py-4 space-y-4 pb-32">
        {/* Type Banner */}
        <div className={`rounded-xl p-4 ${
          isEmergency ? 'bg-red-50 border border-red-100' : 'bg-blue-50 border border-blue-100'
        }`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {isEmergency ? (
                <div className="p-2 bg-red-100 rounded-lg">
                  <AlertTriangle className="h-6 w-6 text-red-600" />
                </div>
              ) : (
                <div className="p-2 bg-blue-100 rounded-lg">
                  <Wrench className="h-6 w-6 text-blue-600" />
                </div>
              )}
              <div>
                <p className={`text-sm font-semibold ${
                  isEmergency ? 'text-red-700' : 'text-blue-700'
                }`}>
                  {isEmergency ? 'EMERGENCIA' : 'CORRECTIVA'}
                </p>
                {order.emergency_type && (
                  <p className="text-xs text-slate-600">{getEmergencyTypeLabel(order.emergency_type)}</p>
                )}
              </div>
            </div>
            <Badge className={statusConfig.color}>
              {statusConfig.label}
            </Badge>
          </div>
        </div>

        {/* Status Actions */}
        {(currentStatus === 'pending' || currentStatus === 'assigned' || currentStatus === 'in_progress') && (
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-sm font-medium text-slate-700 mb-3">Acciones</p>
            <div className="grid grid-cols-2 gap-2">
              {currentStatus !== 'in_progress' && (
                <Button
                  onClick={() => updateStatus('in_progress')}
                  disabled={loading}
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  <Play className="h-4 w-4 mr-2" />
                  Iniciar
                </Button>
              )}
              <Button
                onClick={() => updateStatus('completed')}
                disabled={loading}
                className="bg-green-600 hover:bg-green-700"
              >
                <CheckCircle className="h-4 w-4 mr-2" />
                Completar
              </Button>
            </div>
          </div>
        )}

        {/* Client Info */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-100">
            <p className="text-sm font-medium text-slate-700">Información del Cliente</p>
          </div>
          <div className="p-4 space-y-4">
            <div className="flex items-start gap-3">
              <Building2 className="h-5 w-5 text-slate-400 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-slate-900">{order.client_name}</p>
                <p className="text-sm text-slate-500">{order.cost_center_name}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="h-5 w-5 text-slate-400 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-slate-900">{order.equipment_code}</p>
                <p className="text-sm text-slate-500">{order.equipment_type || 'Equipo'}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Clock className="h-5 w-5 text-slate-400" />
              <p className="text-sm text-slate-700 capitalize">{formatDateTime(order.visit_date_time)}</p>
            </div>
          </div>
        </div>

        {/* Observations */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-slate-500" />
              <p className="text-sm font-medium text-slate-700">Observaciones</p>
            </div>
          </div>
          <div className="p-4">
            <Textarea
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
              placeholder="Agrega tus observaciones aquí..."
              rows={4}
              className="resize-none"
            />
            <div className="mt-3 flex justify-end">
              <Button
                onClick={saveObservations}
                disabled={loading}
                size="sm"
                variant="outline"
              >
                <Save className="h-4 w-4 mr-2" />
                Guardar
              </Button>
            </div>
          </div>
        </div>

        {/* Photos Section */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Camera className="h-4 w-4 text-slate-500" />
              <p className="text-sm font-medium text-slate-700">Fotos</p>
            </div>
          </div>
          
          <div className="p-4">
            {isEmergency ? (
              <div className="space-y-4">
                <div>
                  <p className="text-sm font-medium text-slate-700 mb-3">Fotos del Origen</p>
                  
                  <Button
                    onClick={() => openPhotoModal('EMERGENCY_EVIDENCE')}
                    className="w-full bg-red-600 hover:bg-red-700"
                  >
                    <Camera className="h-4 w-4 mr-2" />
                    Tomar Foto
                  </Button>
                </div>

                {emergencyPhotos.length > 0 && (
                  <div className="space-y-3">
                    {emergencyPhotos.map((photo) => (
                      <div key={photo.id} className="relative group bg-slate-50 rounded-xl p-2">
                        <div className="aspect-video rounded-lg overflow-hidden bg-slate-100">
                          <img
                            src={photo.file_url}
                            alt={photo.description || 'Foto'}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="mt-2 flex items-start justify-between">
                          <p className="text-xs text-slate-600 flex-1">{photo.description || 'Sin descripción'}</p>
                          <button
                            onClick={() => deleteAttachment(photo.id)}
                            className="p-1 text-red-500 hover:bg-red-50 rounded"
                          >
                            <XCircle className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-6">
                {/* Antes */}
                <div>
                  <p className="text-sm font-medium text-slate-700 mb-3">Antes</p>
                  <Button
                    onClick={() => openPhotoModal('BEFORE')}
                    variant="outline"
                    className="w-full"
                  >
                    <Camera className="h-4 w-4 mr-2" />
                    Tomar Foto
                  </Button>
                  
                  {beforePhotos.length > 0 && (
                    <div className="space-y-3 mt-3">
                      {beforePhotos.map((photo) => (
                        <div key={photo.id} className="relative group bg-slate-50 rounded-xl p-2">
                          <div className="aspect-video rounded-lg overflow-hidden bg-slate-100">
                            <img
                              src={photo.file_url}
                              alt="Antes"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="mt-2 flex items-start justify-between">
                            <p className="text-xs text-slate-600 flex-1">{photo.description || 'Sin descripción'}</p>
                            <button
                              onClick={() => deleteAttachment(photo.id)}
                              className="p-1 text-red-500 hover:bg-red-50 rounded"
                            >
                              <XCircle className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Después */}
                <div>
                  <p className="text-sm font-medium text-slate-700 mb-3">Después</p>
                  <Button
                    onClick={() => openPhotoModal('AFTER')}
                    variant="outline"
                    className="w-full"
                  >
                    <Camera className="h-4 w-4 mr-2" />
                    Tomar Foto
                  </Button>
                  
                  {afterPhotos.length > 0 && (
                    <div className="space-y-3 mt-3">
                      {afterPhotos.map((photo) => (
                        <div key={photo.id} className="relative group bg-slate-50 rounded-xl p-2">
                          <div className="aspect-video rounded-lg overflow-hidden bg-slate-100">
                            <img
                              src={photo.file_url}
                              alt="Después"
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="mt-2 flex items-start justify-between">
                            <p className="text-xs text-slate-600 flex-1">{photo.description || 'Sin descripción'}</p>
                            <button
                              onClick={() => deleteAttachment(photo.id)}
                              className="p-1 text-red-500 hover:bg-red-50 rounded"
                            >
                              <XCircle className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Justification */}
        {(order.emergency_justification || order.corrective_justification) && (
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-100">
              <p className="text-sm font-medium text-slate-700">Justificación</p>
            </div>
            <div className="p-4">
              <div className="flex items-start gap-3">
                <FileText className="h-5 w-5 text-slate-400 mt-0.5" />
                <p className="text-sm text-slate-700 leading-relaxed">
                  {order.emergency_justification || order.corrective_justification}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
