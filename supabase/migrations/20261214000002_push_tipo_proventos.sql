-- Aviso "Proventos a receber no dia" (tipo `proventos`) nas notificações.
-- Inscrições existentes com algum aviso marcado passam a recebê-lo. Idempotente.
ALTER TABLE arqvalor.push_inscricoes DROP CONSTRAINT IF EXISTS push_inscricoes_tipos_check;
ALTER TABLE arqvalor.push_inscricoes ADD CONSTRAINT push_inscricoes_tipos_check
  CHECK (tipos <@ ARRAY['contas','fatura','datacom','proventos']);
ALTER TABLE arqvalor.push_inscricoes
  ALTER COLUMN tipos SET DEFAULT '{contas,fatura,datacom,proventos}';
UPDATE arqvalor.push_inscricoes
   SET tipos = tipos || ARRAY['proventos']
 WHERE cardinality(tipos) > 0 AND NOT ('proventos' = ANY (tipos));
