// =================================================
// DETALLE-GASTOS.JS
// Lógica compartida de los 3 modales de Detalle de "Registro de Gastos
// Operativos" (Alimentos / Movilidad / Días a Bordo). Cada tipo tiene su
// propio modal y su propia grilla (columnas distintas, según el documento
// funcional), pero comparten el mismo patrón: encabezado + colaborador +
// consideraciones + grilla + firma del operador.
//
// PROMPT_GASTOS_JORNADA_SPRINT4 §4: la web es SOLO VER Y DESCARGAR — el
// supervisor ya no puede editar Monto Máximo, ningún monto puntual de la
// grilla, ni ajustar/excluir días de Días a Bordo. El colaborador registra
// todo desde el app móvil (con su propio bloqueo por plazo de olvidos, ver
// gastos-movil.js); acá solo queda consultar y descargar.
// =================================================

let gastoActivoId = null;
let gastoActivoTipo = null;

// "codigoCol"/"agregadoCol" (PROMPT_GASTOS_PANTALLAS_JORNADA_SPRINT4 §1/§6):
// código único de jornada+tipo y si fue un gasto olvidado — mismos campos
// que ya ve el móvil (codigoJornada/codigo y agregadoPosterior en cada
// fila), la web solo los muestra, nunca los edita.
const CONFIG_TIPO_GASTO = {
  Alimentos: {
    prefijo: 'alimentos', fuenteDetalle: DETALLE_ALIMENTOS_DEMO,
    // Una fila por comida (Desayuno/Almuerzo/Cena) — así lo carga el
    // operario desde el app, ver DETALLE_ALIMENTOS_DEMO en data-gastos.js.
    // "operacionesCol" (PROMPT_GASTOS_PENDIENTES_SPRINT4 §3): Cliente y
    // Operación/Per se guardan por separado (Excel/PDF los necesita así,
    // misma plantilla de siempre) pero en la web se muestran juntos como
    // "PER · Cliente" — ver textoOperacionesDesdeFila más abajo.
    columnas: ['fecha', 'comida', 'lugar', 'operacionesCol', 'hora', 'costo', 'codigoCol'],
    campoMonto: 'costo', tieneBaseLegal: true, tieneEvidencia: true, tbody: 'tbodyAlimentosGrilla'
  },
  Movilidad: {
    prefijo: 'movilidad', fuenteDetalle: DETALLE_MOVILIDAD_DEMO,
    columnas: ['fecha', 'empresa', 'distritoPartida', 'distritoDestino', 'motivo', 'importeDia', 'totalDia', 'codigoCol'],
    campoMonto: 'importeDia', tieneBaseLegal: true, tieneEvidencia: true, tbody: 'tbodyMovilidadGrilla'
  },
  'Días a Bordo': {
    prefijo: 'diasBordo', fuenteDetalle: DETALLE_DIAS_A_BORDO_DEMO,
    // Sin "Cliente": Precintos no lo registra por Uso, casi siempre sale
    // vacío — Operación (Loading/Discharging) sí tiene dato real siempre.
    // "ubicacionJornadaCol" (ítem 7): inicio y fin de jornada juntos en una
    // sola columna (para no sumar 2 columnas al ancho ya ajustado de esta
    // tabla, ver #modalDetalleDiasABordo en gastos.css) — solo en este
    // Detalle web, NUNCA en la descarga (el reporte PDF/Excel se mantiene
    // tal cual, ver tablaDiasABordoHTML/construirHojaExcelDiasABordo en
    // descarga-gastos.js, que no leen lugarInicioJornada/lugarFinJornada).
    columnas: ['dia', 'fecha', 'lugar', 'operacion', 'operacionPer', 'buque', 'detalle', 'monto', 'ubicacionJornadaCol', 'codigoCol', 'revisionCol', 'revisionDetalleCol', 'comentarioRevisionCol'],
    campoMonto: 'monto', tieneBaseLegal: false, tieneEvidencia: false, tbody: 'tbodyDiasBordoGrilla'
  }
};

const MODAL_POR_TIPO = {
  Alimentos: 'modalDetalleAlimentos',
  Movilidad: 'modalDetalleMovilidad',
  'Días a Bordo': 'modalDetalleDiasABordo'
};

