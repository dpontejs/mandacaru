CREATE TABLE plantas (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    apelido TEXT NOT NULL,
    forma TEXT NOT NULL,
    especie TEXT,
    dias_semana TEXT NOT NULL,
    proxima_em TEXT NOT NULL,
    criado_em TEXT NOT NULL
);
CREATE INDEX plantas_user ON plantas(user_id);

-- proxima_antes: a data que valia antes da rega, para o "Desfazer".
CREATE TABLE eventos (
    id INTEGER PRIMARY KEY,
    planta_id INTEGER NOT NULL REFERENCES plantas(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL,
    data TEXT NOT NULL,
    proxima_antes TEXT NOT NULL,
    criado_em TEXT NOT NULL
);
CREATE INDEX eventos_planta ON eventos(planta_id, id)
