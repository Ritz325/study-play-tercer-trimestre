const authMenus = document.querySelectorAll(".auth-menu");
    authMenus.forEach(menu => menu.addEventListener("toggle", () => {
      if (menu.open) authMenus.forEach(otherMenu => {
        if (otherMenu !== menu) otherMenu.open = false;
      });
    }));

    const formError = document.getElementById("formError");
    const emailInput = document.getElementById("email");
    const passInput = document.getElementById("password");
    const segs = document.querySelectorAll(".segments span");

    const passwordToggle = document.getElementById("togglePassword");
    passwordToggle.addEventListener("click", () => {
      const isVisible = passInput.type === "password";
      passInput.type = isVisible ? "text" : "password";
      passwordToggle.textContent = isVisible ? "🙈 Ocultar" : "👀 Ver";
      passwordToggle.setAttribute("aria-label", `${isVisible ? "Ocultar" : "Mostrar"} contraseña`);
      passwordToggle.setAttribute("aria-pressed", String(isVisible));
    });

    /* Mentores: rotan solos y se pueden elegir */
    const mentors = [["zorro-spark","Zorro Spark"],["panda-zen","Panda Zen"],["gata-luna","Gata Luna"],["tortuga-sage","Tortuga Sage"]];
    const avatar = document.getElementById("avatar");
    const dots = document.querySelectorAll(".dots button");
    let current = 0, timer = null;
    const reduce = matchMedia("(prefers-reduced-motion:reduce)").matches;
    function showMentor(i) {
      current = i;
      avatar.className = "avatar " + mentors[i][0];
      avatar.setAttribute("aria-label", mentors[i][1]);
      void avatar.offsetWidth;
      avatar.classList.add("pop");
      document.getElementById("mentorName").textContent = "🐾 " + mentors[i][1];
      dots.forEach((d, n) => d.setAttribute("aria-pressed", String(n === i)));
    }
    function autoplay() {
      clearInterval(timer);
      if (!reduce) timer = setInterval(() => {
        if (document.documentElement.dataset.motion !== "paused") showMentor((current + 1) % mentors.length);
      }, 3500);
    }
    dots.forEach(d => d.addEventListener("click", () => { showMentor(Number(d.dataset.i)); autoplay(); }));
    autoplay();

    /* La barra se llena al completar el formulario */
    function updateProgress() {
      let n = 0;
      if (emailInput.value.trim()) n += 2;
      if (emailInput.checkValidity() && emailInput.value) n += 1;
      if (passInput.value) n += 2;
      segs.forEach((s, i) => s.classList.toggle("on", i < n));
    }
    emailInput.addEventListener("input", updateProgress);
    passInput.addEventListener("input", updateProgress);

    document.getElementById("recoverLink").addEventListener("click", event => {
      event.preventDefault();
      formError.textContent = "La recuperación estará disponible al conectar una cuenta.";
    });
    document.getElementById("loginForm").addEventListener("submit", async event => {
      event.preventDefault();
      const email = emailInput.value.trim();
      const password = passInput.value;
      if (!email || !password) return;
      const form = event.currentTarget;
      const submitButton = form.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      formError.textContent = "";
      try {
        const response = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "No se pudo iniciar sesión.");
        localStorage.setItem("studyPlayUser", JSON.stringify(result.user));
        location.href = result.user.role === "admin"
          ? "admin.html"
          : result.user.role === "teacher"
            ? "docente.html"
            : result.user.role === "student" && !result.user.mentorId ? "mentor.html" : "index.html";
      } catch (requestError) {
        formError.textContent = requestError instanceof TypeError
          ? "No se pudo conectar con el servidor. Abre la página desde el servidor de Study Play e inténtalo de nuevo."
          : requestError.message;
        submitButton.disabled = false;
      }
    });
