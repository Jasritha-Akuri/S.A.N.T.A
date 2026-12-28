(() => {
  "use strict";

  const MAX_STEPS = 10;
  const IDLE_TITLE = "Season's greetings.";
  const IDLE_SUB = "Ask me anything, or tell me what to do. I will look at your screen and help.";

  const $ = (id) => document.getElementById(id);

  const els = {
    connectionPill: $("connectionPill"),
    connectionText: $("connectionText"),
    keyPill: $("keyPill"),
    keyText: $("keyText"),
    settingsBtn: $("settingsBtn"),
    orbWrap: document.querySelector(".orb-wrap"),
    orbStage: $("orbStage"),
    orbFx: $("orbFx"),
    orbLabel: $("orbLabel"),
    systemState: $("systemState"),
    heroTitle: $("heroTitle"),
    heroSub: $("heroSub"),
    chat: $("chat"),
    confirmSlot: $("confirmSlot"),
    commandForm: $("commandForm"),
    commandInput: $("commandInput"),
    sendBtn: $("sendBtn"),
    stopBtn: $("stopBtn"),
    micBtn: $("micBtn"),
    autoRunHint: $("autoRunHint"),
    quickRow: document.querySelector(".quick-row"),
    screenImage: $("screenImage"),
    screenEmpty: $("screenEmpty"),
    screenBusy: $("screenBusy"),
    screenMeta: $("screenMeta"),
    lookBtn: $("lookBtn"),
    refreshBtn: $("refreshBtn"),
    activity: $("activity"),
    clearLogBtn: $("clearLogBtn"),
    settingsDialog: $("settingsDialog"),
    settingsForm: $("settingsForm"),
    providerSelect: $("providerSelect"),
    modelInput: $("modelInput"),
    apiKeyField: $("apiKeyField"),
    apiKeyInput: $("apiKeyInput"),
    toggleKeyBtn: $("toggleKeyBtn"),
    keyHelp: $("keyHelp"),
    keyLink: $("keyLink"),
    voiceToggle: $("voiceToggle"),
    askEachToggle: $("askEachToggle"),
    closeSettingsX: $("closeSettingsX"),
    cancelSettingsBtn: $("cancelSettingsBtn"),
    toast: $("toast"),
    snowToggle: $("snowToggle"),
    snowToggleText: $("snowToggleText"),
    snowReset: $("snowReset"),
  };

  const state = {
    status: null,
    running: false,
    cancelRequested: false,
    orb: "idle",
    voice: readPref("santa.voice", true),
    askEach: readPref("santa.askEach", false),
    listening: false,
    speechSupported: false,
    recognition: null,
    decision: null,
    abort: null,
    conversation: [],
  };

  function readPref(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : value === "1";
    } catch {
      return fallback;
    }
  }

  function writePref(key, value) {
    try {
      localStorage.setItem(key, value ? "1" : "0");
    } catch {
      // Storage can be blocked. The app still works for this session.
    }
  }

  const ORB_LABELS = {
    idle: "STANDBY",
    thinking: "ANALYSING",
    acting: "EXECUTING",
    speaking: "RESPONDING",
    listening: "LISTENING",
    error: "ATTENTION",
  };

  function setOrb(mode) {
    state.orb = mode;
    els.orbLabel.textContent = ORB_LABELS[mode] || "STANDBY";
    if (els.orbWrap) els.orbWrap.dataset.orb = mode;
  }

  function setHero(title, sub, systemText) {
    els.heroTitle.textContent = title;
    els.heroSub.textContent = sub;
    if (systemText) els.systemState.textContent = systemText;
  }

  function setIdle() {
    setOrb("idle");
    if (state.publicMode) {
      setHero(
        IDLE_TITLE,
        "Ask me anything. This web version chats with S.A.N.T.A Core. Desktop control works in the desktop app.",
        "ONLINE",
      );
    } else {
      setHero(IDLE_TITLE, IDLE_SUB, "ONLINE");
    }
  }

  function updatePrefsUi() {
    els.voiceToggle.checked = state.voice;
    els.askEachToggle.checked = state.askEach;
    els.autoRunHint.textContent = state.publicMode
      ? "I answer your questions with S.A.N.T.A Core, my own AI."
      : state.askEach
        ? "I will show you each plan before I run it. Important steps always need approval."
        : "I ask before anything that cannot be undone.";
  }

  /* ---------- Helpers ---------- */

  let toastTimer = null;

  function showToast(text, kind = "ok") {
    els.toast.textContent = text;
    els.toast.className = `toast show ${kind === "error" ? "error" : ""}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove("show"), 3400);
  }

  function abortError() {
    return new DOMException("Stopped", "AbortError");
  }

  function isAbort(error) {
    return state.cancelRequested || error?.name === "AbortError";
  }

  function checkCancel() {
    if (state.cancelRequested) throw abortError();
  }

  function abortableSleep(ms, signal) {
    return new Promise((resolve, reject) => {
      if (state.cancelRequested || signal?.aborted) {
        reject(abortError());
        return;
      }
      const onAbort = () => {
        clearTimeout(timer);
        reject(abortError());
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      }, ms);
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  }

  async function api(path, body, signal) {
    const options = {
      method: body === undefined ? "GET" : "POST",
      headers: { Accept: "application/json" },
      signal,
    };
    if (body !== undefined) {
      options.headers["Content-Type"] = "application/json";
      options.body = JSON.stringify(body);
    }

    let res;
    try {
      res = await fetch(path, options);
    } catch (error) {
      if (isAbort(error)) throw abortError();
      throw new Error("I cannot reach the local Santa AI server. Is the SANTA.cmd window still open?");
    }

    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!res.ok) {
      throw new Error(data?.error || `The local server returned an error (${res.status}).`);
    }
    return data;
  }

  /* ---------- Chat ---------- */

  function scrollChat() {
    els.chat.scrollTop = els.chat.scrollHeight;
  }

  function addMessage(role, text, { error = false } = {}) {
    const msg = document.createElement("div");
    msg.className = `msg ${role}${error ? " is-error" : ""}`;

    if (role !== "user") {
      const avatar = document.createElement("div");
      avatar.className = "msg-avatar";
      avatar.textContent = "S";
      avatar.setAttribute("aria-hidden", "true");
      msg.append(avatar);
    }

    const bubble = document.createElement("div");
    bubble.className = "bubble";
    const p = document.createElement("p");
    p.textContent = text;
    bubble.append(p);
    msg.append(bubble);
    els.chat.append(msg);
    if (role === "user") {
      const panel = els.chat.closest(".console-panel");
      if (panel) panel.classList.add("is-chatting");
    }
    scrollChat();
    return msg;
  }

  function greeting() {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  }

  let typingEl = null;

  function showTyping(label) {
    if (!typingEl) {
      typingEl = document.createElement("div");
      typingEl.className = "msg jarvis";
      typingEl.innerHTML =
        '<div class="msg-avatar" aria-hidden="true">S</div>' +
        '<div class="bubble typing"><span class="typing-label"></span>' +
        '<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span></div>';
      els.chat.append(typingEl);
    }
    const labelEl = typingEl.querySelector(".typing-label");
    if (labelEl) labelEl.textContent = label;
    scrollChat();
  }

  function hideTyping() {
    if (typingEl) {
      typingEl.remove();
      typingEl = null;
    }
  }

  function describeAction(action) {
    if (!action || typeof action !== "object") return "Unknown action";
    switch (action.type) {
      case "click": {
        const verb =
          action.count === 2
            ? "Double-click"
            : action.button === "right"
              ? "Right-click"
              : "Click";
        return `${verb} at ${Math.round(action.x)}, ${Math.round(action.y)}`;
      }
      case "type": {
        const short = String(action.text || "")
          .replace(/\s+/g, " ")
          .trim();
        const preview = short.length > 60 ? `${short.slice(0, 60)}...` : short;
        return `Type "${preview}"`;
      }
      case "key":
        return `Press ${action.keys}`;
      case "scroll":
        return `Scroll ${action.direction} ${action.amount}`;
      case "open": {
        const target = String(action.target || "");
        return `Open ${target.length > 70 ? `${target.slice(0, 70)}...` : target}`;
      }
      case "wait":
        return `Wait ${action.seconds}s`;
      case "confirm":
        return "Ask for approval";
      default:
        return String(action.type);
    }
  }

  /* ---------- Activity ---------- */

  function clearActivity() {
    els.activity.innerHTML = "";
    const li = document.createElement("li");
    li.className = "activity-empty";
    li.textContent = "No actions yet. Tell S.A.N.T.A what to do and actions will show here.";
    els.activity.append(li);
  }

  function startActivity(action) {
    const empty = els.activity.querySelector(".activity-empty");
    if (empty) empty.remove();

    const li = document.createElement("li");
    li.className = "activity-item act-run";

    const dot = document.createElement("span");
    dot.className = "act-dot";
    dot.setAttribute("aria-hidden", "true");

    const body = document.createElement("div");
    body.className = "act-body";

    const text = document.createElement("div");
    text.className = "act-text";
    text.textContent = describeAction(action);
    body.append(text);

    li.append(dot, body);
    els.activity.append(li);
    els.activity.scrollTop = els.activity.scrollHeight;
    return li;
  }

  function finishActivity(li, status, detail) {
    li.classList.remove("act-run");
    li.classList.add(`act-${status}`);
    if (detail) {
      const d = document.createElement("div");
      d.className = "act-detail";
      d.textContent = detail;
      li.querySelector(".act-body")?.append(d);
    }
    els.activity.scrollTop = els.activity.scrollHeight;
  }

  /* ---------- Screen preview ---------- */

  function updateScreen(shot) {
    els.screenImage.src = shot.dataUrl;
    els.screenImage.hidden = false;
    els.screenEmpty.hidden = true;

    const stamp = shot.capturedAt ? new Date(shot.capturedAt) : new Date();
    const time = stamp.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    els.screenMeta.textContent = `${shot.width} × ${shot.height} · ${time}`;
  }

  function setScreenBusy(busy) {
    els.screenBusy.hidden = !busy;
    els.lookBtn.disabled = busy || state.running;
    els.refreshBtn.disabled = busy || state.running;
  }

  async function capture(signal) {
    setScreenBusy(true);
    try {
      const shot = await api("/api/screenshot", { hide: true }, signal);
      updateScreen(shot);
      return shot;
    } finally {
      setScreenBusy(false);
    }
  }

  async function restoreWindow() {
    try {
      await api("/api/window", { action: "restore" });
    } catch {
      // The window may already be open, or the app may be closing.
    }
  }

  async function minimizeWindow() {
    await api("/api/window", { action: "minimize" });
  }

  async function lookNow() {
    if (state.running) return;
    try {
      setOrb("thinking");
      await capture(undefined);
      setIdle();
    } catch (error) {
      setIdle();
      showToast(error?.message || "I could not look at your screen.", "error");
    } finally {
      await restoreWindow();
      els.commandInput.focus();
    }
  }

  /* ---------- Voice ---------- */

  function speak(text) {
    if (!state.voice || !text || !("speechSynthesis" in window)) return;
    const clean = String(text)
      .replace(/[*_`#]/g, "")
      .trim();
    if (!clean) return;

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.lang = navigator.language || "en-US";
      utterance.rate = 1.03;
      utterance.pitch = 0.92;
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find(
          (v) =>
            /^en/i.test(v.lang) &&
            /(daniel|david|george|guy|ryan|christopher|male)/i.test(v.name),
        ) || voices.find((v) => /^en/i.test(v.lang));
      if (preferred) utterance.voice = preferred;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Speech is optional. Ignore failures.
    }
  }

  function setupSpeech() {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      state.speechSupported = false;
      els.micBtn.disabled = true;
      els.micBtn.title = "Voice input is not supported in this browser. Use Edge or Chrome.";
      return;
    }

    state.speechSupported = true;
    const rec = new SpeechRecognition();
    rec.lang = navigator.language || "en-US";
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    let finalText = "";
    let lastInterim = "";

    rec.onstart = () => {
      state.listening = true;
      els.micBtn.classList.add("listening");
      els.micBtn.title = "Listening... click to stop";
      setOrb("listening");
      setHero("Listening...", "Speak your command now.", "LISTENING");
    };

    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0]?.transcript || "";
        if (event.results[i].isFinal) finalText += piece;
        else interim += piece;
      }
      lastInterim = interim;
      els.commandInput.value = (finalText || interim).trim();
      autoGrow();
    };

    rec.onerror = (event) => {
      const code = event.error || "";
      if (code === "not-allowed" || code === "service-not-allowed") {
        showToast("Microphone access was blocked. Allow the microphone and try again.", "error");
      } else if (code === "no-speech") {
        showToast("I did not hear a command. Try again.", "error");
      } else if (code === "audio-capture") {
        showToast("No microphone was found.", "error");
      } else if (code === "network") {
        showToast("Speech input needs an internet connection in this browser.", "error");
      } else if (code !== "aborted") {
        showToast("Voice input failed. Try again.", "error");
      }
    };

    rec.onend = () => {
      state.listening = false;
      els.micBtn.classList.remove("listening");
      els.micBtn.title = "Speak a command";
      if (!state.running) setIdle();

      const phrase = (finalText || lastInterim || "").trim();
      finalText = "";
      lastInterim = "";

      if (phrase && !state.running) {
        runCommand(phrase);
      }
    };

    state.recognition = rec;

    els.micBtn.addEventListener("click", () => {
      if (state.running) return;
      if (state.listening) {
        try {
          rec.stop();
        } catch {
          // Already stopping.
        }
        return;
      }
      if (!state.status || !state.status.hasKey) {
        showToast("The AI service is not ready. Open Settings and check it first.", "error");
        openSettings();
        return;
      }
      try {
        finalText = "";
        lastInterim = "";
        rec.start();
      } catch {
        showToast("Voice input is already starting. Try again.", "error");
      }
    });
  }

  /* ---------- Settings ---------- */

  function providerInfo(id) {
    return state.status?.providers?.find((p) => p.id === id) || null;
  }

  function renderProviderOptions() {
    if (!state.status?.providers) return;
    if (els.providerSelect.options.length) return;
    for (const p of state.status.providers) {
      const option = document.createElement("option");
      option.value = p.id;
      option.textContent = p.label;
      els.providerSelect.append(option);
    }
  }

  function updateKeyUi() {
    const p = providerInfo(els.providerSelect.value);
    if (!p) return;
    const needsKey = p.needsKey !== false;

    if (els.apiKeyField) els.apiKeyField.hidden = !needsKey;
    els.keyLink.hidden = !needsKey;
    els.keyLink.href = needsKey ? p.keyUrl : "#";
    els.keyLink.textContent = needsKey ? `${p.keyLabel} ↗` : "";

    if (!needsKey) {
      els.apiKeyInput.value = "";
      els.apiKeyInput.placeholder = "No key needed";
      els.keyHelp.textContent =
        "This is our own AI, S.A.N.T.A Core. It runs fully on this computer and needs no API key and no outside service. It answers from its own knowledge, does math, remembers what you teach it, and runs typed desktop commands.";
      return;
    }

    const saved =
      state.status && state.status.hasKey && state.status.provider === p.id;
    els.apiKeyInput.placeholder = saved
      ? "Saved - leave blank to keep it"
      : "Paste your API key here";
    els.keyHelp.textContent = saved
      ? `A key is saved for ${p.label}. It stays on this computer in the .env file. Leave the field blank to keep it.`
      : `Open the link below, create a key for ${p.label}, then paste it here. It stays on this computer in the .env file.`;
  }

  function openSettings() {
    if (!state.status) {
      showToast("The local server is offline. Start SANTA.cmd again.", "error");
      return;
    }
    renderProviderOptions();
    els.providerSelect.value = state.status.provider;
    els.modelInput.value =
      state.status.model || providerInfo(state.status.provider)?.defaultModel || "";
    els.apiKeyInput.value = "";
    els.apiKeyInput.type = "password";
    els.toggleKeyBtn.textContent = "Show";
    els.voiceToggle.checked = state.voice;
    els.askEachToggle.checked = state.askEach;
    updateKeyUi();
    if (!els.settingsDialog.open) els.settingsDialog.showModal();
  }

  function updateStatusUi() {
    if (!state.status) return;
    els.connectionPill.classList.remove("offline");
    els.connectionText.textContent = "ONLINE";

    if (state.status.hasKey) {
      const info = providerInfo(state.status.provider);
      const label = info?.label || state.status.provider;
      els.keyPill.classList.remove("warn");
      els.keyPill.classList.add("ok");
      els.keyText.textContent =
        info && info.needsKey === false ? "Own AI ready" : `${label} connected`;
      els.keyPill.title = "AI connection settings";
    } else {
      els.keyPill.classList.add("warn");
      els.keyPill.classList.remove("ok");
      els.keyText.textContent = "Add API key";
      els.keyPill.title = "Open Settings to add your API key";
    }
  }

  async function refreshStatus() {
    try {
      state.status = await api("/api/status");
      if (state.status?.publicMode) {
        state.publicMode = true;
        document.body.classList.add("public-mode");
        els.heroSub.textContent = "Ask me anything. This web version chats with S.A.N.T.A Core. Desktop control works in the desktop app.";
        els.commandInput.placeholder = "Ask S.A.N.T.A anything...";
        els.sendBtn.querySelector("span").textContent = "Send";
        updatePrefsUi();
      }
      updateStatusUi();
    } catch {
      state.status = null;
      els.connectionPill.classList.add("offline");
      els.connectionText.textContent = "OFFLINE";
      els.keyPill.classList.add("warn");
      els.keyPill.classList.remove("ok");
      els.keyText.textContent = "Server offline";
    }
  }

  /* ---------- Confirmation ---------- */

  function clearConfirm() {
    els.confirmSlot.innerHTML = "";
    state.decision = null;
  }

  function askUser({ title, message, actions = [], approve = "Run actions", deny = "Cancel" }) {
    return new Promise((resolve) => {
      clearConfirm();

      const card = document.createElement("div");
      card.className = "confirm-card";

      const head = document.createElement("div");
      head.className = "confirm-head";
      head.textContent = title;
      card.append(head);

      if (message) {
        const p = document.createElement("p");
        p.textContent = message;
        card.append(p);
      }

      if (actions.length) {
        const list = document.createElement("ul");
        list.className = "confirm-list";
        for (const action of actions) {
          const li = document.createElement("li");
          li.textContent = describeAction(action);
          list.append(li);
        }
        card.append(list);
      }

      const row = document.createElement("div");
      row.className = "confirm-actions";

      const noBtn = document.createElement("button");
      noBtn.type = "button";
      noBtn.className = "ghost-btn";
      noBtn.textContent = deny;

      const yesBtn = document.createElement("button");
      yesBtn.type = "button";
      yesBtn.className = "approve-btn";
      yesBtn.textContent = approve;

      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        state.decision = null;
        els.confirmSlot.innerHTML = "";
        resolve(value);
      };

      state.decision = finish;
      noBtn.addEventListener("click", () => finish(false));
      yesBtn.addEventListener("click", () => finish(true));

      row.append(noBtn, yesBtn);
      card.append(row);
      els.confirmSlot.append(card);
      scrollChat();
      yesBtn.focus();
    });
  }

  /* ---------- Running commands ---------- */

  // Questions that do not need the screen get a fast text-only answer.
  const SCREEN_WORDS =
    /\b(open|launch|click|double[- ]?click|right[- ]?click|press|type|scroll|search|google|navigate|go to|visit|close|minimize|maximize|switch|play|pause|download|install|delete|remove|rename|save|send|refresh|reload|screen|screens|desktop|monitor|cursor|mouse|keyboard|key|keys|window|windows|tab|tabs|browser|page|pages|app|apps|application|file|files|folder|folders|program|icon|button|buttons|menu|screenshot|notepad|calculator|youtube|fill|select|copy|paste|volume|mute|help me here|this page|this screen|this window|on my screen|on the screen|what am i looking at)\b/i;

  function needsScreen(command) {
    if (state.publicMode) return false;
    return SCREEN_WORDS.test(command);
  }

  function remember(who, text) {
    const clean = String(text || "").trim();
    if (!clean) return;
    state.conversation.push({ who, text: clean.slice(0, 2000) });
    if (state.conversation.length > 12) {
      state.conversation = state.conversation.slice(-12);
    }
  }

  function chatHistory() {
    return state.conversation.map((item) => `${item.who}: ${item.text}`).join("\n");
  }

  function setRunningUi(run) {
    state.running = run;
    els.sendBtn.disabled = run;
    els.commandInput.disabled = run;
    els.stopBtn.hidden = !run;
    els.micBtn.disabled = run || !state.speechSupported;
    els.lookBtn.disabled = run;
    els.refreshBtn.disabled = run;
    els.commandForm.classList.toggle("is-running", run);
    els.quickRow.querySelectorAll("button").forEach((btn) => {
      btn.disabled = run;
    });
  }

  function stopCurrent() {
    if (!state.running) return;
    state.cancelRequested = true;
    try {
      state.abort?.abort();
    } catch {
      // Ignore.
    }
    if (state.decision) state.decision(false);
  }

  function autoGrow() {
    els.commandInput.style.height = "auto";
    els.commandInput.style.height = `${Math.min(140, els.commandInput.scrollHeight || 46)}px`;
  }

  async function runCommand(rawText) {
    const command = String(rawText ?? "").trim();
    if (!command || state.running) return;

    if (!state.status || !state.status.hasKey) {
      els.commandInput.value = command;
      autoGrow();
      addMessage(
        "jarvis",
        "I need an AI key before I can see and act. Open Settings, add your key, then press Start again.",
      );
      openSettings();
      return;
    }

    addMessage("user", command);
    els.commandInput.value = "";
    autoGrow();

    state.cancelRequested = false;
    state.abort = new AbortController();
    const signal = state.abort.signal;
    setRunningUi(true);
    clearConfirm();

    let sawError = false;
    let finished = false;
    let step = 1;
    const history = [];
    const screenMode = needsScreen(command);
    const earlier = chatHistory();
    let lastSay = "";
    remember("User", command);

    setOrb("thinking");
    setHero(
      "Thinking...",
      screenMode
        ? "Looking at your screen and planning the first step."
        : "Answering your question.",
      "ACTIVE",
    );

    try {
      if (!screenMode) {
        checkCancel();
        showTyping("Thinking...");
        const reply = await api("/api/chat", { question: command, history: earlier }, signal);
        hideTyping();
        checkCancel();

        const answer =
          String(reply?.answer || "").trim() || "I do not have an answer for that.";
        addMessage("jarvis", answer);
        remember("S.A.N.T.A", answer);
        setOrb("speaking");
        speak(answer);
        finished = true;
      }

      while (screenMode && step <= MAX_STEPS) {
        checkCancel();

        showTyping(step === 1 ? "Looking at your screen..." : `Step ${step}: checking the screen...`);
        const shot = await capture(signal);
        checkCancel();

        showTyping(
          step === 1
            ? "Deciding what to do..."
            : `Step ${step}: deciding the next action...`,
        );

        const plan = await api(
          "/api/plan",
          {
            command,
            step,
            maxSteps: MAX_STEPS,
            history: [earlier ? `EARLIER CHAT:\n${earlier}` : "", ...history]
              .join("\n")
              .slice(-16000),
            screenshot: shot.dataUrl,
            screen: { width: shot.width, height: shot.height },
          },
          signal,
        );

        hideTyping();
        checkCancel();

        if (!plan || typeof plan !== "object") {
          throw new Error("The AI gave an empty plan. Try again.");
        }

        const say = typeof plan.say === "string" ? plan.say.trim() : "";
        const actions = Array.isArray(plan.actions) ? plan.actions : [];
        if (say) {
          addMessage("jarvis", say);
          lastSay = say;
        }

        const confirmAction = actions.find((a) => a.type === "confirm");
        if (confirmAction) {
          await restoreWindow();
          setOrb("idle");
          setHero(
            "Waiting for your approval.",
            confirmAction.message || say || "Do you want me to continue?",
            "WAITING",
          );

          const approved = await askUser({
            title: "Approval needed",
            message: confirmAction.message || say || "Do you want me to continue?",
            approve: "Yes, continue",
            deny: "No, stop",
          });
          checkCancel();

          if (!approved) {
            addMessage("jarvis", "Okay. I did not do it.");
            speak("Okay. I did not do it.");
            finished = true;
            break;
          }

          history.push(
            `Step ${step}: I asked for approval: "${confirmAction.message || say}". The user approved. Continue and do it now.`,
          );
          step++;
          setOrb("thinking");
          setHero("On it.", "Continuing with the approved step.", "ACTIVE");
          continue;
        }

        if (actions.length > 0 && state.askEach) {
          await restoreWindow();
          setOrb("idle");
          setHero("Waiting for your go-ahead.", "Review the plan, then run or cancel it.", "WAITING");

          const approved = await askUser({
            title: `Step ${step} plan`,
            message: say || "Run these actions?",
            actions,
            approve: "Run actions",
            deny: "Cancel",
          });
          checkCancel();

          if (!approved) {
            addMessage("jarvis", "Stopped. I did not run those actions.");
            finished = true;
            break;
          }

          await minimizeWindow();
          await abortableSleep(300, signal);
        }

        const results = [];
        let failed = null;

        for (const action of actions) {
          checkCancel();
          setOrb("acting");
          setHero(
            action.type === "open" ? "Opening..." : "Working...",
            describeAction(action),
            "ACTIVE",
          );

          const item = startActivity(action);
          try {
            const result = await api("/api/act", { action }, signal);
            finishActivity(item, "done", result?.message || "");
            results.push(`OK (${result?.message || describeAction(action)})`);
          } catch (error) {
            if (isAbort(error)) throw abortError();
            finishActivity(item, "fail", error?.message || "Action failed");
            results.push(`FAILED: ${error?.message || "Action failed"}`);
            failed = error;
            break;
          }
          await abortableSleep(350, signal);
        }

        history.push(
          `Step ${step}: I said "${say}". I ran: ${
            actions.map(describeAction).join("; ") || "(no actions)"
          }. Results: ${results.join("; ") || "(none)"}.`,
        );

        if (failed) {
          addMessage("jarvis", `I hit a problem: ${failed.message}`, { error: true });
          speak("I hit a problem. Please check the message on screen.");
          finished = true;
          break;
        }

        if (plan.done) {
          finished = true;
          if (say) {
            setOrb("speaking");
            speak(say);
          }
          break;
        }

        step++;
        if (step > MAX_STEPS) {
          const limitText =
            "I stopped after 10 steps. The task may not be finished. Tell me to continue, or give me a smaller task.";
          addMessage("jarvis", limitText);
          speak(limitText);
          finished = true;
          break;
        }

        setOrb("thinking");
        setHero("Thinking...", "Looking at the result and planning the next step.", "ACTIVE");
      }
    } catch (error) {
      hideTyping();
      clearConfirm();

      if (isAbort(error) || state.cancelRequested) {
        addMessage("jarvis", "Stopped.");
      } else {
        sawError = true;
        setOrb("error");
        setHero("Something went wrong.", "Read the message below and try again.", "ATTENTION");
        addMessage("jarvis", error?.message || "Something went wrong.", { error: true });
      }
    } finally {
      hideTyping();
      clearConfirm();
      if (screenMode) {
        if (lastSay) remember("S.A.N.T.A", lastSay);
        await restoreWindow();
      }

      state.abort = null;
      state.cancelRequested = false;
      setRunningUi(false);

      if (sawError) {
        // Keep the error state visible until the user sends a new command.
      } else if (finished) {
        setOrb("idle");
        setHero(
          "Done. At your service.",
          screenMode
            ? "Tell me what to do next."
            : "Ask me something else, or tell me what to do.",
          "ONLINE",
        );
      } else {
        setIdle();
      }
      els.commandInput.focus();
    }
  }

  /* ---------- Festive background snow ---------- */

  /* ---------- Hogwarts at night: ambient magic layer (stars, floating candles, shooting stars, owl) ---------- */

  function setupScene() {
    const canvas = $("magicScene");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const reduce = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
    const TAU = Math.PI * 2;
    const startAt = performance.now();
    let w = 0;
    let h = 0;
    let dpr = 1;
    let lastNow = 0;
    let stars = [];
    let candles = [];
    let motes = [];
    let shooters = [];
    let owl = null;
    let nextShootAt = 4200;
    let nextOwlAt = 8000;
    const glowCache = new Map();

    function rand(a, b) {
      return a + Math.random() * (b - a);
    }

    function clamp(v, lo, hi) {
      return Math.min(hi, Math.max(lo, v));
    }

    function glowSprite(color) {
      if (glowCache.has(color)) return glowCache.get(color);
      const size = 128;
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const g = c.getContext("2d");
      const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grd.addColorStop(0, `rgba(${color},1)`);
      grd.addColorStop(0.28, `rgba(${color},0.5)`);
      grd.addColorStop(0.62, `rgba(${color},0.14)`);
      grd.addColorStop(1, `rgba(${color},0)`);
      g.fillStyle = grd;
      g.fillRect(0, 0, size, size);
      glowCache.set(color, c);
      return c;
    }

    function seed() {
      stars = Array.from({ length: Math.round(clamp(w / 22, 30, 74)) }, () => ({
        x: Math.random() * w,
        y: Math.random() * h * 0.62,
        r: rand(0.5, 1.7),
        phase: rand(0, TAU),
        speed: rand(0.4, 1.5),
        color: Math.random() < 0.75 ? "255,248,232" : "190,214,255",
      }));

      const candleCount = Math.round(clamp(w / 150, 6, 11));
      candles = Array.from({ length: candleCount }, (_, i) => ({
        x: ((i + 0.5) * w) / candleCount + rand(-46, 46),
        baseY: rand(h * 0.07, h * 0.42),
        drift: rand(-12, 12),
        bob: rand(6, 16),
        bobSpeed: rand(0.55, 1.05),
        phase: rand(0, TAU),
        size: rand(0.8, 1.25),
        flicker: rand(5.5, 9.5),
      }));

      motes = Array.from({ length: 26 }, () => ({
        x: Math.random() * w,
        y: Math.random() * h * 0.72,
        vy: rand(-16, -5),
        phase: rand(0, TAU),
        size: rand(1, 2.4),
        alpha: rand(0.25, 0.6),
        color: Math.random() < 0.6 ? "255,214,140" : "210,226,255",
      }));

      shooters = [];
      owl = null;
      nextShootAt = rand(2500, 5000);
      nextOwlAt = rand(5000, 9000);
    }

    function drawStars(t) {
      for (const s of stars) {
        const a = 0.2 + 0.8 * Math.abs(Math.sin(t * s.speed + s.phase));
        ctx.fillStyle = `rgba(${s.color},${a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
        if (s.r > 1.25) {
          ctx.strokeStyle = `rgba(${s.color},${a * 0.55})`;
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(s.x - s.r * 3.4, s.y);
          ctx.lineTo(s.x + s.r * 3.4, s.y);
          ctx.moveTo(s.x, s.y - s.r * 3.4);
          ctx.lineTo(s.x, s.y + s.r * 3.4);
          ctx.stroke();
        }
      }
    }

    function drawMotes(t, dt) {
      for (const m of motes) {
        m.y += m.vy * dt;
        if (m.y < -10) {
          m.y = h * 0.75;
          m.x = Math.random() * w;
        }
        const x = m.x + Math.sin(t * 0.5 + m.phase) * 26;
        const a = m.alpha * (0.55 + 0.45 * Math.sin(t * 1.3 + m.phase));
        ctx.fillStyle = `rgba(${m.color},${Math.max(0, a)})`;
        ctx.beginPath();
        ctx.arc(x, m.y, m.size, 0, TAU);
        ctx.fill();
      }
    }

    function drawCandle(c, t, still) {
      const x = c.x + Math.sin(t * 0.22 + c.phase) * c.drift;
      const y = c.baseY + (still ? 0 : Math.sin(t * c.bobSpeed + c.phase) * c.bob);
      const s = c.size;
      const flick = still ? 0 : Math.sin(t * c.flicker + c.phase * 3) * 0.5 + Math.sin(t * c.flicker * 1.9) * 0.25;
      const flameBase = y - 8.2 * s;

      const halo = glowSprite("255,186,104");
      const hs = (92 + flick * 6) * s;
      ctx.globalAlpha = 0.6;
      ctx.drawImage(halo, x - hs / 2, flameBase - 4 * s - hs / 2, hs, hs);
      ctx.globalAlpha = 1;

      ctx.fillStyle = "#efe3cb";
      ctx.beginPath();
      ctx.roundRect(x - 2.8 * s, y - 7 * s, 5.6 * s, 14 * s, 2 * s);
      ctx.fill();
      ctx.fillStyle = "rgba(255,250,236,0.85)";
      ctx.fillRect(x - 2.8 * s, y - 7 * s, 1.6 * s, 14 * s);
      ctx.fillStyle = "rgba(96,74,48,0.55)";
      ctx.fillRect(x - 2.8 * s, y + 5.4 * s, 5.6 * s, 1.6 * s);

      ctx.strokeStyle = "#3e2c1a";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y - 7 * s);
      ctx.lineTo(x, flameBase);
      ctx.stroke();

      const f = 7.5 * s + flick * 1.2 * s;
      const fg = ctx.createRadialGradient(x, flameBase - f * 0.4, 0.2, x, flameBase, f);
      fg.addColorStop(0, "#fffbe6");
      fg.addColorStop(0.45, "#ffd77a");
      fg.addColorStop(1, "rgba(255,130,40,0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(x, flameBase - f);
      ctx.quadraticCurveTo(x + 3.4 * s, flameBase - f * 0.25, x, flameBase);
      ctx.quadraticCurveTo(x - 3.4 * s, flameBase - f * 0.25, x, flameBase - f);
      ctx.fill();
    }

    function drawShooters(dt, t) {
      if (t * 1000 > nextShootAt && shooters.length < 2) {
        nextShootAt = t * 1000 + rand(5000, 11000);
        const fromLeft = Math.random() < 0.5;
        shooters.push({
          x: fromLeft ? rand(-40, w * 0.4) : rand(w * 0.6, w + 40),
          y: rand(h * 0.03, h * 0.24),
          vx: (fromLeft ? 1 : -1) * rand(380, 560),
          vy: rand(140, 230),
          life: rand(0.7, 1.1),
          maxLife: 1.1,
          len: rand(70, 130),
        });
      }
      for (let i = shooters.length - 1; i >= 0; i--) {
        const s = shooters[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
        if (s.life <= 0) {
          shooters.splice(i, 1);
          continue;
        }
        const a = Math.sin(clamp(s.life / s.maxLife, 0, 1) * Math.PI);
        const sp = Math.hypot(s.vx, s.vy) || 1;
        const tx = s.x - (s.vx / sp) * s.len;
        const ty = s.y - (s.vy / sp) * s.len;
        const g = ctx.createLinearGradient(tx, ty, s.x, s.y);
        g.addColorStop(0, "rgba(220,232,255,0)");
        g.addColorStop(1, `rgba(244,248,255,${0.9 * a})`);
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.8;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 1.7, 0, TAU);
        ctx.fill();
      }
    }

    function drawOwlSilhouette(o, t) {
      const flap = Math.sin(t * 7 + o.phase);
      const s = o.size;
      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.scale(o.vx < 0 ? -1 : 1, 1);
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = "#0d0e11";
      ctx.beginPath();
      ctx.ellipse(0, 0, s * 0.34, s * 0.5, 0.12, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(s * 0.2, -s * 0.36, s * 0.24, 0, TAU);
      ctx.fill();
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(0, -s * 0.08);
        ctx.rotate(side * (0.25 + flap * 0.55));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(side * s * 1.15, -s * 0.5, side * s * 1.5, s * 0.05);
        ctx.quadraticCurveTo(side * s * 0.85, s * 0.32, 0, s * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    function drawOwl(t, dt) {
      if (t * 1000 > nextOwlAt && !owl) {
        nextOwlAt = t * 1000 + rand(14000, 26000);
        const dir = Math.random() < 0.5 ? 1 : -1;
        owl = {
          x: dir > 0 ? -60 : w + 60,
          y: rand(h * 0.06, h * 0.3),
          vx: dir * rand(46, 72),
          phase: rand(0, TAU),
          size: rand(20, 27),
        };
      }
      if (!owl) return;
      owl.x += owl.vx * dt;
      owl.y += Math.sin(t * 0.9 + owl.phase) * 9 * dt;
      if (owl.x < -90 || owl.x > w + 90) {
        owl = null;
        return;
      }
      drawOwlSilhouette(owl, t);
    }

    function drawStatic() {
      ctx.clearRect(0, 0, w, h);
      drawStars(0.6);
      for (const c of candles) drawCandle(c, 0, true);
      ctx.globalAlpha = 1;
    }

    function tick(now) {
      const t = (now - startAt) / 1000;
      const dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 0.016;
      lastNow = now;
      ctx.clearRect(0, 0, w, h);
      drawStars(t);
      drawMotes(t, dt);
      for (const c of candles) drawCandle(c, t, false);
      ctx.globalAlpha = 1;
      drawShooters(dt, t);
      drawOwl(t, dt);
      requestAnimationFrame(tick);
    }

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed();
      if (reduce) drawStatic();
    }

    resize();
    window.addEventListener("resize", resize);
    if (reduce) {
      drawStatic();
      return;
    }
    requestAnimationFrame(tick);
  }

  /* ---------- Interactive snow: piles, scooping, snowballs, rolling and stacking snowmen ---------- */

  function setupSnowScene() {
    const canvas = $("snowScene");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const reduceQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    const reduce = Boolean(reduceQuery && reduceQuery.matches);
    const TAU = Math.PI * 2;
    const R_START = 8;
    const R_MAX = 46;
    const K_VOL = 4;
    const MAX_BALLS = 16;
    const CAP_MAX = 56;
    const CAP_INSET = 14;
    const SCOOP_RATE = 96;
    const GRAVITY = 1500;
    const MELT_DELAY = 18000;
    const MELT_TIME = 9000;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let lastNow = 0;
    let rafId = 0;
    let enabled = readPref("santa.snow", true);
    let band = 160;
    let maxHill = 140;
    let seg = 11;
    let cols = 0;
    let hills = [];
    let target = [];
    let cap = [];
    let capTarget = [];
    let capCols = 0;
    let capSeg = 15;
    let box = { left: 0, right: 0, top: 0, bottom: 0 };
    let boxReady = false;
    let balls = [];
    let flakes = [];
    let sparkles = [];
    let bits = [];
    let drips = [];
    let puddles = [];
    let held = null;
    let pointerId = null;
    let pointer = { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, t: 0, touch: false };
    let grainPattern = null;
    let ballSeq = 0;

    function rand(a, b) {
      return a + Math.random() * (b - a);
    }

    function clamp(v, lo, hi) {
      return Math.min(hi, Math.max(lo, v));
    }

    function makeGrain() {
      const size = 96;
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const g = c.getContext("2d");
      const img = g.createImageData(size, size);
      const d = img.data;
      for (let i = 0; i < size * size; i++) {
        const p = i * 4;
        if (Math.random() < 0.5) {
          d[p] = 118;
          d[p + 1] = 122;
          d[p + 2] = 130;
          d[p + 3] = Math.random() * 26;
        } else {
          d[p] = 255;
          d[p + 1] = 255;
          d[p + 2] = 255;
          d[p + 3] = Math.random() * 44;
        }
      }
      g.putImageData(img, 0, 0);
      return c;
    }

    /* ---- terrain profile (hills along the bottom) ---- */

    function hillBase(x) {
      return maxHill * (
        0.4 +
        0.08 * Math.sin(x * 0.0052 + 0.4) +
        0.055 * Math.sin(x * 0.0112 + 2.1) +
        0.03 * Math.sin(x * 0.0255 + 0.8) +
        0.015 * Math.sin(x * 0.061 + 1.7)
      );
    }

    function hillCeil(x) {
      const v = maxHill * (0.78 + 0.08 * Math.sin(x * 0.006 + 1.3) + 0.05 * Math.sin(x * 0.017 + 0.2));
      return Math.min(v, band - 16);
    }

    function initProfile(prev) {
      const nextSeg = Math.max(8, Math.round(w / 140));
      const nextCols = Math.ceil(w / nextSeg) + 2;
      const nextHills = new Array(nextCols);
      const nextTarget = new Array(nextCols);
      for (let i = 0; i < nextCols; i++) {
        const x = i * nextSeg;
        if (prev && prev.hills && prev.hills.length) {
          const oldX = clamp((x / Math.max(1, w)) * prev.w, 0, prev.w);
          const oi = clamp(Math.round(oldX / prev.seg), 0, prev.cols - 1);
          const ratioH = clamp(prev.hills[oi] / prev.maxHill, 0, 1);
          const ratioT = clamp(prev.target[oi] / prev.maxHill, 0, 1);
          nextHills[i] = clamp(ratioH * maxHill, 0, band - 8);
          nextTarget[i] = clamp(ratioT * maxHill, 0, band - 8);
        } else {
          const b = clamp(hillBase(x), 0, hillCeil(x));
          nextHills[i] = b;
          nextTarget[i] = b;
        }
      }
      seg = nextSeg;
      cols = nextCols;
      hills = nextHills;
      target = nextTarget;
    }

    function hillAt(x) {
      if (!cols) return 0;
      const i = clamp(Math.round(clamp(x, 0, w) / seg), 0, cols - 1);
      return hills[i] || 0;
    }

    /* ---- snow cap on top of the input box ---- */

    function capX(j) {
      return box.left + CAP_INSET + (j + 0.5) * capSeg;
    }

    // Two soft mounds with a deep V dip in the middle. The right mound is a bit taller.
    function capProfile(u) {
      const edge = Math.min(1, u / 0.07, (1 - u) / 0.07);
      const left = 34 * Math.exp(-Math.pow((u - 0.25) / 0.15, 2));
      const right = 46 * Math.exp(-Math.pow((u - 0.75) / 0.15, 2));
      const dip = 42 * Math.exp(-Math.pow((u - 0.5) / 0.085, 2));
      const v = Math.max(left, right) - dip;
      return Math.max(4, Math.min(CAP_MAX, v)) * Math.max(0, edge);
    }

    function capBase(j) {
      const u = (j + 0.5) / Math.max(1, capCols);
      return capProfile(u);
    }

    function capCeil(j) {
      return Math.min(CAP_MAX, capBase(j) * 1.12 + 2);
    }

    function capAt(x) {
      if (!capCols || !boxReady) return 0;
      const x0 = box.left + CAP_INSET;
      const x1 = box.right - CAP_INSET;
      if (x < x0 || x > x1) return 0;
      const f = (x - x0) / capSeg - 0.5;
      const j = clamp(Math.floor(f), 0, capCols - 1);
      const j2 = clamp(j + 1, 0, capCols - 1);
      const fr = clamp(f - j, 0, 1);
      const v = cap[j] * (1 - fr) + cap[j2] * fr;
      const edge = Math.min(1, (x - x0) / 18, (x1 - x) / 18);
      return Math.max(0, v * clamp(edge, 0, 1));
    }

    function initCap() {
      const span = Math.max(40, box.right - box.left - CAP_INSET * 2);
      const nextCols = Math.max(2, Math.round(span / 15));
      const nextSeg = span / nextCols;
      const nextCap = new Array(nextCols);
      const nextTarget = new Array(nextCols);
      capCols = nextCols;
      capSeg = nextSeg;
      for (let j = 0; j < nextCols; j++) {
        const v = clamp(capBase(j) + rand(-0.7, 0.7), 0, CAP_MAX);
        nextCap[j] = v;
        nextTarget[j] = v;
      }
      cap = nextCap;
      capTarget = nextTarget;
    }

    function measureBox(resetCap) {
      if (!els.commandForm) return;
      const r = els.commandForm.getBoundingClientRect();
      const moved = !boxReady || Math.abs(r.left - box.left) > 3 || Math.abs(r.right - box.right) > 3;
      box = { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      if (moved || resetCap) {
        boxReady = true;
        initCap();
      }
    }

    /* ---- snowflakes ---- */

    function makeFlake(initial) {
      const big = Math.random() < 0.12;
      return {
        x: rand(-20, w + 20),
        y: initial ? rand(-h * 0.08, h * 0.82) : rand(-30, -6),
        r: big ? rand(1.5, 2.3) : rand(0.55, 1.25),
        vy: rand(6, 16) * (big ? 1.15 : 1),
        drift: rand(-5, 5),
        phase: rand(0, TAU),
        swirl: rand(0.35, 0.9),
        alpha: rand(0.35, 0.8),
      };
    }

    function seedFlakes(initial) {
      const count = Math.round(clamp((w * h) / 30000, 22, 58));
      flakes = Array.from({ length: count }, () => {
        const f = makeFlake(initial);
        if (!initial) f.y = rand(-h, -6);
        return f;
      });
    }

    /* ---- snowballs ---- */

    function makeBall(x, y, r, vx, vy) {
      return {
        id: ++ballSeq,
        x,
        y,
        r,
        mass: Math.PI * r * r * K_VOL,
        vx: vx || 0,
        vy: vy || 0,
        rest: null,
        parent: null,
        offX: 0,
        born: performance.now(),
      };
    }

    function hasChild(b) {
      for (const o of balls) if (o.parent === b) return true;
      return false;
    }

    function releaseChildren(b) {
      for (const o of balls) {
        if (o.parent === b) {
          o.parent = null;
          o.offX = 0;
          o.vx = rand(-16, 16);
          o.vy = 0;
        }
      }
    }

    function supported(b) {
      let cur = b;
      let guard = 0;
      while (cur && guard++ < 10) {
        if (cur.rest === "ground" || cur.rest === "box") return true;
        cur = cur.parent;
      }
      return false;
    }

    function ballAt(x, y) {
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        if (b === held) continue;
        if (Math.hypot(x - b.x, y - b.y) <= b.r + 4) return b;
      }
      return null;
    }

    function trimBalls() {
      while (balls.length > MAX_BALLS) {
        let idx = balls.findIndex((b) => b !== held && !b.parent && !hasChild(b));
        let removeStack = false;
        if (idx < 0) {
          idx = balls.findIndex((b) => b !== held && !b.parent);
          removeStack = true;
        }
        if (idx < 0) break;
        const victim = balls[idx];
        if (removeStack) {
          const chain = [];
          const collect = (node) => {
            for (const o of balls) {
              if (o.parent === node) {
                chain.push(o);
                collect(o);
              }
            }
          };
          collect(victim);
          for (const c of chain) {
            const ci = balls.indexOf(c);
            if (ci >= 0) balls.splice(ci, 1);
          }
        }
        const vi = balls.indexOf(victim);
        if (vi >= 0) balls.splice(vi, 1);
      }
    }

    function addSparkle(x, y) {
      if (sparkles.length > 70) return;
      sparkles.push({
        x,
        y,
        vx: rand(-30, 30),
        vy: rand(-52, -8),
        life: rand(0.3, 0.7),
        max: 0.7,
        r: rand(1, 2.4),
      });
    }

    function squashTerrain(x, r) {
      const i0 = clamp(Math.floor((x - r) / seg), 0, cols - 1);
      const i1 = clamp(Math.ceil((x + r) / seg), 0, cols - 1);
      for (let i = i0; i <= i1; i++) {
        const wgt = 1 - Math.abs(i * seg - x) / (r + seg);
        if (wgt <= 0) continue;
        const dent = 4 * wgt;
        target[i] = Math.max(0, target[i] - dent);
        hills[i] = Math.max(0, hills[i] - dent * 0.6);
      }
    }

    /* ---- scooping with the carried ball ---- */

    function dig(dt) {
      const b = held;
      if (!b) return;
      const r = b.r;
      const span = r * 1.02;
      let scooped = 0;

      const i0 = clamp(Math.floor((b.x - span) / seg), 0, cols - 1);
      const i1 = clamp(Math.ceil((b.x + span) / seg), 0, cols - 1);
      for (let i = i0; i <= i1; i++) {
        const wgt = 1 - Math.abs(i * seg - b.x) / (span + seg * 0.55);
        if (wgt <= 0 || hills[i] <= 0.2) continue;
        if (b.y + r * 0.82 < h - hills[i]) continue;
        const take = Math.min(hills[i], SCOOP_RATE * wgt * dt);
        if (take <= 0) continue;
        hills[i] = Math.max(0, hills[i] - take);
        target[i] = Math.max(0, target[i] - take);
        scooped += take * seg * wgt * 0.9;
      }

      if (capCols) {
        const x0 = box.left + CAP_INSET;
        const x1 = box.right - CAP_INSET;
        const lo = clamp(b.x - span, x0, x1);
        const hi = clamp(b.x + span, x0, x1);
        if (hi > lo && b.y - r < box.top + 2 && b.y + r > box.top - CAP_MAX - 4) {
          const j0 = clamp(Math.floor((lo - x0) / capSeg), 0, capCols - 1);
          const j1 = clamp(Math.floor((hi - x0) / capSeg), 0, capCols - 1);
          for (let j = j0; j <= j1; j++) {
            const wgt = 1 - Math.abs(capX(j) - b.x) / (span + 7);
            if (wgt <= 0 || cap[j] <= 0.15) continue;
            if (b.y + r < box.top - cap[j]) continue;
            const take = Math.min(cap[j], SCOOP_RATE * 0.55 * wgt * dt);
            if (take <= 0) continue;
            cap[j] = Math.max(0, cap[j] - take);
            capTarget[j] = Math.max(0, capTarget[j] - take);
            scooped += take * capSeg * wgt * 0.9;
          }
        }
      }

      if (scooped > 0) {
        b.mass += scooped * 2.4;
        b.r = Math.min(R_MAX, Math.sqrt(b.mass / (Math.PI * K_VOL)));
        if (Math.random() < 0.55) addSparkle(b.x + rand(-r, r) * 0.7, b.y + r * 0.7);
        const n = Math.min(3, 1 + Math.floor(scooped * 0.06));
        for (let k = 0; k < n; k++) {
          addBit(b.x + rand(-r, r) * 0.8, b.y + r * rand(0.35, 0.85), rand(-90, 90), rand(-190, -40));
        }
      }
    }

    function addDrip(x, y, r) {
      if (drips.length > 120) return;
      drips.push({ x, y, vy: rand(10, 50), r: clamp(r, 1.4, 4.2), life: 2.4, max: 2.4 });
    }

    function addPuddle(x, y, r) {
      puddles.push({ x, y, r, life: 16, max: 16 });
      if (puddles.length > 6) puddles.shift();
    }

    function addBit(x, y, vx, vy) {
      if (bits.length > 150) return;
      bits.push({
        x,
        y,
        vx: vx === undefined ? rand(-110, 110) : vx,
        vy: vy === undefined ? rand(-200, -50) : vy,
        r: rand(0.8, 2.6),
        life: rand(0.45, 1.0),
        max: 1.0,
        spin: rand(-2, 2),
      });
    }

    /* ---- simulation ---- */

    function updateHills(dt, t) {
      const wind = Math.sin(t * 0.21) * 9;
      for (const f of flakes) {
        f.y += f.vy * dt;
        f.x += (wind * 0.5 + f.drift + Math.sin(t * f.swirl + f.phase) * 8) * dt;
        if (f.x < -30) f.x = w + 25;
        else if (f.x > w + 30) f.x = -25;

        let landed = false;
        if (capCols && f.x > box.left + CAP_INSET - 6 && f.x < box.right - CAP_INSET + 6) {
          const top = box.top - capAt(f.x);
          if (f.y >= top) {
            const j = clamp(Math.floor((f.x - box.left - CAP_INSET) / capSeg), 0, capCols - 1);
            const gain = 0.5 + f.r * 0.35;
            capTarget[j] = Math.min(capCeil(j), capTarget[j] + gain);
            if (j > 0) capTarget[j - 1] = Math.min(capCeil(j - 1), capTarget[j - 1] + gain * 0.4);
            if (j < capCols - 1) capTarget[j + 1] = Math.min(capCeil(j + 1), capTarget[j + 1] + gain * 0.4);
            landed = true;
          }
        }
        if (!landed) {
          const xi = clamp(f.x, 0, w);
          const surf = h - hillAt(xi);
          if (f.y >= surf) {
            const i = clamp(Math.round(xi / seg), 0, cols - 1);
            const gain = 1.1 + f.r * 0.55;
            target[i] = Math.min(hillCeil(i * seg), target[i] + gain);
            if (i > 0) target[i - 1] = Math.min(hillCeil((i - 1) * seg), target[i - 1] + gain * 0.45);
            if (i < cols - 1) target[i + 1] = Math.min(hillCeil((i + 1) * seg), target[i + 1] + gain * 0.45);
            landed = true;
          }
        }
        if (landed) {
          const nf = makeFlake(false);
          f.x = nf.x;
          f.y = nf.y;
          f.r = nf.r;
          f.vy = nf.vy;
          f.drift = nf.drift;
          f.phase = nf.phase;
          f.swirl = nf.swirl;
          f.alpha = nf.alpha;
        }
      }

      // gentle refill and smoothing of the hills
      const kmix = Math.min(1, dt * 0.22);
      const smooth = new Array(cols);
      for (let i = 0; i < cols; i++) {
        const ceil = hillCeil(i * seg);
        target[i] = Math.min(ceil, target[i] + dt * 0.5);
        const l = target[i > 0 ? i - 1 : 0];
        const r = target[i < cols - 1 ? i + 1 : cols - 1];
        smooth[i] = target[i] * (1 - kmix) + ((l + r) * 0.5) * kmix;
      }
      for (let i = 0; i < cols; i++) {
        const tgt = clamp(smooth[i], 0, band - 8);
        target[i] = tgt;
        hills[i] += (tgt - hills[i]) * Math.min(1, dt * 2.2);
      }

      // the snow cap on the input box slowly fills again
      for (let j = 0; j < capCols; j++) {
        const ceil = capCeil(j);
        capTarget[j] = Math.min(ceil, capTarget[j] + dt * 0.22);
        cap[j] += (capTarget[j] - cap[j]) * Math.min(1, dt * 2.4);
        if (cap[j] < 0) cap[j] = 0;
      }
    }

    function updateBalls(dt) {
      if (held) {
        const lift = pointer.touch ? 26 : 0;
        const k = Math.min(1, dt * 24);
        held.x += (pointer.x - held.x) * k;
        held.y += (pointer.y - lift - held.y) * k;
        held.r = Math.min(R_MAX, held.r);
        held.vx = 0;
        held.vy = 0;
        held.rest = null;
        if (performance.now() - pointer.t > 80) {
          pointer.vx *= Math.exp(-8 * dt);
          pointer.vy *= Math.exp(-8 * dt);
        }
        dig(dt);
      }

      // gravity, ground and box contact
      for (const b of balls) {
        if (b === held || b.parent) continue;
        const wasRest = b.rest;
        b.rest = null;
        const prevBottom = b.y + b.r;
        b.vy += GRAVITY * dt;
        b.vx *= Math.exp(-0.35 * dt);
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        if (b.x < b.r) {
          b.x = b.r;
          b.vx = Math.abs(b.vx) * 0.4;
        }
        if (b.x > w - b.r) {
          b.x = w - b.r;
          b.vx = -Math.abs(b.vx) * 0.4;
        }

        // snowbank
        const gy = h - hillAt(b.x);
        if (b.y + b.r >= gy) {
          b.y = gy - b.r;
          if (b.vy > 0) {
            if (b.vy > 170) {
              b.vy = -b.vy * 0.26;
              addSparkle(b.x + rand(-b.r, b.r) * 0.5, gy - 2);
              squashTerrain(b.x, b.r);
            } else {
              b.vy = 0;
            }
          }
          if (Math.abs(b.vy) < 30) {
            b.rest = "ground";
            if (Math.abs(b.vx) > 24) {
              b.mass += Math.abs(b.vx) * dt * b.r * 0.4;
              b.r = Math.min(R_MAX, Math.sqrt(b.mass / (Math.PI * K_VOL)));
              b.vx *= Math.exp(-1.1 * dt);
            } else {
              b.vx *= Math.exp(-6 * dt);
              if (Math.abs(b.vx) < 3) b.vx = 0;
            }
          }
        }

        // snow cap on top of the input box (balls rest on the snow or on the box)
        if (boxReady && b.x > box.left + CAP_INSET - 4 && b.x < box.right - CAP_INSET + 4) {
          const surf = box.top - capAt(b.x);
          const onTop = wasRest === "box" && b.vy >= 0;
          const fellOn = b.vy >= 0 && prevBottom <= surf + 1 && b.y + b.r >= surf;
          if (onTop || fellOn) {
            b.y = surf - b.r;
            if (b.vy > 150) {
              b.vy = -b.vy * 0.24;
              addSparkle(b.x + rand(-b.r, b.r) * 0.5, surf);
            } else {
              b.vy = 0;
              b.rest = "box";
            }
          }
          if (b.rest === "box") {
            if (Math.abs(b.vx) > 24) {
              b.mass += Math.abs(b.vx) * dt * b.r * 0.3;
              b.r = Math.min(R_MAX, Math.sqrt(b.mass / (Math.PI * K_VOL)));
              b.vx *= Math.exp(-1.3 * dt);
            } else {
              b.vx *= Math.exp(-6 * dt);
              if (Math.abs(b.vx) < 3) b.vx = 0;
            }
          }
        }
      }

      // stacking pass: a smaller ball that lands on a supported ball (or stack) rests on it
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        if (a === held || a.parent || a.rest !== null || a.vy < -60) continue;
        for (let j = 0; j < balls.length; j++) {
          if (i === j) continue;
          const b = balls[j];
          if (b === held || b.parent === a) continue;
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const minD = a.r + b.r;
          if (dx * dx + dy * dy >= minD * minD) continue;
          if (dy >= 0 || a.r > b.r * 1.03 || !supported(b)) continue;
          a.parent = b;
          a.offX = clamp(dx, -b.r * 0.24, b.r * 0.24);
          a.x = b.x + a.offX;
          a.y = b.y - b.r * 0.92 - a.r * 0.92;
          a.vx = 0;
          a.vy = 0;
          a.rest = b.rest;
          addSparkle(a.x, a.y + a.r);
          break;
        }
      }

      // push apart balls that touch but do not stack
      for (let i = 0; i < balls.length; i++) {
        const a = balls[i];
        if (a === held || a.parent) continue;
        for (let j = 0; j < balls.length; j++) {
          if (i === j) continue;
          const b = balls[j];
          if (b === held || b.parent) continue;
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const minD = a.r + b.r;
          const d2 = dx * dx + dy * dy;
          if (d2 >= minD * minD) continue;
          const d = Math.sqrt(d2) || 0.001;
          const nx = dx / d;
          const ny = dy / d;
          const overlap = minD - d;
          if (a.rest !== null && b.rest === null) {
            b.x -= nx * overlap;
            b.y -= ny * overlap;
          } else if (b.rest !== null && a.rest === null) {
            a.x += nx * overlap;
            a.y += ny * overlap;
          } else {
            a.x += nx * overlap * 0.5;
            a.y += ny * overlap * 0.5;
            b.x -= nx * overlap * 0.5;
            b.y -= ny * overlap * 0.5;
          }
        }
      }

      // cute snowmen (three balls) melt slowly a little while after they are built
      const nowMs = performance.now();
      const heads = balls.filter((b) => b !== held && b.parent && b.parent.parent && !hasChild(b));
      const melting = new Set();
      for (const top of heads) {
        const mid = top.parent;
        const base = mid.parent;
        if (base.parent) continue;
        if (base.meltAt === undefined) base.meltAt = nowMs + MELT_DELAY;
        if (nowMs < base.meltAt) continue;
        melting.add(base);
        base.melt = (base.melt || 0) + dt;
        const keep = Math.max(0.55, 1 - dt / (MELT_TIME / 1000));
        base.r *= keep;
        mid.r *= keep;
        top.r *= keep;
        if (Math.random() < dt * 16) {
          addDrip(base.x + rand(-base.r, base.r) * 0.85, base.y + rand(-base.r * 0.2, base.r * 0.55), base.r * 0.28);
        }
        if (Math.random() < dt * 7) {
          addDrip(mid.x + rand(-mid.r, mid.r) * 0.8, mid.y + mid.r * 0.5, mid.r * 0.24);
        }
        if (base.r < 5 || base.melt >= MELT_TIME / 1000) {
          addPuddle(base.x, h - hillAt(clamp(base.x, 0, w)) + 3, Math.max(34, base.r * 2.6));
          for (const gone of [base, mid, top]) {
            const gi = balls.indexOf(gone);
            if (gi >= 0) balls.splice(gi, 1);
          }
          break;
        }
      }
      for (const b of balls) {
        if (b.parent || melting.has(b)) continue;
        let hasHead = false;
        for (const o of balls) if (o.parent && o.parent.parent === b) { hasHead = true; break; }
        if (!hasHead) {
          b.meltAt = undefined;
          b.melt = 0;
        }
      }

      // stacked balls follow the ball below them
      const passes = Math.min(balls.length, 8);
      for (let pass = 0; pass < passes; pass++) {
        for (const b of balls) {
          if (!b.parent) continue;
          b.x = b.parent.x + (b.offX || 0);
          b.y = b.parent.y - b.parent.r * 0.92 - b.r * 0.92;
          b.rest = b.parent.rest;
          b.vx = 0;
          b.vy = 0;
        }
      }

      // loose snow bits fall with gravity
      for (let i = bits.length - 1; i >= 0; i--) {
        const p = bits[i];
        p.life -= dt;
        if (p.life <= 0) {
          bits.splice(i, 1);
          continue;
        }
        p.vy += GRAVITY * 0.62 * dt;
        p.vx *= Math.exp(-0.8 * dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const gy = h - hillAt(clamp(p.x, 0, w));
        if (p.y > gy - 1) {
          p.y = gy - 1;
          p.vy = 0;
          p.vx *= 0.5;
          p.life = Math.min(p.life, 0.12);
        }
      }

      // melting drips fall to the ground
      for (let i = drips.length - 1; i >= 0; i--) {
        const d = drips[i];
        d.life -= dt;
        if (d.life <= 0) {
          drips.splice(i, 1);
          continue;
        }
        d.vy += 520 * dt;
        d.y += d.vy * dt;
        const gy = h - hillAt(clamp(d.x, 0, w));
        if (d.y >= gy) {
          d.y = gy;
          d.life -= dt * 6;
        }
      }
      for (let i = puddles.length - 1; i >= 0; i--) {
        puddles[i].life -= dt;
        if (puddles[i].life <= 0) puddles.splice(i, 1);
      }

      // sparkles from scoops and landings
      for (let i = sparkles.length - 1; i >= 0; i--) {
        const s = sparkles[i];
        s.life -= dt;
        if (s.life <= 0) {
          sparkles.splice(i, 1);
          continue;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += 160 * dt;
      }
    }

    /* ---- drawing: snow is #e8e8e6 with a soft grain ---- */

    function drawHills() {
      const bottom = h + 6;
      const top = h - band - 8;
      const xs = [-seg];
      const ys = [h - hills[0]];
      for (let i = 0; i < cols; i++) {
        xs.push(i * seg);
        ys.push(h - hills[i]);
      }
      xs.push(w + seg);
      ys.push(h - hills[cols - 1]);

      const crest = () => {
        ctx.moveTo(xs[0], ys[0]);
        for (let k = 1; k < xs.length - 1; k++) {
          const mx = (xs[k] + xs[k + 1]) / 2;
          const my = (ys[k] + ys[k + 1]) / 2;
          ctx.quadraticCurveTo(xs[k], ys[k], mx, my);
        }
        const lx = xs[xs.length - 1];
        const ly = ys[ys.length - 1];
        ctx.quadraticCurveTo(lx, ly, lx + seg, ly);
      };

      ctx.save();
      ctx.beginPath();
      crest();
      ctx.lineTo(w + seg * 2, bottom);
      ctx.lineTo(-seg * 2, bottom);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = "#e8e8e6";
      ctx.fillRect(0, top, w, bottom - top);
      if (grainPattern) {
        ctx.fillStyle = grainPattern;
        ctx.fillRect(0, top, w, bottom - top);
      }
      // soft, slightly darker patches for depth (no outlines, no hard shadows)
      const patches = Math.max(4, Math.round(w / 260));
      for (let p = 0; p < patches; p++) {
        const px = ((p + 0.35) / patches) * w + Math.sin(p * 2.3) * 40;
        const py = h - band * (0.18 + 0.24 * ((p * 7) % 3));
        const prx = 90 + (p % 3) * 46;
        const pry = 24 + (p % 2) * 14;
        const blob = ctx.createRadialGradient(px, py, 0, px, py, prx);
        blob.addColorStop(0, "rgba(196,200,208,0.22)");
        blob.addColorStop(1, "rgba(196,200,208,0)");
        ctx.save();
        ctx.translate(px, py);
        ctx.scale(1, pry / prx);
        ctx.translate(-px, -py);
        ctx.fillStyle = blob;
        ctx.beginPath();
        ctx.arc(px, py, prx, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    function drawCap() {
      if (!capCols || !boxReady) return;
      const x0 = box.left + CAP_INSET;
      const x1 = box.right - CAP_INSET;
      if (x1 - x0 < 30) return;
      let maxV = 0;
      for (let j = 0; j < capCols; j++) if (cap[j] > maxV) maxV = cap[j];
      if (maxV < 0.35) return;

      const pts = [{ x: x0 - 8, y: box.top + 2 }];
      const steps = capCols * 2;
      for (let s = 0; s <= steps; s++) {
        const x = x0 + ((x1 - x0) * s) / steps;
        pts.push({ x, y: box.top - capAt(x) });
      }
      pts.push({ x: x1 + 8, y: box.top + 2 });

      const top = box.top - CAP_MAX - 2;
      const bottom = box.top + 9;
      const waveY = (x) => box.top + 5 + 1.9 * Math.sin(x * 0.045) + 1.1 * Math.sin(x * 0.11 + 1.2);
      const shape = () => {
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length - 1; k++) {
          const mx = (pts[k].x + pts[k + 1].x) / 2;
          const my = (pts[k].y + pts[k + 1].y) / 2;
          ctx.quadraticCurveTo(pts[k].x, pts[k].y, mx, my);
        }
        const last = pts[pts.length - 1];
        ctx.quadraticCurveTo(last.x, last.y, last.x, last.y);
        // gently wavy bottom edge that sits over the top rim of the box
        const steps = 16;
        for (let s = 1; s <= steps; s++) {
          const bx = x1 + 8 - ((x1 - x0 + 16) * s) / steps;
          ctx.lineTo(bx, waveY(bx));
        }
        ctx.closePath();
      };

      ctx.save();
      ctx.beginPath();
      shape();
      ctx.clip();
      ctx.fillStyle = "#e8e8e6";
      ctx.fillRect(x0 - 14, top - 2, x1 - x0 + 28, bottom - top + 6);
      if (grainPattern) {
        ctx.fillStyle = grainPattern;
        ctx.fillRect(x0 - 14, top - 2, x1 - x0 + 28, bottom - top + 6);
      }
      const patches = Math.max(3, Math.round((x1 - x0) / 220));
      for (let p = 0; p < patches; p++) {
        const px = x0 + ((p + 0.5) / patches) * (x1 - x0) + Math.sin(p * 3.1) * 30;
        const py = box.top - 6 - (p % 2) * 9;
        const pr = 46 + (p % 3) * 22;
        const blob = ctx.createRadialGradient(px, py, 0, px, py, pr);
        blob.addColorStop(0, "rgba(190,194,202,0.20)");
        blob.addColorStop(1, "rgba(190,194,202,0)");
        ctx.fillStyle = blob;
        ctx.beginPath();
        ctx.ellipse(px, py, pr, pr * 0.42, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // a small round snowball rests in the V dip
      const cx = (x0 + x1) / 2;
      const dipTop = box.top - capAt(cx);
      const br = clamp((x1 - x0) * 0.016, 10, 15);
      const by = dipTop - br * 0.55;
      ctx.save();
      ctx.fillStyle = "rgba(150,155,166,0.22)";
      ctx.beginPath();
      ctx.ellipse(cx, by + br * 0.72, br * 1.05, br * 0.34, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, by, br, 0, TAU);
      ctx.clip();
      ctx.fillStyle = "#e8e8e6";
      ctx.fillRect(cx - br, by - br, br * 2, br * 2);
      if (grainPattern) {
        ctx.fillStyle = grainPattern;
        ctx.fillRect(cx - br, by - br, br * 2, br * 2);
      }
      const bs = ctx.createRadialGradient(cx - br * 0.3, by - br * 0.35, br * 0.2, cx, by, br * 1.2);
      bs.addColorStop(0.45, "rgba(255,255,255,0)");
      bs.addColorStop(0.8, "rgba(130,136,148,0.16)");
      bs.addColorStop(1, "rgba(108,114,128,0.42)");
      ctx.fillStyle = bs;
      ctx.fillRect(cx - br, by - br, br * 2, br * 2);
      ctx.restore();
    }

    function drawBall(b) {
      const r = b.r;
      ctx.save();
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, TAU);
      ctx.clip();
      ctx.fillStyle = "#e8e8e6";
      ctx.fillRect(b.x - r, b.y - r, r * 2, r * 2);
      if (grainPattern) {
        ctx.fillStyle = grainPattern;
        ctx.fillRect(b.x - r, b.y - r, r * 2, r * 2);
      }
      const sh = ctx.createRadialGradient(b.x - r * 0.28, b.y - r * 0.32, r * 0.35, b.x, b.y, r * 1.2);
      sh.addColorStop(0.55, "rgba(255,255,255,0)");
      sh.addColorStop(1, "rgba(120,126,138,0.22)");
      ctx.fillStyle = sh;
      ctx.fillRect(b.x - r, b.y - r, r * 2, r * 2);
      ctx.restore();
    }

    function coalDot(x, y, r) {
      ctx.fillStyle = "#20232c";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }

    function drawFace(b) {
      const r = b.r;
      if (r < 7) return;
      ctx.save();
      ctx.translate(b.x, b.y);

      // rosy cheeks
      ctx.fillStyle = "rgba(255,148,160,0.34)";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(side * r * 0.54, -r * 0.08, r * 0.2, r * 0.13, 0, 0, TAU);
        ctx.fill();
      }

      // big sparkly coal eyes with white glints
      for (const side of [-1, 1]) {
        const ex = side * r * 0.33;
        const ey = -r * 0.25;
        ctx.fillStyle = "#1c1e27";
        ctx.beginPath();
        ctx.arc(ex, ey, r * 0.15, 0, TAU);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(ex - r * 0.05, ey - r * 0.055, r * 0.052, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + r * 0.045, ey + r * 0.045, r * 0.025, 0, TAU);
        ctx.fill();
      }

      // small carrot nose pointing to the side
      ctx.fillStyle = "#f08a2e";
      ctx.beginPath();
      ctx.moveTo(-r * 0.02, -r * 0.04);
      ctx.quadraticCurveTo(r * 0.24, r * 0.0, r * 0.5, r * 0.06);
      ctx.quadraticCurveTo(r * 0.24, r * 0.13, -r * 0.02, r * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(255,190,120,0.55)";
      ctx.beginPath();
      ctx.ellipse(r * 0.14, r * 0.035, r * 0.12, r * 0.03, 0.12, 0, TAU);
      ctx.fill();

      // happy little smile
      ctx.strokeStyle = "#3a2a24";
      ctx.lineWidth = Math.max(1, r * 0.065);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, r * 0.06, r * 0.32, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();

      // cute red winter beanie with a fluffy white brim and pom-pom
      ctx.fillStyle = "#c62a3f";
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, -r * 0.82);
      ctx.quadraticCurveTo(-r * 0.78, -r * 1.9, 0, -r * 1.92);
      ctx.quadraticCurveTo(r * 0.78, -r * 1.9, r * 0.9, -r * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#d84a5c";
      ctx.beginPath();
      ctx.ellipse(-r * 0.24, -r * 1.34, r * 0.18, r * 0.3, -0.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#f4f4f1";
      ctx.beginPath();
      ctx.roundRect(-r * 0.98, -r * 1.02, r * 1.96, r * 0.26, r * 0.13);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -r * 2.02, r * 0.27, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "rgba(160,166,176,0.22)";
      ctx.beginPath();
      ctx.arc(0, -r * 1.98, r * 0.27, Math.PI * 0.15, Math.PI * 0.85);
      ctx.fill();
      ctx.restore();
    }

    function drawScarf(b) {
      const r = b.r;
      if (r < 8) return;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.fillStyle = "#c62a3f";
      ctx.beginPath();
      ctx.roundRect(-r * 0.66, -r * 0.98, r * 1.32, r * 0.24, r * 0.12);
      ctx.fill();
      ctx.fillStyle = "#a91f35";
      ctx.beginPath();
      ctx.roundRect(-r * 0.44, -r * 0.8, r * 0.34, r * 0.92, r * 0.12);
      ctx.fill();
      ctx.fillStyle = "#e8c06a";
      ctx.fillRect(-r * 0.53, -r * 0.34, r * 0.52, r * 0.075);
      ctx.restore();
    }

    function drawTorso(b) {
      const r = b.r;
      if (r < 8) return;
      ctx.save();
      ctx.strokeStyle = "#5d4027";
      ctx.lineCap = "round";
      ctx.lineWidth = Math.max(2, r * 0.11);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(b.x + side * r * 0.86, b.y - r * 0.1);
        ctx.lineTo(b.x + side * r * 1.72, b.y - r * 0.62);
        ctx.moveTo(b.x + side * r * 1.34, b.y - r * 0.4);
        ctx.lineTo(b.x + side * r * 1.44, b.y - r * 0.74);
        ctx.moveTo(b.x + side * r * 1.5, b.y - r * 0.48);
        ctx.lineTo(b.x + side * r * 1.82, b.y - r * 0.34);
        ctx.stroke();
      }
      ctx.restore();
      // little coal buttons with a soft shine
      for (const by of [-0.34, 0.04, 0.42]) {
        const px = b.x;
        const py = b.y + r * by;
        coalDot(px, py, Math.max(1.2, r * 0.11));
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.beginPath();
        ctx.arc(px - r * 0.03, py - r * 0.035, Math.max(0.6, r * 0.032), 0, TAU);
        ctx.fill();
      }
    }

    function drawBallDecor() {
      for (const b of balls) {
        const child = hasChild(b);
        const parent = Boolean(b.parent);
        if (!child && parent) drawFace(b);
        else if (child && parent) {
          drawScarf(b);
          drawTorso(b);
        }
      }
    }

    function drawBits() {
      for (const p of bits) {
        const a = clamp(p.life / p.max, 0, 1);
        ctx.fillStyle = `rgba(232,232,230,${a * 0.95})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, TAU);
        ctx.fill();
      }
    }

    function drawPuddles() {
      for (const p of puddles) {
        const a = clamp(p.life / p.max, 0, 1);
        ctx.save();
        ctx.globalAlpha = Math.min(1, a * 1.4);
        ctx.fillStyle = "rgba(186,218,238,0.55)";
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.r * 1.15, Math.max(4, p.r * 0.3), 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = "rgba(240,250,255,0.5)";
        ctx.beginPath();
        ctx.ellipse(p.x - p.r * 0.25, p.y - p.r * 0.06, p.r * 0.35, Math.max(1.4, p.r * 0.08), 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawDrips() {
      for (const d of drips) {
        const a = clamp(d.life / d.max, 0, 1);
        ctx.fillStyle = `rgba(198,226,244,${a * 0.88})`;
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.r * 0.8, d.r * 1.3, 0, 0, TAU);
        ctx.fill();
      }
    }

    function drawFlakes() {
      for (const f of flakes) {
        ctx.fillStyle = `rgba(244,244,241,${f.alpha})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, TAU);
        ctx.fill();
      }
    }

    function drawSparkles() {
      for (const s of sparkles) {
        const a = clamp(s.life / s.max, 0, 1);
        ctx.fillStyle = `rgba(255,255,255,${a * 0.95})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * (0.5 + a * 0.5), 0, TAU);
        ctx.fill();
      }
    }

    function render() {
      ctx.clearRect(0, 0, w, h);
      drawHills();
      drawCap();
      drawPuddles();
      const sorted = balls.slice().sort((a, b) => b.y - a.y);
      for (const b of sorted) drawBall(b);
      drawBallDecor();
      drawDrips();
      drawBits();
      drawSparkles();
      drawFlakes();
      if (held) {
        ctx.save();
        ctx.strokeStyle = "rgba(255,255,255,0.35)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(held.x, held.y, held.r + 3, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    /* ---- reduced-motion still snow ---- */

    function makeStillSnowman() {
      const list = [];
      const x = clamp(w * 0.2, 80, Math.max(80, w - 80));
      const b1 = makeBall(x, h - hillAt(x) - 25, 25, 0, 0);
      b1.rest = "ground";
      const b2 = makeBall(x, b1.y - 25 * 0.92 - 17 * 0.92, 17, 0, 0);
      b2.parent = b1;
      b2.rest = "ground";
      const b3 = makeBall(x + 4, b2.y - 17 * 0.92 - 12 * 0.92, 12, 0, 0);
      b3.parent = b2;
      b3.rest = "ground";
      list.push(b1, b2, b3);
      return list;
    }

    function drawStill() {
      measureBox(false);
      for (let i = 0; i < cols; i++) {
        const x = i * seg;
        target[i] = Math.min(hillCeil(x), Math.max(hillBase(x), hillBase(x) + maxHill * 0.14));
        hills[i] = target[i];
      }
      for (let j = 0; j < capCols; j++) {
        cap[j] = Math.min(capCeil(j), 6 + 2.2 * Math.sin(j * 0.45));
        capTarget[j] = cap[j];
      }
      balls = makeStillSnowman();
      sparkles = [];
      bits = [];
      drips = [];
      puddles = [];
      render();
    }

    /* ---- main loop and state ---- */

    function loop(now) {
      rafId = 0;
      if (!enabled || reduce) return;
      const dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 0.016;
      lastNow = now;
      measureBox(false);
      updateHills(dt, now / 1000);
      updateBalls(dt);
      trimBalls();
      render();
      rafId = requestAnimationFrame(loop);
    }

    function updateUi() {
      if (!els.snowToggle) return;
      els.snowToggle.setAttribute("aria-pressed", enabled ? "true" : "false");
      els.snowToggle.title = enabled ? "Turn snow off" : "Turn snow on";
      if (els.snowToggleText) els.snowToggleText.textContent = enabled ? "Snow on" : "Snow off";
    }

    function releaseHeld() {
      pointerId = null;
      if (held) {
        held.vx = 0;
        held.vy = 0;
        held.rest = null;
        held = null;
      }
      document.body.classList.remove("snow-dragging");
    }

    function setEnabled(next) {
      if (enabled === next) return;
      enabled = next;
      writePref("santa.snow", enabled);
      releaseHeld();
      pointer.vx = 0;
      pointer.vy = 0;
      if (!enabled) {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
        lastNow = 0;
        ctx.clearRect(0, 0, w, h);
      } else {
        initProfile(null);
        initCap();
        seedFlakes(true);
        if (reduce) {
          drawStill();
        } else {
          lastNow = 0;
          if (!rafId) rafId = requestAnimationFrame(loop);
        }
      }
      updateUi();
    }

    function resetSnow() {
      releaseHeld();
      pointer.vx = 0;
      pointer.vy = 0;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      lastNow = 0;
      balls = [];
      sparkles = [];
      bits = [];
      drips = [];
      puddles = [];
      initProfile(null);
      initCap();
      seedFlakes(true);
      if (!enabled) {
        ctx.clearRect(0, 0, w, h);
      } else if (reduce) {
        drawStill();
      } else {
        rafId = requestAnimationFrame(loop);
      }
      updateUi();
    }

    /* ---- pointer interaction: clicks on buttons and inputs always pass through ---- */

    function targetIsUi(target) {
      if (!target || !target.closest) return false;
      return Boolean(
        target.closest("button, a, input, textarea, select, option, label, dialog, [contenteditable='true'], [role='button']"),
      );
    }

    function snowZoneAt(x, y) {
      if (y >= 0 && y < h && y >= h - hillAt(clamp(x, 0, w)) - 2) return "pile";
      if (
        boxReady &&
        x > box.left + CAP_INSET &&
        x < box.right - CAP_INSET &&
        y >= box.top - capAt(x) - 5 &&
        y <= box.top + 3
      ) {
        return "cap";
      }
      return null;
    }

    function onPointerDown(e) {
      if (!enabled || reduce || pointerId !== null) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (targetIsUi(e.target)) return;
      const x = e.clientX;
      const y = e.clientY;
      const hit = ballAt(x, y);
      const zone = hit ? null : snowZoneAt(x, y);
      if (!hit && !zone) return;

      if (e.cancelable) e.preventDefault();
      pointerId = e.pointerId;
      pointer = { x, y, px: x, py: y, vx: 0, vy: 0, t: performance.now(), touch: e.pointerType === "touch" };

      if (hit) {
        releaseChildren(hit);
        hit.parent = null;
        hit.offX = 0;
        hit.rest = null;
        hit.vx = 0;
        hit.vy = 0;
        held = hit;
      } else {
        held = makeBall(x, y, R_START, 0, 0);
        balls.push(held);
        trimBalls();
      }
      document.body.classList.add("snow-dragging");
    }

    function onPointerMove(e) {
      if (e.pointerId !== pointerId) return;
      const now = performance.now();
      const dtp = Math.max(0.004, (now - pointer.t) / 1000);
      pointer.vx = (e.clientX - pointer.x) / dtp;
      pointer.vy = (e.clientY - pointer.y) / dtp;
      pointer.px = pointer.x;
      pointer.py = pointer.y;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.t = now;
      if (e.cancelable) e.preventDefault();
    }

    function onPointerUp(e) {
      if (e.pointerId !== pointerId) return;
      pointerId = null;
      document.body.classList.remove("snow-dragging");
      if (held) {
        const b = held;
        held = null;
        b.vx = clamp(pointer.vx, -700, 700) * 0.45;
        b.vy = clamp(pointer.vy, -700, 700) * 0.45;
        if (Math.abs(b.vx) < 20) b.vx = 0;
        b.rest = null;
      }
      pointer.vx = 0;
      pointer.vy = 0;
    }

    function onTouchStart(e) {
      if (!enabled || reduce || pointerId !== null) return;
      const t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      if (targetIsUi(e.target)) return;
      if (ballAt(t.clientX, t.clientY) || snowZoneAt(t.clientX, t.clientY)) {
        if (e.cancelable) e.preventDefault();
      }
    }

    function onSelectStart(e) {
      if (pointerId !== null) e.preventDefault();
    }

    function resize() {
      const prev = cols ? { hills, target, cols, seg, w, maxHill } : null;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!grainPattern) grainPattern = ctx.createPattern(makeGrain(), "repeat");

      const raw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--snow-band"));
      band = clamp(Number.isFinite(raw) ? raw : 150, 96, 220);
      maxHill = band * 0.88;

      releaseHeld();
      initProfile(prev);
      measureBox(true);
      for (const b of balls) {
        b.x = clamp(b.x, b.r + 2, Math.max(b.r + 2, w - b.r - 2));
      }
      if (reduce) drawStill();
    }

    resize();
    window.addEventListener("resize", resize);

    if (els.snowToggle) els.snowToggle.addEventListener("click", () => setEnabled(!enabled));
    if (els.snowReset) els.snowReset.addEventListener("click", resetSnow);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("touchstart", onTouchStart, { passive: false });
    window.addEventListener("selectstart", onSelectStart);
    window.addEventListener("blur", releaseHeld);

    updateUi();
    if (!enabled) {
      ctx.clearRect(0, 0, w, h);
    } else if (reduce) {
      drawStill();
    } else {
      seedFlakes(true);
      lastNow = 0;
      rafId = requestAnimationFrame(loop);
    }
  }

  /* ---------- Cursor trail: sparkles, petals and flowers ---------- */

  function setupCursorFx() {
    const canvas = $("cursorFx");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduce) return;

    let w = 0;
    let h = 0;
    let dpr = 1;
    const particles = [];
    const trail = [];
    const PALETTE = [
      [232, 192, 106],
      [255, 217, 138],
      [255, 255, 255],
      [170, 220, 255],
      [214, 70, 100],
      [140, 235, 190],
    ];
    const TYPES = ["spark", "flower", "petal", "star", "snowflake", "flower"];
    const MAX_PARTICLES = 240;

    function resize() {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    let lastX = -1;
    let lastY = -1;
    let lastT = 0;
    let prevX = 0;
    let prevY = 0;
    let cursorX = -1;
    let cursorY = -1;

    function spawn(x, y, vx, vy, burst = false) {
      if (particles.length >= MAX_PARTICLES) return;
      const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
      const type = burst
        ? ["flower", "spark", "petal", "star"][Math.floor(Math.random() * 4)]
        : TYPES[Math.floor(Math.random() * TYPES.length)];
      const life = 620 + Math.random() * 680;
      particles.push({
        x,
        y,
        vx: vx * 0.05 + (Math.random() - 0.5) * (burst ? 3.2 : 0.8),
        vy: vy * 0.05 - 0.25 - Math.random() * 0.85,
        g: 0.012 + Math.random() * 0.02,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.09,
        size: (burst ? 5 : 3.4) + Math.random() * (burst ? 6 : 4.4),
        life,
        born: performance.now(),
        color,
        type,
      });
    }

    function onMove(event) {
      const x = event.clientX;
      const y = event.clientY;
      const now = performance.now();
      if (cursorX < 0) {
        cursorX = x;
        cursorY = y;
        prevX = x;
        prevY = y;
      }
      const dx = x - prevX;
      const dy = y - prevY;
      cursorX = x;
      cursorY = y;

      trail.push({ x, y, t: now });
      if (trail.length > 26) trail.shift();

      const dist = lastX < 0 ? 999 : Math.hypot(x - lastX, y - lastY);
      if (dist > 7 || now - lastT > 60) {
        const steps = Math.min(5, Math.max(1, Math.round(dist / 9)));
        for (let i = 0; i < steps; i++) {
          // Particles appear just below the cursor and follow its motion.
          const px = x + (Math.random() - 0.5) * 18;
          const py = y + 9 + Math.random() * 20;
          spawn(px, py, dx, dy);
        }
        lastX = x;
        lastY = y;
        lastT = now;
      }
      prevX = x;
      prevY = y;
    }

    function onDown(event) {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        spawn(
          event.clientX + Math.cos(a) * 6,
          event.clientY + 12 + Math.sin(a) * 6,
          Math.cos(a) * 26,
          Math.sin(a) * 20,
          true,
        );
      }
    }

    function drawStar(x, y, r, rot, color, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const rr = i % 2 === 0 ? r : r * 0.28;
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawFlower(x, y, r, rot, color, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.rotate((i / 5) * Math.PI * 2);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.62, r * 0.36, r * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = "rgba(255,238,180,0.95)";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawPetal(x, y, r, rot, color, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.bezierCurveTo(r * 0.9, -r * 0.45, r * 0.75, r * 0.55, 0, r);
      ctx.bezierCurveTo(-r * 0.75, r * 0.55, -r * 0.9, -r * 0.45, 0, -r);
      ctx.fill();
      ctx.restore();
    }

    function drawSnowflake(x, y, r, rot, color, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.lineWidth = Math.max(1, r * 0.28);
      ctx.lineCap = "round";
      for (let i = 0; i < 3; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.lineTo(r, 0);
        ctx.moveTo(r * 0.55, 0);
        ctx.lineTo(r * 0.8, -r * 0.3);
        ctx.moveTo(-r * 0.55, 0);
        ctx.lineTo(-r * 0.8, r * 0.3);
        ctx.stroke();
      }
      ctx.restore();
    }

    function tick(now) {
      ctx.clearRect(0, 0, w, h);

      // Comet ribbon that follows the cursor as it moves.
      const maxAge = 320;
      while (trail.length && now - trail[0].t > maxAge) trail.shift();
      if (trail.length > 1) {
        ctx.lineCap = "round";
        for (let i = 1; i < trail.length; i++) {
          const a = trail[i - 1];
          const b = trail[i];
          const k = i / trail.length;
          const age = 1 - (now - b.t) / maxAge;
          if (age <= 0) continue;
          const grad = ctx.createLinearGradient(a.x, a.y + 10, b.x, b.y + 10);
          grad.addColorStop(0, `rgba(170,220,255,${0.26 * k * age})`);
          grad.addColorStop(1, `rgba(255,217,138,${0.34 * k * age})`);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1 + 7 * k;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y + 10);
          ctx.lineTo(b.x, b.y + 10);
          ctx.stroke();
        }
      }

      // Soft halo below the pointer.
      if (cursorX >= 0) {
        const halo = ctx.createRadialGradient(cursorX, cursorY + 12, 0, cursorX, cursorY + 12, 34);
        halo.addColorStop(0, "rgba(255,217,138,0.22)");
        halo.addColorStop(0.5, "rgba(170,220,255,0.10)");
        halo.addColorStop(1, "rgba(170,220,255,0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cursorX, cursorY + 12, 34, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        const age = now - p.born;
        if (age >= p.life) {
          particles.splice(i, 1);
          continue;
        }
        const t = age / p.life;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.g;
        p.vx *= 0.985;
        p.rot += p.vr;
        const alpha = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.95;
        const size = p.size * (1 - t * 0.35);
        const col = `rgb(${p.color[0]},${p.color[1]},${p.color[2]})`;
        if (p.type === "flower") drawFlower(p.x, p.y, size * 1.25, p.rot, col, alpha);
        else if (p.type === "petal") drawPetal(p.x, p.y, size * 1.1, p.rot, col, alpha);
        else if (p.type === "star") drawStar(p.x, p.y, size * 1.5, p.rot, col, alpha);
        else if (p.type === "snowflake") drawSnowflake(p.x, p.y, size * 1.5, p.rot, col, alpha);
        else {
          ctx.save();
          ctx.globalAlpha = alpha;
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, size * 2);
          g.addColorStop(0, "rgba(255,255,255,0.95)");
          g.addColorStop(0.4, col);
          g.addColorStop(1, `rgba(${p.color[0]},${p.color[1]},${p.color[2]},0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, size * 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          drawStar(p.x, p.y, size * 1.6, p.rot, col, alpha);
        }
      }
      requestAnimationFrame(tick);
    }

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    requestAnimationFrame(tick);
  }

  /* ---------- Events and start ---------- */

  function wireEvents() {
    els.commandForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (state.running) return;
      runCommand(els.commandInput.value);
    });

    els.commandInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        if (!state.running) els.commandForm.requestSubmit();
      }
    });

    els.commandInput.addEventListener("input", autoGrow);
    els.stopBtn.addEventListener("click", stopCurrent);

    els.settingsBtn.addEventListener("click", openSettings);
    els.keyPill.addEventListener("click", openSettings);

    els.closeSettingsX.addEventListener("click", () => els.settingsDialog.close());
    els.cancelSettingsBtn.addEventListener("click", () => els.settingsDialog.close());
    els.settingsDialog.addEventListener("click", (event) => {
      if (event.target === els.settingsDialog) els.settingsDialog.close();
    });

    els.toggleKeyBtn.addEventListener("click", () => {
      const showing = els.apiKeyInput.type === "text";
      els.apiKeyInput.type = showing ? "password" : "text";
      els.toggleKeyBtn.textContent = showing ? "Show" : "Hide";
    });

    els.providerSelect.addEventListener("change", () => {
      const p = providerInfo(els.providerSelect.value);
      const defaults = (state.status?.providers || []).map((item) => item.defaultModel);
      const current = els.modelInput.value.trim();
      if (p && (!current || defaults.includes(current))) {
        els.modelInput.value = p.defaultModel;
      }
      updateKeyUi();
    });

    els.settingsForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      const hadKey = Boolean(state.status?.hasKey);
      const provider = els.providerSelect.value;
      const model = els.modelInput.value.trim();
      const apiKey = els.apiKeyInput.value.trim();

      try {
        const updated = await api("/api/settings", { provider, model, apiKey });
        state.status = updated;

        state.voice = els.voiceToggle.checked;
        state.askEach = els.askEachToggle.checked;
        writePref("santa.voice", state.voice);
        writePref("santa.askEach", state.askEach);
        updatePrefsUi();
        updateStatusUi();

        els.settingsDialog.close();
        if (updated.hasKey) {
          showToast(hadKey ? "Settings saved." : "Connected. S.A.N.T.A is ready.");
          if (!hadKey) {
            addMessage(
              "jarvis",
              "Connection is ready. Tell me what to do, or press the microphone button and speak.",
            );
          }
        } else {
          showToast("Settings saved. Add an API key to start.");
        }
        els.commandInput.focus();
      } catch (error) {
        showToast(error?.message || "I could not save the settings.", "error");
      }
    });

    els.lookBtn.addEventListener("click", lookNow);
    els.refreshBtn.addEventListener("click", lookNow);
    els.clearLogBtn.addEventListener("click", clearActivity);

    els.quickRow.addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-cmd]");
      if (btn && !state.running) runCommand(btn.dataset.cmd);
    });

  }

  /* ---------- Enchanted logo frame: tilt, glints and wand sparkles ---------- */

  function setupOrbMagic() {
    const wrap = els.orbWrap;
    const stage = els.orbStage;
    const canvas = els.orbFx;
    if (!wrap || !stage || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const reduce = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
    const finePointer = Boolean(window.matchMedia?.("(hover: hover) and (pointer: fine)")?.matches);
    const TAU = Math.PI * 2;
    const WAND = { x: 0.705, y: 0.465 };
    const LANTERN = { x: 0.71, y: 0.715 };
    const COLORS = ["255,232,170", "255,246,220", "255,196,110", "190,220,255"];
    let particles = [];
    let rafId = 0;
    let last = 0;
    let cw = 0;
    let ch = 0;

    function sparkPoint(pt, jitter = 0) {
      return {
        x: ((pt.x + 0.35) / 1.7) * cw + (Math.random() - 0.5) * jitter,
        y: ((pt.y + 0.35) / 1.7) * ch + (Math.random() - 0.5) * jitter,
      };
    }

    function resize() {
      const rect = wrap.getBoundingClientRect();
      if (!rect.width) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cw = Math.round(rect.width * 1.7 * dpr);
      ch = Math.round(rect.height * 1.7 * dpr);
      canvas.width = cw;
      canvas.height = ch;
    }

    function spawn(pt, opts) {
      const p = sparkPoint(pt, opts.jitter || 0);
      particles.push({
        x: p.x,
        y: p.y,
        vx: opts.vx,
        vy: opts.vy,
        size: opts.size,
        life: opts.life,
        maxLife: opts.life,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        star: Math.random() < (opts.starChance ?? 0.45),
      });
      if (particles.length > 160) particles.splice(0, particles.length - 160);
      if (!rafId && !reduce) {
        last = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    function burst(pt, count, power, jitter, starChance) {
      const scale = (ch / 1.7) / 124 || 1;
      for (let i = 0; i < count; i++) {
        const angle = (opts0(i) * TAU) / count + Math.random() * 0.4;
        const speed = (0.35 + Math.random() * 0.65) * power * scale * 60;
        spawn(pt, {
          jitter,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 12 * scale,
          size: (1 + Math.random() * 1.5) * scale,
          life: 0.45 + Math.random() * 0.6,
          starChance,
        });
      }
    }

    function opts0(i) {
      return i + (Math.random() - 0.5) * 0.3;
    }

    function sparkle(pt, warm) {
      const scale = (ch / 1.7) / 124 || 1;
      spawn(pt, {
        jitter: 6 * scale,
        vx: (Math.random() - 0.5) * 10 * scale,
        vy: -(10 + Math.random() * 16) * scale,
        size: (1 + Math.random() * 1.3) * scale,
        life: 1.1 + Math.random() * 0.6,
        starChance: warm ? 0.4 : 0.95,
      });
    }

    function tick(now) {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const s = (ch / 1.7) / 124 || 1;
      ctx.clearRect(0, 0, cw, ch);
      ctx.globalCompositeOperation = "lighter";
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        p.vy += 26 * s * dt;
        p.vx *= 1 - 1.6 * dt;
        p.vy *= 1 - 0.7 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.x += Math.sin(now * 0.006 + i) * 8 * s * dt;
        const a = Math.min(1, (p.life / p.maxLife) * 1.6);
        const size = p.size * (0.7 + 0.5 * a);
        const glowR = size * (p.star ? 2.8 : 2);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR);
        g.addColorStop(0, `rgba(255,255,248,${a})`);
        g.addColorStop(0.35, `rgba(${p.color},${a * 0.65})`);
        g.addColorStop(1, `rgba(${p.color},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, glowR, 0, TAU);
        ctx.fill();
        if (p.star) {
          ctx.strokeStyle = `rgba(255,250,232,${a * 0.9})`;
          ctx.lineWidth = Math.max(0.8, size * 0.38);
          const len = size * 3.2;
          ctx.beginPath();
          ctx.moveTo(p.x - len, p.y);
          ctx.lineTo(p.x + len, p.y);
          ctx.moveTo(p.x, p.y - len);
          ctx.lineTo(p.x, p.y + len);
          ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = "source-over";
      if (particles.length) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = 0;
        ctx.clearRect(0, 0, cw, ch);
      }
    }

    function magic() {
      resize();
      burst(WAND, 16, 0.75, 4 * ((ch / 1.7) / 124 || 1), 0.55);
      burst(LANTERN, 6, 0.45, 3 * ((ch / 1.7) / 124 || 1), 0.2);
      wrap.classList.remove("is-hooting");
      stage.classList.remove("is-hooting");
      void wrap.offsetWidth;
      wrap.classList.add("is-hooting");
      stage.classList.add("is-hooting");
      window.setTimeout(() => {
        wrap.classList.remove("is-hooting");
        stage.classList.remove("is-hooting");
      }, 760);
    }

    wrap.addEventListener("click", magic);
    wrap.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        magic();
      }
    });

    if (finePointer && !reduce) {
      wrap.addEventListener("pointermove", (event) => {
        const rect = wrap.getBoundingClientRect();
        const dx = (event.clientX - rect.left) / rect.width - 0.5;
        const dy = (event.clientY - rect.top) / rect.height - 0.5;
        stage.classList.add("is-tilting");
        stage.style.transform = `rotateX(${(-dy * 18).toFixed(2)}deg) rotateY(${(dx * 20).toFixed(2)}deg) scale(1.05)`;
        wrap.style.setProperty("--mx", `${((dx + 0.5) * 100).toFixed(1)}%`);
        wrap.style.setProperty("--my", `${((dy + 0.5) * 100).toFixed(1)}%`);
      });
      wrap.addEventListener("pointerleave", () => {
        stage.classList.remove("is-tilting");
        stage.style.transform = "";
        wrap.style.removeProperty("--mx");
        wrap.style.removeProperty("--my");
      });
    }

    window.addEventListener("resize", resize);
    if (window.ResizeObserver) {
      new ResizeObserver(resize).observe(wrap);
    }
    resize();

    if (!reduce) {
      window.setInterval(() => {
        if (document.hidden || !cw) return;
        sparkle(Math.random() < 0.65 ? WAND : LANTERN, Math.random() < 0.6);
      }, 1500);
    }
  }

  async function init() {
    updatePrefsUi();
    clearActivity();
    await refreshStatus();
    addMessage(
      "jarvis",
      state.publicMode
        ? `${greeting()}. Hello! I am S.A.N.T.A Core, an AI assistant built in this project. Ask me any question. This web version can chat only; desktop control works in the desktop app.`
        : `${greeting()}. Season's greetings! I am S.A.N.T.A Core, your own AI assistant, built in this project. I run on this computer and need no API key. Ask me anything, or give me a desktop command like "open notepad" or "what is 12 * 8".`,
    );

    setIdle();
    setupScene();
    setupSnowScene();
    setupOrbMagic();
    setupCursorFx();
    setupSpeech();
    wireEvents();
    autoGrow();

    els.commandInput.focus();
  }

  init();
})();
