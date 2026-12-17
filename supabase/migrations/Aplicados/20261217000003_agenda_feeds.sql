-- Agenda: link secreto de assinatura (ICS) para Google Agenda / Outlook.
-- Um link por usuário. O token é gerado e gravado só pela Edge Function `agenda_feed`
-- (service_role, depois de autenticar o usuário); o dono apenas lê. Não entra no
-- backup (segredo regenerável) e some junto com o usuário (ON DELETE CASCADE).
CREATE TABLE IF NOT EXISTS arqvalor.agenda_feeds (
  user_id   UUID        PRIMARY KEY REFERENCES arqvalor.usuarios(id) ON DELETE CASCADE,
  token     TEXT        NOT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_agenda_feeds_token') THEN
    ALTER TABLE arqvalor.agenda_feeds ADD CONSTRAINT chk_agenda_feeds_token
      CHECK (token ~ '^[0-9a-f]{64}$');
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_agenda_feeds_token ON arqvalor.agenda_feeds (token);

ALTER TABLE arqvalor.agenda_feeds ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS agenda_feeds_dono_select ON arqvalor.agenda_feeds;
CREATE POLICY agenda_feeds_dono_select ON arqvalor.agenda_feeds
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON arqvalor.agenda_feeds FROM anon, authenticated;
GRANT SELECT ON arqvalor.agenda_feeds TO authenticated;
