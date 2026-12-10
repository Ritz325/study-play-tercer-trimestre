const content = document.getElementById("profileContent");
    let user = null;
    try { user = JSON.parse(localStorage.getItem("studyPlayUser") || "null"); } catch { user = null; }

    if (user?.role === "teacher") {
      location.replace("perfil_docente.html");
    } else if (!user || !user.nombre) {
      content.innerHTML = '<main id="main-content"><section class="empty"><h1>Sin sesión activa</h1><p>Inicia sesión para ver tu perfil.</p><a href="login.html">Iniciar sesión</a></section></main>';
    } else {
      const level = Number(user.nivel) || 1;
      const xp = Math.min(100, Math.max(0, Number(user.xp) || 0));
      const filled = Math.floor(xp / 20);
      const mentors = { "panda-zen": "Panda Zen", "zorro-spark": "Zorro Spark", "gata-luna": "Gata Luna", "tortuga-sage": "Tortuga Sage" };
      let pickedMentor = mentors[user.mentorId] ? user.mentorId : "";
      const owner = (user.email || user.nombre || "guest").toLowerCase();
      const subjects = [
        ["espanol", "Español"],
        ["ciencias", "Ciencias Naturales"],
        ["matematicas", "Matemáticas"]
      ];
      const readStored = (key, fallback) => {
        try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch { return fallback; }
      };
      const taskGroups = subjects.map(([id]) => {
        const tasks = readStored(`studyPlayTasks:${id}:${owner}`, []);
        return Array.isArray(tasks) ? tasks : [];
      });
      const isValidGrade = grade => typeof grade === "number" && Number.isFinite(grade) && grade >= 0 && grade <= 5;
      const taskGrade = task => task.teacherGrade ?? task.grade;
      const subjectGradeStats = subjects.map(([id, name], index) => {
        const gradedTasks = taskGroups[index].filter(task => task.completed && isValidGrade(taskGrade(task)));
        const average = gradedTasks.length ? gradedTasks.reduce((total, task) => total + taskGrade(task), 0) / gradedTasks.length : null;
        const savedGoal = readStored(`studyPlayGoal:${id}:${owner}`, null);
        const goal = isValidGrade(savedGoal) && savedGoal > 0 ? savedGoal : null;
        return { id, name, average, goal, gradedCount: gradedTasks.length, percent: average !== null && goal ? Math.min(100, average / goal * 100) : 0 };
      });
      const studyRecords = subjects.map(([id]) => readStored(`studyPlayStudy:${id}:${owner}`, {}));
      const totalTasks = taskGroups.reduce((total, tasks) => total + tasks.length, 0);
      const completedTasks = taskGroups.reduce((total, tasks) => total + tasks.filter(task => task.completed).length, 0);
      const totalMinutes = studyRecords.reduce((total, record) => total + Math.max(0, Number(record.minutes) || 0), 0);
      const completedSessions = studyRecords.flatMap(record => Array.isArray(record.sessions) ? record.sessions : []);
      const now = new Date();
      const studyDayKey = value => {
        if (!value) return null;
        const date = new Date(value);
        if (!Number.isFinite(date.getTime())) return null;
        date.setHours(0, 0, 0, 0);
        return date.toISOString().slice(0, 10);
      };
      const studiedDays = new Set(completedSessions.map(session => studyDayKey(session?.date)).filter(Boolean));
      const streakCursor = new Date(now);
      streakCursor.setHours(0, 0, 0, 0);
      if (!studiedDays.has(streakCursor.toISOString().slice(0, 10))) streakCursor.setDate(streakCursor.getDate() - 1);
      let streak = 0;
      while (studiedDays.has(streakCursor.toISOString().slice(0, 10))) {
        streak += 1;
        streakCursor.setDate(streakCursor.getDate() - 1);
      }
      const weekStart = new Date(now);
      weekStart.setHours(0, 0, 0, 0);
      weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
      const weeklyMinutesByDay = Array(7).fill(0);
      completedSessions.forEach(session => {
        const date = new Date(session.date);
        if (!Number.isFinite(date.getTime()) || date < weekStart || date > now) return;
        const dayIndex = (date.getDay() + 6) % 7;
        weeklyMinutesByDay[dayIndex] += Math.max(0, Number(session.minutes) || 0);
      });
      const weeklyMinutes = weeklyMinutesByDay.reduce((total, minutes) => total + minutes, 0);
      const formatStudyTime = minutes => minutes >= 60 ? `${(minutes / 60).toFixed(1)} h` : `${minutes} min`;

      content.innerHTML = `
        <header class="hud">
          <div class="level-ring" data-xp="${xp}" role="img" aria-label="Nivel ${level}, ${xp} de 100 XP"><span><small>Nv</small>${level}</span></div>
          <div class="pill" aria-label="Racha"><span>🔥 ${streak} días</span><i aria-hidden="true">★</i></div>
          <div class="pill" aria-label="Experiencia"><span>${xp} / 100 XP</span><i aria-hidden="true">⚡</i></div>
          <span class="hud-spacer"></span>
          <a class="hud-btn" href="index.html" aria-label="Volver al mapa" title="Volver al mapa">🗺️</a>
          <button class="hud-btn" type="button" id="gear" aria-label="Ir a configuración" title="Configuración">⚙️</button>
        </header>

        <main id="main-content">
        <div class="banner">
          <h1>👋 ¡Hola, <span data-profile-name></span>!</h1>
          <p>Tu aventura va genial · <span data-profile-email></span></p>
        </div>

        <nav class="profile-shortcuts" aria-label="Accesos rápidos del perfil">
          <button class="profile-shortcut" type="button" data-jump="collection">🧙 Mis mentores</button>
          <button class="profile-shortcut" type="button" data-jump="progressPanel">📊 Mi progreso</button>
          <button class="profile-shortcut" type="button" data-jump="gradesPanel">🎯 Calificaciones</button>
          <button class="profile-shortcut" type="button" data-jump="termsPanel">📚 Informe trimestral</button>
          <button class="profile-shortcut" type="button" data-jump="achievementsPanel">🏆 Mis logros</button>
          <button class="profile-shortcut" type="button" data-jump="settingsPanel">⚙️ Ajustes</button>
        </nav>

        <section class="stage" aria-label="Tu mentor y progreso">
          <div class="island">
            <div class="island-ground"><span class="avatar" id="mainAvatar" role="img"></span></div>
            <p class="mentor-name" data-mentor-name></p>
            <div class="tabs" role="group" aria-label="Accesos rápidos">
              <button type="button" aria-label="Ir a mentores" data-tab="mentor">🧙</button>
              <button type="button" aria-label="Ir a mi progreso" data-tab="progress">📊</button>
            </div>
          </div>
          <div class="step-card">
            <div class="step-head"><span>NIVEL ${level}</span><span>${xp}/100 XP</span></div>
            <div class="segments" role="progressbar" aria-label="Experiencia del nivel" aria-valuenow="${xp}" aria-valuemin="0" aria-valuemax="100">
              ${[0,1,2,3,4].map(i => `<span class="${i < filled ? "on" : ""}"></span>`).join("")}
            </div>
            <ul class="checklist">
              <li><span class="tick ${level > 1 ? "ok" : ""}">✓</span>Nivel ${level}</li>
              <li><span class="tick ${streak > 0 ? "ok" : ""}">✓</span>Racha: ${streak} días</li>
              <li><span class="tick ${xp >= 100 ? "ok" : ""}">✓</span>${100 - xp} XP para subir</li>
            </ul>
            <a class="go" href="index.html">Seguir aventura</a>
          </div>
        </section>

        <div class="divider"></div>

        <div class="gold">
          <div class="section-title"><h2>🧙 Mis mentores</h2><span class="chip" id="mentorHint" aria-live="polite">Elige tu guía</span></div>
          <div class="collection" id="collection">
            ${Object.entries(mentors).map(([id, name]) => `
              <button type="button" class="card" data-mentor="${id}" aria-pressed="${id === pickedMentor}">
                <span class="thumb ${id}" role="img" aria-label="${name}"></span>
                <strong>${({ "panda-zen": "🐼", "zorro-spark": "🦊", "gata-luna": "🐱", "tortuga-sage": "🐢" })[id]} ${name}</strong>
                <small><span data-mentor-status>${id === pickedMentor ? "Activo" : "Disponible"}</span><span>⭐ Nv ${level}</span></small>
              </button>`).join("")}
          </div>
          <div class="save-row"><button type="button" class="btn" id="saveMentor">💾 Guardar mentor</button><span id="mentorSaveStatus" role="status" aria-live="polite"></span></div>

          <div class="stats" role="group" aria-label="Estadísticas principales">
            <div class="stat cyan"><strong>⏱️ ${formatStudyTime(totalMinutes)}</strong><span>Tiempo estudiado</span></div>
            <div class="stat orange"><strong>🔥 ${streak} días</strong><span>Racha actual</span></div>
            <div class="stat green"><strong>✅ ${completedTasks}/${totalTasks}</strong><span>Tareas completadas</span></div>
            <div class="stat purple"><strong>🍅 ${completedSessions.length}</strong><span>Sesiones Pomodoro</span></div>
          </div>

          <section class="panel subject-grade-panel" id="gradesPanel" aria-labelledby="gradesTitle">
            <h2 id="gradesTitle">🎯 Calificaciones y metas por materia</h2>
            <div class="subject-grade-list">
              ${subjectGradeStats.map(subject => `
                <article class="subject-grade">
                  <h3>${subject.name}</h3>
                  <strong>${subject.average === null ? "—" : `${subject.average.toFixed(1)} / 5`}</strong>
                  <p>${subject.gradedCount} tarea${subject.gradedCount === 1 ? "" : "s"} con nota · Meta: ${subject.goal === null ? "sin registrar" : `${subject.goal.toFixed(1)} / 5`}</p>
                  <div class="subject-grade-track" role="progressbar" aria-label="Avance de ${subject.name} hacia su meta" aria-valuenow="${Math.round(subject.percent)}" aria-valuemin="0" aria-valuemax="100"><div class="subject-grade-fill" data-progress="${subject.percent}"></div></div>
                  <p>${subject.average === null ? "Entrega una tarea y registra su nota para ver tu avance." : subject.goal === null ? "Define tu meta en la pantalla de la materia." : subject.average >= subject.goal ? "¡Meta alcanzada! 🎉" : `Te faltan ${(subject.goal - subject.average).toFixed(1)} puntos para llegar.`}</p>
                </article>`).join("")}
            </div>
          </section>

          <section class="panel" id="termsPanel" aria-labelledby="termsTitle">
            <h2 id="termsTitle">📚 Resumen del estudiante por trimestre</h2>
            <p class="chart-note">El desempeño se resume con las notas registradas y las tareas completadas. Los temas se toman de las misiones realizadas.</p>
            <div class="term-report" id="termReport"></div>
            <section id="unassignedPanel" hidden aria-labelledby="unassignedTitle">
              <h3 id="unassignedTitle">Tareas sin fecha de finalización</h3>
              <p class="term-empty">Estas tareas ya existían antes del registro de fechas. Asígnalas al trimestre correcto para incluirlas en el resumen.</p>
              <ul class="unassigned-tasks" id="unassignedTasks"></ul>
            </section>
            <p class="term-update-status" id="termUpdateStatus" aria-live="polite"></p>
          </section>

          <div class="lower-grid"><div class="col">
          <section class="panel" id="progressPanel" aria-labelledby="studyTitle">
            <h2 id="studyTitle">📊 Tiempo de estudio — esta semana</h2>
            <div class="chart" role="img" aria-label="Tiempo de estudio por día esta semana: ${["lunes","martes","miércoles","jueves","viernes","sábado","domingo"].map((day, index) => `${day}: ${weeklyMinutesByDay[index]} minutos`).join(", ")}. Total: ${weeklyMinutes} minutos.">
              ${["L","M","X","J","V","S","D"].map((day, index) => `<div class="chart-day" aria-hidden="true"><span class="chart-bar" data-minutes="${weeklyMinutesByDay[index]}"></span><span>${day}</span></div>`).join("")}
            </div>
            <p class="chart-note">${weeklyMinutes ? `¡Llevas ${formatStudyTime(weeklyMinutes)} esta semana! Sigue así. ✨` : "Aún no hay sesiones esta semana. ¡Tu próxima misión cuenta!"}</p>
          </section>

          <section class="panel" id="achievementsPanel" aria-labelledby="achievementsTitle">
            <h2 id="achievementsTitle">🏆 Logros recientes</h2>
            <div class="achievement-list"><span class="achievement orange">Aún no hay logros</span><span class="achievement cyan">Sigue explorando el mapa</span><span class="achievement purple">Tu aventura comienza aquí</span></div>
          </section>
          </div>

          <section class="panel" id="settingsPanel" aria-labelledby="settingsTitle">
            <h2 id="settingsTitle">⚙️ Configuración</h2>
            <div class="settings">
              <details class="setting"><summary>👤 Editar perfil</summary><div class="setting-body"><label for="editName">Nombre</label><input id="editName" maxlength="32"><label for="editEmail">Correo electrónico</label><input id="editEmail" type="email"><button type="button" class="btn" id="saveProfile">Guardar cambios</button><p id="profileSaveStatus" role="status" aria-live="polite"></p></div></details>
              <details class="setting"><summary>🔒 Cambiar contraseña</summary><div class="setting-body">El cambio de contraseña todavía no está disponible.</div></details>
              <details class="setting"><summary>🌐 Idioma</summary><div class="setting-body"><label for="language">Idioma de la interfaz</label><select id="language"><option value="es">Español</option><option value="en">English</option></select></div></details>
              <details class="setting"><summary>🔔 Notificaciones</summary><div class="setting-body"><label class="inline-control" for="notifications">Recordatorios de estudio<input id="notifications" type="checkbox"></label></div></details>
              <details class="setting"><summary>🎨 Tema visual</summary><div class="setting-body"><p>Elige cómo quieres ver Study Play.</p><button type="button" class="btn" id="darkModeToggle" aria-pressed="false">🌙 Activar modo oscuro</button></div></details>
              <details class="setting"><summary>🚪 Cerrar sesión</summary><div class="setting-body">Se cerrará la sesión de este navegador.<br><button type="button" class="btn" id="signOut">Cerrar sesión</button></div></details>
            </div>
          </section>
          </div>
        </div>
        </main>`;

      const q = s => content.querySelector(s);
      q(".level-ring")?.style.setProperty("--xp", xp);
      content.querySelectorAll(".subject-grade-fill").forEach(fill => {
        fill.style.width = `${Number(fill.dataset.progress) || 0}%`;
      });
      content.querySelectorAll(".chart-bar").forEach(bar => {
        bar.style.setProperty("--day-minutes", bar.dataset.minutes || "0");
      });
      const reportPeriods = [
        { id: 1, title: "Primer trimestre", dates: "26 de enero – 30 de abril", start: "01-26", end: "04-30" },
        { id: 2, title: "Segundo trimestre", dates: "4 de mayo – 14 de agosto", start: "05-04", end: "08-14" },
        { id: 3, title: "Tercer trimestre", dates: "17 de agosto – 27 de noviembre", start: "08-17", end: "11-27" }
      ];
      const completedRecords = taskGroups.flatMap((tasks, index) => tasks
        .filter(task => task && task.completed)
        .map(task => ({ task, subjectIndex: index, subjectName: subjects[index][1] })));
      const taskTerm = task => {
        const manualTerm = Number(task.trimester);
        if (Number.isInteger(manualTerm) && reportPeriods.some(period => period.id === manualTerm)) return manualTerm;
        const completedAt = String(task.completedAt || "").slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(completedAt)) return null;
        const monthDay = completedAt.slice(5);
        return reportPeriods.find(period => monthDay >= period.start && monthDay <= period.end)?.id ?? null;
      };
      const isSpecificTopic = topic => topic && !["Español", "Ciencias Naturales", "Matemáticas"].includes(topic);
      const createTextElement = (tag, className, text) => {
        const element = document.createElement(tag);
        if (className) element.className = className;
        element.textContent = text;
        return element;
      };
      const renderTermReport = () => {
        const report = q("#termReport");
        report.replaceChildren();
        reportPeriods.forEach(period => {
          const records = completedRecords.filter(record => taskTerm(record.task) === period.id);
          const grades = records.map(({ task }) => taskGrade(task)).filter(isValidGrade);
          const average = grades.length ? grades.reduce((sum, grade) => sum + grade, 0) / grades.length : null;
          const card = createTextElement("article", "term-card", "");
          const heading = createTextElement("h3", "", `📘 ${period.title}`);
          const dates = createTextElement("p", "term-dates", `${period.dates} · cada año`);
          card.append(heading, dates);

          const metrics = createTextElement("div", "term-stats", "");
          [
            ["cyan", String(records.length), "Tareas completadas"],
            ["orange", average === null ? "— / 5" : `${average.toFixed(1)} / 5`, "Promedio registrado"],
            ["green", `${grades.length}/${records.length}`, "Tareas con nota"]
          ].forEach(([color, value, label]) => {
            const stat = createTextElement("div", `stat ${color}`, "");
            stat.append(createTextElement("strong", "", value), createTextElement("span", "", label));
            metrics.appendChild(stat);
          });
          card.appendChild(metrics);

          const topics = [...new Set(records.map(({ task }) => isSpecificTopic(task.subject) ? task.subject : task.title).filter(Boolean))];
          card.appendChild(createTextElement("h4", "", "Temas practicados"));
          const topicList = createTextElement("div", "term-topics", "");
          if (topics.length) topics.forEach(topic => topicList.appendChild(createTextElement("span", "term-topic", topic)));
          else topicList.appendChild(createTextElement("span", "term-empty", "Aún no hay temas registrados."));
          card.appendChild(topicList);

          if (records.length) {
            const details = document.createElement("details");
            details.className = "term-tasks";
            details.appendChild(createTextElement("summary", "", `Ver tareas realizadas (${records.length})`));
            const list = document.createElement("ul");
            records.forEach(({ task, subjectName }) => {
              const item = document.createElement("li");
              const title = createTextElement("strong", "", task.title || "Tarea sin título");
              const topic = isSpecificTopic(task.subject) ? ` · ${task.subject}` : "";
              const grade = isValidGrade(taskGrade(task)) ? ` · Nota: ${Number(taskGrade(task)).toFixed(1)}/5` : " · Sin nota";
              item.append(title, createTextElement("small", "", `${subjectName}${topic}${grade}`));
              list.appendChild(item);
            });
            details.appendChild(list);
            card.appendChild(details);
          } else {
            card.appendChild(createTextElement("p", "term-empty", "No hay tareas completadas en este trimestre todavía."));
          }
          report.appendChild(card);
        });

        const unassignedRecords = completedRecords.filter(record => taskTerm(record.task) === null);
        const unassignedPanel = q("#unassignedPanel");
        const unassignedList = q("#unassignedTasks");
        unassignedPanel.hidden = unassignedRecords.length === 0;
        unassignedList.replaceChildren();
        unassignedRecords.forEach(({ task, subjectIndex, subjectName }) => {
          const item = createTextElement("li", "unassigned-task", "");
          const taskInfo = document.createElement("div");
          taskInfo.append(
            createTextElement("strong", "", task.title || "Tarea sin título"),
            createTextElement("small", "", `${subjectName}${task.subject && task.subject !== subjectName ? ` · ${task.subject}` : ""}${isValidGrade(taskGrade(task)) ? ` · Nota: ${Number(taskGrade(task)).toFixed(1)}/5` : ""}`)
          );
          const label = document.createElement("label");
          const select = document.createElement("select");
          select.setAttribute("aria-label", `Asignar trimestre para ${task.title || "tarea sin título"}`);
          select.appendChild(new Option("Elegir trimestre", ""));
          reportPeriods.forEach(period => select.appendChild(new Option(`Trimestre ${period.id}`, String(period.id))));
          const selectedTerm = Number(task.trimester);
          if (reportPeriods.some(period => period.id === selectedTerm)) select.value = String(selectedTerm);
          label.append(createTextElement("span", "", "Incluir en:"), select);
          select.addEventListener("change", async () => {
            const previousTerm = task.trimester;
            if (select.value) task.trimester = Number(select.value);
            else delete task.trimester;
            const storageKey = `studyPlayTasks:${subjects[subjectIndex][0]}:${owner}`;
            try {
              localStorage.setItem(storageKey, JSON.stringify(taskGroups[subjectIndex]));
            } catch (error) {
              if (previousTerm === undefined) delete task.trimester;
              else task.trimester = previousTerm;
              q("#termUpdateStatus").textContent = "No se pudo guardar el trimestre. Comprueba el espacio disponible del navegador e inténtalo de nuevo.";
              renderTermReport();
              return;
            }
            renderTermReport();
            q("#termUpdateStatus").textContent = `${task.title || "Tarea"} se agregó al resumen trimestral.`;
            try {
              const syncedTasks = await window.StudyPlayTaskSync(subjects[subjectIndex][0], taskGroups[subjectIndex]);
              if (syncedTasks) {
                syncedTasks.forEach((syncedTask, index) => Object.assign(taskGroups[subjectIndex][index], syncedTask));
                localStorage.setItem(storageKey, JSON.stringify(taskGroups[subjectIndex]));
                renderTermReport();
              }
            } catch (error) {
              q("#termUpdateStatus").textContent = `El trimestre se guardó localmente, pero no se sincronizó: ${error.message}`;
            }
          });
          item.append(taskInfo, label);
          unassignedList.appendChild(item);
        });
      };
      renderTermReport();

      q("[data-profile-name]").textContent = user.nombre;
      q("[data-profile-email]").textContent = user.email || "Correo no registrado";
      q("[data-mentor-name]").textContent = "🐾 " + (user.mentorName || "Sin mentor");
      q("#editName").value = user.nombre;
      q("#editEmail").value = user.email || "";
      q("#notifications").checked = localStorage.getItem("studyPlayNotifications") === "true";

      const avatar = q("#mainAvatar");
      const setAvatar = id => {
        avatar.className = "avatar" + (mentors[id] ? " " + id : "");
        avatar.setAttribute("aria-label", mentors[id] ? `Mentor virtual: ${mentors[id]}` : "Espacio reservado para la imagen del mentor");
      };
      setAvatar(pickedMentor);

      const updateMentorSelection = () => {
        content.querySelectorAll(".card").forEach(card => {
          const isPicked = card.dataset.mentor === pickedMentor;
          card.setAttribute("aria-pressed", String(isPicked));
          card.querySelector("[data-mentor-status]").textContent = isPicked
            ? pickedMentor === user.mentorId ? "Activo" : "Seleccionado"
            : card.dataset.mentor === user.mentorId ? "Activo" : "Disponible";
        });
        q("#mentorHint").textContent = !pickedMentor
          ? "Elige tu guía"
          : pickedMentor === user.mentorId ? "Tu guía actual" : `Elegiste a ${mentors[pickedMentor]}`;
      };
      updateMentorSelection();

      content.querySelectorAll(".card").forEach(card => card.addEventListener("click", () => {
        pickedMentor = card.dataset.mentor;
        updateMentorSelection();
        setAvatar(pickedMentor);
        q("[data-mentor-name]").textContent = "🐾 " + mentors[pickedMentor];
      }));

      content.querySelectorAll(".profile-shortcut").forEach(button => button.addEventListener("click", () => {
        const target = q(`#${button.dataset.jump}`);
        target.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "center" });
      }));

      content.querySelectorAll(".tabs button").forEach(btn => btn.addEventListener("click", () => {
        const target = btn.dataset.tab === "progress" ? q("#progressPanel") : q("#collection");
        target.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "center" });
      }));

      q("#gear").addEventListener("click", () => {
        const panel = q("#settingsPanel");
        panel.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "start" });
        panel.querySelector("summary").focus({ preventScroll: true });
      });

      q("#saveProfile").addEventListener("click", async event => {
        const updatedName = q("#editName").value.trim();
        const updatedEmail = q("#editEmail").value.trim();
        if (!updatedName || !q("#editEmail").checkValidity()) { q("#editName").focus(); return; }
        const button = event.currentTarget;
        const status = q("#profileSaveStatus");
        button.disabled = true;
        status.textContent = "";
        try {
          const response = await fetch("/api/auth/profile", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: updatedName, email: updatedEmail })
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || "No se pudo actualizar el perfil.");
          user = result.user;
          localStorage.setItem("studyPlayUser", JSON.stringify(user));
          location.reload();
        } catch (error) {
          status.textContent = error instanceof TypeError
            ? "No se pudo conectar con el servidor."
            : error.message;
          button.disabled = false;
        }
      });
      q("#notifications").addEventListener("change", e => localStorage.setItem("studyPlayNotifications", String(e.target.checked)));
      q("#saveMentor").addEventListener("click", async event => {
        if (!pickedMentor) return;
        const button = event.currentTarget;
        const status = q("#mentorSaveStatus");
        button.disabled = true;
        status.textContent = "";
        try {
          const response = await fetch("/api/auth/mentor", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mentorId: pickedMentor })
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || "No se pudo guardar el mentor.");
          user = result.user;
          localStorage.setItem("studyPlayUser", JSON.stringify(user));
          location.reload();
        } catch (error) {
          status.textContent = error instanceof TypeError
            ? "No se pudo conectar con el servidor."
            : error.message;
          button.disabled = false;
        }
      });
      q("#signOut").addEventListener("click", async () => {
        try {
          await fetch("/api/auth/logout", { method: "POST" });
        } catch (error) {
          console.error("No se pudo cerrar la sesión en el servidor:", error);
        }
        localStorage.removeItem("studyPlayUser");
        location.href = "index.html";
      });
    }
