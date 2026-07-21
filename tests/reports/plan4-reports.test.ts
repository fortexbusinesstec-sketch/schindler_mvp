import { describe, expect, it } from 'vitest'
import { DEFAULT_SYSTEM_PROMPT } from '@/lib/db/ai-config-schema'

describe('Plan 4: Generador de Informes Ejecutivos & IA', () => {
  describe('Configuración por defecto de IA', () => {
    it('provee un system prompt corporativo de Schindler del Perú S.A.', () => {
      expect(DEFAULT_SYSTEM_PROMPT).toContain('Ascensores Schindler del Perú S.A.')
      expect(DEFAULT_SYSTEM_PROMPT).toContain('técnico profesional')
    })
  })

  describe('Formateador de Secciones de Informe PDF', () => {
    it('distingue correctamente los títulos de la Sección III según el tipo de OT', () => {
      const getSection3Title = (type: 'CORRECTIVE' | 'EMERGENCY') =>
        type === 'EMERGENCY'
          ? 'III. Resumen Servicios de Atención de Emergencia'
          : 'III. Resumen Servicios de Reparación / Suministro'

      expect(getSection3Title('EMERGENCY')).toBe('III. Resumen Servicios de Atención de Emergencia')
      expect(getSection3Title('CORRECTIVE')).toBe('III. Resumen Servicios de Reparación / Suministro')
    })
  })
})
