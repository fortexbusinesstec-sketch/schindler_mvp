import { db } from './db'

export async function seedDatabase() {
  try {
    // Insertar tipos de equipos
    const typeEquipmentData = [
      { id: '1', description: 'Ascensor' },
      { id: '2', description: 'Escalera' },
      { id: '3', description: 'Plataforma' },
    ]

    for (const type of typeEquipmentData) {
      await db.execute({
        sql: 'INSERT OR IGNORE INTO type_equipment (id, description) VALUES (?, ?)',
        args: [type.id, type.description]
      })
    }

    // Insertar modelos de equipos
    const modelData = [
      { id: '1', description: 'Schindler 3300' },
      { id: '2', description: 'Schindler 5500' },
      { id: '3', description: 'Schindler 7000' },
    ]

    for (const model of modelData) {
      await db.execute({
        sql: 'INSERT OR IGNORE INTO model (id, description) VALUES (?, ?)',
        args: [model.id, model.description]
      })
    }

    // Insertar planes de mantenimiento
    const maintenancePlansData = [
      { id: '1', name: 'Plan Mensual', description: 'Mantenimiento mensual básico', frequency: 'Mensual', is_active: 1 },
      { id: '2', name: 'Plan Bimestral', description: 'Mantenimiento cada 2 meses', frequency: 'Bimestral', is_active: 1 },
    ]

    for (const plan of maintenancePlansData) {
      await db.execute({
        sql: 'INSERT OR IGNORE INTO maintenance_plans (id, name, description, frequency, is_active) VALUES (?, ?, ?, ?, ?)',
        args: [plan.id, plan.name, plan.description, plan.frequency, plan.is_active]
      })
    }

    // Insertar componentes
    const componentsData = [
      {
        id: '1',
        name: 'Motor Principal',
        model: 'Schindler 3300',
        sap_part_code: 'MTR-001',
        description: 'Motor principal del ascensor',
        functionality: 'Proporciona potencia para el movimiento del ascensor',
        maintenance_criteria: 'Revisar cada 6 meses',
        brand: 'Schindler',
        is_active: 1
      },
      {
        id: '2',
        name: 'Panel de Control',
        model: 'Schindler 3300',
        sap_part_code: 'PNC-002',
        description: 'Panel de control electrónico',
        functionality: 'Controla el funcionamiento del ascensor',
        maintenance_criteria: 'Revisar cada 3 meses',
        brand: 'Schindler',
        is_active: 1
      },
    ]

    for (const component of componentsData) {
      await db.execute({
        sql: 'INSERT OR IGNORE INTO components (id, name, model, sap_part_code, description, functionality, maintenance_criteria, brand, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        args: [
          component.id,
          component.name,
          component.model,
          component.sap_part_code,
          component.description,
          component.functionality,
          component.maintenance_criteria,
          component.brand,
          component.is_active
        ]
      })
    }

    // Insertar usuarios de prueba (contraseña en texto plano como se solicitó)
    const usersData = [
      {
        id: '1',
        full_name: 'Administrador Principal',
        email: 'admin@schindler.com',
        phone: '+51 987 654 321',
        role: 'ADMIN',
        sap_employee_id: 'EMP-001',
        password: 'admin123',
        is_active: 1
      },
      {
        id: '2',
        full_name: 'Técnico Juan Pérez',
        email: 'tecnico@schindler.com',
        phone: '+51 987 654 322',
        role: 'TECHNICIAN',
        sap_employee_id: 'EMP-002',
        password: 'tecnico123',
        is_active: 1
      },
    ]

    for (const user of usersData) {
      await db.execute({
        sql: 'INSERT OR IGNORE INTO users (id, full_name, email, phone, role, sap_employee_id, password, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        args: [
          user.id,
          user.full_name,
          user.email,
          user.phone,
          user.role,
          user.sap_employee_id,
          user.password,
          user.is_active
        ]
      })
    }

    // Insertar clientes
    const clientsData = [
      {
        id: '1',
        name: 'Edificio Central',
        billing_address: 'Av. Principal 123, Lima',
        billing_email: 'contacto@edificiocentral.com',
        status: 'ACTIVO'
      },
      {
        id: '2',
        name: 'Torre Empresarial',
        billing_address: 'Jr. Comercio 456, Lima',
        billing_email: 'admin@torreempresarial.com',
        status: 'ACTIVO'
      },
    ]

    for (const client of clientsData) {
      await db.execute({
        sql: 'INSERT OR IGNORE INTO client (id, name, billing_address, billing_email, status) VALUES (?, ?, ?, ?, ?)',
        args: [client.id, client.name, client.billing_address, client.billing_email, client.status]
      })
    }

    // Insertar centros de costo
    const costCentersData = [
      {
        id: '1',
        client_id: '1',
        name: 'Edificio Central - Torre A',
        address: 'Av. Principal 123, Lima',
        district: 'Miraflores',
        latitude: -12.08,
        longitude: -77.03,
        contact_phone: '+51 123 456 789'
      },
    ]

    for (const costCenter of costCentersData) {
      await db.execute({
        sql: 'INSERT OR IGNORE INTO cost_center (id, client_id, name, address, district, latitude, longitude, contact_phone) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        args: [
          costCenter.id,
          costCenter.client_id,
          costCenter.name,
          costCenter.address,
          costCenter.district,
          costCenter.latitude,
          costCenter.longitude,
          costCenter.contact_phone
        ]
      })
    }

    // Insertar equipos
    const equipmentData = [
      {
        id: '1',
        cost_center_id: '1',
        code_sap_equipment: 'EQUIP-001',
        fabric_code: 'FAB-001',
        type_equipment_id: '1',
        model_id: '1',
        capacity_kg: 1000,
        speed_ms: 1.5,
        stops: 10,
        floors: 10,
        basements: 1,
        status: 'OPERATIVO',
        id_plan: '1',
        reference_photos: '[]'
      },
    ]

    for (const equipment of equipmentData) {
      await db.execute({
        sql: 'INSERT OR IGNORE INTO equipment (id, cost_center_id, code_sap_equipment, fabric_code, type_equipment_id, model_id, capacity_kg, speed_ms, stops, floors, basements, status, id_plan, reference_photos) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        args: [
          equipment.id,
          equipment.cost_center_id,
          equipment.code_sap_equipment,
          equipment.fabric_code,
          equipment.type_equipment_id,
          equipment.model_id,
          equipment.capacity_kg,
          equipment.speed_ms,
          equipment.stops,
          equipment.floors,
          equipment.basements,
          equipment.status,
          equipment.id_plan,
          equipment.reference_photos
        ]
      })
    }

    console.log('Database seeded successfully')
  } catch (error) {
    console.error('Error seeding database:', error)
    throw error
  }
}
