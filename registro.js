const form = document.getElementById("registerForm");
    const error = document.getElementById("formError");
    const nameInput = document.getElementById("name");
    const emailInput = document.getElementById("email");
    const accountTypeInput = document.getElementById("accountType");
    const passwordInput = document.getElementById("password");
    const confirmationInput = document.getElementById("confirmPassword");
    const termsInput = document.getElementById("acceptTerms");
    const segments = document.querySelectorAll(".segments span");
    const passwordRequirements = document.querySelectorAll(".password-requirements li");

    for (const [input, buttonId] of [
      [passwordInput, "togglePassword"],
      [confirmationInput, "toggleConfirmPassword"]
    ]) {
      const button = document.getElementById(buttonId);
      button.addEventListener("click", () => {
        const isVisible = input.type === "password";
        input.type = isVisible ? "text" : "password";
        button.textContent = isVisible ? "🙈 Ocultar" : "👀 Ver";
        button.setAttribute("aria-label", `${isVisible ? "Ocultar" : "Mostrar"} contraseña`);
        button.setAttribute("aria-pressed", String(isVisible));
      });
    }

    function getPasswordChecks(password) {
      return {
        length: password.length >= 8,
        uppercase: /[A-Z]/.test(password),
        lowercase: /[a-z]/.test(password),
        number: /[0-9]/.test(password),
        special: /[^A-Za-z0-9]/.test(password)
      };
    }

    function isStrongPassword(password) {
      return Object.values(getPasswordChecks(password)).every(Boolean);
    }

    function updatePasswordRequirements() {
      const checks = getPasswordChecks(passwordInput.value);
      passwordRequirements.forEach(item => {
        const isMet = checks[item.dataset.passwordRule];
        item.classList.toggle("met", isMet);
        item.querySelector(".requirement-icon").textContent = isMet ? "✓" : "○";
        item.querySelector(".requirement-state").textContent = isMet ? "Cumplido" : "Pendiente";
      });
    }

    function updateProgress() {
      updatePasswordRequirements();
      const checks = [
        nameInput.value.trim().length > 0,
        emailInput.value.length > 0 && emailInput.checkValidity(),
        isStrongPassword(passwordInput.value),
        confirmationInput.value.length > 0 && confirmationInput.value === passwordInput.value,
        termsInput.checked
      ];
      segments.forEach((segment, index) => segment.classList.toggle("on", checks[index]));
    }

    form.addEventListener("input", updateProgress);
    form.addEventListener("change", updateProgress);

    form.addEventListener("submit", async event => {
      event.preventDefault();
      const name = document.getElementById("name").value.trim();
      const email = document.getElementById("email").value.trim();
      const password = document.getElementById("password").value;
      const confirmation = document.getElementById("confirmPassword").value;

      if (!isStrongPassword(password)) {
        error.textContent = "La contraseña debe tener mínimo 8 caracteres, una mayúscula, una minúscula, un número y un carácter especial.";
        passwordInput.focus();
        return;
      }

      if (password !== confirmation) {
        error.textContent = "Las contraseñas no coinciden.";
        confirmationInput.focus();
        return;
      }

      if (location.protocol === "file:") {
        error.textContent = "Inicia el servidor con npm start y abre Study Play desde su URL (normalmente http://localhost:4173/registro.html); no abras el archivo directamente.";
        return;
      }

      const submitButton = form.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      error.textContent = "";
      try {
        const response = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            email,
            password,
            role: accountTypeInput.value,
            acceptTerms: termsInput.checked
          })
        });
        let result;
        try {
          result = JSON.parse(await response.text());
        } catch (parseError) {
          if (!(parseError instanceof SyntaxError)) throw parseError;
          const message = response.status === 403
            ? "El servidor rechazó la solicitud. Abre Study Play desde la dirección de su servidor."
            : `El servidor devolvió una respuesta no válida (HTTP ${response.status}).`;
          throw new Error(message);
        }
        if (!response.ok) throw new Error(result.error || "No se pudo crear la cuenta.");
        localStorage.setItem("studyPlayUser", JSON.stringify(result.user));
        location.href = result.user.role === "teacher"
          ? "docente.html"
          : result.user.role === "student" && !result.user.mentorId ? "mentor.html" : "index.html";
      } catch (requestError) {
        error.textContent = requestError instanceof TypeError
          ? "No se pudo conectar con el servidor. Abre la página desde el servidor de Study Play e inténtalo de nuevo."
          : requestError.message;
        submitButton.disabled = false;
      }
    });

