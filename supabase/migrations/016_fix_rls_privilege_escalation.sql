-- ============================================================
-- Migration 016 — Fix RLS Privilege Escalation
-- Fix C-1: profiles FOR UPDATE sem WITH CHECK (escalação de role)
-- Fix C-2: teen_xp policy FOR ALL (adulteração de XP por teen)
-- ============================================================

BEGIN;

-- ── Fix C-1: profiles — escalação de role via UPDATE sem WITH CHECK ──────────
-- Problema: policy FOR UPDATE sem WITH CHECK permitia teen alterar o próprio
-- campo `role` para 'mentor' diretamente via UPDATE na tabela profiles.
-- Correção: recriar com WITH CHECK que garante que role não seja alterado.

DROP POLICY IF EXISTS "Usuários atualizam o próprio perfil" ON public.profiles;

CREATE POLICY "Usuários atualizam o próprio perfil"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT role FROM public.profiles WHERE id = auth.uid())
  );

-- ── Fix C-2: teen_xp — policy FOR ALL permite adulteração de XP ──────────────
-- Problema: policy "Teen atualiza seu próprio XP" era FOR ALL, concedendo
-- INSERT + UPDATE + DELETE sem restrição de WITH CHECK, permitindo ao teen
-- manipular diretamente total_xp, current_level, badges, etc.
-- Correção: remover ambas as policies existentes e recriar apenas SELECT.
-- Writes em teen_xp devem ocorrer exclusivamente via funções SECURITY DEFINER
-- (handle_mission_approved, handle_badge_unlock, trigger_phase_check, etc.)
-- que já existem nas migrations anteriores e operam como service_role,
-- bypassando RLS. Nenhuma policy de write para o role `authenticated`.

DROP POLICY IF EXISTS "Teen atualiza seu próprio XP" ON public.teen_xp;
DROP POLICY IF EXISTS "Teen lê seu próprio XP"       ON public.teen_xp;
-- Alias alternativo presente em 001 (nome ligeiramente diferente)
DROP POLICY IF EXISTS "Teen vê seu próprio XP"       ON public.teen_xp;

CREATE POLICY "Teen lê seu próprio XP"
  ON public.teen_xp FOR SELECT
  USING (auth.uid() = teen_id);

COMMIT;
