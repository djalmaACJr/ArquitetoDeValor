-- O extrator de anúncios de proventos (CVM) lia "imputados ao dividendo obrigatório"
-- como um dividendo anunciado (tipo ambíguo → nada lançado) e não reconhecia
-- "posição acionária de" como Data COM. Documento já analisado não é relido pelo cron;
-- marca os recentes incompletos para a próxima execução de anuncios-proventos-diario.
UPDATE arqvalor.inv_anuncios_proventos
   SET analisado = false
 WHERE data_entrega >= DATE '2026-12-01'
   AND (valor_por_acao IS NULL OR data_pagamento IS NULL OR tipo IS NULL);
