(async function initializeMentorForm() {
    const panel = document.getElementById("mentorPanel");
    const form = document.getElementById("mentorForm");
    let currentUser = null;
    let loadingUser = true;
    try {
      const response = await fetch("/api/auth/me");
      if (!response.ok) throw new Error("No se pudo verificar la sesión.");
      const result = await response.json();
      currentUser = result.user;
    } catch (error) {
      document.getElementById("formError").textContent = error instanceof TypeError
        ? "No se pudo conectar con el servidor. Inténtalo de nuevo desde la página publicada."
        : error.message;
    }
    loadingUser = false;

    if (!currentUser) {
      panel.hidden = true;
      document.getElementById("missingRegistration").hidden = false;
    }

    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (loadingUser || !currentUser || !form.reportValidity()) return;

      const mentorId = new FormData(form).get("mentor");
      const submitButton = form.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      document.getElementById("formError").textContent = "";
      try {
        const response = await fetch("/api/auth/mentor", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mentorId })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "No se pudo guardar el mentor.");
        localStorage.setItem("studyPlayUser", JSON.stringify(result.user));
        location.href = "index.html";
      } catch (error) {
        document.getElementById("formError").textContent = error instanceof TypeError
          ? "No se pudo conectar con el servidor. Inténtalo de nuevo."
          : error.message;
        submitButton.disabled = false;
      }
    });
    })();
