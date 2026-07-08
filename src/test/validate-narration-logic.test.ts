import { describe, it, expect } from 'vitest'

/**
 * Testes para a lógica pura extraível de
 * src/app/api/missions/[id]/validate-narration/route.ts
 *
 * NOTA DE REFATORAÇÃO:
 * O handler POST atual mistura I/O (Supabase, Groq, NextRequest) com lógica de
 * negócio inline, tornando-o difícil de testar diretamente sem mocks pesados.
 * Para aumentar a cobertura de forma sustentável, as seguintes funções deveriam
 * ser extraídas para um módulo separado (ex: lib/validate-narration-utils.ts):
 *   - validateNarrationLength(narration: string): { valid: boolean; error?: string }
 *   - parseGroqResponse(raw: string): { approved: boolean; feedback: string }
 *   - buildValidationPrompt(mission, narration, contextExample): string
 *
 * Por ora, as funções abaixo espelham fielmente a lógica inline do handler.
 */

// ── Lógica de validação de tamanho ────────────────────────────────────────────
// Espelha as linhas 51-56 do route.ts

const MIN_LENGTH = 20
const MAX_LENGTH = 2000

function validateNarrationLength(narration: string): { valid: boolean; error?: string } {
  const trimmed = narration.trim()
  if (trimmed.length < MIN_LENGTH) {
    return { valid: false, error: 'Narração muito curta.' }
  }
  if (trimmed.length > MAX_LENGTH) {
    return { valid: false, error: 'Narração muito longa (máximo 2000 caracteres).' }
  }
  return { valid: true }
}

// ── Lógica de parse da resposta do LLM ───────────────────────────────────────
// Espelha as linhas 167-176 do route.ts

const DEFAULT_FEEDBACK = 'Tente detalhar melhor o que você fez e como fez.'

function parseGroqResponse(raw: string): { approved: boolean; feedback: string } {
  let approved = false
  let feedback = DEFAULT_FEEDBACK
  try {
    const parsed = JSON.parse(raw)
    approved = Boolean(parsed.approved)
    feedback = String(parsed.feedback ?? feedback)
  } catch {
    // parse falhou → nega com feedback padrão
  }
  return { approved, feedback }
}

// ── Lógica de seleção de exemplo de contexto ─────────────────────────────────
// Espelha as linhas 110-111 do route.ts

const CONTEXT_EXAMPLES: Record<string, string> = {
  school: 'Liderei meu grupo no trabalho de ciências.',
  family: 'Organizei uma reunião familiar no domingo.',
  community: 'Com a Ana, que é direta, fui reto ao ponto.',
  home: 'Organizei as rotinas domésticas da semana.',
  personal: 'Defini um objetivo claro para o mês.',
  company: 'Propus uma melhoria no processo do time.',
}

function resolveContextExample(missionExample: string | null | undefined, context: string): string {
  return missionExample || CONTEXT_EXAMPLES[context] || ''
}

// ── Testes: validateNarrationLength ──────────────────────────────────────────

describe('validateNarrationLength — validação de tamanho da narração', () => {
  it('narração com exatamente 20 caracteres é válida', () => {
    const result = validateNarrationLength('a'.repeat(20))
    expect(result.valid).toBe(true)
  })

  it('narração com 19 caracteres é inválida (muito curta)', () => {
    const result = validateNarrationLength('a'.repeat(19))
    expect(result.valid).toBe(false)
    expect(result.error).toBe('Narração muito curta.')
  })

  it('narração vazia é inválida', () => {
    const result = validateNarrationLength('')
    expect(result.valid).toBe(false)
    expect(result.error).toBe('Narração muito curta.')
  })

  it('narração só com espaços é inválida (trim aplicado)', () => {
    const result = validateNarrationLength('   ')
    expect(result.valid).toBe(false)
    expect(result.error).toBe('Narração muito curta.')
  })

  it('narração com espaços ao redor e conteúdo suficiente é válida', () => {
    const result = validateNarrationLength('  ' + 'a'.repeat(20) + '  ')
    expect(result.valid).toBe(true)
  })

  it('narração com 2000 caracteres é válida (limite exato)', () => {
    const result = validateNarrationLength('a'.repeat(2000))
    expect(result.valid).toBe(true)
  })

  it('narração com 2001 caracteres é inválida (excede limite)', () => {
    const result = validateNarrationLength('a'.repeat(2001))
    expect(result.valid).toBe(false)
    expect(result.error).toBe('Narração muito longa (máximo 2000 caracteres).')
  })

  it('narração com 1000 caracteres é válida', () => {
    const result = validateNarrationLength('a'.repeat(1000))
    expect(result.valid).toBe(true)
  })

  it('narração válida não tem campo error', () => {
    const result = validateNarrationLength('Hoje fiz algo concreto e aprendi muito com isso.')
    expect(result.valid).toBe(true)
    expect(result.error).toBeUndefined()
  })
})