function abrirDetalleGasto(id) {
  const gasto = obtenerGastoPorId(id);
  if (!gasto) return;

  // Días a Bordo ya no se registra a mano: se regenera sola cada vez que se
  // abre (Sprint 4 §1.2) — así un cambio de tarifa/tipo de cambio hecho
  // después de crear el período se ve sin que nadie tenga que recargar nada.
  if (gasto.tipo === 'Días a Bordo') regenerarDiasABordo(gasto.id);

  const detalle = obtenerDetalleGastoPorTipo(gasto.tipo, gasto.id);
  if (!detalle) { mostrarToast('Este registro aún no tiene información ingresada por el colaborador.'); return; }

  gastoActivoId = gasto.id;
  gastoActivoTipo = gasto.tipo;

  const cfg = CONFIG_TIPO_GASTO[gasto.tipo];
  const p = cfg.prefijo;
  const colaborador = COLABORADOR_GASTOS_DEMO[gasto.id] || {};

  document.getElementById(`${p}Titulo`).textContent = `Ver Registro de ${gasto.tipo}`;

  // Razón social/RUC ya no se muestran en el modal (solo tienen sentido en
  // el documento impreso/descargado, ver descargarReporteGasto) — acá basta
  // con el N° en el título, mismo patrón que "Generar Registro de Precintos".
  document.getElementById(`${p}Numero`).textContent = `— ${detalle.numero}`;
  document.getElementById(`${p}FechaEmision`).textContent = detalle.fechaEmision || '';
  document.getElementById(`${p}Colaborador`).textContent = `${gasto.nombre} ${gasto.apellido}`;
  document.getElementById(`${p}Cargo`).textContent = colaborador.cargo || '—';
  document.getElementById(`${p}DocIdentidad`).textContent = colaborador.docIdentidad || '—';
  document.getElementById(`${p}Area`).textContent = gasto.area;

  // Monto Máximo no aplica a Días a Bordo (§1.1: se quitó de la UI de ese
  // tipo, ya no existe el input en el HTML). Para los otros 2 tipos queda
  // siempre deshabilitado — solo lectura (§4).
  if (gasto.tipo !== 'Días a Bordo') {
    const montoMaximoInput = document.getElementById(`${p}MontoMaximo`);
    montoMaximoInput.value = detalle.montoMaximo;
    montoMaximoInput.disabled = true;
  }
  // Nombre del período (pedido explícito): "Fecha inicio/Fecha fin" solos no
  // decían a qué período corresponde el documento, igual que ya se nombra en
  // la grilla principal y en Historial (ver asegurarPeriodoGastoNombrado en
  // data-gastos.js) — mismo criterio en los 3 tipos.
  document.getElementById(`${p}NombrePeriodo`).textContent = asegurarPeriodoGastoNombrado(detalle.fechaInicio, detalle.fechaFin);
  document.getElementById(`${p}FechaInicio`).textContent = detalle.fechaInicio;
  document.getElementById(`${p}FechaFin`).textContent = detalle.fechaFin;

  renderGrillaDetalleGasto(gasto.tipo, detalle);

  renderFirmaBoxOperadorGasto(`${p}FirmaOperadorBox`, detalle);

  if (cfg.tieneBaseLegal) {
    document.getElementById(`${p}BaseLegal`).textContent = BASE_LEGAL_GASTOS;
  }

  abrirModal(MODAL_POR_TIPO[gasto.tipo]);
}

// Firma del trabajador: imagen registrada en Configuración > Usuarios (o, a
// futuro, la que genere la validación por huella desde el app móvil) — acá
// es puramente informativa, no una acción de aprobación.
function renderFirmaBoxOperadorGasto(contenedorId, detalle) {
  const box = document.getElementById(contenedorId);
  if (!box) return;

  const u = obtenerUsuarioPorNombre(detalle.firmaTrabajador);
  const firma = obtenerFirmaUsuario(u);
  const nombre = u ? `${u.nombre} ${u.apellido}` : detalle.firmaTrabajador;
  box.classList.toggle('firmado', !!firma);

  // La firma (o el aviso de que falta) va arriba; "Firma del Operador" y el
  // nombre quedan siempre abajo, sobre la línea — mismo orden visual que el
  // resto de documentos firmados.
  box.innerHTML = `
    ${firma ? `<img src="${firma}" alt="Firma">` : `<span class="firma-box-sinfirma">${nombre || 'El colaborador'} aún no tiene una firma registrada. Se carga desde Configuración &gt; Usuarios.</span>`}
    <div class="firma-box-linea">
      <span class="firma-box-titulo">Firma del Operador</span>
      <span class="firma-box-meta"><strong>${nombre}</strong></span>
    </div>
  `;
}

