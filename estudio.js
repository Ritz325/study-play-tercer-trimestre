const params = new URLSearchParams(location.search);
    const subjectId = params.get("materia") || "matematicas";
    const subjectNames = { matematicas: "Matemáticas", espanol: "Español", ciencias: "Ciencias Naturales" };
    const subjectName = subjectNames[subjectId] || (subjectId.charAt(0).toUpperCase() + subjectId.slice(1));
    const user = (() => { try { return JSON.parse(localStorage.getItem("studyPlayUser") || "null"); } catch { return null; } })();
    const owner = (user?.email || user?.nombre || "guest").toLowerCase();
    const studyKey = `studyPlayStudy:${subjectId}:${owner}`;
    const taskId = params.get("tarea");
    const taskStorageKey = `studyPlayTasks:${subjectId}:${owner}`;
    const mentorTransferKey = `studyPlayPomodoroMentor:${owner}:${subjectId}:${taskId || ""}`;
    const mentorHistoryKey = `studyPlayMentorHistory:${owner}:${subjectId}:${taskId || ""}`;
    let studyTask = null;
    try {
      const subjectTasks = JSON.parse(localStorage.getItem(taskStorageKey) || "[]");
      studyTask = Array.isArray(subjectTasks) ? subjectTasks.find(task => String(task.id) === taskId) || null : null;
    } catch (error) {
      console.error("No se pudieron cargar las misiones para la sesión Pomodoro:", error);
    }
    let mentorSession = null;
    try {
      const savedContext = JSON.parse(localStorage.getItem(mentorTransferKey) || "null");
      if (savedContext?.subjectId === subjectId && String(savedContext.taskId) === taskId) mentorSession = savedContext;
    } catch (error) {
      console.error("No se pudo recuperar la explicación del mentor:", error);
    }
    if (!mentorSession && studyTask) {
      try {
        const savedHistory = JSON.parse(localStorage.getItem(mentorHistoryKey) || "[]");
        mentorSession = { subjectId, taskId, mentor: user?.mentorName || "Tu mentor", history: Array.isArray(savedHistory) ? savedHistory : [] };
      } catch (error) {
        console.error("No se pudo recuperar la conversación del mentor:", error);
      }
    }
    let data = { minutes: 0, sessions: [], breaks: 0, breakMinutes: 0 };
    try { data = { ...data, ...JSON.parse(localStorage.getItem(studyKey) || "{}") }; } catch { /* Start with an empty study record. */ }
    let mode = "focus";
    let remaining = 25 * 60;
    let total = remaining;
    let timerId = null;

    const elements = {
      display: document.getElementById("timerDisplay"), state: document.getElementById("timerState"), mode: document.getElementById("modeLabel"),
      toggle: document.getElementById("toggleButton"), focusDuration: document.getElementById("focusDuration"), shortBreak: document.getElementById("shortBreak"),
      longBreak: document.getElementById("longBreak"), longEvery: document.getElementById("longEvery"), ring: document.getElementById("ring"), island: document.getElementById("timer")
    };
    const studyMentor = document.getElementById("studyMentor");
    const studyMentorPanel = document.getElementById("studyMentorPanel");
    const studyMentorToggle = document.getElementById("studyMentorToggle");
    const studyMentorMessages = document.getElementById("studyMentorMessages");
    const studyMentorInput = document.getElementById("studyMentorInput");
    const studyMentorSend = document.getElementById("studyMentorSend");
    let mentorBusy = false;
    let mentorHistory = Array.isArray(mentorSession?.history) ? mentorSession.history.slice(-30) : [];
    const studyMentorName = mentorSession?.mentor || user?.mentorName || "Tu mentor";
    const mentorImages = {
      "panda-zen": "assets/images/imagen_oficial_panda_zen.jpg",
      "zorro-spark": "assets/images/imagen_oficial_zorro_spark.jpg",
      "gata-luna": "assets/images/imagen_oficial_gata_luna.jpg",
      "tortuga-sage": "assets/images/imagen_oficial_tortuga_sage.jpg"
    };
    function renderStudyMentorMessage(role, text, error = false) {
      const message = document.createElement("div");
      message.className = `study-mentor-message${role === "user" ? " user" : ""}${error ? " error" : ""}`;
      message.textContent = text;
      studyMentorMessages.appendChild(message);
      studyMentorMessages.scrollTop = studyMentorMessages.scrollHeight;
    }
    function saveStudyMentorHistory() {
      try {
        localStorage.setItem(mentorHistoryKey, JSON.stringify(mentorHistory.slice(-30)));
        if (mentorSession) {
          mentorSession.history = mentorHistory.slice(-30);
          localStorage.setItem(mentorTransferKey, JSON.stringify(mentorSession));
        }
      } catch (error) {
        console.error("No se pudo guardar la conversación del mentor:", error);
      }
    }
    function openStudyMentor() {
      studyMentorPanel.hidden = false;
      studyMentorToggle.hidden = true;
      studyMentorToggle.setAttribute("aria-expanded", "true");
      studyMentorInput.focus();
    }
    function closeStudyMentor() {
      studyMentorPanel.hidden = true;
      studyMentorToggle.hidden = false;
      studyMentorToggle.setAttribute("aria-expanded", "false");
      studyMentorToggle.focus();
    }
    async function askStudyMentor(question) {
      const localMentorHost = ["localhost", "127.0.0.1"].includes(location.hostname);
      const mentorApiUrl = localMentorHost ? `${location.protocol}//${location.hostname}:4173/api/mentor` : "/api/mentor";
      const task = { ...studyTask, subjectId };
      const response = await fetch(mentorApiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, mentor: studyMentorName, task, tasks: [task], history: mentorHistory.slice(-20) })
      });
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) throw new Error(`El servidor devolvió una respuesta inesperada (HTTP ${response.status}).`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || `Error HTTP ${response.status}`);
      if (typeof result.reply !== "string" || !result.reply.trim()) throw new Error("El mentor devolvió una respuesta inválida.");
      return result.reply;
    }
    if (studyTask) {
      studyMentor.hidden = false;
      document.getElementById("studyMentorName").textContent = studyMentorName;
      document.getElementById("studyMentorTask").textContent = `Misión: ${studyTask.title}`;
      const mentorImage = mentorImages[user?.mentorId];
      if (mentorImage) {
        for (const avatar of [document.getElementById("studyMentorAvatar"), document.getElementById("studyMentorToggleAvatar")]) {
          const image = document.createElement("img");
          image.id = avatar.id;
          image.src = mentorImage;
          image.alt = "";
          image.className = "study-mentor-avatar";
          avatar.replaceWith(image);
        }
      }
      if (mentorHistory.length) {
        mentorHistory.slice(-12).forEach(message => {
          if (message?.role && typeof message.text === "string") renderStudyMentorMessage(message.role, message.text);
        });
      } else {
        renderStudyMentorMessage("mentor", mentorSession?.explanation || `Estoy aquí para ayudarte con «${studyTask.title}» mientras estudias. Pregúntame lo que necesites.`);
      }
      if (mentorSession?.explanation) {
        document.getElementById("taskExplanationText").textContent = mentorSession.explanation
          .replace(/^#{1,6}\s*/gm, "")
          .replace(/\*\*(.*?)\*\*/g, "$1");
        document.getElementById("taskExplanation").hidden = false;
      }
      studyMentorToggle.hidden = false;
      studyMentorPanel.hidden = true;
      studyMentorToggle.addEventListener("click", openStudyMentor);
      document.getElementById("studyMentorClose").addEventListener("click", closeStudyMentor);
      document.getElementById("studyMentorForm").addEventListener("submit", async event => {
        event.preventDefault();
        const question = studyMentorInput.value.trim();
        if (!question || mentorBusy) return;
        mentorBusy = true;
        studyMentorSend.disabled = true;
        studyMentorInput.value = "";
        renderStudyMentorMessage("user", question);
        try {
          const reply = await askStudyMentor(question);
          mentorHistory.push({ role: "user", text: question }, { role: "mentor", text: reply });
          saveStudyMentorHistory();
          renderStudyMentorMessage("mentor", reply);
        } catch (error) {
          console.error("No se pudo consultar al mentor durante el Pomodoro:", error);
          const detail = error instanceof Error ? error.message : "Error inesperado";
          renderStudyMentorMessage("mentor", `No pude conectar con el mentor. ${detail}`, true);
        } finally {
          mentorBusy = false;
          studyMentorSend.disabled = false;
          studyMentorInput.focus();
        }
      });
    }
    const dayStart = date => { const result = new Date(date); result.setHours(0,0,0,0); return result; };
    const weekStart = date => { const result = dayStart(date); result.setDate(result.getDate() - ((result.getDay() + 6) % 7)); return result; };
    const formatMinutes = minutes => minutes >= 60 ? `${(minutes / 60).toFixed(1)} h` : `${minutes} min`;

    function saveData() { localStorage.setItem(studyKey, JSON.stringify(data)); }
    function renderClock() {
      const min = Math.floor(remaining / 60).toString().padStart(2, "0");
      const sec = (remaining % 60).toString().padStart(2, "0");
      elements.display.textContent = `${min}:${sec}`;
      elements.ring.style.setProperty("--p", `${Math.round((1 - remaining / total) * 100)}%`);
    }
    function setMode(nextMode) {
      mode = nextMode;
      elements.island.dataset.mode = mode;
      const duration = mode === "focus" ? Number(elements.focusDuration.value) : mode === "short" ? Number(elements.shortBreak.value) : Number(elements.longBreak.value);
      remaining = total = duration * 60;
      elements.mode.textContent = mode === "focus" ? `Sesión de enfoque · ${subjectName}` : mode === "short" ? "Descanso corto" : "Descanso largo";
      elements.state.textContent = mode === "focus" ? "Lista para empezar" : "Tómate un descanso";
      elements.toggle.setAttribute("aria-label", "Iniciar temporizador");
      elements.toggle.textContent = "▶";
      renderClock();
    }
    function renderStats() {
      const now = new Date();
      const start = weekStart(now);
      const sessions = data.sessions.filter(session => new Date(session.date) >= start);
      const weeklyMinutes = sessions.reduce((sum, session) => sum + session.minutes, 0);
      const studiedDays = new Set(data.sessions.map(session => dayStart(session.date).toISOString().slice(0,10)));
      let streak = 0;
      const cursor = dayStart(now);
      if (!studiedDays.has(cursor.toISOString().slice(0,10))) cursor.setDate(cursor.getDate() - 1);
      while (studiedDays.has(cursor.toISOString().slice(0,10))) { streak += 1; cursor.setDate(cursor.getDate() - 1); }
      document.getElementById("focusMinutes").textContent = formatMinutes(data.minutes);
      document.getElementById("completedCount").textContent = data.sessions.length;
      document.getElementById("breakMinutes").textContent = formatMinutes(data.breakMinutes);
      document.getElementById("sessionCount").textContent = `Sesiones ${data.sessions.length % Number(elements.longEvery.value)}`;
      document.getElementById("weekHours").textContent = formatMinutes(weeklyMinutes);
      document.getElementById("allSessions").textContent = data.sessions.length;
      document.getElementById("dailyAverage").textContent = formatMinutes(Math.round(weeklyMinutes / 7));
      document.getElementById("studyStreak").textContent = `${streak} ${streak === 1 ? "día" : "días"}`;
      const labels = ["L","M","X","J","V","S","D"];
      const dayNames = ["lunes","martes","miércoles","jueves","viernes","sábado","domingo"];
      const chart = document.getElementById("weekChart");
      chart.replaceChildren();
      const values = labels.map((_, index) => {
        const date = new Date(start); date.setDate(date.getDate() + index);
        return sessions.filter(session => dayStart(session.date).getTime() === date.getTime()).reduce((sum, session) => sum + session.minutes, 0);
      });
      chart.setAttribute("aria-label", `Tiempo de estudio por día esta semana: ${dayNames.map((day, index) => `${day}: ${values[index]} minutos`).join(", ")}. Total: ${weeklyMinutes} minutos.`);
      const max = Math.max(...values, 1);
      values.forEach((value, index) => {
        const day = document.createElement("div"); day.className = "day";
        day.setAttribute("aria-hidden", "true");
        const bar = document.createElement("span"); bar.className = `day-bar${value ? " active" : ""}`;
        bar.style.height = `${Math.max(value ? 9 : 5, Math.round(value / max * 56))}px`;
        const label = document.createElement("span"); label.textContent = labels[index];
        day.title = `${value} minutos`;
        day.append(bar, label); chart.appendChild(day);
      });
      const recent = document.getElementById("recentSessions");
      recent.replaceChildren();
      const recentSessions = [...data.sessions].reverse().slice(0, 4);
      if (!recentSessions.length) {
        const empty = document.createElement("p");
        empty.className = "recent-empty";
        empty.textContent = "Tus sesiones completadas aparecerán aquí.";
        recent.appendChild(empty);
      }
      recentSessions.forEach(session => {
        const item = document.createElement("div");
        item.className = "recent-item";
        const date = document.createElement("span");
        date.textContent = new Intl.DateTimeFormat(window.StudyPlayI18n?.locale || "es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(session.date));
        const duration = document.createElement("strong");
        duration.textContent = `${session.minutes} min`;
        item.append(date, duration);
        recent.appendChild(item);
      });
    }
    function completeInterval() {
      clearInterval(timerId); timerId = null;
      elements.toggle.textContent = "▶";
      elements.toggle.setAttribute("aria-label", "Iniciar temporizador");
      if (mode === "focus") {
        const minutes = Number(elements.focusDuration.value);
        data.minutes += minutes;
        data.sessions.push({ date: new Date().toISOString(), minutes });
        saveData(); renderStats();
        elements.state.textContent = "¡Sesión completada! Buen trabajo.";
        const every = Number(elements.longEvery.value);
        setTimeout(() => setMode(data.sessions.length % every === 0 ? "long" : "short"), 900);
      } else {
        const minutes = mode === "short" ? Number(elements.shortBreak.value) : Number(elements.longBreak.value);
        data.breaks += 1; data.breakMinutes += minutes;
        saveData(); renderStats();
        elements.state.textContent = "Descanso terminado. Vuelve al enfoque.";
        setTimeout(() => setMode("focus"), 900);
      }
      remaining = 0; renderClock();
    }
    elements.toggle.addEventListener("click", () => {
      if (timerId) {
        clearInterval(timerId); timerId = null;
        elements.state.textContent = "En pausa";
        elements.toggle.textContent = "▶";
        elements.toggle.setAttribute("aria-label", "Reanudar temporizador");
        return;
      }
      elements.state.textContent = mode === "focus" ? "Enfócate en una sola tarea" : "Tu descanso está en marcha";
      elements.toggle.textContent = "Ⅱ";
      elements.toggle.setAttribute("aria-label", "Pausar temporizador");
      timerId = setInterval(() => { remaining -= 1; renderClock(); if (remaining <= 0) completeInterval(); }, 1000);
    });
    document.getElementById("resetButton").addEventListener("click", () => { clearInterval(timerId); timerId = null; setMode(mode); });
    document.getElementById("skipButton").addEventListener("click", () => {
      clearInterval(timerId); timerId = null;
      if (mode === "focus") elements.state.textContent = "Sesión omitida; no se añadió tiempo.";
      setMode(mode === "focus" ? "short" : "focus");
    });
    elements.focusDuration.addEventListener("change", () => { if (mode === "focus" && !timerId) setMode("focus"); });
    elements.shortBreak.addEventListener("change", () => { if (mode === "short" && !timerId) setMode("short"); });
    elements.longBreak.addEventListener("change", () => { if (mode === "long" && !timerId) setMode("long"); });
    elements.longEvery.addEventListener("change", renderStats);

    const mascot = document.getElementById("mascot");
    function poke() { mascot.classList.remove("hop"); void mascot.offsetWidth; mascot.classList.add("hop"); }
    mascot.addEventListener("click", poke);
    mascot.addEventListener("keydown", event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); poke(); } });

    document.getElementById("subjectSubtitle").textContent = studyTask
      ? `Sesión Pomodoro · ${subjectName} · Misión: ${studyTask.title}`
      : `Sesión Pomodoro · ${subjectName}`;
    document.getElementById("subjectChip").textContent = subjectName;
    document.getElementById("statsSubject").textContent = subjectName;
    document.title = `Sala de estudio · ${subjectName} · Study Play`;
    const subjectPage = `${encodeURIComponent(subjectId)}.html`;
    document.getElementById("subjectLink").href = subjectPage;
    document.getElementById("subjectBack").href = subjectPage;
    if (user) {
      document.getElementById("navUserName").textContent = user.nombre;
      document.getElementById("mentorName").textContent = user.mentorName || "Sin mentor";
      const streak = Number(user.racha) || 0;
      document.getElementById("streak").textContent = `🔥 ${streak} ${streak === 1 ? "día" : "días"}`;
      if (user.nombre) document.getElementById("avatar").textContent = user.nombre.trim().charAt(0).toUpperCase();
    }
    renderStats(); setMode("focus");
