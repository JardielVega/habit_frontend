(function () {
  "use strict";

  /* =========================================================
     Storage keys
     ========================================================= */
  const USERS_KEY = "rutina.users.v1";
  const SESSION_KEY = "rutina.session.v1";
  const THEME_KEY = "rutina.theme.v1";
  const habitsKey = (email) => `rutina.habits.v1.${email}`;
  const BACKEND_URL = "https://habits-backend-d3v2.vercel.app";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* =========================================================
     Data: category / icon meta + suggestions
     ========================================================= */
  const CATEGORY_META = {
    salud: { label: "Salud", color: "#22B36B" },
    mente: { label: "Mente", color: "#5B8DEF" },
    trabajo: { label: "Trabajo", color: "#E4572E" },
    habitos: { label: "General", color: "#F5A524" },
  };

  const SUGGESTIONS = [
    { name: "Beber 2 litros de agua", category: "salud", icon: "ph-drop" },
    { name: "Caminar 20 minutos", category: "salud", icon: "ph-barbell" },
    { name: "Dormir antes de las 23:00", category: "salud", icon: "ph-moon-stars" },
    { name: "Estirar 5 minutos", category: "salud", icon: "ph-heart" },
    { name: "Meditar 10 minutos", category: "mente", icon: "ph-brain" },
    { name: "Escribir 3 líneas en un diario", category: "mente", icon: "ph-pencil-simple" },
    { name: "Leer 10 páginas", category: "mente", icon: "ph-book-open" },
    { name: "Desconectar del móvil 30 min", category: "mente", icon: "ph-brain" },
    { name: "Planificar el día en 5 minutos", category: "trabajo", icon: "ph-briefcase" },
    { name: "Bandeja de entrada a cero", category: "trabajo", icon: "ph-briefcase" },
    { name: "Revisar prioridades de mañana", category: "trabajo", icon: "ph-briefcase" },
    { name: "Ordenar el escritorio", category: "habitos", icon: "ph-sun" },
    { name: "Llamar a un amigo o familiar", category: "habitos", icon: "ph-users-three" },
    { name: "Ahorrar una pequeña cantidad", category: "habitos", icon: "ph-piggy-bank" },
    { name: "Cuidar una planta", category: "habitos", icon: "ph-leaf" },
  ];

  /* =========================================================
     State
     ========================================================= */
  let currentUser = null; // { id, name, email }
  let habits = [];
  let selectedIcon = "ph-drop";

  /* =========================================================
     Helpers
     ========================================================= */
  function uid() {
    return Math.random().toString(36).slice(2, 10);
  }

  function todayKey() {
    return new Date().toDateString();
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function habitIdValue(id) {
    const numericId = Number(id);
    return Number.isFinite(numericId) ? numericId : id;
  }

  function initials(name) {
    if (!name) return "?";
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join("");
  }

  function showScreen(id) {
    $$(".screen").forEach((s) => s.classList.add("hidden"));
    $(`#${id}`).classList.remove("hidden");
  }

  function showToast(message) {
    const toast = $("#toast");
    $("#toast-message").textContent = message;
    toast.classList.remove("hidden");
    void toast.offsetWidth; // restart animation
    toast.style.animation = "none";
    requestAnimationFrame(() => {
      toast.style.animation = "";
    });
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.add("hidden"), 2400);
  }

  async function solicitarConsejoIA(habitoId, nombreHabito, preguntaUsuario) {
    try {
      showToast("Consultando a la IA...");
      
      const url = `${BACKEND_URL}/agente/consejo?habito_id=${habitoId}&nombre_habito=${encodeURIComponent(nombreHabito)}&pregunta=${encodeURIComponent(preguntaUsuario)}`;
      
      const response = await fetch(url, { method: "GET" });
      if (!response.ok) {
        let detail = "Error en la respuesta de la IA";
        try {
          const errorData = await response.json();
          detail = errorData?.detail || detail;
        } catch (parseError) {
          const errorText = await response.text();
          if (errorText) detail = errorText;
        }
        throw new Error(detail);
      }
      
      const data = await response.json();
      
      // Imprime el consejo en la consola por ahora para validar que el puente backend-frontend funciona
      console.log("🤖 IA dice:", data.consejo);
      alert("Consejo del Coach de IA:\n\n" + data.consejo); 
      
      return data.consejo;
    } catch (error) {
      console.error("Error al obtener el consejo:", error);
      showToast("Error al conectar con la IA");
    }
  }

  /* =========================================================
     Fake auth (client-only demo, not secure)
     ========================================================= */
  function loadUsers() {
    try {
      return JSON.parse(localStorage.getItem(USERS_KEY)) || [];
    } catch (e) {
      return [];
    }
  }
  function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
  }
  function obfuscate(pw) {
    return btoa(unescape(encodeURIComponent(pw)));
  }

  function registerUser(name, email, password) {
    const users = loadUsers();
    if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
      return { ok: false, error: "Ya existe una cuenta con ese correo." };
    }
    users.push({ name, email, pw: obfuscate(password) });
    saveUsers(users);
    return { ok: true };
  }

  function loginUser(email, password) {
    const users = loadUsers();
    const user = users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (!user || user.pw !== obfuscate(password)) {
      return { ok: false, error: "Correo o contraseña incorrectos." };
    }
    return { ok: true, user };
  }

  function setSession(user) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  }
  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
  }
  function getSession() {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY));
    } catch (e) {
      return null;
    }
  }

  async function enterApp(user) {
    const displayName = user.name || user.email || "Usuario";
    currentUser = { ...user, id: user.id || user.usuario_id || null, name: displayName, email: user.email };
    setSession({ id: currentUser.id, name: currentUser.name, email: currentUser.email });
    $("#avatar-initials").textContent = initials(displayName);
    $("#menu-avatar-initials").textContent = initials(displayName);
    $("#menu-user-name").textContent = displayName;
    $("#menu-user-email").textContent = currentUser.email;
    await loadHabitsServer();
    setGreeting();
    setDate();
    showScreen("screen-app");
  }

  function setGreeting() {
    const hour = new Date().getHours();
    const first = (currentUser?.name || "").split(" ")[0] || "";
    let greet = "Buenas noches";
    if (hour < 12) greet = "Buenos días";
    else if (hour < 19) greet = "Buenas tardes";
    $("#greeting-title").textContent = first ? `${greet}, ${first}` : greet;
  }

  function setDate() {
    const fmt = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long" });
    $("#today-date").textContent = fmt.format(new Date());
  }

  /* =========================================================
     Habits persistence
     ========================================================= */
  function loadHabits() {
    if (!currentUser) return;
    const storageKey = currentUser.id || currentUser.email;
    try {
      const raw = localStorage.getItem(habitsKey(storageKey));
      habits = raw ? JSON.parse(raw) : [];
    } catch (e) {
      habits = [];
    }
    const tk = todayKey();
    habits.forEach((h) => {
      if (h.lastDone !== tk) h.doneToday = false;
    });
    if (habits.length === 0) {
      habits.push(
        { id: uid(), name: "Beber un vaso de agua al despertar", category: "salud", icon: "ph-drop", streak: 0, doneToday: false, lastDone: null },
        { id: uid(), name: "Meditar 5 minutos", category: "mente", icon: "ph-brain", streak: 0, doneToday: false, lastDone: null }
      );
    }
  }

  function saveHabits() {
    return;
  }

  async function loadHabitsServer() {
    if (!currentUser) return;
    if (!currentUser.id) {
      throw new Error("No se pudo obtener el ID del usuario. Vuelve a iniciar sesión.");
    }
    try {
      const response = await fetch(`${BACKEND_URL}/habitos?usuario_id=${encodeURIComponent(currentUser.id)}`);
      if (!response.ok) {
        throw new Error("No se pudieron cargar los hábitos");
      }

      const resData = await response.json();
      const listaHabitos = Array.isArray(resData) ? resData : (resData.data || []);

      habits = listaHabitos.map((h) => ({
        id: String(h.id),
        name: h.nombre_habito,
        category: h.categoria || "habitos",
        icon: h.icono || "ph-check-circle",
        streak: h.racha || 0,
        doneToday: h.completado_hoy || false,
        lastDone: h.ultimo_completado || null,
      }));

      renderHabits();
    } catch (e) {
      console.error("Error al cargar hábitos del servidor:", e);
      habits = [];
      renderHabits();
    }
  }

  /* =========================================================
     Render: habit list
     ========================================================= */
  function renderHabits() {
    const list = $("#habit-list");
    list.innerHTML = "";

    const empty = $("#empty-state");
    if (habits.length === 0) {
      empty.classList.remove("hidden");
    } else {
      empty.classList.add("hidden");
    }

    habits.forEach((habit) => list.appendChild(buildHabitRow(habit)));

    const done = habits.filter((h) => h.doneToday).length;
    const total = habits.length;
    $("#count-label").textContent = total ? `${done} de ${total} completados` : "";

    const circumference = 169.6;
    const ratio = total ? done / total : 0;
    $("#progress-ring").style.strokeDashoffset = String(circumference * (1 - ratio));
    $("#progress-label").textContent = `${done}/${total}`;

    const bestStreak = habits.reduce((max, h) => Math.max(max, h.streak), 0);
    $("#global-streak-count").textContent = bestStreak;
    const globalFlame = $("#global-flame");
    globalFlame.classList.toggle("lit", bestStreak > 0);

    saveHabits();
  }

  function buildHabitRow(habit) {
    const meta = CATEGORY_META[habit.category] || CATEGORY_META.habitos;
    const li = document.createElement("li");
    li.className = "habit-row";
    li.dataset.id = habit.id;

    li.innerHTML = `
<div class="habit-card ${habit.doneToday ? "is-done" : ""}">
        <span class="habit-icon"><i class="ph ${habit.icon || "ph-check-circle"}"></i></span>

        <div class="habit-body">
          <p class="habit-name">${escapeHtml(habit.name)}</p>
          <div class="habit-meta">
            <span class="category-tag">
              <span class="category-dot" style="background:${meta.color}"></span>
              ${meta.label}
            </span>
            ${
              habit.streak > 0
                ? `<span class="streak-badge">
                     <span class="flame-icon lit"><i class="ph-fill ph-fire"></i></span>
                     ${habit.streak}
                   </span>`
                : ""
            }
          </div>
        </div>

        <button class="check-circle ${habit.doneToday ? "is-done" : ""}" data-action="toggle" aria-label="Marcar hábito completado">
          <i class="ph-bold ph-check"></i>
        </button>

        <button class="ia-btn" data-action="ia" style="background: none; border: none; color: var(--accent); padding: 8px; cursor: pointer; font-size: 18px; display: flex; align-items: center; justify-content: center; border-radius: var(--radius-md); transition: background 0.2s;" onmouseover="this.style.background='var(--accent-soft)'" onmouseout="this.style.background='none'" aria-label="Preguntar a IA">
          <i class="ph ph-sparkle"></i>
        </button>

        <button class="delete-btn" data-action="delete" aria-label="Eliminar hábito">
          <i class="ph ph-trash"></i>
        </button>
      </div>
    `;
    return li;
  }

  async function addHabit(name, category, icon) {
    // 1. Mostrar un estado de carga o toast para que el usuario sepa que se está guardando en la nube
    showToast("Guardando hábito en la nube...");

    try {
      if (!currentUser?.id) {
        throw new Error("No se pudo obtener el ID del usuario. Vuelve a iniciar sesión.");
      }
      // 2. Enviamos primero el hábito al Backend (FastAPI + Supabase)
      const response = await fetch(`${BACKEND_URL}/habitos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          usuario_id: currentUser.id, // Vinculado al usuario real logueado
          nombre_habito: name.trim(),
          frecuencia: "diaria"
        })
      });

      if (!response.ok) {
        throw new Error("El servidor en la nube no respondió correctamente");
      }

      const resData = await response.json();
      const dataGuardada = resData.data || resData;
      const idRealDeBD = dataGuardada.id;

      // 4. Creamos el objeto del hábito local usando el ID de la base de datos
      const habit = {
        id: String(idRealDeBD), // 👈 ¡Ya no usamos uid(), usamos el ID de internet!
        name: name.trim(),
        category: category || "habitos",
        icon: icon || "ph-check-circle",
        streak: 0,
        doneToday: false,
        lastDone: null,
      };

      // 5. Lo metemos a la lista y renderizamos la pantalla
      habits.unshift(habit);
      renderHabits();
      showToast("¡Hábito guardado correctamente!");

      // 6. Aplicamos la animación de entrada usando el ID real
      requestAnimationFrame(() => {
        const row = $(`#habit-list [data-id="${habit.id}"]`);
        if (row) {
          row.classList.add("entering");
          requestAnimationFrame(() => row.classList.remove("entering"));
        }
      });

    } catch (e) {
      console.error("No se pudo sincronizar el hábito con el servidor:", e);
      showToast("❌ Error al conectar con el servidor en la nube");
    }
  }

  async function toggleHabit(id, rowEl) {
    const habit = habits.find((h) => String(h.id) === String(id));
    if (!habit) return;
    const wasDone = habit.doneToday;
    const willBeDone = !wasDone;
    const habitId = habitIdValue(habit.id);

    if (wasDone) {
      habit.doneToday = false;
      habit.streak = Math.max(0, habit.streak - 1);
      habit.lastDone = null;
    } else {
      habit.doneToday = true;
      habit.streak += 1;
      habit.lastDone = todayKey();
    }

    renderHabits();

    try {
      const response = await fetch(`${BACKEND_URL}/habitos/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          habito_id: habitId,
          completado: willBeDone,
          nota_emocional: willBeDone ? "Completado desde la interfaz web" : "Desmarcado desde la interfaz web"
        })
      });

      if (!response.ok) {
        throw new Error("No se pudo sincronizar el cambio con la nube");
      }

      await loadHabitsServer();

      if (willBeDone) {
        requestAnimationFrame(() => {
          const newRow = $(`[data-id="${id}"]`);
          const flame = newRow && newRow.querySelector(".flame-icon");
          [flame, $("#global-flame")].forEach((f) => {
            if (!f) return;
            f.classList.add("ignite");
            setTimeout(() => f.classList.remove("ignite"), 650);
          });
        });

        if (habit.streak > 0 && habit.streak % 7 === 0) {
          showToast(`¡Racha de ${habit.streak} días en "${habit.name}"!`);
        } else {
          showToast("Hábito completado");
        }
      } else {
        showToast("Hábito desmarcado");
      }
    } catch (e) {
      console.error("Error al reportar el check al servidor:", e);
      showToast("Error al sincronizar con la nube");
    }
  }

  function deleteHabit(id, rowEl) {
    const commit = () => {
      habits = habits.filter((h) => String(h.id) !== String(id));
      renderHabits();
    };

    const habitId = habitIdValue(id);
    if (habitId !== null && habitId !== undefined && habitId !== "" && Number.isFinite(Number(habitId))) {
      fetch(`${BACKEND_URL}/habitos/${habitId}`, { method: "DELETE" }).catch((e) => {
        console.error("Error al borrar el hábito en el servidor:", e);
      });
    }

    if (rowEl) {
      rowEl.classList.add("leaving");
      setTimeout(commit, 160);
    } else {
      commit();
    }
  }

  /* =========================================================
     Icon picker
     ========================================================= */
  function setupIconPicker() {
    const trigger = $("#icon-picker-btn");
    const picker = $("#icon-picker");
    const preview = $("#selected-icon-preview");

    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      picker.classList.toggle("hidden");
    });

    $$(".icon-option", picker).forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedIcon = btn.dataset.icon;
        preview.className = `ph ${selectedIcon}`;
        $$(".icon-option", picker).forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
        picker.classList.add("hidden");
      });
    });

    document.addEventListener("click", (e) => {
      if (!picker.contains(e.target) && e.target !== trigger) {
        picker.classList.add("hidden");
      }
    });
  }

  /* =========================================================
     Recommendations modal
     ========================================================= */
  function currentSuggestionPool() {
    const existingNames = new Set(habits.map((h) => h.name.toLowerCase()));
    return SUGGESTIONS.filter((s) => !existingNames.has(s.name.toLowerCase()));
  }

  function pickRecommendations(count = 4) {
    const pool = [...currentSuggestionPool()];
    const picked = [];
    while (pool.length && picked.length < count) {
      const idx = Math.floor(Math.random() * pool.length);
      picked.push(pool.splice(idx, 1)[0]);
    }
    return picked;
  }

  function renderRecommendations() {
    const picks = pickRecommendations();
    const list = $("#recs-list");
    list.innerHTML = "";

    if (picks.length === 0) {
      list.innerHTML = `
        <div style="text-align:center; padding: 24px 0;">
          <p style="font-weight:700; font-size:14px; margin:0;">Ya sigues todos los hábitos sugeridos</p>
          <p style="font-size:12.5px; color:var(--text-muted); margin:6px 0 0;">Vuelve más tarde por nuevas ideas.</p>
        </div>`;
      return;
    }

    picks.forEach((s, i) => {
      const meta = CATEGORY_META[s.category] || CATEGORY_META.habitos;
      const card = document.createElement("div");
      card.className = "rec-card";
      card.style.animationDelay = `${i * 40}ms`;
      card.innerHTML = `
        <span class="rec-icon"><i class="ph ${s.icon}"></i></span>
        <div class="rec-body">
          <p class="rec-name">${escapeHtml(s.name)}</p>
          <p class="rec-category">${meta.label}</p>
        </div>
        <button class="rec-add-btn" data-name="${escapeHtml(s.name)}" data-category="${s.category}" data-icon="${s.icon}">Añadir</button>
      `;
      list.appendChild(card);
    });
  }

  function openModal(modalId) {
    const modal = $(`#${modalId}`);
    modal.classList.remove("hidden");
    const backdrop = $(`#${modalId} .modal-backdrop`);
    const panel = $(`#${modalId} .modal-panel`);
    requestAnimationFrame(() => {
      backdrop.style.opacity = "1";
      panel.style.opacity = "1";
      panel.style.transform = "translateY(0) scale(1)";
    });
    document.body.style.overflow = "hidden";
  }

  function closeModal(modalId) {
    const backdrop = $(`#${modalId} .modal-backdrop`);
    const panel = $(`#${modalId} .modal-panel`);
    backdrop.style.opacity = "0";
    panel.style.opacity = "0";
    panel.style.transform = "translateY(24px) scale(0.97)";
    setTimeout(() => {
      $(`#${modalId}`).classList.add("hidden");
      document.body.style.overflow = "";
    }, 200);
  }

  /* =========================================================
     Profile menu content: profile / stats / settings / help
     ========================================================= */
  function renderProfileInfo() {
    $("#info-title").textContent = "Perfil";
    $("#info-subtitle").textContent = "Tu información de cuenta";
    $("#info-body").innerHTML = `
      <div class="profile-detail-row">
        <i class="ph ph-user"></i>
        <div><p class="profile-detail-label">Nombre</p><p class="profile-detail-value">${escapeHtml(currentUser.name)}</p></div>
      </div>
      <div class="profile-detail-row">
        <i class="ph ph-envelope-simple"></i>
        <div><p class="profile-detail-label">Correo</p><p class="profile-detail-value">${escapeHtml(currentUser.email)}</p></div>
      </div>
      <div class="profile-detail-row">
        <i class="ph ph-fire"></i>
        <div><p class="profile-detail-label">Mejor racha activa</p><p class="profile-detail-value">${habits.reduce((m, h) => Math.max(m, h.streak), 0)} días</p></div>
      </div>
      <div class="profile-detail-row">
        <i class="ph ph-list-checks"></i>
        <div><p class="profile-detail-label">Hábitos activos</p><p class="profile-detail-value">${habits.length}</p></div>
      </div>
    `;
  }

  function renderStatsInfo() {
    $("#info-title").textContent = "Mis estadísticas";
    $("#info-subtitle").textContent = "Un vistazo a tu progreso";
    const total = habits.length;
    const done = habits.filter((h) => h.doneToday).length;
    const bestStreak = habits.reduce((m, h) => Math.max(m, h.streak), 0);
    const totalStreakDays = habits.reduce((sum, h) => sum + h.streak, 0);
    const rate = total ? Math.round((done / total) * 100) : 0;

    $("#info-body").innerHTML = `
      <div class="stats-grid">
        <div class="stat-box"><p class="stat-value">${total}</p><p class="stat-label">Hábitos activos</p></div>
        <div class="stat-box"><p class="stat-value">${rate}%</p><p class="stat-label">Completado hoy</p></div>
        <div class="stat-box"><p class="stat-value">${bestStreak}</p><p class="stat-label">Mejor racha (días)</p></div>
        <div class="stat-box"><p class="stat-value">${totalStreakDays}</p><p class="stat-label">Racha acumulada</p></div>
      </div>
    `;
  }

  function renderSettingsInfo() {
    $("#info-title").textContent = "Preferencias";
    $("#info-subtitle").textContent = "Personaliza tu experiencia";
    const isDark = document.documentElement.getAttribute("data-theme-root") === "dark";
    $("#info-body").innerHTML = `
      <div class="settings-row">
        <div>
          <p class="settings-row-label">Modo oscuro</p>
          <p class="settings-row-caption">Cambia la apariencia de la app</p>
        </div>
        <label class="switch">
          <input type="checkbox" id="settings-dark-toggle" ${isDark ? "checked" : ""}>
          <span class="switch-track"></span>
        </label>
      </div>
      <div class="settings-row">
        <div>
          <p class="settings-row-label">Recordatorios diarios</p>
          <p class="settings-row-caption">Aviso para completar tus hábitos</p>
        </div>
        <label class="switch">
          <input type="checkbox" id="settings-reminders-toggle" checked>
          <span class="switch-track"></span>
        </label>
      </div>
      <div class="settings-row">
        <div>
          <p class="settings-row-label">Sonido al completar</p>
          <p class="settings-row-caption">Pequeña señal al marcar un hábito</p>
        </div>
        <label class="switch">
          <input type="checkbox" id="settings-sound-toggle">
          <span class="switch-track"></span>
        </label>
      </div>
    `;
    $("#settings-dark-toggle").addEventListener("change", (e) => {
      setTheme(e.target.checked ? "dark" : "light");
    });
  }

  function renderHelpInfo() {
    $("#info-title").textContent = "Ayuda";
    $("#info-subtitle").textContent = "Preguntas frecuentes";
    $("#info-body").innerHTML = `
      <div class="help-item">
        <p>¿Cómo funciona la racha?</p>
        <p>Cada día que completes un hábito, su racha sube uno. Si un día no lo marcas, la racha se detiene.</p>
      </div>
      <div class="help-item">
        <p>¿Dónde se guardan mis datos?</p>
        <p>Localmente en este navegador. Si cambias de dispositivo, no se sincronizan.</p>
      </div>
      <div class="help-item">
        <p>¿Puedo cambiar el icono de un hábito?</p>
        <p>Elige el icono antes de añadir el hábito con el botón junto al campo de texto.</p>
      </div>
    `;
  }

  /* =========================================================
     Theme
     ========================================================= */
  function setTheme(theme) {
    if (theme === "dark") {
      document.documentElement.setAttribute("data-theme-root", "dark");
      document.body.setAttribute("data-theme", "dark");
      $("#theme-toggle-btn").innerHTML = `<i class="ph ph-sun"></i>`;
    } else {
      document.documentElement.removeAttribute("data-theme-root");
      document.body.removeAttribute("data-theme");
      $("#theme-toggle-btn").innerHTML = `<i class="ph ph-moon"></i>`;
    }
    localStorage.setItem(THEME_KEY, theme);
  }

  /* =========================================================
     Wire up: navigation between auth screens
     ========================================================= */
  $$("[data-goto]").forEach((btn) => {
    btn.addEventListener("click", () => showScreen(btn.dataset.goto));
  });

  $$("[data-toggle-password]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const input = $(`#${btn.dataset.togglePassword}`);
      const icon = btn.querySelector("i");
      const isPw = input.type === "password";
      input.type = isPw ? "text" : "password";
      icon.className = isPw ? "ph ph-eye-slash" : "ph ph-eye";
    });
  });

  /* =========================================================
     Wire up: login / register forms
     ========================================================= */
  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("#login-email").value.trim();
    const password = $("#login-password").value;
    const errorEl = $("#login-error");
    errorEl.classList.add("hidden");

    try {
      const response = await fetch(`${BACKEND_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.detail || "No se pudo iniciar sesión.");
      }

      showToast("¡Bienvenido de vuelta!");
      await enterApp(data.user || { email });
    } catch (err) {
      errorEl.textContent = err instanceof Error ? err.message : "No se pudo iniciar sesión.";
      errorEl.classList.remove("hidden");
    }
  });

  $("#register-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("#register-email").value.trim();
    const password = $("#register-password").value;
    const password2 = $("#register-password2").value;
    const errorEl = $("#register-error");
    errorEl.classList.add("hidden");

    if (password !== password2) {
      errorEl.textContent = "Las contraseñas no coinciden.";
      errorEl.classList.remove("hidden");
      return;
    }
    if (password.length < 4) {
      errorEl.textContent = "La contraseña debe tener al menos 4 caracteres.";
      errorEl.classList.remove("hidden");
      return;
    }

    try {
      const response = await fetch(`${BACKEND_URL}/auth/registro`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.detail || "No se pudo crear la cuenta.");
      }

      showToast("¡Cuenta creada con éxito! Ya puedes iniciar sesión.");
      showScreen("screen-login");
    } catch (err) {
      errorEl.textContent = err instanceof Error ? err.message : "No se pudo crear la cuenta.";
      errorEl.classList.remove("hidden");
    }
  });

  /* =========================================================
     Wire up: add habit form
     ========================================================= */
  $("#add-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("#habit-input");
    const value = input.value.trim();
    if (!value) return;
    addHabit(value, "habitos", selectedIcon);
    input.value = "";
    input.focus();
  });

  $("#habit-list").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const row = e.target.closest("[data-id]");
    const id = row?.dataset.id;
    if (!id) return;
    if (btn.dataset.action === "toggle") toggleHabit(id, row);
    if (btn.dataset.action === "delete") deleteHabit(id, row);
  });

  /* =========================================================
     Wire up: recommendations modal
     ========================================================= */
  $("#open-recs-btn").addEventListener("click", () => {
    renderRecommendations();
    openModal("recs-modal");
  });
  $("#close-recs-btn").addEventListener("click", () => closeModal("recs-modal"));
  $("#recs-backdrop").addEventListener("click", () => closeModal("recs-modal"));
  $("#shuffle-recs-btn").addEventListener("click", renderRecommendations);
  $("#recs-list").addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-name]");
    if (!btn) return;
    addHabit(btn.dataset.name, btn.dataset.category, btn.dataset.icon);
    const card = btn.closest(".rec-card");
    card.style.transition = "opacity 160ms var(--ease-out), transform 160ms var(--ease-out)";
    card.style.opacity = "0";
    card.style.transform = "translateX(8px)";
    setTimeout(() => card.remove(), 160);
  });

  /* =========================================================
     Wire up: profile dropdown menu
     ========================================================= */
  const profileBtn = $("#profile-btn");
  const profileMenu = $("#profile-menu");

  profileBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const willOpen = profileMenu.classList.contains("hidden");
    profileMenu.classList.toggle("hidden");
    profileBtn.setAttribute("aria-expanded", String(willOpen));
  });

  document.addEventListener("click", (e) => {
    if (!profileMenu.contains(e.target) && e.target !== profileBtn && !profileBtn.contains(e.target)) {
      profileMenu.classList.add("hidden");
    }
  });

  $$(".profile-menu-item").forEach((item) => {
    item.addEventListener("click", () => {
      profileMenu.classList.add("hidden");
      const action = item.dataset.action;
      if (action === "logout") {
        clearSession();
        currentUser = null;
        habits = [];
        showScreen("screen-login");
        $("#login-form").reset();
        return;
      }
      if (action === "open-profile") renderProfileInfo();
      if (action === "open-stats") renderStatsInfo();
      if (action === "open-settings") renderSettingsInfo();
      if (action === "open-help") renderHelpInfo();
      openModal("info-modal");
    });
  });

  $("#close-info-btn").addEventListener("click", () => closeModal("info-modal"));
  $("#info-backdrop").addEventListener("click", () => closeModal("info-modal"));

  /* =========================================================
     Wire up: theme toggle (topbar quick button)
     ========================================================= */
  $("#theme-toggle-btn").addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme-root") === "dark";
    setTheme(isDark ? "light" : "dark");
  });

/* =========================================================
     Wire up: IA Coach Modal
     ========================================================= */
  let habitoSeleccionadoId = null;
  let habitoSeleccionadoNombre = "";

  // 1. Escuchar el click en el nuevo botón del listado
  $("#habit-list").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const row = e.target.closest("[data-id]");
    const id = row?.dataset.id;
    if (!id) return;

    if (btn.dataset.action === "ia") {
      const habit = habits.find((h) => h.id == id); // Usamos == por si uno es número y otro string
      if (!habit) return;
      
      // Guardamos la información del hábito en memoria temporal global
      habitoSeleccionadoId = habit.id;
      habitoSeleccionadoNombre = habit.name;

      $("#ia-habit-subtitle").textContent = `Consultando sobre: "${habit.name}"`;
      $("#ia-pregunta-input").value = "";
      $("#ia-respuesta-box").classList.add("hidden");
      $("#ia-respuesta-texto").textContent = "";

      openModal("ia-modal");
    }
  });

  // 2. Cerrar el modal de IA
  $("#close-ia-btn").addEventListener("click", () => closeModal("ia-modal"));
  $("#ia-backdrop").addEventListener("click", () => closeModal("ia-modal"));

  // 3. Enviar la pregunta real a tu backend
  $("#enviar-pregunta-ia-btn").addEventListener("click", async () => {
    const pregunta = $("#ia-pregunta-input").value.trim();
    if (!pregunta) {
      showToast("Por favor, escribe una pregunta primero.");
      return;
    }

    const btnEnviar = $("#enviar-pregunta-ia-btn");
    const textoOriginal = btnEnviar.innerHTML;
    
    try {
      btnEnviar.disabled = true;
      btnEnviar.innerHTML = `<i class="ph ph-circle-notch" style="animation: spin 1s linear infinite;"></i> Pensando...`;
      showToast("Tu Coach de IA está analizando...");

      // 🔽 AQUÍ SE HACE EL CAMBIO CRUCIAL:
      // En lugar de pasar un '1' fijo, le pasamos 'habitoSeleccionadoId' (el ID real numérico que devolvió Supabase al crear el hábito)
      const consejo = await solicitarConsejoIA(habitoSeleccionadoId, habitoSeleccionadoNombre, pregunta);

      if (consejo) {
        $("#ia-respuesta-texto").textContent = consejo;
        $("#ia-respuesta-box").classList.remove("hidden");
      }
    } catch (err) {
      console.error(err);
    } finally {
      btnEnviar.disabled = false;
      btnEnviar.innerHTML = textoOriginal;
    }
  });

  /* =========================================================
     Init
     ========================================================= */
  const savedTheme = localStorage.getItem(THEME_KEY) || "light";
  setTheme(savedTheme);
  setupIconPicker();
  clearSession();
  localStorage.removeItem(USERS_KEY);
  currentUser = null;
  habits = [];
  showScreen("screen-login");
})();