// Columna "Evidencia" del app: si el operario marcó "Gasto sin sustento" esa
// es la justificación (no se espera foto); si no, muestra cuántas fotos
// adjuntó (clickeable, ver verEvidenciaGasto) o "—" si no adjuntó ninguna.
function celdaEvidenciaGasto(tipo, indice, fila) {
  if (fila.sinSustento) return `<span class="badge badge-gris">Sin sustento</span>`;
  if (fila.evidencia && fila.evidencia.length) {
    return `<button type="button" class="btn-ver-evidencia" onclick="verEvidenciaGasto('${tipo}', ${indice})">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>
      ${fila.evidencia.length}
    </button>`;
  }
  return '—';
}

// Zipea los campos cliente/operacionPer (unidos con " / " en el mismo orden
// desde que se guardaron, ver guardarGastoAlimentos) en pares "PER · Cliente"
// — mismo formato que textoOperacionesInvolucradas (data-movil.js).
function textoOperacionesDesdeFila(fila) {
  if (!fila.cliente || fila.cliente === '—') return (fila.operacionPer && fila.operacionPer !== '—') ? fila.operacionPer : 'Sin operaciones asignadas';
  const clientes = fila.cliente.split(' / ');
  const pers = (fila.operacionPer || '').split(' / ');
  return clientes.map((c, i) => `${pers[i] || '—'} · ${c}`).join(' / ');
}

function renderGrillaDetalleGasto(tipo, detalle) {
  const cfg = CONFIG_TIPO_GASTO[tipo];
  const tbody = document.getElementById(cfg.tbody);
  const esDiasABordo = tipo === 'Días a Bordo';

  const formatoCelda = (col, valor) => (col === cfg.campoMonto) ? `S/ ${Number(valor).toFixed(2)}` : (valor ?? '—');
  // Sin columna "Opciones" (§4, solo lectura): el colspan del estado vacío
  // ya no suma esa columna.
  const colspanVacio = cfg.columnas.length + (cfg.tieneEvidencia ? 1 : 0);

  tbody.innerHTML = detalle.grilla.length
    ? detalle.grilla.map((fila, i) => `
      <tr>
        ${cfg.columnas.map(col => {
          if (esDiasABordo && col === cfg.campoMonto && fila.aprobacion === 'Rechazado') {
            return `<td>S/ 0.00</td>`; // día rechazado: no se paga
          }
          if (col === 'revisionCol') return `<td class="col-revision">${celdaRevisionDiaABordo(fila)}</td>`;
          if (col === 'comentarioRevisionCol') return `<td class="col-revision-comentario">${celdaComentarioRevision(fila)}</td>`;
          if (col === 'revisionDetalleCol') return `<td class="col-revision-detalle">${celdaDetalleRevisionDiaABordo(fila)}</td>`;
          if (esDiasABordo && col === cfg.campoMonto && fila.pendiente) {
            return `<td><span class="badge badge-por-vencer" title="Falta registrar el tipo de cambio de este Feriado especial en Configuración">Pendiente tipo de cambio</span></td>`;
          }
          if (col === 'operacionesCol') return `<td>${textoOperacionesDesdeFila(fila)}</td>`;
          if (col === 'codigoCol') return `<td>${fila.codigoJornada || fila.codigo || '—'}</td>`;
          if (col === 'ubicacionJornadaCol') {
            return `<td>${fila.lugarInicioJornada || '—'}<br>${fila.lugarFinJornada || '—'}</td>`;
          }
          if (col === 'hora') return `<td>${horaA12Seguro(fila.hora)}</td>`;
          return `<td>${formatoCelda(col, fila[col])}</td>`;
        }).join('')}
        ${cfg.tieneEvidencia ? `<td>${celdaEvidenciaGasto(tipo, i, fila)}</td>` : ''}
      </tr>`).join('')
    : `<tr><td colspan="${colspanVacio}" class="submodulo-tabla-vacio">${esDiasABordo ? 'Este operador no tuvo operaciones en el período.' : 'Aún no hay gastos reportados por el colaborador.'}</td></tr>`;
}

