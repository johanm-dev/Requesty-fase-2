@include('layouts.header', ['extraCss' => ['css/pedidos.css'], 'extraHeadScripts' => []])
<div class="container">
  @include('layouts.sidebar')

  <div class="main-content">
    @include('layouts.topbar')

    <div class="content-wrapper">
      <!-- Barra Superior Compacta -->
      <header class="main-header">
        <div class="header-title">
          <h1>Pedidos</h1>
        </div>
        <div class="header-actions">
          <p id="pedido-notificacion" class="pedido-notificacion" role="status" aria-live="polite"></p>
          <button class="btn-primary" type="button" id="btnNewOrder">
            <i class="fa-solid fa-plus"></i> Nuevo Pedido
          </button>
          <button class="icon-btn" id="btnNotifications" title="Notificaciones">
            <i class="fa-regular fa-bell"></i>
          </button>
          <div class="server-status" id="serverStatus" title="Estado de servidor">
            <span class="status-dot"></span>
            <span id="serverStatusText">Activo</span>
          </div>
        </div>
      </header>

      <!-- MÓDULO POS DE TOMA DE PEDIDOS (PASO 1: MESA/CLIENTE -> PASO 2: MENÚ POS Y DETALLE) -->
      <section class="order-wizard-shell" id="orderModal" aria-labelledby="modalTitle">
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

          <div class="wizard-top-meta">
            <span class="wizard-order-code" id="modalTitle">Nuevo Pedido</span>
            <button class="close-btn" type="button" id="btnCloseModal" title="Reiniciar">&times;</button>
          </div>
        </div>

        <form id="orderForm" novalidate>
          <input type="hidden" id="editOrderId">
          <input type="hidden" id="orderIdInput" value="AUTO">

          <!-- ============================================================
               PASO 1: CUESTIONARIO COMPACTO DE MESA Y CLIENTE (SIN ESPACIOS MUERTOS)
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
                  <span class="q-block-title">Datos del Cliente</span>
                  <div class="form-group">
                    <label for="customerNameInput">Nombre del cliente *</label>
                    <input type="text" id="customerNameInput" class="q-input" maxlength="100" placeholder="Nombre completo" required>
                  </div>
                  <div class="form-group">
                    <label for="customerEmailInput">Correo electrónico</label>
                    <input type="email" id="customerEmailInput" class="q-input" maxlength="254" placeholder="cliente@correo.com">
                  </div>
                  <div class="form-group" id="statusGroupWrap">
                    <label for="statusSelect">Estado</label>
                    <select id="statusSelect" class="q-input" required>
                      <option value="PENDIENTE">En cola</option>
                      <option value="EN_PREPARACION">En preparación</option>
                      <option value="LISTO">Listo para servir</option>
                      <option value="ENTREGADO">Entregado</option>
                      <option value="CANCELADO">Cancelado</option>
                    </select>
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
               PASO 2: INTERFAZ POS DIVIDIDA (IZQUIERDA: LISTA MENÚ CON FOTOS | DERECHA: NUEVO PEDIDO)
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

              <!-- LADO DERECHO: DETALLE DEL PEDIDO ESTILO POS -->
              <aside class="pos-order-pane" aria-labelledby="tituloProductosPedido">
                <div class="pos-order-header">
                  <div class="pos-order-title-group">
                    <h3 id="tituloProductosPedido">Nuevo Pedido</h3>
                    <div class="pos-context-badges">
                      <span class="pos-ctx-tag" id="summaryChannelPill">
                        <i class="fa-solid fa-chair"></i> <strong id="summaryTableText">Mesa —</strong>
                      </span>
                      <span class="pos-ctx-tag">
                        <i class="fa-solid fa-user"></i> <strong id="summaryCustomerText">Cliente</strong>
                      </span>
                      <span class="pos-ctx-tag" id="summaryEmailPill" hidden>
                        <span id="summaryEmailText"></span>
                      </span>
                      <button type="button" class="pos-edit-ctx-btn" id="btnBackToStep1" title="Cambiar mesa o cliente">
                        <i class="fa-solid fa-pen"></i>
                      </button>
                    </div>
                  </div>
                  <span class="pos-order-status-lbl">En progreso</span>
                </div>

                <!-- Lista de Ítems del Pedido -->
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

      <!-- SECCIÓN INFERIOR: PEDIDOS EN FORMA DE CUADROS COMPACTOS Y DESPLEGABLES -->
      <section class="orders-cards-section" id="ordersHistorySection">
        <div class="toolbar">
          <div class="toolbar-title-group">
            <h2>Pedidos Activos</h2>
          </div>

          <div class="search-box">
            <i class="fa-solid fa-magnifying-glass search-icon"></i>
            <input type="text" id="searchInput" placeholder="Buscar pedido o mesa...">
          </div>

          <div class="filter-tabs">
            <button class="tab-btn active" type="button" data-filter="all">Todos</button>
            <button class="tab-btn" type="button" data-filter="Mesa">Mesa</button>
            <button class="tab-btn" type="button" data-filter="Domicilio">Domicilio</button>
            <button class="tab-btn" type="button" data-filter="Para Llevar">Para Llevar</button>
          </div>
        </div>

        <!-- Cuadrícula de Cuadros de Pedidos Compactos (se despliegan al hacer clic) -->
        <div id="ordersCardsGrid" class="orders-cards-grid" aria-live="polite"></div>

        <!-- Tabla oculta de respaldo por compatibilidad -->
        <table class="orders-table" hidden>
          <tbody id="ordersTbody"></tbody>
        </table>
      </section>
    </div>
  </div>
</div>

<script src="{{ asset('js/auth.js') }}"></script>
<script src="{{ asset('js/inventario.js') }}"></script>
<script src="{{ asset('js/pedidos.js') }}"></script>
</body>
</html>
