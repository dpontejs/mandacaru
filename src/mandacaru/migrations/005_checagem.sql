-- modo: 'simples' (dias fixos) ou 'guiado' (intervalo em dias, ajustado pelas checagens).
ALTER TABLE plantas ADD COLUMN modo TEXT NOT NULL DEFAULT 'simples';
ALTER TABLE plantas ADD COLUMN intervalo_dias INTEGER;

-- Só nas checagens. intervalo_antes serve para refazer a checagem do dia sem somar o ajuste duas vezes.
ALTER TABLE eventos ADD COLUMN terra TEXT;
ALTER TABLE eventos ADD COLUMN folhas TEXT;
ALTER TABLE eventos ADD COLUMN intervalo_antes INTEGER
