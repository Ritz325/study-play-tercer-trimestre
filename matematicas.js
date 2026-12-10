const Store = {
      read(key, fallback) { try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch { return fallback; } },
      write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
    };
    const user = Store.read("studyPlayUser", null);
    const owner = (user?.email || user?.nombre || "guest").toLowerCase();
    const KEYS = { tasks: `studyPlayTasks:matematicas:${owner}`, study: `studyPlayStudy:matematicas:${owner}`, chest: `studyPlayChest:matematicas:${owner}`, goal: `studyPlayGoal:matematicas:${owner}` };
    const SEED = [];
    const savedTasks = Store.read(KEYS.tasks, null);
    const state = { tasks: savedTasks ?? SEED, selected: null, chestOpened: Store.read(KEYS.chest, false), goal: Store.read(KEYS.goal, null) };
    if (savedTasks === null) Store.write(KEYS.tasks, state.tasks);
    const XP = { alta: 60, media: 40, baja: 25 };
    const STARS = { alta: 3, media: 2, baja: 1 };
    const ICONS = { "Álgebra": "🧮", "Cálculo": "📈", "Aritmética": "➗", "Geometría": "📐" };
    const $ = id => document.getElementById(id);
    const el = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = text; return node; };
    const iconFor = task => ICONS[task.subject] || "🔢";
    const needFor = level => 100 + (level - 1) * 50;
    const minutes = () => Number(Store.read(KEYS.study, {}).minutes) || 0;
    const doneCount = () => state.tasks.filter(task => task.completed).length;
    const totalXP = () => state.tasks.filter(task => task.completed).reduce((sum, task) => sum + (XP[task.priority] || 0), 0) + minutes() * 2;
    const coins = () => doneCount() * 10 + Math.floor(minutes() / 5) + (state.chestOpened ? 50 : 0);
    function levelInfo(xp) { let level = 1; while (xp >= needFor(level)) { xp -= needFor(level); level++; } return { level, into: xp, need: needFor(level) }; }
    const streakDays = () => Number(user?.racha) || 0;
    const BADGES = [
      ["🥇", "Primera misión", stats => stats.done >= 1],
      ["🔥", "Racha de 3 días", stats => stats.streak >= 3],
      ["🗺️", "Mitad del camino", stats => stats.total && stats.done * 2 >= stats.total],
      ["⏱", "30 min de estudio", stats => stats.minutes >= 30],
      ["🚀", "Nivel 3", stats => stats.level >= 3],
      ["👑", "Isla completada", stats => stats.total && stats.done === stats.total]
    ];
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let knownBadges = null;
    let toastTimer;

    function toast(message) { const node = $("toast"); node.textContent = message; node.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { node.hidden = true; }, 2600); }
    function floatText(text, x, y) { const node = el("div", "float", text); node.style.left = `${x}px`; node.style.top = `${y}px`; document.body.appendChild(node); setTimeout(() => node.remove(), 1000); }
    function confetti(x, y) {
      if (reducedMotion) return;
      const colors = ["#ef7b24", "#ffc933", "#2fbf7a", "#3358d6", "#35b6f0", "#ff6b9a"];
      for (let index = 0; index < 30; index++) {
        const piece = el("i", "confetti");
        piece.style.cssText = `left:${x}px;top:${y}px;background:${colors[index % colors.length]};--dx:${Math.random() * 320 - 160}px;--dy:${Math.random() * 260 - 80}px;--rot:${Math.random() * 720 - 360}deg`;
        document.body.appendChild(piece);
        setTimeout(() => piece.remove(), 1200);
      }
    }
    function hop() { const mascot = $("mascot"); mascot.classList.remove("hop"); void mascot.offsetWidth; mascot.classList.add("hop"); }
    let syncQueue = Promise.resolve();
    function saveTasks() {
      Store.write(KEYS.tasks, state.tasks);
      if (user?.role !== "student") return;
      syncQueue = syncQueue.then(async () => {
        const syncedTasks = await window.StudyPlayTaskSync("matematicas", state.tasks);
        if (!syncedTasks) return;
        state.tasks = syncedTasks;
        Store.write(KEYS.tasks, state.tasks);
        renderDetail();
        renderGradeSummary();
      }).catch(error => toast(`Se guardó en este navegador, pero falló la sincronización: ${error.message}`));
    }

    let reviewRefreshInProgress = false;
    let reviewRefreshErrorShown = false;
    async function refreshTeacherReviews() {
      if (user?.role !== "student" || document.visibilityState !== "visible" || reviewRefreshInProgress) return;
      reviewRefreshInProgress = true;
      try {
        const syncedTasks = await window.StudyPlayTaskRefreshReviews("matematicas", state.tasks);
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

    function renderStops() {
      const container = $("stops");
      container.replaceChildren();
      const next = state.tasks.findIndex(task => !task.completed);
      if (!state.tasks.length) container.appendChild(el("p", "say", "La isla está vacía. ¡Crea tu primera misión!"));
      state.tasks.forEach((task, index) => {
        const stop = el("button", `stop${task.completed ? " done" : index === next ? " next" : ""}${task.fresh ? " entering" : ""}`);
        delete task.fresh;
        stop.type = "button";
        stop.setAttribute("aria-pressed", String(task.id === state.selected));
        stop.setAttribute("aria-label", `${task.title}${task.completed ? ", completada" : ""}`);
        stop.append(el("span", "stars", "⭐".repeat(STARS[task.priority] || 1)), el("span", "orb", task.completed ? "⭐" : iconFor(task)), el("span", "label", task.title));
        stop.addEventListener("click", () => { state.selected = task.id; renderStops(); renderDetail(); });
        container.appendChild(stop);
      });
    }
    const isValidGrade = grade => grade !== null && grade !== undefined && grade !== "" && Number.isFinite(Number(grade)) && Number(grade) >= 0 && Number(grade) <= 5;
    function renderGradeSummary() {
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
    function renderDetail() {
      const container = $("detail");
      container.replaceChildren();
      const task = state.tasks.find(item => item.id === state.selected);
      if (!task) { container.appendChild(el("h2", "", "Elige una misión en el mapa 👆")); return; }
      const row = el("div", "row"), info = el("div");
      info.append(el("h2", "", task.title), el("span", "quest-topic", `📚 Tema: ${task.subject}`));
      row.append(el("div", "big", task.completed ? "✅" : iconFor(task)), info);
      const description = el("div", "quest-description");
      description.appendChild(el("strong", "", "📝 Enunciado de la misión"));
      description.appendChild(el("p", "", task.description || "No hay detalles adicionales. Puedes pedirle al mentor que te explique el tema paso a paso."));
      const tags = el("div", "tags");
      const date = task.due ? new Intl.DateTimeFormat(window.StudyPlayI18n?.locale || "es", { day: "numeric", month: "short" }).format(new Date(`${task.due}T12:00:00`)) : "Sin fecha";
      [`⭐`.repeat(STARS[task.priority] || 1), `📅 ${date}`, `+${XP[task.priority] || 0} XP`, "+10 🪙"].forEach(text => tags.appendChild(el("span", "tag", text)));
      const action = el("button", `btn ${task.completed ? "gray" : "green"}`, task.completed ? "↩ Volver a intentar" : "⭐ ¡Misión cumplida!");
      action.type = "button";
      action.addEventListener("click", event => toggle(task, event));
      const mentor = el("a", "primary-button", "✨ Explicar con mi mentor");
      mentor.href = `chat_mentor.html?materia=matematicas&tarea=${encodeURIComponent(task.id)}&iniciar=explicacion`;
      const actions = el("div", "quest-actions");
      actions.append(mentor, action);
      const gradePanel = el("section", "grade-entry");
      gradePanel.appendChild(el("h3", "", "⭐ Mi autoevaluación"));
      const gradeForm = el("form"), gradeLabel = el("label", "", "Mi nota / 5"), gradeInput = document.createElement("input");
      gradeInput.type = "number"; gradeInput.min = "0"; gradeInput.max = "5"; gradeInput.step = "0.1";
      gradeInput.required = true; gradeInput.disabled = !task.completed; gradeInput.value = isValidGrade(task.grade) ? String(task.grade) : "";
      gradeInput.placeholder = task.completed ? "Ej. 4,5" : "Al entregar";
      gradeInput.setAttribute("aria-label", "Autoevaluación de 0 a 5");
      gradeLabel.appendChild(gradeInput);
      const saveGrade = el("button", "primary-button", "Guardar"); saveGrade.type = "submit"; saveGrade.disabled = !task.completed;
      gradeForm.append(gradeLabel, saveGrade);
      gradeForm.addEventListener("submit", event => {
        event.preventDefault();
        if (!task.completed) return;
        if (!gradeInput.reportValidity()) return;
        task.grade = Number(gradeInput.value); saveTasks(); renderDetail(); renderGradeSummary(); toast("¡Calificación guardada! 📘");
      });
      gradePanel.appendChild(gradeForm);
      if (task.completed) {
        const review = el("section", "teacher-review");
        review.setAttribute("aria-label", `Entrega y revisión docente de ${task.title}`);
        review.appendChild(el("h3", "", "📋 Entrega y revisión docente"));
        review.appendChild(el("p", "", task.deliveryConfirmed
          ? "✅ Entrega confirmada"
          : "⏳ Entrega guardada; confirmación del servidor pendiente"));
        if (task.reviewStatus === "correct" || task.reviewStatus === "incorrect") {
          review.appendChild(el("p", "", task.reviewStatus === "correct"
            ? "✅ Revisión docente: correcta"
            : "↩ Revisión docente: requiere corrección"));
          if (isValidGrade(task.teacherGrade)) {
            review.appendChild(el("p", "teacher-grade", `Nota oficial del docente: ${Number(task.teacherGrade).toFixed(1)} / 5`));
          }
          if (task.teacherComment) {
            review.appendChild(el("p", "teacher-comment", `Observación: ${task.teacherComment}`));
          } else {
            review.appendChild(el("p", "", "El docente no registró una observación."));
          }
        } else {
          review.appendChild(el("p", "", "La revisión docente está pendiente."));
        }
        container.append(row, description, tags, actions, gradePanel, review);
      } else {
        container.append(row, description, tags, actions, gradePanel);
      }
    }
    function renderStats() {
      const total = state.tasks.length, done = doneCount(), percent = total ? Math.round(done / total * 100) : 0, studied = minutes();
      const { level, into, need } = levelInfo(totalXP());
      $("ring").style.setProperty("--p", `${percent}%`);
      $("ring").setAttribute("aria-label", `Progreso de misiones: ${done} de ${total} completadas, ${percent}%`);
      $("ringLabel").textContent = `${done} de ${total} · ${percent}%`;
      $("levelTxt").textContent = `Nivel ${level}`;
      $("xpTxt").textContent = `${into} / ${need} XP`;
      $("xpFill").style.width = `${Math.round(into / need * 100)}%`;
      $("say").textContent = !total ? "Crea una misión para jugar." : done === total ? "¡Conquistaste la isla! 🏆" : done === 0 ? "¡Vamos! Toca la primera parada." : total - done === 1 ? "¡Solo falta una misión!" : "¡Vas genial, sigue avanzando!";
      $("total").textContent = total;
      $("done").textContent = done;
      $("pending").textContent = total - done;
      $("percent").textContent = `${percent}%`;
      $("minutes").textContent = studied >= 60 ? `${(studied / 60).toFixed(1)} h` : `${studied} min`;
      $("sessions").textContent = (Store.read(KEYS.study, {}).sessions || []).length;
      $("coins").textContent = coins();
      const stats = { done, total, minutes: studied, level, streak: streakDays() }, unlocked = new Set();
      const badges = $("badges");
      badges.replaceChildren();
      BADGES.forEach(([icon, name, test]) => {
        const isUnlocked = Boolean(test(stats));
        if (isUnlocked) unlocked.add(name);
        const badge = el("div", `badge${isUnlocked ? "" : " lock"}`);
        badge.append(el("b", "", icon), el("span", "", name));
        badges.appendChild(badge);
      });
      if (knownBadges) unlocked.forEach(name => { if (!knownBadges.has(name)) toast(`🎖️ Nueva insignia: ${name}`); });
      knownBadges = unlocked;
      const ready = total > 0 && done === total, chest = $("chest");
      chest.disabled = !ready || state.chestOpened;
      chest.classList.toggle("ready", ready && !state.chestOpened);
      chest.textContent = state.chestOpened ? "🪙" : "🎁";
      $("chestTxt").textContent = state.chestOpened ? "¡Cofre abierto! Ganaste 50 monedas." : ready ? "¡El cofre está listo! Ábrelo." : "Completa todas las misiones para abrir el cofre del tesoro.";
      return level;
    }
    function render() {
      if (!state.tasks.some(task => task.id === state.selected)) state.selected = (state.tasks.find(task => !task.completed) || state.tasks[0])?.id ?? null;
      renderStops();
      renderDetail();
      renderGradeSummary();
      return renderStats();
    }
    function toggle(task, event) {
      const previousLevel = levelInfo(totalXP()).level;
      task.completed = !task.completed;
      if (task.completed) {
        const today = new Date();
        task.completedAt = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
      } else {
        delete task.completedAt;
        delete task.trimester;
      }
      saveTasks();
      if (task.completed) {
        const bounds = event.currentTarget.getBoundingClientRect();
        confetti(bounds.left + bounds.width / 2, bounds.top);
        floatText(`+${XP[task.priority] || 0} XP  +10 🪙`, bounds.left + 10, bounds.top - 8);
        hop();
      }
      const nextLevel = render();
      if (nextLevel > previousLevel) { $("newLevel").textContent = nextLevel; $("levelDialog").showModal(); }
    }
    function addTask({ title, description, due, priority }) {
      const cleanTitle = String(title).trim();
      if (!cleanTitle) return;
      const task = { id: crypto.randomUUID(), title: cleanTitle, description: String(description || "").trim(), subject: "Matemáticas", due: due || "", priority, completed: false, fresh: true };
      state.tasks.unshift(task);
      state.selected = task.id;
      saveTasks();
      toast("¡Nueva parada en el mapa! 🎯");
      hop();
    }

    const dialog = $("taskDialog");
    $("openDialog").addEventListener("click", () => dialog.showModal());
    $("dialogForm").addEventListener("submit", event => {
      if (event.submitter?.id !== "saveDialog") return;
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      addTask({ title: data.get("title"), description: data.get("description"), due: data.get("due"), priority: data.get("priority") });
      event.currentTarget.reset();
      dialog.close();
    });
    function poke() { hop(); $("say").textContent = ["¡Tú puedes!", "¡Las mates son un juego!", "¡Uno más y subes de nivel!"][Math.floor(Math.random() * 3)]; }
    $("mascot").addEventListener("click", poke);
    $("mascot").addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); poke(); } });
    $("streak").textContent = `🔥 ${streakDays()} ${streakDays() === 1 ? "día" : "días"}`;
    if (user?.nombre) $("avatar").textContent = user.nombre.trim().charAt(0).toUpperCase();
    $("chest").addEventListener("click", event => {
      state.chestOpened = true;
      Store.write(KEYS.chest, true);
      const bounds = event.currentTarget.getBoundingClientRect();
      confetti(bounds.left + 40, bounds.top);
      floatText("+50 🪙", bounds.left, bounds.top - 10);
      render();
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
      const serverTasks = await window.StudyPlayTaskLoad("matematicas");
      if (!serverTasks) return;
      state.tasks = serverTasks;
      state.selected = null;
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
      else if (event.key === KEYS.tasks) { state.tasks = Store.read(KEYS.tasks, SEED); render(); }
      else if (event.key === KEYS.goal) { state.goal = Store.read(KEYS.goal, null); goalInput.value = isValidGrade(state.goal) && Number(state.goal) > 0 ? String(state.goal) : ""; renderGradeSummary(); }
    });