/* =================================================
   APROBACIÓN POR DÍA (jornada) — Días a Bordo
   Cada fila se aprueba o rechaza sola. Rechazar exige comentario y deja el día
   sin pago; el comentario se le muestra al colaborador en el móvil.
================================================= */
function escaparHTMLGasto(t) {
  return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Celda "Aprobación" compacta (una sola columna angosta): estado + acciones en
// la primera línea, quién/cuándo en la segunda y, si fue rechazado, el motivo
// en UNA línea con puntos suspensivos — el texto completo sale en un tooltip
// al pasar el mouse (ver activarTooltipsRechazo), así un comentario largo no
// agranda la fila.
function celdaRevisionDiaABordo(fila) {
  const puede = puedeAprobarGastos();
  const id = fila.jornadaId;
  const rev = fila.revision;
  const ic = {
    ok: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M20 6 9 17l-5-5"/></svg>',
    no: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    msg: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>'
  };

  if (!id) return '—';
  if (rev && rev.estado === 'Aprobado') {
    return `<div class="rev-celda"><div class="rev-linea"><span class="badge badge-vigente"><span class="badge-dot"></span>Aprobado</span></div></div>`;
  }
  if (rev && rev.estado === 'Rechazado') {
    return `<div class="rev-celda"><div class="rev-linea"><span class="badge badge-inactivo"><span class="badge-dot"></span>Rechazado</span></div></div>`;
  }
  const botones = puede
    ? `<span class="rev-acciones"><button type="button" class="btn-accion btn-aprobar" title="Aprobar este día" onclick="aprobarDiaDetalle('${id}')">${ic.ok}</button>
       <button type="button" class="btn-accion btn-rechazar" title="Rechazar este día" onclick="abrirRechazarDia('${id}')">${ic.no}</button></span>`
    : '';
  return `<div class="rev-celda"><div class="rev-linea"><span class="badge badge-gris"><span class="badge-dot"></span>Pendiente</span></div></div>`;
}

// Segunda columna: quién y cuándo revisó y, si fue rechazado, el motivo en una
// línea con tooltip.
function celdaDetalleRevisionDiaABordo(fila) {
  const rev = fila.revision;
  if (!fila.jornadaId) return '<span class="rev-meta">—</span>';
  if (!rev) {
    if (!puedeAprobarGastos()) return '<span class="rev-meta">—</span>';
    const id = fila.jornadaId;
    return `<span class="rev-acciones"><button type="button" class="btn-accion btn-aprobar" title="Aprobar este día" onclick="aprobarDiaDetalle('${id}')"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M20 6 9 17l-5-5"/></svg></button>
      <button type="button" class="btn-accion btn-rechazar" title="Rechazar este día" onclick="abrirRechazarDia('${id}')"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></span>`;
  }
  const quien = rev.automatico ? 'Automático (cierre)' : escaparHTMLGasto(rev.por);
  return `<div class="rev-persona"><span class="rev-persona-nombre">${quien}</span><small class="rev-meta">${rev.fecha}</small></div>`;
  const msg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  return `<div class="rev-fila"><small class="rev-meta">${quien}</small>
    <span class="rechazo-comentario rechazo-motivo" data-tip="${escaparHTMLGasto(rev.comentario)}">${msg}Motivo</span></div>`;
}

// Tercera columna: motivo del rechazo (una línea, tooltip con el texto completo).
function celdaComentarioRevision(fila) {
  const rev = fila.revision;
  if (!rev || rev.estado !== 'Rechazado' || !rev.comentario) return '<span class="rev-meta">—</span>';
  const texto = escaparHTMLGasto(rev.comentario);
  if (rev.comentario.length <= 30) return `<span class="coment-texto">${texto}</span>`;
  return `<div class="coment-celda"><span class="coment-texto coment-corto">${texto}</span>
    <a href="#" class="coment-toggle" onclick="return alternarComentarioRevision(this)">Ver más</a></div>`;
}

// "Ver más / Ver menos": expande el comentario completo dentro de la celda.
function alternarComentarioRevision(a) {
  const texto = a.parentElement.querySelector('.coment-texto');
  const abierto = texto.classList.toggle('coment-corto') === false;
  a.textContent = abierto ? 'Ver menos' : 'Ver más';
  return false;
}

// Tooltip oscuro del sistema para el comentario de rechazo. Es un único div
// con posición fija (no un ::after de la celda) porque .table-wrap tiene
// overflow y recortaría cualquier tooltip que se dibujara dentro de la tabla.
(function activarTooltipsRechazo() {
  let tip = null;
  function mostrar(el) {
    const texto = el.getAttribute('data-tip');
    if (!texto) return;
    if (!tip) {
      tip = document.createElement('div');
      tip.className = 'rechazo-tooltip';
      document.body.appendChild(tip);
    }
    tip.textContent = texto;
    tip.style.display = 'block';
    const r = el.getBoundingClientRect();
    const t = tip.getBoundingClientRect();
    let left = Math.min(Math.max(8, r.left + r.width / 2 - t.width / 2), window.innerWidth - t.width - 8);
    let top = r.top - t.height - 8;
    if (top < 8) top = r.bottom + 8;
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  }
  function ocultar() { if (tip) tip.style.display = 'none'; }
  document.addEventListener('mouseover', e => { const el = e.target.closest && e.target.closest('.rechazo-comentario'); if (el) mostrar(el); });
  document.addEventListener('mouseout', e => { const el = e.target.closest && e.target.closest('.rechazo-comentario'); if (el) ocultar(); });
  document.addEventListener('scroll', ocultar, true);
})();

function refrescarDetalleDiasABordo() {
  if (gastoActivoTipo !== 'Días a Bordo' || !gastoActivoId) return;
  regenerarDiasABordo(gastoActivoId);
  const detalle = obtenerDetalleGastoPorTipo('Días a Bordo', gastoActivoId);
  if (detalle) renderGrillaDetalleGasto('Días a Bordo', detalle);
  if (typeof filtrarGastosOperativos === 'function') filtrarGastosOperativos(false);
}

function filaDiaABordoPorJornada(jornadaId) {
  const detalle = obtenerDetalleGastoPorTipo('Días a Bordo', gastoActivoId);
  return detalle ? detalle.grilla.find(f => f.jornadaId === jornadaId) : null;
}

function aprobarDiaDetalle(jornadaId) {
  if (!puedeAprobarGastos()) { mostrarToast('No tienes permiso para aprobar Días a Bordo.'); return; }
  aprobarDiasABordo([jornadaId]);
  refrescarDetalleDiasABordo();
  mostrarToast('Día a Bordo aprobado.');
}

let rechazoJornadaId = null;
function abrirRechazarDia(jornadaId) {
  if (!puedeAprobarGastos()) { mostrarToast('No tienes permiso para rechazar Días a Bordo.'); return; }
  const fila = filaDiaABordoPorJornada(jornadaId);
  rechazoJornadaId = jornadaId;
  document.getElementById('rechazarDiaResumen').textContent = fila ? `Día ${fila.dia} ${fila.fecha} · ${fila.operacionPer}` : '';
  document.getElementById('rechazarDiaComentario').value = '';
  abrirModal('modalRechazarDia');
}

function confirmarRechazoDia() {
  const comentario = document.getElementById('rechazarDiaComentario').value.trim();
  if (!comentario) { mostrarToast('Escribe el comentario del rechazo; es obligatorio.'); return; }
  if (!rechazarDiaABordo(rechazoJornadaId, comentario)) { mostrarToast('No se pudo rechazar el día.'); return; }
  cerrarModal('modalRechazarDia');
  rechazoJornadaId = null;
  refrescarDetalleDiasABordo();
  mostrarToast('Día rechazado; no se pagará y el colaborador verá tu comentario.');
}

// Modal simple con las fotos que el operario adjuntó desde el app (sin
// backend real para archivos, se muestran como placeholders con su nombre).
function verEvidenciaGasto(tipo, indice) {
  const detalle = obtenerDetalleGastoPorTipo(tipo, gastoActivoId);
  const fila = detalle.grilla[indice];
  if (!fila || !fila.evidencia || !fila.evidencia.length) return;

  document.getElementById('evidenciaGastoBody').innerHTML = fila.evidencia.map(nombre => `
    <div class="evidencia-item">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>
      <span>${nombre}</span>
    </div>`).join('');

  abrirModal('modalVerEvidenciaGasto');
}

// Etiquetas de columna para la impresión (descargarReporteGasto) — mismas
// que usan los <thead> de los 3 modales, centralizadas acá porque cada tipo
// solo usa un subconjunto.
const ETIQUETA_COLUMNA_GASTO = {
  fecha: 'Fecha', comida: 'Comida', lugar: 'Lugar', cliente: 'Cliente', operacionPer: 'Operación/Per', hora: 'Hora', costo: 'Costo',
  empresa: 'Empresa', distritoPartida: 'Distrito de Partida', distritoDestino: 'Distrito de Destino', motivo: 'Motivo', importeDia: 'Importe/Día', totalDia: 'Total/Día',
  dia: 'Día', operacion: 'Operación', buque: 'Buque', detalle: 'Detalle', monto: 'Monto',
  codigoCol: 'N° de Registro Diario',operacionesCol: 'Operaciones'
};

// La descarga ya no es por reporte individual desde acá: ahora se hace por
// usuario + tipo + rango de fechas desde la barra de arriba, en Excel o PDF
// (ver exportarGastosExcel/exportarGastosPDF en registro-gastos-operativos.js),
// que reutilizan CONFIG_TIPO_GASTO/ETIQUETA_COLUMNA_GASTO de arriba.
