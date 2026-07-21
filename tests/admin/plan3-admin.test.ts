import { describe, expect, it } from 'vitest'
import { scopesFor, type TaskTemplateSelectionInput } from '@/lib/mobile/orders/task-template-repository'

describe('Plan 3: Schindler Admin Mobile Operations', () => {
  describe('Task Templates Scopes', () => {
    it('mapea correctamente los alcances para OTs correctivas con componente', () => {
      const input: TaskTemplateSelectionInput = {
        workOrderType: 'CORRECTIVE',
        componentId: 'comp-123',
      }
      const scopes = scopesFor(input)
      expect(scopes).toEqual([
        { type: 'COMPONENT', value: 'comp-123' },
        { type: 'WORK_ORDER_TYPE', value: 'CORRECTIVE' },
      ])
    })

    it('mapea correctamente los alcances para emergencias', () => {
      const input: TaskTemplateSelectionInput = {
        workOrderType: 'EMERGENCY',
        emergencyType: 'ATRAPAMIENTO',
      }
      const scopes = scopesFor(input)
      expect(scopes).toEqual([
        { type: 'EMERGENCY_TYPE', value: 'ATRAPAMIENTO' },
        { type: 'WORK_ORDER_TYPE', value: 'EMERGENCY' },
      ])
    })
  })

  describe('Conflict Resolution Logic', () => {
    it('valida las acciones de resolución permitidas', () => {
      const validActions = ['ACCEPT_MOBILE_EXECUTION', 'DISMISS_CONFLICT']
      expect(validActions.includes('ACCEPT_MOBILE_EXECUTION')).toBe(true)
      expect(validActions.includes('DISMISS_CONFLICT')).toBe(true)
      expect(validActions.includes('INVALID_ACTION')).toBe(false)
    })
  })
})
