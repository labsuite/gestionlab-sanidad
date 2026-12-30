// EJEMPLO de módulo propio: temperaturas de una cámara. No está activo en ninguna instalación.
// Para usarlo: copiar a modulos-propios/temperaturas/modulo.js y seguir docs/modulos-propios.md.
TALLER.registrar({
  id: 'temperaturas',                 // igual que el nombre de la carpeta
  nombre: 'Temperaturas',
  icono: '🌡️',
  que: 'Lectura diaria de la temperatura de las cámaras.',
  roles: ['Alumno', 'Profesor', 'Gestor', 'Administrador'],   // sin esta línea, el alumnado no lo ve

  async pintar(cont) {
    const e = TALLER.texto;           // con TODO lo que venga de la base
    const lecturas = await TALLER.leer('local_temperaturas', { orden: 'creado_en', ascendente: false, limite: 100 });
    const puedeBorrar = ['Gestor', 'Administrador'].includes(TALLER.rol());

    cont.innerHTML = `
      <div class="card" style="margin-bottom:20px">
        <div class="card-header"><div class="card-title">Anotar lectura</div></div>
        <form style="padding:14px 18px;display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end">
          <div class="form-group"><label class="form-label">Cámara</label>
            <input class="form-input" name="equipo" required maxlength="80" list="temp-equipos">
            <datalist id="temp-equipos">${TALLER.datos.equipos().map(q => `<option value="${e(q.nombre)}">`).join('')}</datalist></div>
          <div class="form-group"><label class="form-label">Temperatura (°C)</label>
            <input class="form-input" name="temperatura" type="number" step="0.1" required style="max-width:120px"></div>
          <button class="btn btn-primary">Guardar</button>
        </form>
      </div>
      <div class="card">
        <div class="card-header"><div class="card-title">Histórico</div></div>
        ${lecturas.length ? `<div style="overflow-x:auto"><table>
          <thead><tr><th>Fecha</th><th>Cámara</th><th>°C</th><th>Quién</th><th></th></tr></thead>
          <tbody>${lecturas.map(l => `<tr>
            <td>${TALLER.fecha(l.creado_en)}</td><td>${e(l.equipo)}</td>
            <td>${e(l.temperatura)} ${l.fuera_de_rango ? '⚠️ fuera de 0–4 °C' : ''}</td><td>${e(l.autor)}</td>
            <td>${puedeBorrar ? `<button class="btn btn-secondary" data-borrar="${e(l.id)}">Borrar</button>` : ''}</td>
          </tr>`).join('')}</tbody></table></div>`
        : '<div class="empty-state"><div class="empty-state-title">Aún no hay lecturas</div></div>'}
      </div>`;

    cont.querySelector('form').onsubmit = async ev => {
      ev.preventDefault();
      const boton = ev.target.querySelector('button');
      boton.disabled = true;
      const f = new FormData(ev.target);
      try {
        // Quién y cuándo NO se mandan: los pone la base (ver el .sql).
        await TALLER.anadir('local_temperaturas', { equipo: f.get('equipo').trim(), temperatura: Number(f.get('temperatura')) });
        TALLER.aviso('Lectura guardada');
        await TALLER.repintar('temperaturas');
      } catch (err) { TALLER.aviso(err.message, 'error'); boton.disabled = false; }
    };
    cont.querySelectorAll('[data-borrar]').forEach(b => b.onclick = async () => {
      if (!confirm('¿Borrar esta lectura?')) return;
      try { await TALLER.borrar('local_temperaturas', b.dataset.borrar); await TALLER.repintar('temperaturas'); }
      catch (err) { TALLER.aviso(err.message, 'error'); }
    });
  },
});
