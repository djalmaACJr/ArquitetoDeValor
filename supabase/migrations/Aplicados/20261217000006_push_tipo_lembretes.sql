-- Notificações: novo tipo de aviso "lembretes" (lembretes/eventos da Agenda do dia).
-- Quem já recebe algum aviso passa a receber também este (como foi com "proventos");
-- quem desligou todos os tipos (tipos vazio) continua sem nada. Idempotente.
ALTER TABLE arqvalor.push_inscricoes DROP CONSTRAINT IF EXISTS push_inscricoes_tipos_check;
ALTER TABLE arqvalor.push_inscricoes ADD CONSTRAINT push_inscricoes_tipos_check
  CHECK (tipos <@ ARRAY['contas','fatura','datacom','proventos','lembretes']);
ALTER TABLE arqvalor.push_inscricoes
  ALTER COLUMN tipos SET DEFAULT '{contas,fatura,datacom,proventos,lembretes}';
UPDATE arqvalor.push_inscricoes
   SET tipos = tipos || ARRAY['lembretes']
 WHERE cardinality(tipos) > 0 AND NOT ('lembretes' = ANY (tipos));
