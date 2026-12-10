(() => {
  const content = document.querySelector("#teacherProfile");
  const logoutButton = document.querySelector("#teacherLogout");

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

  function appendText(parent, tag, className, value) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = value;
    parent.appendChild(element);
    return element;
  }

  function render(user, summary) {
    content.replaceChildren();
    const card = document.createElement("section");
    card.className = "teacher-profile-card";
    appendText(card, "p", "eyebrow", "CUENTA PROFESIONAL");
    appendText(card, "h1", "", "Perfil docente");
    appendText(card, "p", "", "Administra tus datos y consulta tu actividad de revisión.");
    appendText(card, "span", "profile-role", "DOCENTE");

    const form = document.createElement("form");
    form.className = "teacher-profile-form";
    const nameLabel = document.createElement("label");
    nameLabel.append(document.createTextNode("Nombre"));
    const nameInput = document.createElement("input");
    nameInput.name = "name";
    nameInput.maxLength = 32;
    nameInput.required = true;
    nameInput.value = user.nombre || "";
    nameLabel.appendChild(nameInput);

    const emailLabel = document.createElement("label");
    emailLabel.append(document.createTextNode("Correo electrónico"));
    const emailInput = document.createElement("input");
    emailInput.name = "email";
    emailInput.type = "email";
    emailInput.maxLength = 254;
    emailInput.required = true;
    emailInput.value = user.email || "";
    emailLabel.appendChild(emailInput);

    const saveButton = document.createElement("button");
    saveButton.className = "teacher-button";
    saveButton.type = "submit";
    saveButton.textContent = "Guardar cambios";
    form.append(nameLabel, emailLabel, saveButton);

    const formStatus = appendText(card, "p", "teacher-status", "");
    formStatus.setAttribute("role", "status");
    formStatus.setAttribute("aria-live", "polite");
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      saveButton.disabled = true;
      formStatus.textContent = "";
      try {
        const result = await request("/api/auth/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: nameInput.value.trim(), email: emailInput.value.trim() })
        });
        localStorage.setItem("studyPlayUser", JSON.stringify(result.user));
        formStatus.textContent = "Perfil actualizado.";
      } catch (error) {
        formStatus.textContent = error.message;
      } finally {
        saveButton.disabled = false;
      }
    });

    const stats = document.createElement("div");
    stats.className = "profile-summary";
    [
      [summary.studentCount, "Estudiantes registrados"],
      [summary.reviewedCount, "Misiones revisadas"],
      [summary.pendingCount, "Pendientes de revisión"]
    ].forEach(([value, label]) => {
      const item = document.createElement("article");
      appendText(item, "strong", "", String(value));
      appendText(item, "span", "", label);
      stats.appendChild(item);
    });

    const actions = document.createElement("div");
    actions.className = "profile-actions";
    const back = document.createElement("a");
    back.className = "teacher-button";
    back.href = "docente.html";
    back.textContent = "Ir al panel docente";
    actions.appendChild(back);

    card.append(form, stats, actions);
    content.appendChild(card);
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
      const summary = await request("/api/teacher/summary");
      render(session.user, summary);
    } catch (error) {
      if (error.status === 401) {
        location.href = "login.html";
        return;
      }
      content.replaceChildren();
      const status = appendText(content, "p", "teacher-status", error.message);
      status.setAttribute("role", "status");
    }
  }

  logoutButton.addEventListener("click", async () => {
    try {
      await request("/api/auth/logout", { method: "POST" });
    } catch (error) {
      const status = content.querySelector(".teacher-status");
      if (status) status.textContent = error.message;
      return;
    }
    localStorage.removeItem("studyPlayUser");
    location.href = "login.html";
  });

  initialize();
})();
