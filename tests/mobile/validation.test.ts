import { describe, expect, it } from 'vitest'
import { parseLoginRequest, parsePullCursor, parsePushRequest } from '@/lib/mobile/validation'

describe('mobile request validation', () => {
  it('normaliza correo y acepta contraseña', () => {
    expect(parseLoginRequest({ email: ' TEC@EXAMPLE.COM ', password: 'secret' })).toEqual({
      ok: true,
      value: { email: 'tec@example.com', password: 'secret', deviceId: null },
    })
  })

  it('rechaza login incompleto', () => {
    expect(parseLoginRequest({ email: 'tec@example.com' })).toEqual({
      ok: false,
      error: 'email, password and optional device_id are required',
    })
  })

  it('acepta cursor entero no negativo', () => {
    expect(parsePullCursor('42')).toEqual({ ok: true, value: 42 })
    expect(parsePullCursor('-1').ok).toBe(false)
  })

  it('rechaza mutation_id que no es UUID y lotes vacíos', () => {
    expect(parsePushRequest({ mutations: [] }).ok).toBe(false)
    expect(parsePushRequest({ mutations: [{ mutation_id: 'x', type: 'START_ORDER' }] }).ok).toBe(false)
  })
})
