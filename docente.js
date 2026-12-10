(() => {
  const $ = selector => document.querySelector(selector);
  const list = $("#studentList");
  const status = $("#teacherStatus");
  let currentStudents = [];
  let knownDeliveries = null;
  let unreadDeliveries = [];
  let deliveryCheckInProgress = false;
  const subjectNames = {
    espanol: "Español",
    ciencias: "Ciencias Naturales",
    matematicas: "Matemáticas"
  };
  const trimesterNames = {
    0: "Sin trimestre",
    1: "Primer trimestre",
    2: "Segundo trimestre",
    3: "Tercer trimestre"
  };

  async function request(url, options = {}) {
    const response = await fetch(url, options);
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error("El servidor devolvió una respuesta inválida.");
    }
    if (!response.ok) {
      const error = new Error(result.error || "No se pudo completar la solicitud.");
      error.status = response.status;
      throw error;
    }
    return result;
  }

  function addText(parent, tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = text;
    parent.appendChild(element);
    return element;
  }

  function formatDate(value) {
    if (!value) return "Fecha no registrada";
    const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
    return Number.isNaN(date.getTime()) ? "Fecha no registrada" : new Intl.DateTimeFormat(window.StudyPlayI18n?.locale || "es", {
      day: "numeric",
      month: "short",
      year: "numeric"
    }).format(date);
  }

  function deliverySignature(delivery) {
    return JSON.stringify([
      delivery.studentId,
      delivery.taskId,
      delivery.completedAt,
      delivery.subjectId,
      delivery.title,
      delivery.subject,
      delivery.dueDate,
      delivery.priority,
      delivery.description,
      delivery.studentGrade,
      delivery.trimester
    ]);
  }

  function renderDeliveryNotice() {
    const notice = $("#deliveryNotice");
    const noticeList = $("#deliveryNoticeList");
    noticeList.replaceChildren();
    if (!unreadDeliveries.length) {
      notice.hidden = true;
      return;
    }

    notice.hidden = false;
    $("#deliveryNoticeHeading").textContent = unreadDeliveries.length === 1
      ? "Nueva misión completada"
      : `${unreadDeliveries.length} nuevas misiones completadas`;
    for (const delivery of unreadDeliveries) {
      const item = document.createElement("li");
      const grade = delivery.studentGrade === null
        ? "sin nota registrada"
        : `nota registrada: ${delivery.studentGrade.toFixed(1)} / 5`;
      addText(item, "span", "", `${delivery.studentName} · ${delivery.title} · ${subjectNames[delivery.subjectId]} · ${grade}`);
      const button = addText(item, "button", "teacher-button secondary", "Revisar");
      button.type = "button";
      button.addEventListener("click", () => showDelivery(delivery));
      noticeList.appendChild(item);
    }
  }

  async function checkNewDeliveries() {
    if (deliveryCheckInProgress || document.visibilityState !== "visible") return;
    deliveryCheckInProgress = true;
    try {
      const result = await request("/api/teacher/notifications");
      const currentDeliveries = new Map(result.deliveries.map(delivery => [
        deliverySignature(delivery),
        delivery
      ]));
      const newlyReceived = knownDeliveries
        ? [...currentDeliveries].filter(([signature]) => !knownDeliveries.has(signature)).map(([, delivery]) => delivery)
        : [];
      knownDeliveries = new Set(currentDeliveries.keys());
      if (newlyReceived.length) {
        unreadDeliveries = [...newlyReceived, ...unreadDeliveries]
          .filter((delivery, index, deliveries) =>
            deliveries.findIndex(item => deliverySignature(item) === deliverySignature(delivery)) === index)
          .slice(0, 10);
        renderDeliveryNotice();
      }
    } catch (error) {
      if (error.status === 401) {
        location.href = "login.html";
        return;
      }
      status.textContent = error instanceof TypeError
        ? "No se pudieron comprobar las nuevas entregas."
        : error.message;
    } finally {
      deliveryCheckInProgress = false;
    }
  }

  async function showDelivery(delivery) {
    $("#subjectFilter").value = delivery.subjectId;
    $("#trimesterFilter").value = String(delivery.trimester ?? 0);
    $("#reviewFilter").value = "pending";
    await loadDashboard();
    const card = [...list.querySelectorAll(".teacher-mission")].find(mission =>
      mission.dataset.studentId === delivery.studentId && mission.dataset.taskId === delivery.taskId);
    if (!card) {
      status.textContent = "La entrega fue notificada, pero no aparece en los filtros seleccionados.";
      return;
    }
    card.closest(".teacher-student").open = true;
    card.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function updateSummary(summary) {
    $("#studentCount").textContent = summary.studentCount;
    $("#completedCount").textContent = summary.completedCount;
    $("#pendingCount").textContent = summary.pendingCount;
    $("#pendingTaskCount").textContent = summary.pendingCount;
    $("#averageGrade").textContent = summary.averageGrade === null
      ? "—"
      : `${summary.averageGrade.toFixed(1)} / 5`;

    const progress = summary.completedCount
      ? Math.round(summary.reviewedCount / summary.completedCount * 100)
      : 0;
    $("#reviewProgressPercent").textContent = `${progress}%`;
    $("#reviewProgressText").textContent =
      `${summary.reviewedCount} de ${summary.completedCount} entregas revisadas.`;
    $("#reviewProgressFill").style.width = `${progress}%`;
    $("#reviewProgressBar").setAttribute("aria-valuenow", String(progress));
  }

  function updateClass(dashboard) {
    const subjectName = subjectNames[dashboard.subject];
    const trimesterName = trimesterNames[dashboard.trimester];
    $("#teacherClassName").textContent = `${subjectName} · ${trimesterName}`;
    $("#classSubject").textContent = subjectName;
    $("#classTrimester").textContent = trimesterName;
  }

  async function saveReview(studentId, mission, form, button) {
    const data = new FormData(form);
    button.disabled = true;
    status.textContent = "";
    try {
      await request("/api/teacher/review", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          taskId: mission.id,
          verdict: data.get("verdict"),
          teacherGrade: Number(data.get("teacherGrade")),
          comment: data.get("comment")
        })
      });
      status.textContent = `Revisión guardada: ${mission.title}.`;
      await loadDashboard();
    } catch (error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  }

  function renderMission(student, mission) {
    const card = document.createElement("article");
    card.className = "teacher-mission";
    card.dataset.studentId = student.id;
    card.dataset.taskId = mission.id;
    card.classList.add(`review-state-${mission.reviewStatus}`);

    const heading = document.createElement("div");
    heading.className = "mission-heading";
    addText(heading, "h4", "", mission.title);
    const badgeText = mission.reviewStatus === "pending"
      ? "Pendiente"
      : mission.reviewStatus === "correct" ? "Correcta" : "Requiere corrección";
    const badge = addText(heading, "span", `review-badge ${mission.reviewStatus}`, badgeText);
    badge.setAttribute("aria-label", `Estado de la misión: ${badgeText}`);
    card.appendChild(heading);

    addText(card, "p", "mission-meta", [
      mission.topic || subjectNames[$("#subjectFilter").value],
      `Completada ${formatDate(mission.completedAt)}`,
      `Nota del estudiante: ${mission.studentGrade === null ? "sin nota" : `${mission.studentGrade.toFixed(1)} / 5`}`
    ].join(" · "));

    const details = document.createElement("details");
    details.className = "mission-details";
    addText(details, "summary", "", "Ver enunciado y detalles de la misión");
    addText(details, "p", "", mission.description || "El estudiante no agregó detalles adicionales.");
    card.appendChild(details);

    if (mission.reviewStatus !== "pending") {
      addText(card, "p", "official-grade", `Nota confirmada por docente: ${mission.teacherGrade.toFixed(1)} / 5`);
      if (mission.teacherComment) addText(card, "p", "teacher-comment", mission.teacherComment);
    }

    const form = document.createElement("form");
    form.className = "review-form";
    const verdictLabel = document.createElement("label");
    verdictLabel.append(document.createTextNode("Resultado "), Object.assign(document.createElement("select"), { name: "verdict" }));
    const verdictSelect = verdictLabel.querySelector("select");
    verdictSelect.required = true;
    verdictSelect.add(new Option("Selecciona un resultado", ""));
    for (const [value, label] of [["correct", "Correcta"], ["incorrect", "Requiere corrección"]]) {
      verdictSelect.add(new Option(label, value));
    }
    if (mission.reviewStatus !== "pending") verdictSelect.value = mission.reviewStatus;

    const gradeLabel = document.createElement("label");
    gradeLabel.append(document.createTextNode("Nota docente / 5 "));
    const gradeInput = document.createElement("input");
    gradeInput.name = "teacherGrade";
    gradeInput.type = "number";
    gradeInput.min = "0";
    gradeInput.max = "5";
    gradeInput.step = "0.1";
    gradeInput.required = true;
    const initialGrade = mission.teacherGrade ?? mission.studentGrade;
    gradeInput.value = initialGrade === null ? "" : String(initialGrade);
    gradeLabel.appendChild(gradeInput);

    const commentLabel = document.createElement("label");
    commentLabel.append(document.createTextNode("Observación "));
    const comment = document.createElement("textarea");
    comment.name = "comment";
    comment.maxLength = 1000;
    comment.rows = 2;
    comment.value = mission.teacherComment || "";
    commentLabel.appendChild(comment);

    const submit = document.createElement("button");
    submit.type = "submit";
    submit.className = "teacher-button";
    submit.textContent = mission.reviewStatus === "pending" ? "Guardar revisión" : "Actualizar revisión";
    form.append(verdictLabel, gradeLabel, commentLabel, submit);
    form.addEventListener("submit", event => {
      event.preventDefault();
      if (form.reportValidity()) saveReview(student.id, mission, form, submit);
    });
    card.appendChild(form);
    return card;
  }

  function renderStudents(students) {
    const filter = $("#reviewFilter").value;
    currentStudents = students;
    list.replaceChildren();
    let visibleStudents = 0;
    for (const student of students) {
      const missions = student.missions.filter(mission => filter === "all"
        || (filter === "pending" ? mission.reviewStatus === "pending" : mission.reviewStatus !== "pending"));
      if (filter !== "all" && missions.length === 0) continue;
      visibleStudents++;

      const details = document.createElement("details");
      details.className = "teacher-student";
      if (missions.some(mission => mission.reviewStatus === "pending")) details.open = true;
      const summary = document.createElement("summary");
      const identity = document.createElement("span");
      identity.className = "student-identity";
      addText(identity, "strong", "", student.name);
      addText(identity, "small", "", student.email);
      const metrics = addText(summary, "span", "student-metrics",
        `${student.completedCount} entregadas · ${student.reviewedCount} revisadas · Promedio ${student.averageGrade === null ? "—" : `${student.averageGrade.toFixed(1)}/5`}`);
      summary.append(identity, metrics);
      details.appendChild(summary);

      const missionList = document.createElement("div");
      missionList.className = "mission-list";
      if (missions.length) {
        missions.forEach(mission => missionList.appendChild(renderMission(student, mission)));
      } else {
        addText(missionList, "p", "empty-message", "No hay misiones completadas para esta materia y trimestre.");
      }
      details.appendChild(missionList);
      list.appendChild(details);
    }
    if (!visibleStudents) addText(list, "p", "empty-message", "No hay estudiantes o entregas para los filtros seleccionados.");
  }

  async function loadDashboard() {
    const subject = $("#subjectFilter").value;
    const trimester = $("#trimesterFilter").value;
    status.textContent = "Cargando entregas…";
    $("#refreshDashboard").disabled = true;
    try {
      const dashboard = await request(
        `/api/teacher/dashboard?subject=${encodeURIComponent(subject)}&trimester=${encodeURIComponent(trimester)}`
      );
      updateSummary(dashboard.summary);
      updateClass(dashboard);
      renderStudents(dashboard.students);
      status.textContent = `${dashboard.summary.completedCount} misiones completadas en ${subjectNames[subject]}, trimestre ${trimester}.`;
    } catch (error) {
      status.textContent = error instanceof TypeError
        ? "No se pudo conectar con el servidor de Study Play."
        : error.message;
      list.replaceChildren();
    } finally {
      $("#refreshDashboard").disabled = false;
    }
  }

  async function initialize() {
    try {
      const session = await request("/api/auth/me");
      if (!session.user) {
        location.href = "login.html";
        return;
      }
      if (session.user.role !== "teacher") {
        location.href = "index.html";
        return;
      }
      $("#teacherGreeting").textContent = `Hola, ${session.user.nombre}. Consulta notas, avance y tareas pendientes de tus estudiantes.`;
      $("#teacherAvatar").textContent = session.user.nombre.trim().charAt(0).toUpperCase() || "D";
    } catch (error) {
      if (error.status === 401) {
        location.href = "login.html";
        return;
      }
      status.textContent = error.message;
      return;
    }
    $("#subjectFilter").addEventListener("change", loadDashboard);
    $("#trimesterFilter").addEventListener("change", loadDashboard);
    $("#reviewFilter").addEventListener("change", loadDashboard);
    $("#refreshDashboard").addEventListener("click", loadDashboard);
    $("#showPendingReviews").addEventListener("click", () => {
      $("#reviewFilter").value = "pending";
      renderStudents(currentStudents);
      $("#missionsSection").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    $("#dismissDeliveryNotice").addEventListener("click", () => {
      unreadDeliveries = [];
      renderDeliveryNotice();
    });
    $("#teacherLogout").addEventListener("click", async () => {
      try {
        await request("/api/auth/logout", { method: "POST" });
      } catch (error) {
        status.textContent = error.message;
        return;
      }
      localStorage.removeItem("studyPlayUser");
      location.href = "login.html";
    });
    await loadDashboard();
    await checkNewDeliveries();
    window.setInterval(checkNewDeliveries, 15000);
    document.addEventListener("visibilitychange", checkNewDeliveries);
    window.addEventListener("focus", checkNewDeliveries);
  }

  initialize();
})();
