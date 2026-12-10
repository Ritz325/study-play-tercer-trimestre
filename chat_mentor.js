const localMentorHost = ["localhost", "127.0.0.1"].includes(location.hostname);
    const MENTOR_API_URL = localMentorHost
      ? `${location.protocol}//${location.hostname}:4173/api/mentor`
      : "/api/mentor";

    const params = new URLSearchParams(location.search);
    const user = (() => { try { return JSON.parse(localStorage.getItem("studyPlayUser") || "null"); } catch { return null; } })();
    const owner = (user?.email || user?.nombre || "guest").toLowerCase();
    const chatKey = `studyPlayChat:${owner}`;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const $ = id => document.getElementById(id);
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const delay = ms => new Promise(r => setTimeout(r, ms));

    const VOICES = {
      "panda-zen": { name: "Panda Zen", hi: "Hola, respira hondo y vamos con calma.", cheer: "Respira. Un paso pequeño también es avance.", thought: "¡Modo panda: un pasito! 🐼" },
      "zorro-spark": { name: "Zorro Spark", hi: "¡Hola, explorador! ¡Vamos a por esa misión!", cheer: "¡Tú puedes! Una chispa de esfuerzo y arrancamos.", thought: "¡Aventura activada! 🦊" },
      "gata-luna": { name: "Gata Luna", hi: "Hola, estudiante. Con calma y curiosidad llegamos lejos.", cheer: "Ve a tu ritmo: lo importante es no soltar el hilo.", thought: "¡Tú puedes, michi! ✨" },
      "tortuga-sage": { name: "Tortuga Sage", hi: "Saludos. Despacio se llega lejos.", cheer: "Sin prisa pero sin pausa: lo vas a lograr.", thought: "¡Pasito tortuga, meta segura! 🐢" }
    };
    const mentorId = VOICES[user?.mentorId] ? user.mentorId : "";
    const voice = VOICES[mentorId] || { name: user?.mentorName || "Tu mentor", hi: "¡Hola!", cheer: "¡Tú puedes! Empieza por lo más pequeño." };

    const subjectNames = { matematicas: "Matemáticas", espanol: "Español", ciencias: "Ciencias Naturales" };
    const subjectName = id => subjectNames[id] || (id.charAt(0).toUpperCase() + id.slice(1));
    const STARS = { alta: 3, media: 2, baja: 1 };
    const POMS = { alta: 3, media: 2, baja: 1 };

    function loadTasks() {
      const out = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i), m = key.match(/^studyPlayTasks:([^:]+):(.+)$/);
        if (!m || m[2] !== owner) continue;
        try { (JSON.parse(localStorage.getItem(key)) || []).forEach(t => out.push({ ...t, subjectId: m[1] })); } catch { /* ignorar datos dañados */ }
      }
      return out;
    }
    const tasks = loadTasks();
    const requestedTaskKey = params.get("materia") && params.get("tarea")
      ? `${params.get("materia")}:${params.get("tarea")}`
      : null;
    let selectedId = null;
    let filter = tasks.some(t => t.subjectId === params.get("materia")) ? params.get("materia") : "all";
    let history = (() => { try { return JSON.parse(localStorage.getItem(chatKey) || "[]"); } catch { return []; } })();
    let busy = false;
    let markInitialExplanation = false;

    const currentTask = () => tasks.find(t => `${t.subjectId}:${t.id}` === selectedId) || null;
    const taskForKey = key => tasks.find(t => `${t.subjectId}:${t.id}` === key) || null;
    function completedAssessmentQuestions(taskKey) {
      let start = -1;
      for (let i = history.length - 1; i >= 0; i--) {
        if (history[i].role === "mentor" && history[i].learningExplanation && history[i].taskKey === taskKey) {
          start = i;
          break;
        }
      }
      if (start < 0) return 0;
      return history.slice(start + 1).reduce((count, item) =>
        count + (item.activity?.taskKey === taskKey && item.activity.completed ? 1 : 0), 0);
    }
    function dueText(t) {
      if (!t.due) return "sin fecha límite";
      const days = Math.round((new Date(`${t.due}T12:00:00`) - new Date().setHours(12, 0, 0, 0)) / 864e5);
      return days < 0 ? `venció hace ${-days} ${days === -1 ? "día" : "días"}` : days === 0 ? "vence hoy" : days === 1 ? "vence mañana" : `vence en ${days} días`;
    }
    const byUrgency = (a, b) => (a.due || "9999").localeCompare(b.due || "9999") || (STARS[b.priority] || 0) - (STARS[a.priority] || 0);

    function setAvatar(node) { node.className = `${node.className.split(" ")[0]} ${mentorId}`.trim(); node.textContent = mentorId ? "" : "🐾"; }
    function updateMentorThought() {
      $("mentorThought").textContent = voice.thought || "¡Tú puedes! ✨";
    }

    /* ---------- Misiones ---------- */
    function renderFilters() {
      const box = $("filters"); box.replaceChildren();
      ["all", ...new Set(tasks.map(t => t.subjectId))].forEach(id => {
        const b = el("button", "filter", id === "all" ? "Todas" : subjectName(id));
        b.type = "button"; b.setAttribute("aria-pressed", String(filter === id));
        b.addEventListener("click", () => { filter = id; renderFilters(); renderTasks(); });
        box.appendChild(b);
      });
    }
    function renderTasks() {
      const box = $("tasks"); box.replaceChildren();
      if (!tasks.length) {
        const p = el("p", "empty", "Aún no hay misiones registradas. Crea alguna en tus materias y aparecerán aquí. ");
        const a = el("a", "", "Ir al mapa"); a.href = "index.html#map"; p.appendChild(a); box.appendChild(p); return;
      }
      tasks.filter(t => filter === "all" || t.subjectId === filter)
        .sort((a, b) => Number(a.completed) - Number(b.completed) || byUrgency(a, b))
        .forEach(t => {
          const key = `${t.subjectId}:${t.id}`;
          const b = el("button", `task${t.completed ? " done" : ""}`); b.type = "button";
          b.setAttribute("aria-pressed", String(key === selectedId));
          const info = el("span"); info.append(el("strong", "", t.title), el("small", "", `${subjectName(t.subjectId)} · ${t.completed ? "completada" : dueText(t)}`));
          b.append(el("span", "ic", t.completed ? "✅" : "📝"), info, el("span", "st", "⭐".repeat(STARS[t.priority] || 1)));
          b.addEventListener("click", () => pickTask(key));
          box.appendChild(b);
        });
    }
    function pickTask(key) {
      selectedId = selectedId === key ? null : key;
      renderTasks(); renderCtx(); renderQuick(); updateMentorThought();
      const t = currentTask();
      if (t) addMsg("mentor", `Vamos con «${t.title}» (${subjectName(t.subjectId)}, ${"⭐".repeat(STARS[t.priority] || 1)}): ${dueText(t)}.\n¿Qué necesitas: empezar, una pista o un plan de estudio?`);
    }
    function taskHistory() {
      let start = -1;
      for (let i = history.length - 1; i >= 0; i--) {
        if (history[i].role === "mentor" && history[i].text.startsWith("Vamos con «")) {
          start = i;
          break;
        }
      }
      return history.slice(start < 0 ? history.length : start).slice(-30).map(item => ({
        role: item.role,
        text: item.activity
          ? `${item.text}\n[Actividad interactiva: ${item.activity.question}]\n[Estado: ${item.activity.completed ? "el estudiante ya respondió" : "pendiente"}]`
          : item.text
      }));
    }
    function renderCtx() {
      const t = currentTask(), box = $("ctx"); box.replaceChildren(); box.hidden = !t;
      $("pomodoroLink").href = "estudio.html";
      if (!t) return;
      const off = el("button", "", "Quitar"); off.type = "button"; off.addEventListener("click", () => pickTask(selectedId));
      box.append(el("span", "", `📌 ${t.title}`), off);
    }
    function renderQuick() {
      const box = $("quick"); box.replaceChildren();
      if (!currentTask()) return;
      ["¿Por dónde empiezo?", "Dame una pista", "Hazme un plan de estudio", "Explícalo más fácil", "Revisa mi idea"]
        .forEach(q => { const b = el("button", "", q); b.type = "button"; b.addEventListener("click", () => send(q)); box.appendChild(b); });
    }

    /* ---------- Chat ---------- */
    function appendInlineText(parent, text) {
      const bold = /\*\*([^*]+)\*\*/g;
      let cursor = 0, match;
      while ((match = bold.exec(text))) {
        parent.append(document.createTextNode(text.slice(cursor, match.index)));
        parent.append(el("strong", "", match[1]));
        cursor = bold.lastIndex;
      }
      parent.append(document.createTextNode(text.slice(cursor)));
    }
    function appendMentorStep(parent, marker, text) {
      const step = el("div", "mentor-step");
      const number = marker.match(/\d/);
      step.appendChild(el("span", "mentor-step-number", number ? number[0] : "✦"));
      const copy = el("div", "mentor-step-copy");
      const titled = text.match(/^\*\*(.+?)\*\*:?\s*(.*)$/);
      if (titled) {
        const title = el("strong", "", titled[1]);
        copy.appendChild(title);
        if (titled[2]) {
          const detail = el("p");
          appendInlineText(detail, titled[2]);
          copy.appendChild(detail);
        }
      } else {
        appendInlineText(copy, text);
      }
      step.appendChild(copy);
      parent.appendChild(step);
    }
    function formatMentorText(bubbleNode, text) {
      const content = el("div", "bubble-content");
      let list = null, listType = "";
      const visualText = text.replace(/\s*([1-5]️⃣)\s*/gu, "\n$1 ");
      for (const line of visualText.split(/\r?\n/)) {
        if (!line.trim()) { list = null; listType = ""; continue; }
        const visualStep = line.match(/^\s*(1️⃣|2️⃣|3️⃣|4️⃣|5️⃣|[1-5][.)])\s*(.+)$/u);
        if (visualStep) {
          list = null; listType = "";
          appendMentorStep(content, visualStep[1], visualStep[2]);
          continue;
        }
        const heading = line.match(/^#{1,3}\s+(.+)$/);
        if (heading) {
          list = null; listType = "";
          const title = el("p", "bubble-heading");
          appendInlineText(title, heading[1]);
          content.appendChild(title);
          continue;
        }
        if (/^[\d\s()+\-×x÷=.,/]+$/.test(line.trim()) && /\d/.test(line) && /[=×x÷+\-]/.test(line)) {
          list = null; listType = "";
          content.appendChild(el("div", "mentor-equation", line.trim()));
          continue;
        }
        const section = line.match(/^(📘|🧩|🔎|💡|🎯|✨)?\s*\*\*(.+?)\*\*:?\s*$/u);
        if (section) {
          list = null; listType = "";
          const title = el("p", "bubble-heading");
          if (section[1]) title.append(el("span", "", section[1]));
          title.append(el("span", "", section[2]));
          content.appendChild(title);
          continue;
        }
        const item = line.match(/^\s*(?:[-*•]\s+)(.+)$/);
        const numbered = line.match(/^\s*\d+[.)]\s+(.+)$/);
        if (item || numbered) {
          const nextType = numbered ? "ol" : "ul";
          if (!list || listType !== nextType) {
            list = document.createElement(nextType);
            listType = nextType;
            content.appendChild(list);
          }
          const entry = document.createElement("li");
          appendInlineText(entry, (item || numbered)[1]);
          list.appendChild(entry);
          continue;
        }
        list = null; listType = "";
        const paragraph = el("p", /^(?:📌|🧠|💡|🔎|🌟|👉|🧩|📘|🪄|🎈|🌱|✅)/u.test(line.trim())
          ? "mentor-visual-note"
          : /^(?:Por ejemplo|Mira este ejemplo|Ejemplo)\b/i.test(line.trim())
            ? "mentor-example"
            : "");
        appendInlineText(paragraph, line);
        content.appendChild(paragraph);
      }
      bubbleNode.appendChild(content);
    }
    function bubble(role, text) {
      const row = el("div", `msg ${role}`);
      if (role === "mentor") { const a = el("span", "mav"); setAvatar(a); row.appendChild(a); }
      const message = el("div", "bubble");
      if (role === "mentor") formatMentorText(message, text);
      else message.textContent = text;
      row.appendChild(message); return row;
    }
    function scrollDown() { const m = $("msgs"); m.scrollTop = m.scrollHeight; }
    function saveHistory() {
      try { localStorage.setItem(chatKey, JSON.stringify(history)); } catch { /* sin espacio */ }
    }
    function addMsg(role, text, activity = null) {
      const message = { role, text, ts: Date.now() };
      if (activity) message.activity = activity;
      history.push(message); history = history.slice(-60); saveHistory();
      $("msgs").appendChild(bubble(role, text));
      if (activity) $("msgs").appendChild(renderActivity(activity, history.length - 1));
      scrollDown();
      return message;
    }
    function renderPomodoroAction(taskKey) {
      const task = tasks.find(item => `${item.subjectId}:${item.id}` === taskKey);
      if (!task) return null;
      const box = el("section", "pomodoro-action");
      box.setAttribute("aria-label", "Continuar con la misión en Pomodoro");
      box.appendChild(el("p", "", "¡Demostraste que comprendiste el tema! Ahora puedes continuar con esta misión en una sesión de estudio."));
      const link = el("a", "", "⏱ Continuar al Pomodoro");
      link.href = `estudio.html?materia=${encodeURIComponent(task.subjectId)}&tarea=${encodeURIComponent(task.id)}`;
      link.addEventListener("click", event => {
        event.preventDefault();
        try {
          localStorage.setItem(`studyPlayPomodoroMentor:${owner}:${task.subjectId}:${task.id}`, JSON.stringify({
            subjectId: task.subjectId,
            taskId: task.id,
            mentor: voice.name,
            explanation: history.find(item => item.learningExplanation && item.taskKey === taskKey)?.text || "",
            history: taskHistory()
          }));
          location.href = link.href;
        } catch (error) {
          console.error("No se pudo preparar la sesión Pomodoro:", error);
          box.appendChild(el("p", "error", "No se pudo guardar la explicación. Vuelve a intentarlo."));
        }
      });
      box.appendChild(link);
      return box;
    }
    function renderActivity(activity, historyIndex) {
      const card = el("section", "activity-card");
      card.setAttribute("aria-label", "Actividad interactiva del mentor");
      const header = el("div", "activity-head");
      header.append(el("span", "activity-icon", activity.type === "true_false" ? "⚖️" : activity.type === "short_answer" ? "✍️" : "🎯"));
      const title = el("span");
      title.append(el("strong", "", "¡Reto del mentor!"), el("small", "", "Responde aquí y luego revisamos juntos"));
      header.appendChild(title);
      card.append(header, el("p", "activity-question", activity.question));

      if (activity.completed) {
        card.appendChild(el("p", "activity-status", "✅ Respuesta enviada. Revisa la retroalimentación del mentor en el chat."));
        return card;
      }

      const form = el("form", "activity-form");
      if (activity.type === "short_answer") {
        const answer = document.createElement("input");
        answer.className = "activity-answer"; answer.name = "answer"; answer.type = "text";
        answer.maxLength = 300; answer.required = true; answer.autocomplete = "off";
        answer.setAttribute("aria-label", "Escribe tu respuesta al reto");
        answer.placeholder = "Escribe tu respuesta…";
        form.appendChild(answer);
      } else {
        const options = activity.type === "true_false" && !activity.options.length
          ? ["Verdadero", "Falso"]
          : activity.options;
        const group = document.createElement("fieldset");
        group.className = "activity-options";
        group.setAttribute("aria-label", "Opciones de respuesta");
        options.forEach((option, index) => {
          const label = el("label", "activity-option");
          const input = document.createElement("input");
          input.type = "radio"; input.name = "answer"; input.value = option; input.required = index === 0;
          label.append(input, el("span", "", option));
          group.appendChild(label);
        });
        form.appendChild(group);
      }
      const submit = el("button", "activity-submit", "Enviar mi respuesta ✨");
      submit.type = "submit";
      form.appendChild(submit);
      form.addEventListener("submit", event => {
        event.preventDefault();
        if (busy || !form.reportValidity()) return;
        const answer = new FormData(form).get("answer");
        if (typeof answer !== "string" || !answer.trim()) return;
        history[historyIndex].activity.completed = true;
        saveHistory();
        card.replaceWith(renderActivity(history[historyIndex].activity, historyIndex));
        send(answer.trim(), `Mi respuesta al reto: ${answer.trim()}`, history[historyIndex].activity.taskKey);
      });
      card.appendChild(form);
      return card;
    }
    function greet() { addMsg("mentor", `${voice.hi} Soy ${voice.name}. Elige una misión a la izquierda y cuéntame en qué te trabas.`); }
    function renderAll() {
      const m = $("msgs"); m.replaceChildren();
      history.forEach((item, index) => {
        m.appendChild(bubble(item.role, item.text));
        if (item.activity) m.appendChild(renderActivity(item.activity, index));
        if (item.pomodoroTask) {
          const action = renderPomodoroAction(item.pomodoroTask);
          if (action) m.appendChild(action);
        }
      });
      if (!history.length) greet();
      scrollDown();
    }

    /* ---------- Respuestas del mentor ---------- */
    function topicTip(t) {
      const s = `${t.title} ${t.subject || ""}`.toLowerCase();
      if (/ecuaci|álgebra|algebra/.test(s)) return "Aísla la incógnita: lo que hagas de un lado de la igualdad, hazlo también del otro.";
      if (/fracci|aritm/.test(s)) return "Busca un denominador común antes de sumar o restar, y simplifica al final.";
      if (/geometr/.test(s)) return "Haz un dibujo y marca los datos que ya conoces; casi siempre aparece la fórmula que necesitas.";
      if (/c[aá]lcul|derivad|integral|l[ií]mite/.test(s)) return "Identifica primero qué regla aplica (suma, producto, cadena) y luego calcula.";
      if (/lectur|leer|resumen/.test(s)) return "Lee completo una vez, subraya las ideas principales y resúmelas en tres frases.";
      if (/ensayo|redact|escrib/.test(s)) return "Haz un esquema: idea central, tres argumentos y cierre. Después escribe.";
      return "Escribe en una línea qué te piden, qué datos tienes y qué te falta.";
    }
    function localMentor(q, t) {
      const s = q.toLowerCase(), has = (...w) => w.some(x => s.includes(x));
      const pending = tasks.filter(x => !x.completed).sort(byUrgency);
      if (has("cansad", "estres", "agobi", "motiv", "no puedo", "ánimo", "animo")) return `${voice.cheer}\nProbemos 10 minutos con una sola tarea${t ? `: «${t.title}»` : ""}. Después decides si sigues.`;
      if (has("avance", "progreso", "resumen", "cuántas", "cuantas")) {
        const done = tasks.length - pending.length;
        return tasks.length ? `Llevas ${done} de ${tasks.length} misiones completadas y te quedan ${pending.length}.${pending[0] ? `\nLa más urgente: «${pending[0].title}» (${subjectName(pending[0].subjectId)}, ${dueText(pending[0])}).` : "\n¡Las terminaste todas! 🏆"}` : "Todavía no veo misiones registradas. Crea una en tus materias y la revisamos.";
      }
      if (!t && has("primero", "prioridad", "urgente", "pronto", "entrega", "fecha", "cuándo", "cuando")) {
        if (!pending.length) return "No tienes misiones pendientes. ¡Buen trabajo!";
        return "Te propongo este orden:\n" + pending.slice(0, 3).map((x, i) => `${i + 1}. «${x.title}» (${subjectName(x.subjectId)}, ${dueText(x)})`).join("\n") + "\nToca una en la lista para trabajarla conmigo.";
      }
      if (!t) return has("hola", "buenas", "hey") ? `${voice.hi} ¿Con qué misión te ayudo?` : "Elige una misión en la lista de la izquierda y te ayudo con ella. También puedes preguntarme qué hacer primero o cómo vas.";
      const n = POMS[t.priority] || 1;
      if (has("plan", "organiza", "tiempo", "cuánto", "cuanto", "pomodoro")) return `Plan para «${t.title}» (${dueText(t)}):\n• ${n} ${n === 1 ? "bloque" : "bloques"} de 25 min con 5 min de descanso.\n• Bloque 1: entender lo que piden y anotar datos.\n• ${n > 1 ? "Bloque 2: resolver la parte principal.\n• " : ""}${n > 2 ? "Bloque 3: revisar y corregir.\n• " : ""}Al terminar, marca la misión como cumplida.\nCuando demuestres que comprendiste el tema en los retos, podrás continuar con esta misión en el Pomodoro.`;
      if (has("pista", "atasc", "no entiendo", "ayuda", "difícil", "dificil", "trab")) return `Te doy una pista en vez de la respuesta, así aprendes más:\n${topicTip(t)}\n¿En qué paso exacto te quedas? Cuéntame lo que ya intentaste.`;
      if (has("fácil", "facil", "explica", "simple", "ejemplo")) return `Hagámoslo simple. Divide «${t.title}» en tres preguntas:\n1. ¿Qué me piden?\n2. ¿Qué datos tengo?\n3. ¿Qué paso pequeño puedo hacer ya?\n${topicTip(t)}`;
      if (has("revis", "correcto", "verific", "terminé", "termine", "listo", "mi idea")) return "Cuéntame tu idea o tu resultado con tus palabras y lo revisamos juntos. Antes de enviarlo, comprueba que respondiste justo lo que pedía el enunciado y que los pasos tienen sentido.";
      if (has("empez", "comenz", "por dónde", "por donde", "cómo", "como")) return `Para empezar «${t.title}»:\n1. Lee el enunciado completo una vez.\n2. Anota qué te piden y con qué datos cuentas.\n3. Haz primero la parte más fácil.\n${topicTip(t)}`;
      return `Sobre «${t.title}»: ${topicTip(t)}\n¿Quieres una pista, un plan de estudio o que revisemos tu idea?`;
    }
    async function askMentor(payload) {
      if (MENTOR_API_URL) {
        if (location.protocol === "file:") {
          throw new Error("Este chat se abrió como archivo y el navegador bloquea la conexión. Inicia el servidor con `npm start` y abre Study Play en http://127.0.0.1:4173.");
        }
        let lastError;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const res = await fetch(MENTOR_API_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
            const contentType = res.headers.get("content-type") || "";
            if (!contentType.includes("application/json")) {
              const responseText = (await res.text()).slice(0, 160);
              throw new Error(`El servidor devolvió una respuesta inesperada (HTTP ${res.status}). ${responseText}`);
            }
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || `Error HTTP ${res.status}`);
            if (typeof data.reply !== "string" || !data.reply.trim()) throw new Error("El servidor devolvió una respuesta inválida.");
            if (!["not_assessed", "in_progress", "understood", "needs_support"].includes(data.assessment)) {
              throw new Error("El servidor devolvió un estado de evaluación inválido.");
            }
            return data;
          } catch (error) {
            lastError = error;
            if (!(error instanceof Error) || !error.message.includes("ocupados") || attempt === 1) throw error;
            await delay(1500);
          }
        }
        throw lastError;
      }
      const reply = localMentor(payload.question, payload.task);
      return {
        reply: window.StudyPlayI18n?.translateText(reply) || reply,
        activity: null,
        assessment: "not_assessed"
      };
    }
    async function send(text, displayText = text, taskKey = selectedId) {
      text = text.trim(); if (!text || busy) return;
      const isInitialExplanation = markInitialExplanation;
      busy = true; $("send").disabled = true; addMsg("user", displayText); $("input").value = ""; autosize();
      const typing = bubble("mentor", ""); const dots = el("div", "dots"); dots.append(el("i"), el("i"), el("i")); typing.querySelector(".bubble").appendChild(dots);
      $("msgs").appendChild(typing); scrollDown();
      let result;
      let requestSucceeded = true;
      let responseTask = null;
      try {
        responseTask = taskForKey(taskKey);
        result = await askMentor({ question: text, mentor: voice.name, task: responseTask, tasks: responseTask ? [responseTask] : [], history: taskHistory(), language: window.StudyPlayI18n?.language || "es" });
      }
      catch (err) {
        requestSucceeded = false;
        console.error("Error al consultar al mentor:", err);
        result = { reply: err instanceof Error && err.message.includes("ocupados")
          ? "Gemini está recibiendo muchas solicitudes y sus modelos no están disponibles ahora. Espera unos segundos y vuelve a intentarlo."
          : err instanceof Error && err.message.includes("Failed to fetch")
            ? "No pude conectar con el servidor del mentor. Comprueba que esté iniciado y vuelve a intentarlo."
          : err instanceof Error
            ? err.message
            : "No pude responder por un error inesperado.", activity: null };
      }
      if (!reduced) await delay(450 + Math.random() * 400);
      typing.remove();
      const responseTaskKey = responseTask ? `${responseTask.subjectId}:${responseTask.id}` : null;
      if (result.activity && responseTaskKey) result.activity.taskKey = responseTaskKey;
      const answer = addMsg("mentor", result.reply || "¿Me lo cuentas de otra forma?", result.activity);
      if (responseTaskKey) answer.taskKey = responseTaskKey;
      if (responseTaskKey) saveHistory();
      if (isInitialExplanation && requestSucceeded && responseTaskKey) {
        answer.learningExplanation = true;
        markInitialExplanation = false;
        saveHistory();
      }
      busy = false; $("send").disabled = false; $("input").focus();
      if (requestSucceeded
        && responseTaskKey
        && result.assessment === "understood"
        && !result.activity
        && !history.some(item => item.pomodoroTask === responseTaskKey)
        && completedAssessmentQuestions(responseTaskKey) >= 3) {
        answer.pomodoroTask = responseTaskKey;
        saveHistory();
        const action = renderPomodoroAction(answer.pomodoroTask);
        if (action) $("msgs").appendChild(action);
        scrollDown();
      }
    }
    function autosize() { const i = $("input"); i.style.height = "auto"; i.style.height = Math.min(i.scrollHeight, 120) + "px"; }

    $("form").addEventListener("submit", e => { e.preventDefault(); send($("input").value); });
    $("input").addEventListener("input", autosize);
    $("input").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send($("input").value); } });
    $("clearChat").addEventListener("click", () => { history = []; try { localStorage.removeItem(chatKey); } catch { /* ok */ } renderAll(); });

    /* ---------- Inicio ---------- */
    $("headName").textContent = voice.name;
    const mentorImages = {
      "zorro-spark": "assets/images/imagen_oficial_zorro_spark.png",
      "panda-zen": "assets/images/imagen_oficial_panda_zen.png",
      "gata-luna": "assets/images/imagen_oficial_gata_luna.png",
      "tortuga-sage": "assets/images/imagen_oficial_tortuga_sage.png"
    };
    if (mentorImages[mentorId]) $("mentorFigure").src = mentorImages[mentorId];
    else $("mentorFigure").hidden = true;
    updateMentorThought();
    if (user) {
      $("navUserName").textContent = user.nombre;
      const s = Number(user.racha) || 0; $("streak").textContent = `🔥 ${s} ${s === 1 ? "día" : "días"}`;
      if (user.nombre) $("avatar").textContent = user.nombre.trim().charAt(0).toUpperCase();
    }
    renderFilters(); renderTasks(); renderCtx(); renderQuick(); renderAll();
    if (requestedTaskKey && tasks.some(t => `${t.subjectId}:${t.id}` === requestedTaskKey)) {
      pickTask(requestedTaskKey);
      if (params.get("iniciar") === "explicacion") {
        markInitialExplanation = true;
        const cleanUrl = new URL(location.href);
        cleanUrl.searchParams.delete("iniciar");
        window.history.replaceState(null, "", cleanUrl);
        send("Explícame esta misión paso a paso.");
      }
    }
