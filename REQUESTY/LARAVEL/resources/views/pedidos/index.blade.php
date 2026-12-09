@include('layouts.header', ['extraCss' => ['css/pedidos.css'], 'extraHeadScripts' => []])
<div class="container">
  @include('layouts.sidebar')

  <div class="main-content">
    @include('layouts.topbar')

    <div class="content-wrapper">
      <p id="pedido-notificacion" class="pedido-notificacion" role="status" aria-live="polite"></p>

      <!-- MÓDULO POS DE TOMA DE PEDIDOS (PASO 1: MESA/CLIENTE -> PASO 2: MENÚ POS Y ESPECIFICACIONES) -->
      <section class="order-wizard-shell" id="orderModal" aria-label="Toma de pedido">
        <div class="wizard-top-bar">
          <div class="wizard-stepper" role="tablist" aria-label="Pasos del pedido">
            <button type="button" class="wizard-step-pill active" id="stepIndicator1" data-go-step="1">
              <span class="step-num">1</span>
              <strong>Mesa y Cliente</strong>
            </button>
            <i class="fa-solid fa-chevron-right step-arrow"></i>
            <button type="button" class="wizard-step-pill" id="stepIndicator2" data-go-step="2">
              <span class="step-num">2</span>
              <strong>Menú y Pedido</strong>
            </button>
          </div>
          <span id="modalTitle" hidden></span>
        </div>

        <form id="orderForm" novalidate>
          <input type="hidden" id="editOrderId">
          <input type="hidden" id="orderIdInput" value="AUTO">
          <input type="hidden" id="statusSelect" value="PENDIENTE">

          <!-- ============================================================
               PASO 1: CUESTIONARIO DE MESA Y CLIENTE
               ============================================================ -->
          <div class="wizard-step-panel" id="orderStep1">
            <div class="q-compact-grid">
              <!-- Columna Izquierda: Canal y Selección de Mesa / Dirección -->
              <div class="q-col-left">
                <div class="q-block">
                  <span class="q-block-title">Tipo de servicio</span>
                  <div class="channel-cards-grid" id="channelCardsGrid">
                    <button type="button" class="channel-card-btn active" data-channel-card="Mesa">
                      <i class="fa-solid fa-utensils"></i>
                      <strong>Mesa</strong>
                    </button>
                    <button type="button" class="channel-card-btn" data-channel-card="Para Llevar">
                      <i class="fa-solid fa-bag-shopping"></i>
                      <strong>Para Llevar</strong>
                    </button>
                    <button type="button" class="channel-card-btn" data-channel-card="Domicilio">
                      <i class="fa-solid fa-motorcycle"></i>
                      <strong>Domicilio</strong>
                    </button>
                  </div>
                  <select id="channelSelect" class="sr-only-select" required>
                    <option value="Mesa">Restaurante (mesa)</option>
                    <option value="Para Llevar">Para llevar</option>
                    <option value="Domicilio">Domicilio</option>
                  </select>
                </div>

                <div class="q-block" id="tableGroup">
                  <div class="q-block-header">
                    <span class="q-block-title">Seleccionar Mesa</span>
                    <select id="tableInput" class="compact-table-select" required></select>
                  </div>
                  <div class="visual-tables-grid" id="visualTablesPicker"></div>
                </div>

                <div class="q-block" id="addressGroup" hidden>
                  <label class="q-block-title" for="destinationInput">Dirección de entrega *</label>
                  <input type="text" id="destinationInput" class="q-input" maxlength="180" placeholder="Calle 10 # 25-30, Apto 402">
                </div>
              </div>

              <!-- Columna Derecha: Datos del Cliente y Continuar -->
              <div class="q-col-right">
                <div class="q-block q-client-block">
                  <span class="q-block-title">Cliente</span>
                  <div class="q-client-fields">
                    <div class="form-group">
                      <label for="customerNameInput">Nombre *</label>
                      <input type="text" id="customerNameInput" class="q-input" maxlength="100" placeholder="Nombre del cliente" autocomplete="name" required>
                    </div>
                    <div class="q-contact-row">
                      <div class="form-group">
                        <label for="customerPhoneInput">Teléfono</label>
                        <input type="tel" id="customerPhoneInput" class="q-input" inputmode="tel" maxlength="16" placeholder="Ej. 3001234567" autocomplete="tel">
                      </div>
                      <div class="form-group">
                        <label for="customerEmailInput">Correo</label>
                        <input type="email" id="customerEmailInput" class="q-input" maxlength="150" placeholder="cliente@correo.com" autocomplete="email">
                      </div>
                    </div>
                  </div>

                  <p id="step1ErrorMsg" class="step1-error-msg" role="alert" aria-live="polite"></p>

                  <button type="button" class="btn-primary btn-continue-menu" id="btnContinueToMenu">
                    <span>Abrir Menú</span>
                    <i class="fa-solid fa-arrow-right"></i>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- ============================================================
               PASO 2: INTERFAZ POS DIVIDIDA (IZQUIERDA: MENÚ CON FOTOS | DERECHA: ESPECIFICACIONES DEL PEDIDO)
               ============================================================ -->
          <div class="wizard-step-panel pos-step-panel" id="orderStep2" hidden>
            <div class="pos-split-layout">
              <!-- LADO IZQUIERDO: BUSCADOR + CATEGORÍA + LISTA DE PRODUCTOS CON IMÁGENES -->
              <div class="pos-catalog-pane">
                <div class="pos-catalog-toolbar">
                  <div class="pos-search-box">
                    <i class="fa-solid fa-magnifying-glass"></i>
                    <input type="search" id="menuCatalogSearch" placeholder="Buscar productos...">
                  </div>
                  <div class="pos-category-select-wrap">
                    <select id="menuCategorySelect" class="pos-category-select" aria-label="Categoría">
                      <option value="Todas">Categoría ▾</option>
                    </select>
                  </div>
                </div>

                <div class="pos-category-pills" id="menuCatalogCategories"></div>

                <!-- Compatibilidad interna -->
                <div class="add-order-product" hidden>
                  <select id="productSelect"></select>
                  <button type="button" id="btnAddProduct">Agregar</button>
                </div>

                <div class="pos-products-list" id="menuCatalogGrid" aria-live="polite"></div>
              </div>

              <!-- LADO DERECHO: DETALLE Y ESPECIFICACIONES DEL PEDIDO (SE EXTIENDE COMPLETAMENTE) -->
              <aside class="pos-order-pane" aria-label="Especificaciones del pedido">
                <div class="pos-order-header">
                  <div class="pos-context-badges">
                    <span class="pos-ctx-tag" id="summaryChannelPill">
                      <i class="fa-solid fa-chair"></i> <strong id="summaryTableText">Mesa —</strong>
                    </span>
                    <span class="pos-ctx-tag">
                      <i class="fa-solid fa-user"></i> <strong id="summaryCustomerText">Cliente</strong>
                    </span>
                    <span class="pos-ctx-tag" id="summaryEmailPill" hidden>
                      <i class="fa-regular fa-envelope"></i> <span id="summaryEmailText"></span>
                    </span>
                  </div>
                  <button type="button" class="pos-edit-ctx-btn" id="btnBackToStep1" title="Editar mesa o cliente">
                    <i class="fa-solid fa-pen"></i>
                  </button>
                </div>

                <!-- Lista de Ítems del Pedido y Especificaciones (Sin recorte de altura) -->
                <div class="pos-order-items-scroll">
                  <div id="orderCartItems" class="pos-order-items"></div>

                  <div id="emptyOrderCart" class="pos-empty-cart">
                    <i class="fa-solid fa-utensils"></i>
                    <p>Selecciona productos de la lista izquierda</p>
                  </div>
                </div>

                <p id="orderCartMessage" class="order-cart-message" aria-live="polite"></p>

                <!-- Resumen de Totales y Barra Inferior de 3 Botones Estilo POS -->
                <div class="pos-order-footer">
                  <div class="pos-totals-Area">
                    <div class="pos-items-count-row">
                      <span id="cartCountBadge">0 ítems</span>
                    </div>
                    <div class="pos-total-row">
                      <span>Subtotal</span>
                      <span id="orderSubtotalBase">$0</span>
                    </div>
                    <div class="pos-total-row">
                      <span>Extras / Adicionales</span>
                      <span id="orderSubtotalExtras">$0</span>
                    </div>
                    <div class="pos-total-row pos-grand-total">
                      <strong>Total</strong>
                      <strong id="orderTotal">$0</strong>
                    </div>
                  </div>

                  <div class="pos-bottom-dock">
                    <button type="button" class="pos-dock-btn pos-dock-cancel" id="btnCancelModal">
                      <i class="fa-solid fa-ban"></i> Cancelar
                    </button>
                    <button type="button" class="pos-dock-btn pos-dock-save" id="btnBackStep1Footer">
                      <i class="fa-solid fa-chair"></i> Mesa / Cliente
                    </button>
                    <button type="submit" class="pos-dock-btn pos-dock-checkout">
                      <i class="fa-solid fa-check"></i> Confirmar
                    </button>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </form>
      </section>

      <!-- SECCIÓN INFERIOR: PEDIDOS ACTIVOS ESTRUCTURADOS CON RESUMEN Y FILTROS -->
      <section class="orders-cards-section" id="ordersHistorySection">
        <div class="orders-active-header">
          <div class="toolbar">
            <div class="toolbar-title-group">
              <h2>Pedidos Activos</h2>
              <span class="orders-total-pill" id="activeCountAllBadge">0 activos</span>
            </div>

            <div class="toolbar-controls-group">
              <div class="search-box">
                <i class="fa-solid fa-magnifying-glass search-icon"></i>
                <input type="text" id="searchInput" placeholder="Buscar por #pedido, mesa, cliente o plato...">
              </div>

              <div class="filter-tabs" aria-label="Filtrar por canal">
                <button class="tab-btn active" type="button" data-filter="all">Todos</button>
                <button class="tab-btn" type="button" data-filter="Mesa">Mesa</button>
                <button class="tab-btn" type="button" data-filter="Domicilio">Domicilio</button>
                <button class="tab-btn" type="button" data-filter="Para Llevar">Para Llevar</button>
              </div>
            </div>
          </div>

          <!-- Resumen minimalista por estado (clic para filtrar por estado) -->
          <div class="orders-status-stats" id="ordersStatusStats" aria-label="Resumen de estados de pedidos activos">
            <button type="button" class="order-stat-card stat-listo" data-status-filter="LISTO" title="Filtrar listos para entregar">
              <span class="order-stat-label">Listos para entregar</span>
              <strong class="order-stat-value" id="countStatusListo">0</strong>
            </button>
            <button type="button" class="order-stat-card stat-preparando" data-status-filter="EN_PREPARACION" title="Filtrar en preparación">
              <span class="order-stat-label">En preparación</span>
              <strong class="order-stat-value" id="countStatusPreparando">0</strong>
            </button>
            <button type="button" class="order-stat-card stat-pendiente" data-status-filter="PENDIENTE" title="Filtrar pendientes">
              <span class="order-stat-label">Pendientes</span>
              <strong class="order-stat-value" id="countStatusPendiente">0</strong>
            </button>
            <button type="button" class="order-stat-card stat-entregado" data-status-filter="ENTREGADO" title="Filtrar entregados por cobrar">
              <span class="order-stat-label">Por cobrar en caja</span>
              <strong class="order-stat-value" id="countStatusEntregado">0</strong>
            </button>
          </div>
        </div>

        <!-- Cuadrícula estructurada de Pedidos Activos -->
        <div id="ordersCardsGrid" class="orders-cards-grid" aria-live="polite"></div>

        <!-- Tabla oculta de respaldo por compatibilidad -->
        <table class="orders-table" hidden>
          <tbody id="ordersTbody"></tbody>
        </table>
      </section>
    </div>
  </div>
</div>

<script src="{{ asset('js/auth.js') }}?v=14"></script>
<script src="{{ asset('js/inventario.js') }}?v=14"></script>
<script src="{{ asset('js/pedidos.js') }}?v=14"></script>
</body>
</html>
