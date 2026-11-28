import { describe, expect, it } from 'vitest'
import { somDoEfeito } from './efeitos'

describe('somDoEfeito', () => {
  it('id válido passa; o resto vira null (som padrão)', () => {
    expect(somDoEfeito({ somId: 'a1' })).toBe('a1')
    expect(somDoEfeito({ somId: null })).toBeNull()
    expect(somDoEfeito({ somId: '' })).toBeNull()
    expect(somDoEfeito({ somId: 3 })).toBeNull()
    expect(somDoEfeito(undefined)).toBeNull()
  })
})
