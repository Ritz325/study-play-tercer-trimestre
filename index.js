const materias = {
  espanol: {
    nombre: "Español", icono: "📖", color: "#e0483f", x: 40, y: 32,
    progreso: 72, nivel: 5, actividades: 34, promedio: 8.6, tiempo: "12 h",
    temas: [["Comprensión lectora", 90], ["Ortografía", 75], ["Gramática", 60], ["Redacción", 55]],
    insignias: [["📚 Lectora", true], ["✍️ Escritora", true], ["🏆 Sin faltas", false]],
    reciente: [["Lectura: El principito", "9.0"], ["Dictado #4", "8.5"], ["Uso de la coma", "7.8"]]
  },
  matematicas: {
    nombre: "Matemáticas", icono: "🔢", color: "#2d63d8", x: 67, y: 42,
    progreso: 55, nivel: 4, actividades: 28, promedio: 7.9, tiempo: "9 h",
    temas: [["Suma y resta", 95], ["Multiplicación", 70], ["Fracciones", 40], ["Geometría", 30]],
    insignias: [["➕ Sumador", true], ["📐 Geómetra", false], ["🧮 Veloz", true]],
    reciente: [["Tablas del 7", "9.5"], ["Fracciones básicas", "6.5"], ["Problemas de dinero", "8.0"]]
  },
  ciencias: {
    nombre: "Ciencias Naturales", icono: "🌱", color: "#2f9e44", x: 50, y: 71,
    progreso: 40, nivel: 3, actividades: 19, promedio: 8.2, tiempo: "6 h",
    temas: [["Seres vivos", 80], ["Plantas", 55], ["Ciclo del agua", 30], ["Cuerpo humano", 10]],
    insignias: [["🔍 Curioso", true], ["🌿 Botánico", false], ["💧 Hidrólogo", false]],
    reciente: [["Partes de la planta", "8.8"], ["Hábitats", "7.5"], ["Quiz: animales", "8.4"]]
  }
};

/* ====== DASHBOARD ====== */
const $ = id => document.getElementById(id);
const mapImage = $("mapImg");
mapImage.src = "assets/images/imagen_mapa_pc_final.png";
$("map").style.setProperty("--map-background", `url("${mapImage.src}")`);

function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem("studyPlayUser") || "null");
  } catch {
    return null;
  }
}

function renderAccount() {
  const account = $("navAccount");
  const currentUser = getCurrentUser();
  if (currentUser?.role === "teacher") {
    location.replace("docente.html");
    return;
  }
  account.replaceChildren();

  if (!currentUser || !currentUser.nombre) {
    const loginLink = document.createElement("a");
    loginLink.className = "login-link";
    loginLink.href = "login.html";
    loginLink.textContent = "Iniciar sesión";
    account.appendChild(loginLink);
    return;
  }

  const menu = document.createElement("details");
  menu.className = "profile-menu";
  const trigger = document.createElement("summary");
  trigger.className = "profile-trigger";
  trigger.setAttribute("aria-label", `Perfil de ${currentUser.nombre}, mentor ${currentUser.mentorName || "sin elegir"}`);
  const profileAvatar = document.createElement("span");
  profileAvatar.className = "profile-avatar";
  profileAvatar.setAttribute("aria-hidden", "true");
  if (currentUser.mentorId === "zorro-spark") {
    profileAvatar.classList.add("zorro-spark");
    profileAvatar.style.backgroundImage = 'url("assets/images/imagen_oficial_zorro_spark.jpg")';
  }
  trigger.appendChild(profileAvatar);

  const panel = document.createElement("div");
  panel.className = "profile-panel";
  const greeting = document.createElement("p");
  greeting.textContent = `${currentUser.nombre} · ${currentUser.mentorName || "Sin mentor"}`;
  const profileLink = document.createElement("a");
  profileLink.href = currentUser.role === "teacher" ? "perfil_docente.html" : "perfil.html";
  profileLink.textContent = "Ver perfil";
  const signOut = document.createElement("button");
  signOut.type = "button";
  signOut.textContent = "Cerrar sesión";
  signOut.addEventListener("click", async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (error) {
      console.error("No se pudo cerrar la sesión en el servidor:", error);
    }
    localStorage.removeItem("studyPlayUser");
    renderAccount();
  });

  panel.append(greeting, profileLink, signOut);
  menu.append(trigger, panel);
  account.appendChild(menu);
}

renderAccount();
window.addEventListener("storage", renderAccount);

function positionSpots() {
  if (!mapImage.naturalWidth || !mapImage.naturalHeight) return;
  const bounds = $("map").getBoundingClientRect();
  const scale = Math.min(bounds.width / mapImage.naturalWidth, bounds.height / mapImage.naturalHeight);
  const imageWidth = mapImage.naturalWidth * scale;
  const imageHeight = mapImage.naturalHeight * scale;
  const offsetX = (bounds.width - imageWidth) / 2;
  const offsetY = (bounds.height - imageHeight) / 2;

  document.querySelectorAll(".spot").forEach(spot => {
    spot.style.left = `${Number(spot.dataset.x) / 100 * imageWidth + offsetX}px`;
    spot.style.top = `${Number(spot.dataset.y) / 100 * imageHeight + offsetY}px`;
  });
}

Object.entries(materias).forEach(([id, m]) => {
  const spot = document.createElement("a");
  spot.className = "spot";
  spot.href = `${id}.html`;
  spot.dataset.x = m.x;
  spot.dataset.y = m.y + 4;
  spot.style.setProperty("--c", m.color);
  spot.setAttribute("aria-label", `Abrir ${m.nombre}, progreso ${m.progreso}%`);
  spot.innerHTML = `<span class="orb" data-progress="${m.progreso}"><b>${m.icono}</b></span><em>${m.nombre}</em>`;
  spot.querySelector(".orb").style.setProperty("--p", `${m.progreso}%`);
  $("map").appendChild(spot);
});

const mentorSpot = document.createElement("a");
mentorSpot.className = "spot";
mentorSpot.href = "chat_mentor.html";
mentorSpot.dataset.x = 82;
mentorSpot.dataset.y = 72;
mentorSpot.style.setProperty("--c", "#ef7b24");
mentorSpot.setAttribute("aria-label", "Abrir chat del mentor");
mentorSpot.innerHTML = '<span class="orb"><b>💬</b></span><em>Chat del mentor</em>';
$("map").appendChild(mentorSpot);

mapImage.addEventListener("load", positionSpots);
window.addEventListener("resize", positionSpots);
positionSpots();