// ── Testes: parseGroqResponse ─────────────────────────────────────────────────

describe('parseGroqResponse — parse do JSON retornado pelo LLM', () => {
  it('JSON com approved=true retorna approved=true', () => {
    const raw = JSON.stringify({ approved: true, feedback: 'Ótimo trabalho!' })
    const result = parseGroqResponse(raw)
    expect(result.approved).toBe(true)
  })

  it('JSON com approved=false retorna approved=false', () => {
    const raw = JSON.stringify({ approved: false, feedback: 'Precisa de mais detalhes.' })
    const result = parseGroqResponse(raw)
    expect(result.approved).toBe(false)
  })

  it('feedback é propagado corretamente', () => {
    const raw = JSON.stringify({ approved: true, feedback: 'Excelente execução!' })
    const result = parseGroqResponse(raw)
    expect(result.feedback).toBe('Excelente execução!')
  })

  it('JSON inválido — não crasha e retorna aprovado=false com feedback padrão', () => {
    expect(() => parseGroqResponse('não é json')).not.toThrow()
    const result = parseGroqResponse('não é json')
    expect(result.approved).toBe(false)
    expect(result.feedback).toBe(DEFAULT_FEEDBACK)
  })

  it('string vazia — não crasha e retorna aprovado=false com feedback padrão', () => {
    const result = parseGroqResponse('')
    expect(result.approved).toBe(false)
    expect(result.feedback).toBe(DEFAULT_FEEDBACK)
  })

  it('JSON sem campo feedback — usa feedback padrão', () => {
    const raw = JSON.stringify({ approved: false })
    const result = parseGroqResponse(raw)
    expect(result.feedback).toBe(DEFAULT_FEEDBACK)
  })

  it('JSON com approved=null — coerção para false', () => {
    const raw = JSON.stringify({ approved: null, feedback: 'ok' })
    const result = parseGroqResponse(raw)
    expect(result.approved).toBe(false)
  })

  it('JSON com approved="true" (string) — Boolean("true") = true', () => {
    const raw = JSON.stringify({ approved: 'true', feedback: 'ok' })
    const result = parseGroqResponse(raw)
    expect(result.approved).toBe(true)
  })

  it('JSON com approved=0 — coerção para false', () => {
    const raw = JSON.stringify({ approved: 0, feedback: 'ok' })
    const result = parseGroqResponse(raw)
    expect(result.approved).toBe(false)
  })

  it('JSON com approved=1 — coerção para true', () => {
    const raw = JSON.stringify({ approved: 1, feedback: 'ok' })
    const result = parseGroqResponse(raw)
    expect(result.approved).toBe(true)
  })

  it('JSON com objeto vazio {} — retorna defaults seguros', () => {
    const result = parseGroqResponse('{}')
    expect(result.approved).toBe(false)
    expect(result.feedback).toBe(DEFAULT_FEEDBACK)
  })
})

// ── Testes: resolveContextExample ─────────────────────────────────────────────

describe('resolveContextExample — seleção do exemplo de contexto', () => {
  it('prefere o exemplo específico da missão quando disponível', () => {
    const result = resolveContextExample('Exemplo específico da missão.', 'school')
    expect(result).toBe('Exemplo específico da missão.')
  })

  it('usa CONTEXT_EXAMPLES quando missão não tem exemplo', () => {
    const result = resolveContextExample(null, 'school')
    expect(result).toBe(CONTEXT_EXAMPLES['school'])
  })

  it('contexto "family" resolve para exemplo correto', () => {
    const result = resolveContextExample(null, 'family')
    expect(result).toBe(CONTEXT_EXAMPLES['family'])
  })

  it('contexto desconhecido retorna string vazia', () => {
    const result = resolveContextExample(null, 'contexto_inexistente')
    expect(result).toBe('')
  })

  it('missionExample string vazia (falsy) cai para CONTEXT_EXAMPLES', () => {
    const result = resolveContextExample('', 'personal')
    expect(result).toBe(CONTEXT_EXAMPLES['personal'])
  })

  it('missionExample undefined cai para CONTEXT_EXAMPLES', () => {
    const result = resolveContextExample(undefined, 'home')
    expect(result).toBe(CONTEXT_EXAMPLES['home'])
  })
})
