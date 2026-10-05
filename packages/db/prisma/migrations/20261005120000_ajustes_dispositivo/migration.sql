ALTER TABLE "dispositivo_topologia"
  ADD COLUMN "ajustes" JSONB NOT NULL DEFAULT '{}'::jsonb;
