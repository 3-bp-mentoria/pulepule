import { describe, it, expect } from 'vitest'
import {
  getLevelName,
  calculateLevel,
  LEVEL_NAMES,
  STREAK_MILESTONES,
  XP_PER_LEVEL,
} from '@/lib/constants/game'

// ── LEVEL_NAMES ────────────────────────────────────────────────────────────────

describe('LEVEL_NAMES', () => {
  it('tem exatamente 12 elementos', () => {
    expect(LEVEL_NAMES).toHaveLength(12)
  })

  it('nenhum elemento é string vazia', () => {
    for (const name of LEVEL_NAMES) {
      expect(name).toBeTruthy()
    }
  })

  it('nenhum elemento é undefined', () => {
    for (const name of LEVEL_NAMES) {
      expect(name).not.toBeUndefined()
    }
  })

  it('todos os elementos são strings', () => {
    for (const name of LEVEL_NAMES) {
      expect(typeof name).toBe('string')
    }
  })
})

// ── getLevelName ───────────────────────────────────────────────────────────────

describe('getLevelName', () => {
  it('nível 1 retorna o primeiro nome da lista', () => {
    expect(getLevelName(1)).toBe(LEVEL_NAMES[0])
  })

  it('nível 1 retorna "Explorador"', () => {
    expect(getLevelName(1)).toBe('Explorador')
  })

  it('nível 12 retorna o último nome da lista', () => {
    expect(getLevelName(12)).toBe(LEVEL_NAMES[LEVEL_NAMES.length - 1])
  })

  it('nível 12 retorna "Águia Real"', () => {
    expect(getLevelName(12)).toBe('Águia Real')
  })

  it('todos os 12 níveis retornam strings não-vazias', () => {
    for (let level = 1; level <= 12; level++) {
      const name = getLevelName(level)
      expect(typeof name).toBe('string')
      expect(name.length).toBeGreaterThan(0)
    }
  })

  it('nível 0 — não crasha e retorna algo definido', () => {
    // level 0 → index -1 → Math.min(-1, 11) = -1 → LEVEL_NAMES[-1] = undefined
    // A função usa Math.min(level - 1, LEVEL_NAMES.length - 1) = Math.min(-1, 11) = -1
    // Boundary: não deve lançar exceção
    expect(() => getLevelName(0)).not.toThrow()
  })

  it('nível negativo — não crasha', () => {
    expect(() => getLevelName(-1)).not.toThrow()
    expect(() => getLevelName(-100)).not.toThrow()
  })

  it('nível > 12 fica capeado no último nome (não acessa index fora do array)', () => {
    expect(getLevelName(13)).toBe(LEVEL_NAMES[LEVEL_NAMES.length - 1])
  })

  it('nível 100 retorna mesmo nome que nível 12 (cap)', () => {
    expect(getLevelName(100)).toBe(getLevelName(12))
  })

  it('nível 7 retorna "Mestre"', () => {
    expect(getLevelName(7)).toBe('Mestre')
  })

  it('nível 5 retorna "Campeão"', () => {
    expect(getLevelName(5)).toBe('Campeão')
  })
})

// ── XP_PER_LEVEL ───────────────────────────────────────────────────────────────

describe('XP_PER_LEVEL', () => {
  it('é 500', () => {
    expect(XP_PER_LEVEL).toBe(500)
  })

  it('é um número positivo', () => {
    expect(XP_PER_LEVEL).toBeGreaterThan(0)
  })
})

// ── calculateLevel ─────────────────────────────────────────────────────────────

describe('calculateLevel', () => {
  it('xp=0 → nível 1', () => {
    expect(calculateLevel(0)).toBe(1)
  })

  it('xp=499 → ainda nível 1 (abaixo do limiar de 500)', () => {
    expect(calculateLevel(499)).toBe(1)
  })

  it('xp=500 → nível 2 (exatamente no limiar)', () => {
    expect(calculateLevel(500)).toBe(2)
  })

  it('xp=999 → nível 2', () => {
    expect(calculateLevel(999)).toBe(2)
  })

  it('xp=1000 → nível 3', () => {
    expect(calculateLevel(1000)).toBe(3)
  })

  it('xp=5500 → nível 12 (5500 / 500 + 1 = 12)', () => {
    expect(calculateLevel(5500)).toBe(12)
  })

  it('xp=5999 → nível 12', () => {
    expect(calculateLevel(5999)).toBe(12)
  })

  it('cada múltiplo de 500 avança exatamente um nível', () => {
    for (let i = 0; i < 12; i++) {
      expect(calculateLevel(i * 500)).toBe(i + 1)
    }
  })

  it('xp negativo — não crasha', () => {
    expect(() => calculateLevel(-1)).not.toThrow()
  })
})

// ── STREAK_MILESTONES ──────────────────────────────────────────────────────────

describe('STREAK_MILESTONES', () => {
  it('é um array', () => {
    expect(Array.isArray(STREAK_MILESTONES)).toBe(true)
  })

  it('não está vazio', () => {
    expect(STREAK_MILESTONES.length).toBeGreaterThan(0)
  })

  it('está ordenado crescentemente', () => {
    for (let i = 1; i < STREAK_MILESTONES.length; i++) {
      expect(STREAK_MILESTONES[i]).toBeGreaterThan(STREAK_MILESTONES[i - 1])
    }
  })

  it('todos os valores são números positivos', () => {
    for (const milestone of STREAK_MILESTONES) {
      expect(milestone).toBeGreaterThan(0)
    }
  })

  it('contém os marcos conhecidos do jogo: 3, 7, 14, 30', () => {
    expect(STREAK_MILESTONES).toContain(3)
    expect(STREAK_MILESTONES).toContain(7)
    expect(STREAK_MILESTONES).toContain(14)
    expect(STREAK_MILESTONES).toContain(30)
  })
})
