SET search_path TO restaurante, public;

ALTER TABLE mesa
    ADD COLUMN IF NOT EXISTS motivo_inactiva VARCHAR(300);

UPDATE mesa
   SET motivo_inactiva = 'Motivo no registrado antes de esta actualización'
 WHERE estado = 'INACTIVA'
   AND motivo_inactiva IS NULL;

CREATE TABLE IF NOT EXISTS reserva_mesa (
    id_reserva_mesa BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_mesa         INTEGER NOT NULL REFERENCES mesa(id_mesa)
                    ON UPDATE CASCADE ON DELETE RESTRICT,
    id_cliente      INTEGER NOT NULL REFERENCES cliente(id_cliente)
                    ON UPDATE CASCADE ON DELETE RESTRICT,
    id_usuario      INTEGER REFERENCES usuario(id_usuario)
                    ON UPDATE CASCADE ON DELETE SET NULL,
    fecha_reserva   TIMESTAMPTZ NOT NULL,
    ocupantes       INTEGER NOT NULL CHECK (ocupantes > 0),
    motivo_reserva  VARCHAR(500) NOT NULL CHECK (char_length(trim(motivo_reserva)) >= 3),
    estado          VARCHAR(20) NOT NULL DEFAULT 'RESERVADA'
                    CHECK (estado IN ('RESERVADA', 'ATENDIDA', 'CANCELADA', 'NO_ASISTIO')),
    motivo_cierre   VARCHAR(300),
    fecha_creacion  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_cierre    TIMESTAMPTZ,
    CONSTRAINT chk_reserva_mesa_cierre CHECK (
        (estado = 'RESERVADA' AND fecha_cierre IS NULL)
        OR (estado <> 'RESERVADA' AND fecha_cierre IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_reserva_mesa_horario_activo
    ON reserva_mesa (id_mesa, fecha_reserva)
    WHERE estado = 'RESERVADA';

CREATE TABLE IF NOT EXISTS historial_cliente (
    id_historial_cliente BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_cliente           INTEGER NOT NULL REFERENCES cliente(id_cliente)
                         ON UPDATE CASCADE ON DELETE RESTRICT,
    id_reserva_mesa      BIGINT REFERENCES reserva_mesa(id_reserva_mesa)
                         ON UPDATE CASCADE ON DELETE RESTRICT,
    id_usuario           INTEGER REFERENCES usuario(id_usuario)
                         ON UPDATE CASCADE ON DELETE SET NULL,
    tipo                 VARCHAR(30) NOT NULL
                         CHECK (tipo IN ('RESERVA_CREADA', 'RESERVA_ATENDIDA', 'RESERVA_CANCELADA', 'RESERVA_NO_ASISTIO')),
    descripcion          VARCHAR(500) NOT NULL,
    fecha_hora           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_historial_cliente_fecha
    ON historial_cliente (id_cliente, fecha_hora DESC);

INSERT INTO reserva_mesa (
    id_mesa, id_cliente, fecha_reserva, ocupantes, motivo_reserva
)
SELECT m.id_mesa,
       m.id_cliente_actual,
       m.hora_ocupacion,
       GREATEST(1, m.ocupantes_actuales),
       'Reserva anterior a la actualización'
  FROM mesa m
 WHERE m.estado = 'RESERVADA'
   AND m.id_cliente_actual IS NOT NULL
   AND m.hora_ocupacion IS NOT NULL
   AND NOT EXISTS (
       SELECT 1
         FROM reserva_mesa r
        WHERE r.id_mesa = m.id_mesa
          AND r.estado = 'RESERVADA'
          AND r.fecha_reserva = m.hora_ocupacion
   );

INSERT INTO historial_cliente (id_cliente, id_reserva_mesa, tipo, descripcion)
SELECT r.id_cliente,
       r.id_reserva_mesa,
       'RESERVA_CREADA',
       'Reserva migrada desde el estado anterior del sistema'
  FROM reserva_mesa r
 WHERE r.motivo_reserva = 'Reserva anterior a la actualización'
   AND NOT EXISTS (
       SELECT 1
         FROM historial_cliente h
        WHERE h.id_reserva_mesa = r.id_reserva_mesa
          AND h.tipo = 'RESERVA_CREADA'
   );

UPDATE mesa
   SET estado = 'DISPONIBLE',
       ocupantes_actuales = 0,
       hora_ocupacion = NULL,
       id_cliente_actual = NULL
 WHERE estado = 'RESERVADA';

DROP TRIGGER IF EXISTS trg_historial_cliente_inmutable ON historial_cliente;
CREATE TRIGGER trg_historial_cliente_inmutable
BEFORE UPDATE OR DELETE ON historial_cliente
FOR EACH ROW
EXECUTE FUNCTION fn_bloquear_mutacion_inmutable();

GRANT USAGE, SELECT ON SEQUENCE reserva_mesa_id_reserva_mesa_seq TO app_restaurante_rw;
GRANT USAGE, SELECT ON SEQUENCE historial_cliente_id_historial_cliente_seq TO app_restaurante_rw;
GRANT SELECT, INSERT, UPDATE ON reserva_mesa TO app_restaurante_rw;
GRANT SELECT, INSERT ON historial_cliente TO app_restaurante_rw;
