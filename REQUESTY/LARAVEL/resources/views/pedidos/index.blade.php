@include('layouts.header', ['extraCss' => ['css/pedidos.css'], 'extraHeadScripts' => []])
<div class="container">
  @include('layouts.sidebar')

  <div class="main-content">
    @include('layouts.topbar')

    <div class="content-wrapper">
      <!-- Encabezado Principal -->
      <header class="main-header">
        <div class="header-title">
          <h1>Gestión y Toma de Pedidos</h1>
          <p>Paso 1: Cuestionario de mesa y cliente · Paso 2: Menú con imágenes y personalización</p>
        </div>
        <div class="header-actions">
          <p id="pedido-notificacion" class="pedido-notificacion" role="status" aria-live="polite"></p>
          <button class="btn-secondary" type="button" id="btnScrollToHistory">
            <i class="fa-solid fa-list-check"></i> Pedidos Activos
          </button>
          <button class="btn-primary" type="button" id="btnNewOrder">
            <i class="fa-solid fa-plus"></i> Nuevo Pedido
          </button>
          <button class="icon-btn" id="btnNotifications" title="Notificaciones">
            <i class="fa-regular fa-bell"></i>
          </button>
          <div class="server-status" id="serverStatus" style="cursor: pointer;" title="Cambiar estado de servidor">
            <span class="status-dot"></span>
            <span id="serverStatusText">Servidor Activo</span>
          </div>
        </div>
      </header>

      <!-- ASISTENTE DE PEDIDO EN 2 PASOS (1. CUESTIONARIO MESA/CLIENTE -> 2. MENÚ CON IMÁGENES Y DETALLES) -->
      <section class="order-wizard-shell" id="orderModal" aria-labelledby="modalTitle">
        <div class="wizard-top-bar">
          <div class="wizard-title-wrap">
            <span class="wizard-eyebrow">TOMA DE PEDIDO GUIADA</span>
            <h2 id="modalTitle">Nuevo Pedido</h2>
          </div>
          <div class="wizard-stepper" role="tablist" aria-label="Pasos del pedido">
            <button type="button" class="wizard-step-pill active" id="stepIndicator1" data-go-step="1">
              <span class="step-num">1</span>
              <div class="step-text">
                <strong>Cuestionario Inicial</strong>
                <small>Mesa y datos del cliente</small>
              </div>
            </button>
            <div class="wizard-step-connector"></div>
            <button type="button" class="wizard-step-pill" id="stepIndicator2" data-go-step="2">
              <span class="step-num">2</span>
              <div class="step-text">
                <strong>Menú y Personalización</strong>
                <small>Platos, cosas extra y por remover</small>
              </div>
            </button>
          </div>
          <button class="close-btn" type="button" id="btnCloseModal" title="Reiniciar formulario" aria-label="Reiniciar formulario">&times;</button>
        </div>

        <form id="orderForm" novalidate>
          <input type="hidden" id="editOrderId">

          <!-- ============================================================
               PASO 1: CUESTIONARIO DE INFORMACIÓN DE LA MESA Y EL CLIENTE
               ============================================================ -->
          <div class="wizard-step-panel" id="orderStep1">
            <div class="questionnaire-card">
              <div class="questionnaire-intro">
                <div class="questionnaire-icon">
                  <i class="fa-solid fa-clipboard-question"></i>
                </div>
                <div>
                  <h3>1. Información de la Mesa y el Cliente</h3>
                  <p>Completa este cuestionario inicial antes de abrir el menú de productos y personalizar el pedido.</p>
                </div>
              </div>

              <!-- Pregunta 1: Modalidad / Tipo de Pedido -->
              <div class="q-section">
                <label class="q-label" for="channelSelect">
                  <span class="q-badge">1</span> ¿Dónde se atenderá este pedido?
                </label>
                <div class="channel-cards-grid" id="channelCardsGrid">
                  <button type="button" class="channel-card-btn active" data-channel-card="Mesa">
                    <i class="fa-solid fa-utensils"></i>
                    <strong>En Mesa</strong>
                    <span>Servicio en salón</span>
                  </button>
                  <button type="button" class="channel-card-btn" data-channel-card="Para Llevar">
                    <i class="fa-solid fa-bag-shopping"></i>
                    <strong>Para Llevar</strong>
                    <span>Recoge en mostrador</span>
                  </button>
                  <button type="button" class="channel-card-btn" data-channel-card="Domicilio">
                    <i class="fa-solid fa-motorcycle"></i>
                    <strong>Domicilio</strong>
                    <span>Entrega en dirección</span>
                  </button>
                </div>
                <select id="channelSelect" class="sr-only-select" required>
                  <option value="Mesa">Restaurante (mesa)</option>
                  <option value="Para Llevar">Para llevar</option>
                  <option value="Domicilio">Domicilio</option>
                </select>
              </div>

              <!-- Pregunta 2: Selección de Mesa o Dirección -->
              <div class="q-section" id="tableGroup">
                <label class="q-label" for="tableInput">
                  <span class="q-badge">2</span> ¿Cuál es la mesa asignada al cliente?
                </label>
                <div class="visual-tables-grid" id="visualTablesPicker" aria-label="Selección rápida de mesa"></div>
                <div class="form-group q-select-wrap">
                  <select id="tableInput" required></select>
                </div>
              </div>

              <div class="q-section" id="addressGroup" hidden>
                <label class="q-label" for="destinationInput">
                  <span class="q-badge">2</span> ¿Cuál es la dirección de entrega del domicilio?
                </label>
                <div class="form-group">
                  <input type="text" id="destinationInput" maxlength="180" placeholder="Ej. Calle 10 # 25-30, Apto 402 / Barrio Centro">
                </div>
              </div>

              <!-- Pregunta 3: Datos del Cliente -->
              <div class="q-section">
                <label class="q-label" for="customerNameInput">
                  <span class="q-badge">3</span> Datos del cliente
                </label>
                <div class="form-row">
                  <div class="form-group">
                    <label for="customerNameInput">Nombre completo del cliente *</label>
                    <input type="text" id="customerNameInput" maxlength="100" placeholder="Ej. María Fernanda Gómez" required>
                  </div>
                  <div class="form-group">
                    <label for="customerEmailInput">Correo electrónico (opcional para seguimiento)</label>
                    <input type="email" id="customerEmailInput" maxlength="254" placeholder="cliente@correo.com">
                  </div>
                </div>
              </div>

              <!-- Metadatos del pedido (ID y Estado) -->
              <div class="q-section q-meta-row">
                <div class="form-row">
                  <div class="form-group">
                    <label for="orderIdInput">Código de Pedido</label>
                    <input type="text" id="orderIdInput" readonly required>
                  </div>
                  <div class="form-group">
                    <label for="statusSelect">Estado actual</label>
                    <select id="statusSelect" required>
                      <option value="PENDIENTE">En cola</option>
                      <option value="EN_PREPARACION">En preparación</option>
                      <option value="LISTO">Listo para servir</option>
                      <option value="ENTREGADO">Entregado</option>
                      <option value="CANCELADO">Cancelado</option>
                    </select>
                  </div>
                </div>
              </div>

              <p id="step1ErrorMsg" class="step1-error-msg" role="alert" aria-live="polite"></p>

              <div class="questionnaire-actions">
                <button type="button" class="btn-primary btn-continue-menu" id="btnContinueToMenu">
                  <span>Continuar al Menú con Imágenes</span>
                  <i class="fa-solid fa-arrow-right"></i>
                </button>
              </div>
            </div>
          </div>

          <!-- ============================================================
               PASO 2: MENÚ CON IMÁGENES + AJUSTE DE DETALLES (EXTRAS Y REMOVER)
               ============================================================ -->
          <div class="wizard-step-panel" id="orderStep2" hidden>
            <!-- Barra de Resumen de Mesa y Cliente -->
            <div class="context-summary-bar">
              <div class="context-summary-pills">
                <span class="context-pill pill-canal" id="summaryChannelPill">
                  <i class="fa-solid fa-chair"></i> <strong id="summaryTableText">Mesa —</strong>
                </span>
                <span class="context-pill pill-cliente">
                  <i class="fa-solid fa-user"></i> <strong id="summaryCustomerText">Cliente</strong>
                </span>
                <span class="context-pill pill-correo" id="summaryEmailPill" hidden>
                  <i class="fa-regular fa-envelope"></i> <span id="summaryEmailText"></span>
                </span>
              </div>
              <button type="button" class="btn-secondary btn-edit-context" id="btnBackToStep1">
                <i class="fa-solid fa-pen-to-square"></i> Editar Mesa / Cliente
              </button>
            </div>

            <div class="step2-workspace-grid">
              <!-- Columna Izquierda: Catálogo del Menú con Imágenes -->
              <div class="menu-visual-column">
                <div class="menu-visual-header">
                  <div>
                    <h3><i class="fa-solid fa-utensils"></i> Menú de Productos</h3>
                    <p>Selecciona los platos para agregarlos al pedido</p>
                  </div>
                  <div class="menu-visual-search">
                    <i class="fa-solid fa-magnifying-glass"></i>
                    <input type="search" id="menuCatalogSearch" placeholder="Buscar plato o ingrediente...">
                  </div>
                </div>

                <div class="menu-categories-bar" id="menuCatalogCategories" aria-label="Categorías del menú"></div>

                <!-- Selector auxiliar compatible -->
                <div class="add-order-product" hidden>
                  <select id="productSelect"></select>
                  <button type="button" id="btnAddProduct">Agregar producto</button>
                </div>

                <div class="menu-visual-grid" id="menuCatalogGrid" aria-live="polite"></div>
              </div>

              <!-- Columna Derecha: Carrito y Personalización (Cosas Extra y Cosas para Remover) -->
              <aside class="order-builder-column" aria-labelledby="tituloProductosPedido">
                <div class="order-builder-header">
                  <div>
                    <h3 id="tituloProductosPedido"><i class="fa-solid fa-sliders"></i> Detalles del Pedido</h3>
                    <p>Ajusta cantidades, cosas extra y cosas para remover</p>
                  </div>
                  <span class="cart-count-badge" id="cartCountBadge">0 ítems</span>
                </div>

                <div id="orderCartItems" class="order-cart-items"></div>

                <div id="emptyOrderCart" class="empty-order-cart">
                  <i class="fa-solid fa-plate-wheat"></i>
                  <strong>Tu pedido está vacío</strong>
                  <span>Haz clic en <b>"+ Agregar al pedido"</b> en cualquier plato del menú con imágenes para agregarlo y personalizar sus ingredientes.</span>
                </div>

                <p id="orderCartMessage" class="order-cart-message" aria-live="polite"></p>

                <div class="order-summary-footer">
                  <div class="order-breakdown">
                    <div class="breakdown-row">
                      <span>Subtotal platos</span>
                      <span id="orderSubtotalBase">$0</span>
                    </div>
                    <div class="breakdown-row">
                      <span>Total adicionales / extras</span>
                      <span id="orderSubtotalExtras">$0</span>
                    </div>
                    <div class="order-total">
                      <span>Total del Pedido</span>
                      <strong id="orderTotal">$0</strong>
                    </div>
                  </div>

                  <div class="modal-actions">
                    <button type="button" class="btn-secondary" id="btnBackStep1Footer">
                      <i class="fa-solid fa-arrow-left"></i> Mesa / Cliente
                    </button>
                    <button type="button" class="btn-secondary" id="btnCancelModal">Limpiar</button>
                    <button type="submit" class="btn-primary btn-save-order">
                      <i class="fa-solid fa-check"></i> Confirmar y Guardar Pedido
                    </button>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </form>
      </section>

      <!-- SECCIÓN DE HISTORIAL Y SEGUIMIENTO DE PEDIDOS ACTIVOS -->
      <section class="orders-history-section" id="ordersHistorySection">
        <div class="history-section-header">
          <div>
            <h2>Pedidos Registrados</h2>
            <p>Seguimiento en tiempo real de pedidos en cola, preparación y entrega</p>
          </div>
        </div>

        <div class="toolbar">
          <div class="search-box">
            <i class="fa-solid fa-magnifying-glass search-icon"></i>
            <input type="text" id="searchInput" placeholder="Buscar por ID, mesa, cliente o producto...">
          </div>

          <div class="filter-tabs">
            <button class="tab-btn active" type="button" data-filter="all">Todos</button>
            <button class="tab-btn" type="button" data-filter="Mesa">Mesa</button>
            <button class="tab-btn" type="button" data-filter="Domicilio">Domicilio</button>
            <button class="tab-btn" type="button" data-filter="Para Llevar">Para Llevar</button>
          </div>
        </div>

        <div class="table-card">
          <table class="orders-table">
            <thead>
              <tr>
                <th>ID Pedido</th>
                <th>Destino / Mesa y Cliente</th>
                <th>Canal</th>
                <th>Hora</th>
                <th>Productos y Ajustes</th>
                <th>Total</th>
                <th>Estado</th>
                <th class="text-right">Acción</th>
              </tr>
            </thead>
            <tbody id="ordersTbody">
              <!-- Filas dinámicas cargadas por pedidos.js -->
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </div>
</div>

<script src="{{ asset('js/auth.js') }}"></script>
<script src="{{ asset('js/inventario.js') }}"></script>
<script src="{{ asset('js/pedidos.js') }}"></script>
</body>
</html>
