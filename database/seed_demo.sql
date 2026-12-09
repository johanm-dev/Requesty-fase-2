-- ============================================================================
-- Catalogo inicial limpio de Requesty (sin comandas de prueba ni hamburguesas)
-- Requiere haber configurado previamente en la sesion:
--   SET restaurante.encryption_key = '<APP_ENCRYPTION_KEY_MIN_32_CHARS>';
-- ============================================================================

SET search_path TO restaurante, public;

BEGIN;

INSERT INTO rol (nombre, descripcion) VALUES
    ('ADMIN', 'Administrador general del restaurante'),
    ('CAJERO', 'Encargado de apertura, cobros y cierre de caja'),
    ('MESERO', 'Atencion en mesas y toma de pedidos'),
    ('COCINA', 'Personal de preparacion y gestion de comandas en cocina'),
    ('CLIENTE', 'Cliente registrado para menu digital, seguimiento y PQRS');

-- Contrasenas hasheadas con Bcrypt (cost 12) + documentos cifrados AES-256 + Blind Index HMAC-SHA256
INSERT INTO usuario (nombre, apellido, documento_cifrado, documento_hash, correo, telefono, contrasena, id_rol) VALUES
    ('Carlos', 'Gomez', fn_cifrar_documento('1001001001'), fn_hash_documento('1001001001'), 'admin@restaurante.local', '3001112233', 'AdminRest2026*', 1),
    ('Laura', 'Martinez', fn_cifrar_documento('1002002002'), fn_hash_documento('1002002002'), 'cajero@restaurante.local', '3002223344', 'CajeroRest2026*', 2),
    ('Mateo', 'Ruiz', fn_cifrar_documento('1003003003'), fn_hash_documento('1003003003'), 'mesero@restaurante.local', '3003334455', 'MeseroRest2026*', 3),
    ('Claudia', 'Torres', fn_cifrar_documento('1004004004'), fn_hash_documento('1004004004'), 'cocina@restaurante.local', '3004445566', 'CocinaRest2026*', 4);

INSERT INTO mesa (numero_mesa, capacidad, codigo_qr, estado, ocupantes_actuales, id_cliente_actual) VALUES
    (1, 4, 'QR-MESA-001', 'DISPONIBLE', 0, NULL),
    (2, 2, 'QR-MESA-002', 'DISPONIBLE', 0, NULL),
    (3, 4, 'QR-MESA-003', 'DISPONIBLE', 0, NULL),
    (4, 4, 'QR-MESA-004', 'DISPONIBLE', 0, NULL),
    (5, 6, 'QR-MESA-005', 'DISPONIBLE', 0, NULL),
    (6, 2, 'QR-MESA-006', 'DISPONIBLE', 0, NULL),
    (7, 4, 'QR-MESA-007', 'DISPONIBLE', 0, NULL),
    (8, 4, 'QR-MESA-008', 'DISPONIBLE', 0, NULL),
    (9, 2, 'QR-MESA-009', 'DISPONIBLE', 0, NULL),
    (10, 6, 'QR-MESA-010', 'DISPONIBLE', 0, NULL);

INSERT INTO categoria (nombre, descripcion) VALUES
    ('Desayuno', 'Platos tradicionales de manana y caldos'),
    ('Almuerzo', 'Platos fuertes y especialidades de la casa'),
    ('Bebida', 'Jugos naturales y bebidas frias');

INSERT INTO ingrediente (nombre, unidad_medida, stock_actual, stock_minimo, costo) VALUES
    ('Carne de res', 'g', 0, 1000, 35.00),
    ('Costilla', 'g', 0, 1000, 28.00),
    ('Papa', 'g', 0, 1500, 6.00),
    ('Cilantro', 'g', 0, 100, 10.00),
    ('Huevos', 'unidad', 0, 30, 600.00),
    ('Mora', 'g', 0, 500, 12.00),
    ('Arroz', 'g', 0, 1500, 5.00),
    ('Frijoles', 'g', 0, 1500, 9.00);

INSERT INTO inventario (id_ingrediente, tipo_movimiento, cantidad, motivo, id_usuario) VALUES
    (1, 'ENTRADA', 5000, 'Inventario base inicial', 1),
    (2, 'ENTRADA', 9000, 'Inventario base inicial', 1),
    (3, 'ENTRADA', 11250, 'Inventario base inicial', 1),
    (4, 'ENTRADA', 500, 'Inventario base inicial', 1),
    (5, 'ENTRADA', 120, 'Inventario base inicial', 1),
    (6, 'ENTRADA', 3600, 'Inventario base inicial', 1),
    (7, 'ENTRADA', 6750, 'Inventario base inicial', 1),
    (8, 'ENTRADA', 6750, 'Inventario base inicial', 1);

INSERT INTO producto (nombre, descripcion, precio, impuesto_porcentaje, imagen, disponible, tiempo_preparacion, id_categoria) VALUES
    ('Caldo de costilla', 'Caldo tradicional con costilla, papa y cilantro', 8000.00, 8.00, 'img/tarjeta/caldo-de-costilla.jpg', TRUE, 12, 1),
    ('Jugo de mora', 'Jugo natural de mora fresca en agua o leche', 6000.00, 8.00, 'img/tarjeta/jugo-de-mora.jpg', TRUE, 5, 3),
    ('Huevos pericos', 'Huevos revueltos con tomate y cebolla', 7000.00, 8.00, 'img/tarjeta/huevos-pericos.jpg', TRUE, 8, 1),
    ('Bandeja paisa', 'Plato tipico completo con frijoles, arroz, carne, huevo y chorizo', 30000.00, 8.00, 'img/tarjeta/bandeja-paisa.jpg', TRUE, 18, 2);

INSERT INTO producto_ingrediente (id_producto, id_ingrediente, cantidad) VALUES
    (1, 2, 200),
    (1, 3, 250),
    (1, 4, 5),
    (2, 6, 80),
    (3, 5, 2),
    (4, 7, 150),
    (4, 8, 150),
    (4, 1, 100),
    (4, 5, 1);

INSERT INTO descuento (nombre, porcentaje, motivo, autorizado_por) VALUES
    ('Cliente Frecuente 10%', 10.00, 'Beneficio cliente registrado', 1);

COMMIT;
