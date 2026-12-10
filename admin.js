(() => {
  const numberFormat = new Intl.NumberFormat("es-CO");
  const gradeFormat = new Intl.NumberFormat("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const subjectNames = {
    espanol: "Español",
    ciencias: "Ciencias Naturales",
    matematicas: "Matemáticas"
  };
  const distributionRanges = [
    { key: "belowThree", label: "Menos de 3,0", color: "#d66b66" },
    { key: "fromThreeToFour", label: "3,0 – 3,9", color: "#ed9a51" },
    { key: "fromFourToFourFive", label: "4,0 – 4,4", color: "#5484d2" },
    { key: "fromFourFive", label: "4,5 – 5,0", color: "#4c9e72" }
  ];
  const status = document.querySelector("#adminStatus");
  const refreshButton = document.querySelector("#refreshDashboard");

  async function request(url, options) {
    const response = await fetch(url, options);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "No se pudo cargar el informe.");
    return result;
  }

  function formatGrade(value) {
    return Number.isFinite(value) ? gradeFormat.format(value) : "—";
  }

  function addSvgElement(svg, name, attributes) {
    const element = document.createElementNS("http://www.w3.org/2000/svg", name);
    Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
    svg.appendChild(element);
    return element;
  }

  function renderMonthlyChart(monthly) {
    const container = document.querySelector("#monthlyChart");
    container.replaceChildren();
    const validMonths = monthly.filter(item => Number.isFinite(item.averageGrade));
    if (!validMonths.length) {
      const empty = document.createElement("p");
      empty.className = "chart-empty";
      empty.textContent = "Aún no hay notas confirmadas para mostrar.";
      container.appendChild(empty);
      return;
    }

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "monthly-chart");
    svg.setAttribute("viewBox", "0 0 600 220");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", `Promedio mensual de notas confirmadas durante los últimos 12 meses: ${validMonths
      .map(item => `${item.month}: ${formatGrade(item.averageGrade)} sobre 5`)
      .join(", ")}`);

    const left = 39;
    const right = 588;
    const top = 14;
    const bottom = 178;
    [0, 2.5, 5].forEach(value => {
      const y = bottom - value / 5 * (bottom - top);
      addSvgElement(svg, "line", { x1: left, y1: y, x2: right, y2: y, class: "chart-grid" });
      const label = addSvgElement(svg, "text", { x: 2, y: y + 4, class: "chart-axis-label" });
      label.textContent = gradeFormat.format(value);
    });

    const points = monthly.map((item, index) => {
      const x = monthly.length > 1 ? left + index * (right - left) / (monthly.length - 1) : (left + right) / 2;
      const y = Number.isFinite(item.averageGrade)
        ? bottom - Math.max(0, Math.min(5, item.averageGrade)) / 5 * (bottom - top)
        : null;
      return { x, y, item };
    });

    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1];
      const current = points[index];
      if (previous.y !== null && current.y !== null) {
        addSvgElement(svg, "line", {
          x1: previous.x,
          y1: previous.y,
          x2: current.x,
          y2: current.y,
          class: "chart-line"
        });
      }
    }

    points.forEach(({ x, y, item }, index) => {
      if (y !== null) {
        const point = addSvgElement(svg, "circle", { cx: x, cy: y, r: 4, class: "chart-point" });
        point.setAttribute("aria-label", `${item.month}: promedio ${formatGrade(item.averageGrade)} sobre 5`);
      }
      if (index % 2 === 0 || index === points.length - 1) {
        const date = new Date(`${item.month}-01T00:00:00Z`);
        const label = addSvgElement(svg, "text", {
          x,
          y: 202,
          "text-anchor": "middle",
          class: "chart-axis-label"
        });
        label.textContent = new Intl.DateTimeFormat(window.StudyPlayI18n?.locale || "es-CO", { month: "short", timeZone: "UTC" })
          .format(date)
          .replace(".", "");
      }
    });

    container.appendChild(svg);
  }

  function renderDistribution(distribution) {
    const total = distribution.studentsWithGrades;
    const legend = document.querySelector("#gradeLegend");
    document.querySelector("#studentsWithGrades").textContent = numberFormat.format(total);
    legend.replaceChildren();
    let offset = 0;
    const segments = distributionRanges.map(range => {
      const count = distribution[range.key];
      const degrees = total ? count / total * 360 : 0;
      const segment = `${range.color} ${offset}deg ${offset + degrees}deg`;
      offset += degrees;

      const item = document.createElement("li");
      const swatch = document.createElement("span");
      swatch.className = "legend-swatch";
      swatch.style.backgroundColor = range.color;
      const label = document.createElement("span");
      label.textContent = range.label;
      const value = document.createElement("strong");
      value.textContent = numberFormat.format(count);
      item.append(swatch, label, value);
      legend.appendChild(item);
      return segment;
    });
    document.querySelector("#gradeDonut").style.background = total
      ? `conic-gradient(${segments.join(", ")})`
      : "conic-gradient(#e9edf3 0deg 360deg)";
  }

  function renderSubjects(subjects) {
    const subjectList = document.querySelector("#subjectList");
    subjectList.replaceChildren();
    subjects.forEach(subject => {
      const row = document.createElement("div");
      row.className = "subject-row";
      const name = document.createElement("strong");
      name.className = "subject-name";
      name.textContent = subjectNames[subject.subjectId] || subject.subjectId;

      const progress = document.createElement("div");
      progress.className = "subject-progress";
      const copy = document.createElement("div");
      copy.className = "subject-progress-copy";
      const reviewedLabel = document.createElement("span");
      reviewedLabel.textContent = `${numberFormat.format(subject.reviewedCount)} de ${numberFormat.format(subject.completedCount)} revisadas`;
      const percentage = subject.completedCount
        ? Math.round(subject.reviewedCount / subject.completedCount * 100)
        : 0;
      const percentLabel = document.createElement("span");
      percentLabel.textContent = `${percentage}%`;
      copy.append(reviewedLabel, percentLabel);

      const track = document.createElement("div");
      track.className = "subject-track";
      track.setAttribute("role", "progressbar");
      track.setAttribute("aria-label", `Entregas revisadas en ${name.textContent}`);
      track.setAttribute("aria-valuemin", "0");
      track.setAttribute("aria-valuemax", "100");
      track.setAttribute("aria-valuenow", String(percentage));
      const fill = document.createElement("span");
      fill.style.width = `${percentage}%`;
      track.appendChild(fill);
      progress.append(copy, track);

      const grade = document.createElement("div");
      grade.className = "subject-grade";
      grade.textContent = formatGrade(subject.averageGrade);
      const outOf = document.createElement("small");
      outOf.textContent = "sobre 5,0";
      grade.appendChild(outOf);
      row.append(name, progress, grade);
      subjectList.appendChild(row);
    });
  }

  function renderReport(report) {
    const totals = report.totals;
    document.querySelector("#studentCount").textContent = numberFormat.format(totals.studentCount);
    document.querySelector("#teacherCount").textContent = numberFormat.format(totals.teacherCount);
    document.querySelector("#averageGrade").textContent = formatGrade(totals.averageGrade);
    document.querySelector("#pendingCount").textContent = numberFormat.format(totals.pendingCount);
    document.querySelector("#completedCount").textContent =
      `de ${numberFormat.format(totals.completedCount)} entregas completadas`;
    document.querySelector("#reviewedCount").textContent = numberFormat.format(totals.reviewedCount);
    document.querySelector("#correctCount").textContent = numberFormat.format(totals.correctCount);
    document.querySelector("#incorrectCount").textContent = numberFormat.format(totals.incorrectCount);

    const reviewedPercent = totals.completedCount
      ? Math.round(totals.reviewedCount / totals.completedCount * 100)
      : 0;
    document.querySelector("#reviewProgressBar").setAttribute("aria-valuenow", String(reviewedPercent));
    document.querySelector("#reviewProgressFill").style.width = `${reviewedPercent}%`;
    document.querySelector("#reviewProgressText").textContent =
      `${reviewedPercent}% revisadas · ${numberFormat.format(totals.pendingCount)} pendientes de ${numberFormat.format(totals.completedCount)} entregas completadas.`;

    renderMonthlyChart(report.monthly);
    renderDistribution(report.distribution);
    renderSubjects(report.subjects);

    const updatedAt = new Date(report.generatedAt);
    document.querySelector("#reportUpdated").textContent = `Datos actualizados: ${new Intl.DateTimeFormat(window.StudyPlayI18n?.locale || "es-CO", {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(updatedAt)}`;
  }

  async function loadDashboard() {
    status.textContent = "";
    refreshButton.disabled = true;
    try {
      const session = await request("/api/auth/me");
      if (!session.user) {
        location.href = "login.html";
        return;
      }
      if (session.user.role !== "admin") {
        location.href = session.user.role === "teacher" ? "docente.html" : "index.html";
        return;
      }

      const name = session.user.nombre || "Administrador";
      document.querySelector("#adminName").textContent = name;
      document.querySelector("#adminAvatar").textContent = name.trim().charAt(0).toUpperCase() || "A";
      document.querySelector("#reportSubtitle").textContent = `Hola, ${name}. Consulta el avance y los resultados registrados por la comunidad.`;
      renderReport(await request("/api/admin/dashboard"));
    } catch (error) {
      if (error instanceof TypeError) {
        status.textContent = "No se pudo conectar con el servidor. Verifica tu conexión e inténtalo de nuevo.";
      } else {
        status.textContent = error.message;
      }
    } finally {
      refreshButton.disabled = false;
    }
  }

  refreshButton.addEventListener("click", loadDashboard);
  document.querySelector("#adminLogout").addEventListener("click", async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await request("/api/auth/logout", { method: "POST" });
      localStorage.removeItem("studyPlayUser");
      location.href = "login.html";
    } catch (error) {
      status.textContent = error instanceof TypeError
        ? "No se pudo conectar con el servidor para cerrar sesión."
        : error.message;
      button.disabled = false;
    }
  });

  loadDashboard();
})();
