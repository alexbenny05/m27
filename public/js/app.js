/**
 * M27: MISSION 2027 — Main Experience State Machine
 * Journey: DISCOVERY -> DECRYPTION -> STORY -> REALIZATION -> RECRUITMENT -> REGISTRATION -> CONFIRMATION
 */
(function () {
  "use strict";

  const state = {
    stage: "discovery",
    clearanceToken: "",
    puzzleAttempts: 0,
    recruitmentOpen: true,
    organizerEmail: "[OFFICIAL_M27_EMAIL_NOT_YET_CONFIGURED]",
    skipStory: false,
    storyDone: false,
  };

  // DOM References
  const stages = {
    discovery: document.getElementById("stage-discovery"),
    puzzle: document.getElementById("stage-puzzle"),
    decrypted: document.getElementById("stage-decrypted"),
    terminal: document.getElementById("stage-terminal"),
    recruitment: document.getElementById("stage-recruitment"),
  };

  const hudDot = document.getElementById("hud-dot");
  const hudChannel = document.getElementById("hud-channel");
  const hudClearance = document.getElementById("hud-clearance");
  const audioToggleBtn = document.getElementById("audio-toggle");

  // Discovery elements
  const discoveryLinesEl = document.getElementById("discovery-lines");
  const discoveryActionsEl = document.getElementById("discovery-actions");
  const disconnectPanelEl = document.getElementById("disconnect-panel");
  const btnContinue = document.getElementById("btn-continue");
  const btnDisconnect = document.getElementById("btn-disconnect");
  const btnReconnect = document.getElementById("btn-reconnect");

  // Puzzle elements
  const puzzleForm = document.getElementById("puzzle-form");
  const puzzleInput = document.getElementById("puzzle-input");
  const puzzleFeedback = document.getElementById("puzzle-feedback");
  const decryptedLinesEl = document.getElementById("decrypted-lines");

  // Story Terminal elements
  const storyScreenEl = document.getElementById("story-screen");
  const btnSkipStory = document.getElementById("btn-skip-story");
  const protocolBoxEl = document.getElementById("protocol-box");
  const protocolSummaryEl = document.getElementById("protocol-summary");
  const btnInitiateRecruitment = document.getElementById("btn-initiate-recruitment");

  // Recruitment & Registration elements
  const recruitmentStatusStamp = document.getElementById("recruitment-status-stamp");
  const recruitmentClosedBox = document.getElementById("recruitment-closed-box");
  const registrationFormWrap = document.getElementById("registration-form-wrap");
  const registrationForm = document.getElementById("registration-form");
  const regFeedback = document.getElementById("reg-feedback");
  const btnSubmitApp = document.getElementById("btn-submit-app");
  const confirmationPanel = document.getElementById("confirmation-panel");
  const confirmedAgentId = document.getElementById("confirmed-agent-id");
  const btnCopyId = document.getElementById("btn-copy-id");
  const copyFeedback = document.getElementById("copy-feedback");
  const footerOrgEmail = document.getElementById("footer-org-email");
  const confirmedOrgEmail = document.getElementById("confirmed-organizer-email");

  // --------------------------------------------------------------------------
  // Utilities
  // --------------------------------------------------------------------------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function switchStage(targetKey, visualMode) {
    Object.entries(stages).forEach(([key, el]) => {
      if (key === targetKey) {
        el.classList.add("active");
      } else {
        el.classList.remove("active");
      }
    });
    state.stage = targetKey;
    if (window.M27Visuals && visualMode) {
      window.M27Visuals.setMode(visualMode);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function triggerGlitch(el) {
    if (!el) return;
    el.classList.remove("glitch-active");
    void el.offsetWidth;
    el.classList.add("glitch-active");
  }

  async function typeLines(container, lines, charDelay = 24, linePause = 220) {
    container.innerHTML = "";
    const cursor = document.createElement("span");
    cursor.className = "cursor";

    for (const item of lines) {
      const p = document.createElement("p");
      p.className = "term-line" + (item.cls ? ` ${item.cls}` : "");
      container.appendChild(p);
      p.appendChild(cursor);

      for (let i = 0; i < item.text.length; i++) {
        p.insertBefore(document.createTextNode(item.text[i]), cursor);
        if (item.text[i] !== " ") {
          window.M27Audio.playKeyClick();
        }
        await sleep(charDelay);
      }
      await sleep(linePause);
    }
  }

  // --------------------------------------------------------------------------
  // Audio Toggle
  // --------------------------------------------------------------------------
  audioToggleBtn.addEventListener("click", () => {
    const enabled = window.M27Audio.toggle();
    audioToggleBtn.textContent = enabled ? "[AUDIO: ON]" : "[AUDIO: OFF]";
    audioToggleBtn.setAttribute("aria-pressed", String(enabled));
  });

  // --------------------------------------------------------------------------
  // Backend Status Sync
  // --------------------------------------------------------------------------
  async function fetchStatus() {
    try {
      const res = await fetch("/api/status");
      if (!res.ok) return;
      const data = await res.json();
      state.recruitmentOpen = Boolean(data.recruitmentOpen);
      if (data.organizerEmail) {
        state.organizerEmail = data.organizerEmail;
      }
      footerOrgEmail.textContent = state.organizerEmail;
      confirmedOrgEmail.textContent = state.organizerEmail;
      updateRecruitmentStatusUI();
    } catch (err) {
      console.warn("Could not fetch /api/status:", err);
    }
  }

  function updateRecruitmentStatusUI() {
    const statusWord = state.recruitmentOpen ? "OPEN" : "CLOSED";
    protocolSummaryEl.textContent =
`M27 RECRUITMENT PROTOCOL

STATUS: ${statusWord}
AGENTS REQUIRED: LIMITED
MISSION PERIOD: 25.12.2026 – 31.12.2026

YOUR NEXT CHAPTER STARTS HERE.`;

    if (state.recruitmentOpen) {
      recruitmentStatusStamp.textContent = "RECRUITMENT: OPEN";
      recruitmentStatusStamp.className = "stamp green";
      recruitmentClosedBox.style.display = "none";
      registrationFormWrap.style.display = "block";
    } else {
      recruitmentStatusStamp.textContent = "RECRUITMENT: CLOSED";
      recruitmentStatusStamp.className = "stamp";
      recruitmentClosedBox.style.display = "block";
      registrationFormWrap.style.display = "none";
    }
  }

  // --------------------------------------------------------------------------
  // STAGE 1A: Discovery Sequence
  // --------------------------------------------------------------------------
  const DISCOVERY_SCRIPT = [
    { text: "INITIALIZING SECURE CONNECTION...", cls: "muted" },
    { text: "ESTABLISHING ENCRYPTED CHANNEL...", cls: "muted" },
    { text: "CONNECTION ESTABLISHED.", cls: "" },
    { text: " ", cls: "" },
    { text: "UNKNOWN USER DETECTED.", cls: "" },
    { text: "ACCESS LEVEL: UNAUTHORIZED", cls: "alert" },
    { text: "CLASSIFIED INFORMATION AHEAD.", cls: "" },
    { text: " ", cls: "" },
    { text: "DO YOU WISH TO CONTINUE?", cls: "" },
  ];

  async function runDiscovery() {
    discoveryActionsEl.style.display = "none";
    disconnectPanelEl.style.display = "none";
    discoveryLinesEl.innerHTML = '<span class="cursor"></span>';
    await sleep(650);
    await typeLines(discoveryLinesEl, DISCOVERY_SCRIPT, 20, 180);
    discoveryActionsEl.style.display = "flex";
  }

  btnContinue.addEventListener("click", () => {
    window.M27Audio.playTransition();
    triggerGlitch(stages.discovery);
    hudChannel.textContent = "CHANNEL: INTERCEPTED";
    switchStage("puzzle", "puzzle");
    setTimeout(() => puzzleInput.focus(), 120);
  });

  btnDisconnect.addEventListener("click", () => {
    window.M27Audio.playError();
    discoveryActionsEl.style.display = "none";
    discoveryLinesEl.innerHTML = "";
    disconnectPanelEl.style.display = "block";
  });

  btnReconnect.addEventListener("click", () => {
    window.M27Audio.playBoot();
    runDiscovery();
  });

  // --------------------------------------------------------------------------
  // STAGE 1B & 1C: Decryption Puzzle
  // --------------------------------------------------------------------------
  const HINTS = [
    "HINT 01: LOOK CLOSELY AT THE INCOMPLETE WORD: C _ R I O S I T Y.",
    "HINT 02: IT IS THE DRIVE TO QUESTION, EXPLORE, AND ASK WHY. ONE LETTER IS MISSING.",
    "HINT 03: THE MISSING LETTER IS 'U'. ENTER THE FULL 9-LETTER WORD.",
  ];

  puzzleForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const raw = puzzleInput.value.trim();
    if (!raw) {
      puzzleFeedback.className = "feedback-msg error";
      puzzleFeedback.textContent = "INPUT REQUIRED. ENTER DECRYPTION KEY.";
      return;
    }

    const btnDecrypt = document.getElementById("btn-decrypt");
    btnDecrypt.disabled = true;
    puzzleFeedback.className = "feedback-msg";
    puzzleFeedback.textContent = "VERIFYING COGNITIVE KEY...";

    try {
      const res = await fetch("/api/puzzle/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer: raw }),
      });
      const data = await res.json();

      if (res.ok && data.valid && data.clearanceToken) {
        state.clearanceToken = data.clearanceToken;
        window.M27Audio.playDecryptSuccess();
        puzzleFeedback.className = "feedback-msg success";
        puzzleFeedback.textContent = "KEY ACCEPTED. DECRYPTING ARCHIVE...";
        await runDecryptionSuccess();
      } else {
        state.puzzleAttempts += 1;
        window.M27Audio.playError();
        triggerGlitch(stages.puzzle);
        puzzleFeedback.className = state.puzzleAttempts >= 2 ? "feedback-msg hint" : "feedback-msg error";
        if (state.puzzleAttempts >= 2) {
          const hintIdx = Math.min(state.puzzleAttempts - 2, HINTS.length - 1);
          puzzleFeedback.textContent = `SIGNAL MISMATCH. ${HINTS[hintIdx]}`;
        } else {
          puzzleFeedback.textContent = data.message || "SIGNAL MISMATCH. COGNITIVE KEY INVALID.";
        }
      }
    } catch (err) {
      puzzleFeedback.className = "feedback-msg error";
      puzzleFeedback.textContent = "TRANSMISSION ERROR. CHECK CONNECTION AND RETRY.";
    } finally {
      btnDecrypt.disabled = false;
    }
  });

  async function runDecryptionSuccess() {
    hudDot.classList.remove("red");
    hudChannel.textContent = "CHANNEL: M27-SECURE";
    hudClearance.textContent = "CLEARANCE: TEMPORARILY GRANTED";
    document.title = "M27 // CLEARANCE GRANTED";

    switchStage("decrypted", "terminal");
    await typeLines(
      decryptedLinesEl,
      [
        { text: "DECRYPTION SUCCESSFUL.", cls: "" },
        { text: " ", cls: "" },
        { text: "IDENTITY: UNKNOWN", cls: "muted" },
        { text: "CLEARANCE: TEMPORARILY GRANTED", cls: "" },
        { text: " ", cls: "" },
        { text: "WELCOME, RECRUIT.", cls: "" },
        { text: "YOU HAVE FOUND THE SIGNAL.", cls: "" },
        { text: " ", cls: "" },
        { text: "INITIATING M27 RECRUITMENT PROTOCOL...", cls: "muted" },
      ],
      22,
      160
    );

    if (window.M27Visuals) {
      window.M27Audio.playTransition();
      await window.M27Visuals.triggerMatrixTransition(1500);
    }

    switchStage("terminal", "terminal");
    runStoryTerminal();
  }

  // --------------------------------------------------------------------------
  // STAGE 2: M27 Story Terminal
  // --------------------------------------------------------------------------
  const STORY_PARAGRAPHS = [
    { text: "[ARCHIVE RECOVERED]", cls: "tag" },
    { text: "YEAR: 2026", cls: "tag" },
    { text: "STATUS: CRITICAL", cls: "tag" },
    { text: "...", cls: "muted" },
    { text: "There was a time when people questioned everything.", cls: "" },
    {
      text: "They imagined impossible things.\nThey explored new ideas.\nThey created.\nThey failed.\nThey learned.\nThey thought for themselves.",
      cls: "",
    },
    { text: "But something changed.", cls: "emphasis" },
    {
      text: "It did not happen overnight.\n\nNo war was declared.\nNo warning was issued.\nNo one noticed the transition.",
      cls: "",
    },
    { text: "Slowly, people began surrendering their attention.", cls: "emphasis" },
    {
      text: "Every moment was filled.\nEvery silence was interrupted.\nEvery thought was replaced by another notification.",
      cls: "",
    },
    {
      text: "They stopped questioning.\nThey stopped exploring.\nThey stopped creating.",
      cls: "",
    },
    {
      text: "They became consumers of information,\nbut forgot how to think independently.",
      cls: "",
    },
    {
      text: "They were always connected,\nyet increasingly disconnected from themselves.",
      cls: "",
    },
    {
      text: "Their time was controlled.\nTheir attention was divided.\nTheir potential remained unused.",
      cls: "",
    },
    {
      text: "The system did not have to force anyone.\n\nPeople willingly surrendered their ability to choose\nwhat deserved their attention.",
      cls: "",
    },
    { text: "And eventually...", cls: "" },
    { text: "THEY FORGOT WHAT THEY WERE CAPABLE OF.", cls: "emphasis" },
    { text: "[TRANSMISSION INTERRUPTED]", cls: "tag" },
    { text: "...", cls: "muted" },
    { text: "But not everyone has surrendered.", cls: "emphasis" },
    {
      text: "A few still question.\nA few still create.\nA few still want to become something more.",
      cls: "",
    },
    {
      text: "They are not special.\nThey are not born different.\n\nThey simply decided not to remain the same.",
      cls: "",
    },
    { text: "And that is where this mission begins.", cls: "" },
    { text: "[CLASSIFIED INITIATIVE DETECTED]", cls: "tag" },
    { text: "PROJECT DESIGNATION: M27\nMISSION: 2027", cls: "emphasis" },
    {
      text: "Seven days.\nSeven missions.\nOne opportunity to take control of your own direction.",
      cls: "",
    },
    {
      text: "You are not being recruited to fight an external enemy.\n\nYou are being recruited to challenge your own distractions,\nrebuild your habits,\nreclaim your attention,\nand discover what you are capable of becoming.",
      cls: "",
    },
    {
      text: "This is not a promise of instant transformation.\n\nIt is the beginning of a new operating system for your life.",
      cls: "",
    },
    { text: "The question is...\n\nARE YOU READY TO RECLAIM YOUR MIND?", cls: "emphasis" },
    { text: "[END OF TRANSMISSION]", cls: "tag" },
  ];

  async function runStoryTerminal() {
    state.skipStory = false;
    state.storyDone = false;
    storyScreenEl.innerHTML = "";
    protocolBoxEl.style.display = "none";
    btnSkipStory.style.display = "inline-block";

    const cursor = document.createElement("span");
    cursor.className = "cursor";

    for (const block of STORY_PARAGRAPHS) {
      if (state.skipStory) break;

      const p = document.createElement("p");
      p.className = "story-paragraph" + (block.cls ? ` ${block.cls}` : "");
      p.style.whiteSpace = "pre-line";
      storyScreenEl.appendChild(p);
      p.appendChild(cursor);

      for (let i = 0; i < block.text.length; i++) {
        if (state.skipStory) break;
        p.insertBefore(document.createTextNode(block.text[i]), cursor);
        if (block.text[i] !== " " && block.text[i] !== "\n") {
          window.M27Audio.playKeyClick();
        }
        storyScreenEl.scrollTop = storyScreenEl.scrollHeight;
        await sleep(18);
      }
      await sleep(240);
    }

    if (state.skipStory) {
      renderFullStoryInstant();
    }

    finishStory();
  }

  function renderFullStoryInstant() {
    storyScreenEl.innerHTML = "";
    for (const block of STORY_PARAGRAPHS) {
      const p = document.createElement("p");
      p.className = "story-paragraph" + (block.cls ? ` ${block.cls}` : "");
      p.style.whiteSpace = "pre-line";
      p.textContent = block.text;
      storyScreenEl.appendChild(p);
    }
    storyScreenEl.scrollTop = storyScreenEl.scrollHeight;
  }

  function finishStory() {
    if (state.storyDone) return;
    state.storyDone = true;
    btnSkipStory.style.display = "none";
    protocolBoxEl.style.display = "block";
    protocolBoxEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  btnSkipStory.addEventListener("click", () => {
    state.skipStory = true;
    window.M27Audio.playTransition();
  });

  btnInitiateRecruitment.addEventListener("click", () => {
    window.M27Audio.playTransition();
    triggerGlitch(stages.terminal);
    hudClearance.textContent = "CLEARANCE: RECRUIT APPLICANT";
    document.title = "M27 – MISSION 2027 // RECRUITMENT";
    switchStage("recruitment", "recruitment");
    revealMissionCards();
  });

  // --------------------------------------------------------------------------
  // STAGE 3: Missions Reveal & Registration
  // --------------------------------------------------------------------------
  function revealMissionCards() {
    const cards = document.querySelectorAll(".mission-card");
    cards.forEach((card, idx) => {
      setTimeout(() => {
        card.classList.add("revealed");
      }, 90 * idx);
    });
  }

  registrationForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    regFeedback.className = "feedback-msg";
    regFeedback.textContent = "";

    const fullName = document.getElementById("reg-fullname").value.trim();
    const email = document.getElementById("reg-email").value.trim();
    const department = document.getElementById("reg-dept").value.trim();
    const academicYear = document.getElementById("reg-year").value;
    const codename = document.getElementById("reg-codename").value.trim();
    const agreed = document.getElementById("reg-agree").checked;
    const website = document.getElementById("hp-website").value;

    if (fullName.length < 2) {
      showRegError("ENTER YOUR FULL NAME (AT LEAST 2 CHARACTERS).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showRegError("ENTER A VALID EMAIL ADDRESS.");
      return;
    }
    if (department.length < 2) {
      showRegError("ENTER YOUR DEPARTMENT OR BRANCH.");
      return;
    }
    if (!academicYear) {
      showRegError("SELECT YOUR ACADEMIC YEAR.");
      return;
    }
    if (!agreed) {
      showRegError("CONFIRM THE MISSION COMMUNICATION AGREEMENT TO PROCEED.");
      return;
    }

    btnSubmitApp.disabled = true;
    btnSubmitApp.textContent = "[ENCRYPTING & TRANSMITTING...]";

    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clearanceToken: state.clearanceToken,
          fullName,
          email,
          department,
          academicYear,
          codename,
          agreed,
          website,
        }),
      });
      const data = await res.json();

      if (res.status === 201 && data.agentId) {
        window.M27Audio.playDecryptSuccess();
        confirmedAgentId.textContent = data.agentId;
        registrationFormWrap.style.display = "none";
        confirmationPanel.style.display = "block";
        hudClearance.textContent = `AGENT ID: ${data.agentId}`;
        confirmationPanel.scrollIntoView({ behavior: "smooth", block: "center" });
      } else if (data.error === "RECRUITMENT_CLOSED") {
        state.recruitmentOpen = false;
        updateRecruitmentStatusUI();
        window.M27Audio.playError();
      } else {
        showRegError(data.message || "TRANSMISSION FAILED. VERIFY INPUTS AND RETRY.");
      }
    } catch (err) {
      showRegError("NETWORK ERROR. UNABLE TO REACH M27 ARCHIVE.");
    } finally {
      btnSubmitApp.disabled = false;
      btnSubmitApp.textContent = "[SUBMIT APPLICATION]";
    }
  });

  function showRegError(msg) {
    window.M27Audio.playError();
    regFeedback.className = "feedback-msg error";
    regFeedback.textContent = msg;
  }

  btnCopyId.addEventListener("click", async () => {
    const idText = confirmedAgentId.textContent.trim();
    try {
      await navigator.clipboard.writeText(idText);
      copyFeedback.textContent = "AGENT ID COPIED TO CLIPBOARD.";
      window.M27Audio.playBoot();
    } catch {
      copyFeedback.textContent = `COPY MANUALLY: ${idText}`;
    }
  });

  // Boot
  fetchStatus();
  runDiscovery();
})();
