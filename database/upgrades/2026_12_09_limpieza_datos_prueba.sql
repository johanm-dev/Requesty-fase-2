-- ============================================================================
-- Limpieza de datos de pruebas (comandas/pedidos de prueba, hamburguesa y
-- registros residuales de pruebas) dejando intactos los roles, usuarios base,
-- mesas 1..10 disponibles, categorias reales (Desayuno, Almuerzo, Bebida)
-- y platos de la carta.
-- ============================================================================

SET search_path TO restaurante, public;

BEGIN;

-- 1. Desvincular clientes actuales de las mesas ANTES de limpiar cliente
--    (evita que TRUNCATE cliente CASCADE afecte la tabla mesa).
UPDATE mesa
   SET estado = 'DISPONIBLE',
       ocupantes_actuales = 0,
       hora_ocupacion = NULL,
       id_cliente_actual = NULL,
       motivo_inactiva = NULL;

-- 2. Limpiar todas las tablas operativas/transaccionales con datos de pruebas
--    y reiniciar sus contadores de identidad (1..N).
TRUNCATE TABLE
    propina_distribucion,
    propina,
    pago,
    factura,
    pedido_descuento,
    personalizacion_ingrediente,
    personalizacion_pedido,
    detalle_pedido,
    pqrs,
    notificacion,
    reporte,
    historial_cliente,
    reserva_mesa,
    caja,
    asistencia,
    actividad,
    inventario,
    pedido
RESTART IDENTITY CASCADE;

-- 3. Eliminar usuarios y clientes creados durante pruebas manuales
DELETE FROM usuario
WHERE lower(correo) NOT IN (
    'admin@restaurante.local',
    'cajero@restaurante.local',
    'mesero@restaurante.local',
    'cocina@restaurante.local'
);

DELETE FROM cliente;
ALTER TABLE cliente ALTER COLUMN id_cliente RESTART WITH 1;

-- 4. Garantizar las 10 mesas operativas limpias en DISPONIBLE
INSERT INTO mesa (numero_mesa, capacidad, codigo_qr, estado, ocupantes_actuales, id_cliente_actual, motivo_inactiva)
VALUES
    (1,  4, 'QR-MESA-001', 'DISPONIBLE', 0, NULL, NULL),
    (2,  2, 'QR-MESA-002', 'DISPONIBLE', 0, NULL, NULL),
    (3,  4, 'QR-MESA-003', 'DISPONIBLE', 0, NULL, NULL),
    (4,  4, 'QR-MESA-004', 'DISPONIBLE', 0, NULL, NULL),
    (5,  6, 'QR-MESA-005', 'DISPONIBLE', 0, NULL, NULL),
    (6,  2, 'QR-MESA-006', 'DISPONIBLE', 0, NULL, NULL),
    (7,  4, 'QR-MESA-007', 'DISPONIBLE', 0, NULL, NULL),
    (8,  4, 'QR-MESA-008', 'DISPONIBLE', 0, NULL, NULL),
    (9,  2, 'QR-MESA-009', 'DISPONIBLE', 0, NULL, NULL),
    (10, 6, 'QR-MESA-010', 'DISPONIBLE', 0, NULL, NULL)
ON CONFLICT (numero_mesa) DO UPDATE
SET estado = 'DISPONIBLE',
    ocupantes_actuales = 0,
    hora_ocupacion = NULL,
    id_cliente_actual = NULL,
    motivo_inactiva = NULL;

-- 5. Eliminar el producto "Hamburguesa" y la categoría "Hamburguesas",
--    además de ingredientes exclusivos de hamburguesa que no usa ningún otro plato.
DELETE FROM producto_ingrediente
WHERE id_producto IN (
    SELECT id_producto FROM producto WHERE lower(nombre) LIKE '%hamburguesa%'
);

DELETE FROM producto
WHERE lower(nombre) LIKE '%hamburguesa%';

DELETE FROM categoria
WHERE lower(nombre) LIKE '%hamburguesa%';

DELETE FROM ingrediente i
WHERE lower(i.nombre) IN ('queso cheddar', 'cebolla caramelizada')
  AND NOT EXISTS (
      SELECT 1 FROM producto_ingrediente pi WHERE pi.id_ingrediente = i.id_ingrediente
  );

-- 6. Reiniciar el stock de los ingredientes reales de la carta con una sola entrada inicial limpia
ALTER TABLE ingrediente DISABLE TRIGGER trg_ingrediente_proteger_stock;
UPDATE ingrediente SET stock_actual = 0, estado = 'ACTIVO';
ALTER TABLE ingrediente ENABLE TRIGGER trg_ingrediente_proteger_stock;

INSERT INTO inventario (id_ingrediente, tipo_movimiento, cantidad, motivo, id_usuario)
SELECT i.id_ingrediente,
       'ENTRADA'::tipo_movimiento_inv,
       CASE
           WHEN lower(i.nombre) = 'carne de res' THEN 5000
           WHEN lower(i.nombre) = 'costilla'     THEN 9000
           WHEN lower(i.nombre) = 'papa'         THEN 11250
           WHEN lower(i.nombre) = 'cilantro'     THEN 500
           WHEN lower(i.nombre) = 'huevos'       THEN 120
           WHEN lower(i.nombre) = 'mora'         THEN 3600
           WHEN lower(i.nombre) = 'arroz'        THEN 6750
           WHEN lower(i.nombre) = 'frijoles'     THEN 6750
           ELSE GREATEST(i.stock_minimo * 3, 100)
       END,
       'Inventario base inicial',
       (SELECT id_usuario FROM usuario ORDER BY id_usuario ASC LIMIT 1)
FROM ingrediente i
ORDER BY i.id_ingrediente;

COMMIT;
