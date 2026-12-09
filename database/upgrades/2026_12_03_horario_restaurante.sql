SET search_path TO restaurante, public;

CREATE TABLE IF NOT EXISTS configuracion_restaurante (
    clave           VARCHAR(64) PRIMARY KEY,
    valor           VARCHAR(255) NOT NULL,
    actualizado_por INTEGER REFERENCES usuario(id_usuario)
                    ON UPDATE CASCADE ON DELETE SET NULL,
    actualizado_en  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO configuracion_restaurante (clave, valor)
VALUES
    ('hora_apertura', '08:00'),
    ('hora_cierre', '18:00')
ON CONFLICT (clave) DO NOTHING;

GRANT SELECT, INSERT, UPDATE ON configuracion_restaurante TO app_restaurante_rw;
