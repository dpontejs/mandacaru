ALTER TABLE users ADD COLUMN hora_aviso INTEGER NOT NULL DEFAULT 8;

-- Um endpoint é um aparelho e pertence a uma conta só: se outra conta entrar nele e ligar o aviso, passa
-- para ela.
CREATE TABLE push_inscricoes (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    criado_em TEXT NOT NULL
);

-- O aviso daquele dia já foi resolvido (enviado, ou não havia planta com sede).
CREATE TABLE avisos_enviados (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    PRIMARY KEY (user_id, data)
)
