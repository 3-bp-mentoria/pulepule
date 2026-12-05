import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import Groq from 'groq-sdk'

const CONTEXT_EXAMPLES: Record<string, string> = {
  school:
    'Liderei meu grupo no trabalho de ciências. Dividi as tarefas, criei um cronograma e apresentamos o melhor trabalho da turma.',
  family:
    'Organizei uma reunião familiar no domingo para discutir as tarefas da semana. Cada pessoa escolheu sua responsabilidade e montamos um quadro na geladeira.',
  community:
    'Com a Ana, que é direta, fui reto ao ponto. Com o Lucas, que é mais sensível, comecei perguntando como ele estava antes de falar o que precisava.',
  home: 'Organizei as rotinas domésticas da semana com minha família. Cada um escolheu sua responsabilidade e combinamos como acompanhar o progresso.',
  personal:
    'Defini um objetivo claro para o mês, criei um plano com etapas e acompanhei meu progresso semanalmente até concluir.',
  company:
    'Propus uma melhoria no processo do time, apresentei as vantagens e implementei com o apoio dos colegas.',
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: missionId } = await params
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single()
  if (!profile || profile.role !== 'teen') {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 403 })
  }

  // Rate limit: máximo 10 tentativas por hora por teen
  const oneHourAgo = new Date(Date.now() - 3600000).toISOString()
  const { count } = await supabase
    .from('teen_missions')
    .select('id', { count: 'exact', head: true })
    .eq('teen_id', user.id)
    .eq('status', 'approved')
    .gte('updated_at', oneHourAgo)
  if ((count ?? 0) >= 10) {
    return NextResponse.json(
      { error: 'Muitas tentativas. Aguarde antes de tentar novamente.' },
      { status: 429 }
    )
  }

  const body = await req.json()
  const narration: string = body.narration ?? ''
  if (narration.trim().length < 20) {
    return NextResponse.json({ error: 'Narração muito curta.' }, { status: 400 })
  }
  if (narration.trim().length > 2000) {
    return NextResponse.json(
      { error: 'Narração muito longa (máximo 2000 caracteres).' },
      { status: 400 }
    )
  }

  // Busca dados da missão (inclui example para usar no prompt)
  const { data: mission } = await supabase
    .from('missions')
    .select('title, description, context, xp_reward, example')
    .eq('id', missionId)
    .single()
  if (!mission) return NextResponse.json({ error: 'Missão não encontrada' }, { status: 404 })

  // Busca ou cria o registro de teen_mission (auto-start se ainda não iniciou)
  const { data: tmExisting } = await supabase
    .from('teen_missions')
    .select('id, status')
    .eq('teen_id', user.id)
    .eq('mission_id', missionId)
    .single()

  // Já aprovado — não precisa validar de novo
  if (tmExisting?.status === 'approved') {
    return NextResponse.json({ error: 'Comportamento já foi aprovado.' }, { status: 400 })
  }

  // Se não existe ou está available, cria/atualiza para in_progress automaticamente
  if (!tmExisting || tmExisting.status === 'available') {
    const { error: upsertErr } = await supabase
      .from('teen_missions')
      .upsert(
        { teen_id: user.id, mission_id: missionId, status: 'in_progress' },
        { onConflict: 'teen_id,mission_id' }
      )
    if (upsertErr) {
      return NextResponse.json(
        { error: 'Erro ao iniciar missão. Tente novamente.' },
        { status: 500 }
      )
    }
  }

  // Re-busca para pegar o id atualizado
  const { data: tm } = await supabase
    .from('teen_missions')
    .select('id, status')
    .eq('teen_id', user.id)
    .eq('mission_id', missionId)
    .single()
  if (!tm) {
    return NextResponse.json({ error: 'Erro ao registrar missão.' }, { status: 500 })
  }

  // Chama Groq (Llama) para validar a narração
  const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

  // Usa o exemplo específico da missão; fallback para o mapa genérico por contexto
  const missionExample = (mission as { example?: string | null }).example
  const contextExample = missionExample || CONTEXT_EXAMPLES[mission.context] || ''

  const prompt = `Você avalia narrativas de adolescentes (13-18 anos) em um programa de desenvolvimento de liderança.

=== REFERÊNCIA DA MISSÃO ===
Título: ${mission.title}
O que fazer: ${mission.description}
${contextExample ? `Exemplo prático (como deveria ser feito): ${contextExample}` : ''}

=== NARRATIVA DO PARTICIPANTE ===
"${narration.trim()}"

=== CRITÉRIOS DE AVALIAÇÃO ===
Compare a narrativa com os dois campos de referência acima ("O que fazer" e "Exemplo prático").

APROVE somente se:
1. O participante descreveu uma ação REAL que ele fez (não apenas planejou)
2. O comportamento descrito está ALINHADO com "O que fazer" — mesma direção, mesmo princípio
3. Se houver "Exemplo prático", a narrativa segue a mesma lógica (pode usar situação diferente, mas o princípio aplicado deve ser o mesmo)
4. Tem pelo menos 2 frases com detalhes concretos

REJEITE se qualquer uma das condições abaixo for verdadeira:
- A narrativa CONTRADIZ "O que fazer" (descreve o oposto do comportamento esperado)
- A narrativa DESVIA do esperado — menciona o tema mas aplica de forma incorreta, incompleta ou diferente do princípio ensinado
- A narrativa IGNORA elementos essenciais do comportamento (ex: missão pede adaptação individual mas o teen descreve ação genérica igual para todos)
- A narrativa inverte a lógica do "Exemplo prático"
- For claramente inventado, fora do tema ou vago demais para avaliar

Para aprovar, a narrativa precisa demonstrar que o participante ENTENDEU e APLICOU o comportamento corretamente — não apenas que fez algo relacionado ao tema.
Aprovar comportamento errado ou desviado não ajuda o jovem a crescer. Seja preciso e gentil.

Responda APENAS com JSON válido, sem markdown, sem texto adicional:
{"approved": true, "feedback": "Parabéns! [elogio específico em 1 frase]"}
ou
{"approved": false, "feedback": "[explique em 1-2 frases o que está errado e como corrigir]"}`

  let raw: string
  try {
    const completion = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      max_tokens: 300,
      temperature: 0.3,
      messages: [{ role: 'user', content: prompt }],
    })
    raw = completion.choices[0]?.message?.content?.trim() ?? '{}'
  } catch (aiErr) {
    console.error('Groq API error:', aiErr instanceof Error ? aiErr.message : String(aiErr))
    return NextResponse.json(
      {
        error:
          'Serviço de validação temporariamente indisponível. Tente novamente em alguns minutos.',
      },
      { status: 503 }
    )
  }

  let approved = false
  let feedback = 'Tente detalhar melhor o que você fez e como fez.'

  try {
    const parsed = JSON.parse(raw)
    approved = Boolean(parsed.approved)
    feedback = String(parsed.feedback ?? feedback)
  } catch {
    // Se o parse falhar, nega com feedback padrão
  }

  if (approved) {
    // Aprova diretamente e concede XP
    const { error: missionUpdateError } = await supabase
      .from('teen_missions')
      .update({
        status: 'approved',
        evidence_description: narration.trim(),
        completed_at: new Date().toISOString(),
      })
      .eq('id', tm.id)
    if (missionUpdateError) {
      return NextResponse.json({ error: 'Erro ao registrar missão.' }, { status: 500 })
    }

    // Atomic XP increment — eliminates read-then-write race condition (migration 017)
    const { error: xpError } = await supabase.rpc('increment_teen_xp', {
      p_teen_id: user.id,
      p_xp_reward: mission.xp_reward,
    })
    if (xpError) {
      return NextResponse.json({ error: 'Erro ao conceder XP.' }, { status: 500 })
    }
  } else {
    // Salva a narração rejeitada para histórico mas mantém in_progress
    const { error: rejectionUpdateError } = await supabase
      .from('teen_missions')
      .update({ evidence_description: narration.trim() })
      .eq('id', tm.id)
    if (rejectionUpdateError) {
      return NextResponse.json({ error: 'Erro ao registrar missão.' }, { status: 500 })
    }
  }

  return NextResponse.json({
    approved,
    feedback,
    xpReward: approved ? mission.xp_reward : 0,
  })
}
