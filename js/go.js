(() => {
  document.body.classList.remove("ready");

  const params = new URLSearchParams(window.location.search);

  const key = (params.get("key") || "").trim();
  const ticket = (params.get("ticket") || "").trim();

  const profiles = window.goProfiles || {};
  const profile = key ? profiles[key] : null;

  const goTitle = document.getElementById("goTitle");
  const goSubtitle = document.getElementById("goSubtitle");
  const goText = document.getElementById("goText");
  const goTarget = document.getElementById("goTarget");
  const goNowBtn = document.getElementById("goNowBtn");
  const goBackBtn = document.getElementById("goBackBtn");

  const GO_PREFIX = "go_ticket_";
  const REDIRECT_PREFIX = "redirect_attempt_";
  const ALLOWED_PARAMS = new Set(["key", "ticket"]);

  function hidePage() {
    document.body.classList.remove("ready");
  }

  function showReady() {
    document.body.classList.add("ready");
  }

  function replaceTo(url) {
    hidePage();
    try {
      window.location.replace(url);
    } catch {
      window.location.href = url;
    }
  }

  function getNavigationType() {
    try {
      const navEntries = performance.getEntriesByType("navigation");
      if (navEntries && navEntries.length) {
        return navEntries[0].type || "";
      }

      if (performance.navigation) {
        if (performance.navigation.type === 1) return "reload";
        if (performance.navigation.type === 2) return "back_forward";
      }
    } catch {}

    return "";
  }

  function hasUnexpectedParams() {
    for (const paramKey of params.keys()) {
      if (!ALLOWED_PARAMS.has(paramKey)) return true;
    }
    return false;
  }

  function getGoStorageKey(ticketValue) {
    return `${GO_PREFIX}${ticketValue}`;
  }

  function getRedirectStorageKey(attemptValue) {
    return `${REDIRECT_PREFIX}${attemptValue}`;
  }

  function readGoState(ticketValue) {
    if (!ticketValue) return null;
    try {
      const raw = sessionStorage.getItem(getGoStorageKey(ticketValue));
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function writeGoState(ticketValue, state) {
    if (!ticketValue) return;
    try {
      sessionStorage.setItem(getGoStorageKey(ticketValue), JSON.stringify(state));
    } catch {}
  }

  function registerRedirectAttempt(profileKey, attempt) {
    if (!profileKey || !attempt) return false;

    const payload = {
      profile: profileKey,
      attempt,
      issuedAt: Date.now(),
      unlocked: false,
      unlockedAt: null,
      used: false,
      usedAt: null,
      expired: false,
      expiredAt: null,
      source: "panel"
    };

    try {
      sessionStorage.setItem(getRedirectStorageKey(attempt), JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  function generateRandomId(prefix) {
    const randomPart =
      Math.random().toString(36).slice(2) +
      Math.random().toString(36).slice(2);

    return `${prefix}_${Date.now().toString(36)}_${randomPart.slice(0, 16)}`;
  }

  function generateRedirectAttempt() {
    return generateRandomId("att");
  }

  function lockCopying() {
    document.addEventListener("selectstart", (e) => {
      e.preventDefault();
    }, true);

    document.addEventListener("copy", (e) => {
      e.preventDefault();
    }, true);

    document.addEventListener("cut", (e) => {
      e.preventDefault();
    }, true);

    document.addEventListener("contextmenu", (e) => {
      e.preventDefault();
    }, true);

    document.addEventListener("dragstart", (e) => {
      e.preventDefault();
    }, true);
  }

  function showError(title, subtitle, text, backUrl) {
    if (goTitle) goTitle.textContent = title;
    if (goSubtitle) goSubtitle.textContent = subtitle;
    if (goText) goText.textContent = text;

    if (goTarget) {
      goTarget.style.display = "none";
      goTarget.textContent = "";
    }

    if (goNowBtn) {
      goNowBtn.style.display = "none";
    }

    if (goBackBtn) {
      goBackBtn.textContent = "Powróć do panelu";
      goBackBtn.href = backUrl;
      goBackBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        replaceTo(backUrl);
      });
    }

    lockCopying();
    showReady();
  }

  function isSameOriginTarget(target) {
    try {
      const resolved = new URL(target, window.location.href);
      return resolved.origin === window.location.origin;
    } catch {
      return false;
    }
  }

  async function checkTargetExists(target) {
    try {
      const resolved = new URL(target, window.location.href).toString();

      const response = await fetch(resolved, {
        method: "HEAD",
        cache: "no-store"
      });

      return response.ok;
    } catch {
      return false;
    }
  }

  async function run() {
    const fallbackBack = "../../";

    if (!key || !ticket || !profile) {
      replaceTo(fallbackBack);
      return;
    }

    if (hasUnexpectedParams()) {
      replaceTo(fallbackBack);
      return;
    }

    const navType = getNavigationType();
    if (navType === "reload" || navType === "back_forward") {
      replaceTo(fallbackBack);
      return;
    }

    const state = readGoState(ticket);

    if (!state) {
      replaceTo(fallbackBack);
      return;
    }

    if (state.key !== key || state.ticket !== ticket || state.source !== "panel") {
      replaceTo(fallbackBack);
      return;
    }

    if (state.used || state.opened) {
      replaceTo(fallbackBack);
      return;
    }

    const back = profile.back || fallbackBack;

    window.addEventListener("pageshow", (e) => {
      if (e.persisted) {
        replaceTo(back);
        return;
      }

      const type = getNavigationType();
      if (type === "reload" || type === "back_forward") {
        replaceTo(back);
      }
    });

    try {
      history.replaceState({ goGuard: true }, "", window.location.href);
      history.pushState({ goTrap: true }, "", window.location.href);
    } catch {}

    window.addEventListener("popstate", () => {
      replaceTo(back);
    });

    window.addEventListener("pagehide", () => {
      hidePage();
    });

    window.addEventListener("beforeunload", () => {
      hidePage();
    });

    document.addEventListener("keydown", (e) => {
      const pressed = e.key.toLowerCase();

      if ((e.ctrlKey || e.metaKey) && pressed === "r") {
        e.preventDefault();
        replaceTo(back);
      }

      if (e.key === "F5") {
        e.preventDefault();
        replaceTo(back);
      }
    }, true);

    state.opened = true;
    state.openedAt = Date.now();
    state.used = true;
    state.usedAt = Date.now();
    writeGoState(ticket, state);

    const type = (profile.type || "direct").trim();

    if (type === "redirect") {
      const redirectProfile = (profile.profile || "").trim();

      if (!redirectProfile) {
        showError(
          "Nie można otworzyć tej strony",
          "Ta pozycja jest niedostępna",
          "Ta pozycja nie została poprawnie skonfigurowana.",
          back
        );
        return;
      }

      const attempt = generateRedirectAttempt();
      const ok = registerRedirectAttempt(redirectProfile, attempt);

      if (!ok) {
        showError(
          "Nie można otworzyć tej strony",
          "Nie udało się przygotować przekierowania",
          "Spróbuj ponownie z poziomu panelu.",
          back
        );
        return;
      }

      const redirectUrl =
        `../redirect/index.html?profile=${encodeURIComponent(redirectProfile)}&attempt=${encodeURIComponent(attempt)}`;

      replaceTo(redirectUrl);
      return;
    }

    const target = (profile.target || "").trim();

    if (!target) {
      showError(
        "Nie można otworzyć tej strony",
        "Ta pozycja jest niedostępna",
        "Ta pozycja nie została poprawnie skonfigurowana.",
        back
      );
      return;
    }

    if (window.location.protocol !== "file:" && isSameOriginTarget(target)) {
      const exists = await checkTargetExists(target);

      if (!exists) {
        showError(
          "Nie można otworzyć tej strony",
          "Wybrana strona jest niedostępna",
          "Strona mogła zostać przeniesiona lub jest chwilowo niedostępna.",
          back
        );
        return;
      }
    }

    replaceTo(target);
  }

  run();
})();