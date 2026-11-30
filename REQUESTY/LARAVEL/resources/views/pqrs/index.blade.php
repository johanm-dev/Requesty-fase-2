@include('layouts.header', ['extraCss' => ['css/Pqrs.css'], 'extraHeadScripts' => []])
<div class="container">
  @include('layouts.sidebar')

  <div class="main-content">
    @include('layouts.topbar')

    <main class="content">
      <div class="page-header">
        <h1 class="page-title">PQRS</h1>
        <p class="page-subtitle">Peticiones, quejas, reclamos, sugerencias y felicitaciones registradas por los clientes.</p>
      </div>

      <div class="pqrs-layout">
        <section class="card form-card">
          <h2 class="card-title">Registrar PQRS</h2>

          <form id="form-pqrs" class="form-grid">
            <div class="form-group grid-full">
              <label for="tipo">Tipo de Solicitud</label>
              <select id="tipo" name="tipo" required>
                <option value="" disabled selected>Selecciona un tipo</option>
                <option value="PETICION">Petición</option>
                <option value="QUEJA">Queja</option>
                <option value="RECLAMO">Reclamo</option>
                <option value="SUGERENCIA">Sugerencia</option>
              </select>
            </div>

            <div class="form-group" id="grupo-cliente-pqrs">
              @if (strtoupper((string) ($user['rol'] ?? '')) === 'CLIENTE')
                <label for="cliente_nombre">Tu nombre</label>
                <input type="text" id="cliente_nombre" name="cliente_nombre" autocomplete="name" minlength="2" maxlength="100" required>
              @else
                <label for="id_cliente">Cliente</label>
                <select id="id_cliente" name="id_cliente" required>
                  <option value="" disabled selected>Selecciona un cliente</option>
                </select>
              @endif
            </div>

            <div class="form-group">
              <label for="id_pedido">Pedido relacionado <span class="opcional">(opcional)</span></label>
              <select id="id_pedido" name="id_pedido">
                <option value="">Ninguno</option>
              </select>
            </div>

            <div class="form-group grid-full">
              <label for="descripcion">Descripción</label>
              <textarea id="descripcion" name="descripcion" rows="4" placeholder="Cuéntanos qué pasó..." required minlength="5"></textarea>
            </div>

            <p id="pqrs-mensaje" class="grid-full" role="status" aria-live="polite"></p>

            <div class="form-actions grid-full">
              <button type="reset" class="btn btn-secondary">Limpiar</button>
              <button type="submit" class="btn btn-primary">Registrar PQRS</button>
            </div>
          </form>
        </section>

        <section class="card list-card" id="mis-pqrs-card">
          <h2 class="card-title">Solicitudes registradas</h2>
          <div id="lista-pqrs-propios"></div>
          @if (strtoupper((string) ($user['rol'] ?? '')) === 'ADMIN')
            <a class="btn btn-primary btn-ver-mas-pqrs" href="{{ url('/reportes') }}#pqrs">Ver más</a>
          @endif
        </section>
      </div>
    </main>
  </div>
</div>

<script src="{{ asset('js/auth.js') }}?v=4"></script>
<script src="{{ asset('js/pqrs.js') }}?v=4"></script>
</body>
</html>
