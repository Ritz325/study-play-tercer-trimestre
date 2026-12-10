/* ===== CONFIGURACIÓN DE LA MATERIA ===== */
window.MATERIA = {
  slug: "ciencias", name: "Ciencias Naturales", title: "Zona de Ciencias Naturales",
  chapter: "🌱 MUNDO 03 · LABORATORIO VIVO",
  color: "#2f9e44", colorDark: "#1f7a33", colorLight: "#dcf5e0",
  ringIcon: "🌱", icon: "🔬", chest: "🧪", crown: "🌍",
  icons: { "Plantas": "🌱", "Laboratorio": "🔬", "Agua": "💧", "Animales": "🦋", "Planeta": "🌍" },
  deco: [["🌿", "deco-tl-materia"], ["🦋", "deco-tr-materia"], ["🔬", "deco-bl-materia"], ["🌴", "deco-br-materia"]],
  says: { start: "¡Vamos! Hora de explorar la naturaleza.", mid: "¡Buen trabajo, científico!", win: "¡Descubriste todo el laboratorio! 🏆",
          poke: ["¡La curiosidad es tu superpoder!", "¡Observa, pregunta, descubre!", "¡Un experimento más y subes de nivel!"] },
  seed: []
};

/* Study Play · página de materia. Lee la configuración de window.MATERIA. */
(() => {
const M = window.MATERIA;
const MATERIAS = [
  { href:"matematicas.html", icon:"🔢", name:"Matemáticas" },
  { href:"espanol.html", icon:"📖", name:"Español" },
  { href:"ciencias.html", icon:"🌱", name:"Ciencias" }
];

/* ===== A. TEMA Y ESTRUCTURA ===== */
const root = document.documentElement.style;
root.setProperty("--ac", M.color); root.setProperty("--ac-d", M.colorDark);
root.setProperty("--ac-l", M.colorLight); root.setProperty("--ac-t", M.colorDark);
document.title = `${M.name} · Study Play`;
const FOX = `<img src="assets/images/imagen_oficial_zorro_spark.jpg" alt="" onerror="this.replaceWith('🦊')">`;
document.body.insertAdjacentHTML("afterbegin", `
<header class="bar-top">
  <a class="logo" href="index.html#map" aria-label="Volver a la isla"><span class="fox">${FOX}</span><span>STUDY PLAY</span></a>
  <nav class="switch" aria-label="Materias">${MATERIAS.map(m => `<a href="${m.href}"${m.name === M.name ? ' aria-current="page"' : ""}>${m.icon} <span>${m.name}</span></a>`).join("")}</nav>
  <span class="spacer"></span>
  <a class="chip back" href="index.html#map">🏝️ Volver a la isla</a>
  <span class="chip streak" id="streak">🔥 0 días</span>
  <span class="chip" title="Monedas">🪙 <b id="coins">0</b></span>
  <a class="avatar" href="perfil.html" id="avatar" aria-label="Perfil">🙂</a>
</header>
<main class="world">
  <section class="hero" aria-labelledby="title">
    <div class="sign">
      <div class="fox" id="mascot" role="button" tabindex="0" aria-label="Tocar al zorro">${FOX}</div>
      <span class="ribbon">${M.chapter}</span>
      <h1 id="title">${M.title}</h1>
      <p class="say" id="say">¡Hola, explorador!</p>
      <div class="lv"><span id="levelTxt">Nivel 1</span><span id="xpTxt">0 / 100 XP</span></div>
      <div class="meter"><i id="xpFill"></i></div>
      <div class="sign-actions">
        <a class="btn orange" href="estudio.html?materia=${M.slug}">⏱ Entrenar con Pomodoro</a>
        <button class="btn accent" type="button" id="openDialog">＋ Nueva misión</button>
      </div>
    </div>
    <div class="obs">
      <div class="ring" id="ring" role="img" aria-label="Progreso de misiones"><div class="ring-in" aria-hidden="true">${M.ringIcon}</div></div>
      <span class="pill" id="ringLabel">0 de 0</span>
    </div>
  </section>
  <section class="island" aria-label="Camino de misiones">
    ${M.deco.map(([e, position]) => `<span class="deco ${position}" aria-hidden="true">${e}</span>`).join("")}
    <h2>🗺️ Camino de misiones</h2>
    <div class="stops" id="stops"></div>
  </section>
  <div class="panels">
    <section class="wood quest-sign" id="detail" aria-live="polite"></section>
    <div class="rail">
      <section class="card"><h2>🏆 Tu avance</h2><div class="stats">
        <div class="stat"><span>Misiones</span><strong id="total">0</strong></div>
        <div class="stat"><span>Ganadas</span><strong id="done">0</strong></div>
        <div class="stat"><span>Por ganar</span><strong id="pending">0</strong></div>
        <div class="stat"><span>Estudio</span><strong id="minutes">0 min</strong></div>
        <div class="stat"><span>Sesiones</span><strong id="sessions">0</strong></div>
        <div class="stat"><span>Progreso</span><strong id="percent">0%</strong></div>
      </div></section>
      <section class="card grade-goal"><h2>🎯 Tu meta</h2><div class="grade-summary" id="gradeSummary" aria-live="polite"></div>
        <form id="goalForm"><label for="subjectGoal">🎯 Meta / 5<input id="subjectGoal" type="number" min="0.1" max="5" step="0.1" required placeholder="4,0" aria-label="Meta de promedio entre 0,1 y 5"></label><button class="btn accent" type="submit">Guardar</button></form>
        <button class="btn gray" type="button" id="clearGoal">Quitar meta</button>
      </section>
      <section class="card"><h2>🎖️ Insignias</h2><div class="badges" id="badges"></div></section>
      <section class="card chest"><button type="button" id="chest" aria-label="Cofre del tesoro">🎁</button><p id="chestTxt"></p></section>
    </div>
  </div>
</main>
<dialog id="taskDialog"><form method="dialog" id="dialogForm">
  <h2>✨ Nueva misión</h2>
  <label class="field">Nombre<input name="title" maxlength="90" required placeholder="¿Qué reto vas a completar?"></label>
  <label class="field">Enunciado o detalles (opcional)<textarea name="description" maxlength="1500" rows="3" placeholder="Agrega las instrucciones, ejercicios o tema de la tarea"></textarea></label>
  <label class="field">Fecha límite<input name="due" type="date"></label>
  <label class="field">Dificultad<select name="priority"><option value="alta">Alta ⭐⭐⭐</option><option value="media" selected>Media ⭐⭐</option><option value="baja">Baja ⭐</option></select></label>
  <div class="actions"><button class="btn gray" value="cancel">Cancelar</button><button class="btn accent" id="saveDialog" value="default">Crear misión</button></div>
</form></dialog>
<dialog id="levelDialog"><div class="center"><div class="big">🎉</div><h2>¡Subiste al nivel <span id="newLevel"></span>!</h2><p>El zorro está orgulloso de ti.</p><form method="dialog"><button class="btn orange">¡Genial!</button></form></div></dialog>
<div class="toast" id="toast" role="status" hidden></div>`);

/* ===== B. DATOS ===== */
const Store = {
  read(k, d){ try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } },
  write(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const user = Store.read("studyPlayUser", null);
const owner = (user?.email || user?.nombre || "guest").toLowerCase();
const KEYS = { tasks:`studyPlayTasks:${M.slug}:${owner}`, study:`studyPlayStudy:${M.slug}:${owner}`, chest:`studyPlayChest:${M.slug}:${owner}`, goal:`studyPlayGoal:${M.slug}:${owner}` };
const savedTasks = Store.read(KEYS.tasks, null);
const state = { tasks:savedTasks ?? M.seed, sel:null, chestOpened:Store.read(KEYS.chest, false), goal:Store.read(KEYS.goal, null) };
if (savedTasks === null) Store.write(KEYS.tasks, state.tasks);

/* ===== C. REGLAS DEL JUEGO ===== */
const XP = { alta:60, media:40, baja:25 }, STARS = { alta:3, media:2, baja:1 };
const iconFor = t => M.icons[t.subject] || M.icon;
const needFor = lvl => 100 + (lvl - 1) * 50;
const minutes = () => Number(Store.read(KEYS.study, {}).minutes) || 0;
const doneCount = () => state.tasks.filter(t => t.completed).length;
const totalXP = () => state.tasks.filter(t => t.completed).reduce((s, t) => s + (XP[t.priority] || 0), 0) + minutes() * 2;
const coins = () => doneCount() * 10 + Math.floor(minutes() / 5) + (state.chestOpened ? 50 : 0);
const streakDays = () => Number(user?.racha) || 0;
function levelInfo(xp){ let lv = 1; while (xp >= needFor(lv)) { xp -= needFor(lv); lv++; } return { lv, into:xp, need:needFor(lv) }; }
const BADGES = [
  ["🥇","Primera misión", s => s.done >= 1],
  ["🔥","Racha de 3 días", s => s.streak >= 3],
  ["🗺️","Mitad del camino", s => s.total && s.done * 2 >= s.total],
  ["⏱","30 min de estudio", s => s.min >= 30],
  ["🚀","Nivel 3", s => s.lv >= 3],
  [M.crown,"Isla completada", s => s.total && s.done === s.total]
];
let knownBadges = null;

/* ===== D. UTILIDADES Y EFECTOS ===== */
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let toastTimer;
function toast(m){ const t = $("toast"); t.textContent = m; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 2600); }
function floatText(text, x, y){ const f = el("div", "float", text); f.style.left = x + "px"; f.style.top = y + "px"; document.body.appendChild(f); setTimeout(() => f.remove(), 1000); }
function confetti(x, y){
  if (still) return;
  const colors = [M.color, "#ef7b24", "#ffc933", "#4c9e50", "#35b6f0", "#ff6b9a"];
  for (let i = 0; i < 30; i++) {
    const c = el("i", "confetti");
    c.style.cssText = `left:${x}px;top:${y}px;background:${colors[i % 6]};--dx:${Math.random()*320-160}px;--dy:${Math.random()*260-80}px;--rot:${Math.random()*720-360}deg`;
    document.body.appendChild(c); setTimeout(() => c.remove(), 1200);
  }
}
function hop(){ const m = $("mascot"); m.classList.remove("hop"); void m.offsetWidth; m.classList.add("hop"); }

/* ===== E. RENDER ===== */
const isValidGrade = grade => grade !== null && grade !== undefined && grade !== "" && Number.isFinite(Number(grade)) && Number(grade) >= 0 && Number(grade) <= 5;
function renderGradeSummary(){
  const grades = state.tasks
    .filter(task => task.completed && isValidGrade(task.teacherGrade))
    .map(task => Number(task.teacherGrade));
  const average = grades.length ? grades.reduce((sum, grade) => sum + grade, 0) / grades.length : null;
  const goal = isValidGrade(state.goal) && Number(state.goal) > 0 ? Number(state.goal) : null;
  const summary = $("gradeSummary"); summary.replaceChildren();
  const metrics = el("div", "grade-metrics");
  const realMetric = el("div", "grade-metric");
  realMetric.append(el("span", "", "📊 NOTA DOCENTE"), el("strong", "", average === null ? "— / 5" : `${average.toFixed(1)} / 5`));
  const goalMetric = el("div", "grade-metric");
  goalMetric.append(el("span", "", "🎯 META"), el("strong", "", goal === null ? "— / 5" : `${goal.toFixed(1)} / 5`));
  metrics.append(realMetric, goalMetric);
  summary.appendChild(metrics);
  summary.appendChild(el("span", "grade-meta-note", `${grades.length} ${grades.length === 1 ? "misión revisada" : "misiones revisadas"}${goal ? average === null ? " · espera la nota del docente" : average >= goal ? " · ¡meta alcanzada! 🎉" : ` · faltan ${(goal - average).toFixed(1)}` : " · fija una meta"}`));
  if (goal) {
    const track = el("div", "grade-track"), fill = el("div", "grade-fill");
    const progress = average === null ? 0 : Math.min(100, average / goal * 100);
    fill.style.width = `${progress}%`;
    track.setAttribute("role", "progressbar"); track.setAttribute("aria-label", "Progreso del promedio real hacia la meta");
    track.setAttribute("aria-valuenow", String(Math.round(progress))); track.setAttribute("aria-valuemin", "0"); track.setAttribute("aria-valuemax", "100");
    track.appendChild(fill); summary.appendChild(track);
  }
}
function renderStops(){
  const box = $("stops"); box.replaceChildren();
  const next = state.tasks.findIndex(t => !t.completed);
  if (!state.tasks.length) box.appendChild(el("p", "say", "La isla está vacía. ¡Crea tu primera misión!"));
  state.tasks.forEach((t, i) => {
    const b = el("button", `stop${t.completed ? " done" : i === next ? " next" : ""}${t.fresh ? " entering" : ""}`); delete t.fresh;
    b.type = "button"; b.setAttribute("aria-pressed", String(t.id === state.sel)); b.setAttribute("aria-label", `${t.title}${t.completed ? ", completada" : ""}`);
    b.append(el("span", "stars", "⭐".repeat(STARS[t.priority] || 1)), el("span", "orb", t.completed ? "⭐" : iconFor(t)), el("span", "label", t.title));
    b.addEventListener("click", () => { state.sel = t.id; renderStops(); renderDetail(); });
    box.appendChild(b);
  });
}
function renderDetail(){
  const box = $("detail"); box.replaceChildren();
  const t = state.tasks.find(x => x.id === state.sel);
  if (!t) { box.appendChild(el("h2", "", "Elige una misión en el mapa 👆")); return; }
  const row = el("div", "row"), info = el("div");
  info.append(el("h2", "", t.title), el("span", "quest-topic", `📚 Tema: ${t.subject}`));
  row.append(el("div", "big", t.completed ? "✅" : iconFor(t)), info);
  const description = el("div", "quest-description");
  description.appendChild(el("strong", "", "📝 Enunciado de la misión"));
  description.appendChild(el("p", "", t.description || "No hay detalles adicionales. Puedes pedirle al mentor que te explique el tema paso a paso."));
  const date = t.due ? new Intl.DateTimeFormat(window.StudyPlayI18n?.locale || "es", { day:"numeric", month:"short" }).format(new Date(`${t.due}T12:00:00`)) : "Sin fecha";
  const tags = el("div", "tags");
  ["⭐".repeat(STARS[t.priority] || 1), `📅 ${date}`, `+${XP[t.priority] || 0} XP`, "+10 🪙"].forEach(x => tags.appendChild(el("span", "tag", x)));
  const go = el("button", `btn ${t.completed ? "gray" : "green"}`, t.completed ? "↩ Volver a intentar" : "⭐ ¡Misión cumplida!"); go.type = "button";
  go.addEventListener("click", e => toggle(t, e));
  const mentor = el("a", "btn accent", "✨ Explicar con mi mentor");
  mentor.href = `chat_mentor.html?materia=${encodeURIComponent(M.slug)}&tarea=${encodeURIComponent(t.id)}&iniciar=explicacion`;
  const actions = el("div", "quest-actions");
  actions.append(mentor, go);
const gradePanel = el("section", "grade-entry");
gradePanel.appendChild(el("h3", "", "⭐ Mi autoevaluación"));
const gradeForm = el("form");
const gradeLabel = el("label", "", "Mi nota / 5");
const gradeInput = document.createElement("input");
gradeInput.type = "number"; gradeInput.min = "0"; gradeInput.max = "5"; gradeInput.step = "0.1";
gradeInput.required = true; gradeInput.disabled = !t.completed; gradeInput.value = isValidGrade(t.grade) ? String(t.grade) : "";
gradeInput.placeholder = t.completed ? "Ej. 4,5" : "Al entregar";
gradeInput.setAttribute("aria-label", "Autoevaluación de 0 a 5");
gradeLabel.appendChild(gradeInput);
const saveGrade = el("button", "btn accent", "Guardar"); saveGrade.type = "submit"; saveGrade.disabled = !t.completed;
gradeForm.append(gradeLabel, saveGrade);
gradeForm.addEventListener("submit", event => {
  event.preventDefault();
  if (!t.completed) return;
  if (!gradeInput.reportValidity()) return;
  t.grade = Number(gradeInput.value); save(); renderDetail(); renderGradeSummary(); toast("¡Calificación guardada! 📘");
});
gradePanel.appendChild(gradeForm);
if (t.completed) {
  const review = el("section", "teacher-review");
  review.setAttribute("aria-label", `Entrega y revisión docente de ${t.title}`);
  review.appendChild(el("h3", "", "📋 Entrega y revisión docente"));
  review.appendChild(el("p", "", t.deliveryConfirmed
    ? "✅ Entrega confirmada"
    : "⏳ Entrega guardada; confirmación del servidor pendiente"));
  if (t.reviewStatus === "correct" || t.reviewStatus === "incorrect") {
    review.appendChild(el("p", "", t.reviewStatus === "correct"
      ? "✅ Revisión docente: correcta"
      : "↩ Revisión docente: requiere corrección"));
    if (isValidGrade(t.teacherGrade)) {
      review.appendChild(el("p", "teacher-grade", `Nota oficial del docente: ${Number(t.teacherGrade).toFixed(1)} / 5`));
    }
    if (t.teacherComment) {
      review.appendChild(el("p", "teacher-comment", `Observación: ${t.teacherComment}`));
    } else {
      review.appendChild(el("p", "", "El docente no registró una observación."));
    }
  } else {
    review.appendChild(el("p", "", "La revisión docente está pendiente."));
  }
  box.append(row, description, tags, actions, gradePanel, review);
} else {
  box.append(row, description, tags, actions, gradePanel);
}
}
function renderStats(){
  const total = state.tasks.length, done = doneCount(), pct = total ? Math.round(done / total * 100) : 0, min = minutes();
  const { lv, into, need } = levelInfo(totalXP());
  $("ring").style.setProperty("--p", pct + "%"); $("ring").setAttribute("aria-label", `Progreso de misiones: ${done} de ${total} completadas, ${pct}%`); $("ringLabel").textContent = `${done} de ${total} · ${pct}%`;
  $("levelTxt").textContent = `Nivel ${lv}`; $("xpTxt").textContent = `${into} / ${need} XP`; $("xpFill").style.width = Math.round(into / need * 100) + "%";
  $("say").textContent = !total ? "Crea una misión para jugar." : done === total ? M.says.win : done === 0 ? M.says.start : total - done === 1 ? "¡Solo falta una misión!" : M.says.mid;
  $("total").textContent = total; $("done").textContent = done; $("pending").textContent = total - done; $("percent").textContent = pct + "%";
  $("minutes").textContent = min >= 60 ? `${(min / 60).toFixed(1)} h` : `${min} min`;
  $("sessions").textContent = (Store.read(KEYS.study, {}).sessions || []).length;
  $("coins").textContent = coins();
  const s = { done, total, min, lv, streak:streakDays() }, got = new Set(), bx = $("badges"); bx.replaceChildren();
  BADGES.forEach(([icon, name, test]) => {
    const ok = Boolean(test(s)); if (ok) got.add(name);
    const b = el("div", `badge${ok ? "" : " lock"}`); b.append(el("b", "", icon), el("span", "", name)); bx.appendChild(b);
  });
  if (knownBadges) got.forEach(n => { if (!knownBadges.has(n)) toast(`🎖️ Nueva insignia: ${n}`); });
  knownBadges = got;
  const ready = total > 0 && done === total, c = $("chest");
  c.disabled = !ready || state.chestOpened; c.classList.toggle("ready", ready && !state.chestOpened);
  c.textContent = state.chestOpened ? "🪙" : M.chest;
  $("chestTxt").textContent = state.chestOpened ? "¡Cofre abierto! Ganaste 50 monedas." : ready ? "¡El cofre está listo! Ábrelo." : "Completa todas las misiones para abrir el cofre del tesoro.";
  return lv;
}
function render(){
  if (!state.tasks.some(t => t.id === state.sel)) state.sel = (state.tasks.find(t => !t.completed) || state.tasks[0])?.id ?? null;
  renderStops(); renderDetail(); renderGradeSummary(); return renderStats();
}

/* ===== F. ACCIONES Y EVENTOS ===== */
let syncQueue = Promise.resolve();
const save = () => {
  Store.write(KEYS.tasks, state.tasks);
  if (user?.role !== "student") return;
  syncQueue = syncQueue.then(async () => {
    const syncedTasks = await window.StudyPlayTaskSync(M.slug, state.tasks);
    if (!syncedTasks) return;
    state.tasks = syncedTasks;
    Store.write(KEYS.tasks, state.tasks);
    renderDetail();
    renderGradeSummary();
  }).catch(error => toast(`Se guardó en este navegador, pero falló la sincronización: ${error.message}`));
};
let reviewRefreshInProgress = false;
let reviewRefreshErrorShown = false;
async function refreshTeacherReviews(){
  if (user?.role !== "student" || document.visibilityState !== "visible" || reviewRefreshInProgress) return;
  reviewRefreshInProgress = true;
  try {
    const syncedTasks = await window.StudyPlayTaskRefreshReviews(M.slug, state.tasks);
    if (!syncedTasks) return;
    const previousTasks = new Map(state.tasks.map(task => [task.id, task]));
    const changed = syncedTasks.some(task => {
      const previous = previousTasks.get(task.id);
      return previous && (task.reviewStatus !== previous.reviewStatus
        || task.teacherGrade !== previous.teacherGrade
        || task.teacherComment !== previous.teacherComment
        || task.reviewedAt !== previous.reviewedAt
        || task.deliveryConfirmed !== previous.deliveryConfirmed);
    });
    if (changed) {
      state.tasks = syncedTasks;
      Store.write(KEYS.tasks, state.tasks);
      renderDetail();
      renderGradeSummary();
    }
    reviewRefreshErrorShown = false;
  } catch (error) {
    console.error("No se pudo actualizar la revisión docente:", error);
    if (!reviewRefreshErrorShown) {
      toast(`No se pudo actualizar la revisión docente: ${error.message}`);
      reviewRefreshErrorShown = true;
    }
  } finally {
    reviewRefreshInProgress = false;
  }
}
function toggle(task, e){
  const before = levelInfo(totalXP()).lv;
  task.completed = !task.completed;
  if (task.completed) {
    const today = new Date();
    task.completedAt = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
  } else {
    delete task.completedAt;
    delete task.trimester;
  }
  save();
  if (task.completed) {
    const r = e.currentTarget.getBoundingClientRect();
    confetti(r.left + r.width / 2, r.top); floatText(`+${XP[task.priority] || 0} XP  +10 🪙`, r.left + 10, r.top - 8); hop();
  }
  const after = render();
  if (after > before) { $("newLevel").textContent = after; $("levelDialog").showModal(); }
}
function addTask({ title, description, due, priority }){
  const clean = String(title).trim(); if (!clean) return;
  const t = { id:crypto.randomUUID(), title:clean, description:String(description || "").trim(), subject:M.name, due:due || "", priority, completed:false, fresh:true };
  state.tasks.unshift(t); state.sel = t.id; save(); render(); toast("¡Nueva parada en el mapa! 🎯"); hop();
}
const dlg = $("taskDialog");
$("openDialog").addEventListener("click", () => dlg.showModal());
$("dialogForm").addEventListener("submit", e => {
  if (e.submitter?.id !== "saveDialog") return;
  e.preventDefault(); const d = new FormData(e.currentTarget);
  addTask({ title:d.get("title"), description:d.get("description"), due:d.get("due"), priority:d.get("priority") }); e.currentTarget.reset(); dlg.close();
});
const poke = () => { hop(); $("say").textContent = M.says.poke[Math.floor(Math.random() * M.says.poke.length)]; };
$("mascot").addEventListener("click", poke);
$("mascot").addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); poke(); } });
$("chest").addEventListener("click", e => {
  state.chestOpened = true; Store.write(KEYS.chest, true);
  const r = e.currentTarget.getBoundingClientRect(); confetti(r.left + 40, r.top); floatText("+50 🪙", r.left, r.top - 10); render();
});
const goalInput = $("subjectGoal");
goalInput.value = isValidGrade(state.goal) && Number(state.goal) > 0 ? String(state.goal) : "";
$("goalForm").addEventListener("submit", event => {
  event.preventDefault();
  if (!goalInput.reportValidity()) return;
  state.goal = Number(goalInput.value); Store.write(KEYS.goal, state.goal); renderGradeSummary(); toast("¡Meta de la materia guardada! 🎯");
});
$("clearGoal").addEventListener("click", () => {
  state.goal = null; goalInput.value = ""; localStorage.removeItem(KEYS.goal); renderGradeSummary(); toast("Meta eliminada.");
});
async function loadServerTasks() {
  const serverTasks = await window.StudyPlayTaskLoad(M.slug);
  if (!serverTasks) return;
  state.tasks = serverTasks;
  Store.write(KEYS.tasks, state.tasks);
  render();
  renderGradeSummary();
}
loadServerTasks().catch(error => toast(`No se pudieron cargar tus misiones: ${error.message}`));
window.addEventListener("focus", refreshTeacherReviews);
document.addEventListener("visibilitychange", refreshTeacherReviews);
window.setInterval(refreshTeacherReviews, 15000);
window.addEventListener("storage", event => {
  if (event.key === KEYS.study) renderStats();
  else if (event.key === KEYS.tasks) { state.tasks = Store.read(KEYS.tasks, M.seed); render(); }
  else if (event.key === KEYS.goal) { state.goal = Store.read(KEYS.goal, null); goalInput.value = isValidGrade(state.goal) && Number(state.goal) > 0 ? String(state.goal) : ""; renderGradeSummary(); }
});

/* ===== G. INICIO ===== */
const s = streakDays();
$("streak").textContent = `🔥 ${s} ${s === 1 ? "día" : "días"}`;
if (user?.nombre) $("avatar").textContent = user.nombre.trim().charAt(0).toUpperCase();
render();
})();
