-- Compras: as policies de dono passam a validar também a POSSE do registro referenciado.
-- Antes, WITH CHECK conferia só user_id; um cliente falando direto com o PostgREST poderia gravar
-- uma linha própria apontando para o pesquisa_id/endereco_id de outro usuário (exigia adivinhar o UUID,
-- e a linha ficava com o user_id de quem gravou, então o risco era mínimo). A Edge Function já validava
-- a posse; agora o banco também garante (defesa em profundidade). USING não muda.
-- Idempotente: DROP POLICY IF EXISTS + CREATE POLICY.

DROP POLICY IF EXISTS pol_compras_pesquisas_dono ON arqvalor.compras_pesquisas;
CREATE POLICY pol_compras_pesquisas_dono ON arqvalor.compras_pesquisas
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (
      endereco_id IS NULL
      OR EXISTS (
        SELECT 1 FROM arqvalor.enderecos_entrega e
        WHERE e.id = endereco_id AND e.user_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS pol_compras_resultados_dono ON arqvalor.compras_resultados;
CREATE POLICY pol_compras_resultados_dono ON arqvalor.compras_resultados
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM arqvalor.compras_pesquisas p
      WHERE p.id = pesquisa_id AND p.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS pol_compras_precos_hist_dono ON arqvalor.compras_precos_hist;
CREATE POLICY pol_compras_precos_hist_dono ON arqvalor.compras_precos_hist
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM arqvalor.compras_pesquisas p
      WHERE p.id = pesquisa_id AND p.user_id = (SELECT auth.uid())
    )
  );
