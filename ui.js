class UI {
  constructor(app) {
    this.app = app;
    this.els = this.#cacheEls();
    this.#bindControls();
    this.#bindHotkeys();
    this.#bindFileDrop();
    this.#applyInitialTheme();
    this.#syncControlsFromOptions();
    this.#syncRunControls();
  }

  #cacheEls() {
    const $ = (id) => document.getElementById(id);
    return {
      hudFps: $("hud-fps"),
      hudGen: $("hud-gen"),
      hudAlive: $("hud-alive"),
      hudBest: $("hud-best"),
      hudAllTime: $("hud-alltime"),
      hudDistance: $("hud-distance"),
      hudSpeed: $("hud-speed"),
      hudMutation: $("hud-mutation"),
      hudTrial: $("hud-trial"),
      hudRunStatus: $("hud-run-status"),
      hudBestRun: $("hud-best-run"),
      modeRun: $("mode-run"),
      modeTrain: $("mode-train"),
      slPop: $("sl-population"),
      slMut: $("sl-mutation"),
      slRays: $("sl-rays"),
      slRayLen: $("sl-raylen"),
      slSpeed: $("sl-speed"),
      vPop: $("v-population"),
      vMut: $("v-mutation"),
      vRays: $("v-rays"),
      vRayLen: $("v-raylen"),
      vSpeed: $("v-speed"),
      btnSave: $("btn-save"),
      btnDiscard: $("btn-discard"),
      btnPause: $("btn-pause"),
      btnReset: $("btn-reset"),
      btnSkip: $("btn-skip"),
      btnExport: $("btn-export"),
      btnImport: $("btn-import"),
      btnImportRun: $("btn-import-run"),
      btnRestartTrial: $("btn-restart-trial"),
      btnChangeModel: $("btn-change-model"),
      runEmpty: $("run-empty"),
      runModelControl: $("run-model-control"),
      runModelName: $("run-model-name"),
      networkCanvas: $("networkCanvas"),
      fileImport: $("file-import"),
      btnTheme: $("btn-theme"),
      btnManual: $("btn-manual"),
      btnHelp: $("btn-help"),
      modal: $("help-modal"),
      modalClose: $("help-close"),
      toast: $("toast"),
      sidebar: $("sidebar"),
      sidebarToggle: $("sidebar-toggle"),
      dpad: $("dpad"),
    };
  }

  #syncControlsFromOptions() {
    const o = this.app.simulation.options;
    if (this.els.slPop) {
      this.els.slPop.value = o.population;
      this.els.vPop.textContent = o.population;
    }
    if (this.els.slMut) {
      this.els.slMut.value = o.mutationAmount;
      this.els.vMut.textContent = o.mutationAmount.toFixed(2);
    }
    if (this.els.slRays) {
      this.els.slRays.value = o.rayCount;
      this.els.vRays.textContent = o.rayCount;
    }
    if (this.els.slRayLen) {
      this.els.slRayLen.value = o.rayLength;
      this.els.vRayLen.textContent = o.rayLength;
    }
    if (this.els.slSpeed) {
      this.els.slSpeed.value = this.app.speedMultiplier;
      this.els.vSpeed.textContent = this.app.speedMultiplier + "×";
    }
  }

  #bindControls() {
    const e = this.els;
    e.modeRun.addEventListener("click", () => this.#selectMode("run"));
    e.modeTrain.addEventListener("click", () => this.#selectMode("train"));
    e.slPop?.addEventListener("input", () => {
      e.vPop.textContent = e.slPop.value;
    });
    e.slPop?.addEventListener("change", () => {
      this.app.simulation.setOptions({ population: parseInt(e.slPop.value) });
      this.app.simulation.reset();
      this.toast("Population set to " + e.slPop.value + " (reset)");
    });
    e.slMut?.addEventListener("input", () => {
      const v = parseFloat(e.slMut.value);
      e.vMut.textContent = v.toFixed(2);
      this.app.simulation.setOptions({ mutationAmount: v });
      this.app.simulation.adaptiveMutation = v;
    });
    e.slRays?.addEventListener("change", () => {
      this.app.simulation.setOptions({ rayCount: parseInt(e.slRays.value) });
      e.vRays.textContent = e.slRays.value;
      this.app.simulation.discardBestBrain(); // architecture changed, brain incompatible
      this.app.simulation.reset();
      this.toast("Ray count → " + e.slRays.value + " (brain reset)");
    });
    e.slRays?.addEventListener("input", () => {
      e.vRays.textContent = e.slRays.value;
    });
    e.slRayLen?.addEventListener("input", () => {
      const v = parseInt(e.slRayLen.value);
      e.vRayLen.textContent = v;
      if (this.app.simulation.isEvaluation) return;
      this.app.simulation.setOptions({ rayLength: v });
      // apply live to existing sensors
      for (const c of this.app.simulation.cars) {
        if (c.sensor) c.sensor.rayLength = v;
      }
    });
    e.slRayLen?.addEventListener("change", () => {
      const sim = this.app.simulation;
      if (!sim.isEvaluation) return;
      sim.setOptions({ rayLength: Number(e.slRayLen.value) });
      sim.startTrials();
    });
    e.slSpeed?.addEventListener("input", () => {
      const v = parseInt(e.slSpeed.value);
      this.app.speedMultiplier = v;
      e.vSpeed.textContent = v + "×";
    });

    e.btnSave?.addEventListener("click", () => {
      const ok = this.app.simulation.saveBestBrain();
      this.toast(ok ? "Brain saved 💾" : "Save failed (storage off)");
    });
    e.btnDiscard?.addEventListener("click", () => {
      this.app.simulation.discardBestBrain();
      this.app.simulation.reset();
      this.app.chart.reset();
      this.toast("Brain discarded 🗑");
    });
    e.btnPause?.addEventListener("click", () => this.togglePause());
    e.btnReset?.addEventListener("click", () => this.#resetSimulation());
    e.btnRestartTrial.addEventListener("click", () => this.#resetSimulation());
    e.btnSkip?.addEventListener("click", () => {
      // damage all cars to force generation advance
      for (const c of this.app.simulation.cars) c.damaged = true;
      this.toast("Skipping generation ⏭");
    });
    e.btnExport?.addEventListener("click", () => {
      const sim = this.app.simulation;
      const brain = sim.fixedBrain || sim.bestCar?.brain;
      if (!brain) {
        this.toast("No brain to export");
        return;
      }
      Storage.exportBrain(
        { ...brain, sensor: { ...brain.sensor, rayLength: sim.options.rayLength } },
        sim.isEvaluation ? "run-model.json" : `brain-gen${sim.generation}.json`
      );
      this.toast("Exported brain JSON ⬆");
    });
    for (const button of [e.btnImport, e.btnImportRun, e.btnChangeModel]) {
      button.addEventListener("click", () => e.fileImport.click());
    }
    e.fileImport?.addEventListener("change", async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      await this.#importBrain(file);
      ev.target.value = "";
    });
    e.btnTheme?.addEventListener("click", () => this.toggleTheme());
    e.btnManual?.addEventListener("click", () => this.app.toggleManualMode());
    e.btnHelp?.addEventListener("click", () => this.openHelp());
    e.modalClose?.addEventListener("click", () => this.closeHelp());
    e.modal?.addEventListener("click", (ev) => {
      if (ev.target === e.modal) this.closeHelp();
    });
    e.sidebarToggle?.addEventListener("click", () => {
      e.sidebar?.classList.toggle("collapsed");
    });
  }

  #selectMode(mode) {
    if (mode === this.app.mode) return;
    this.app.selectMode(mode);
    const running = mode === "run";
    document.body.dataset.mode = mode;
    this.els.modeRun.setAttribute("aria-pressed", running);
    this.els.modeTrain.setAttribute("aria-pressed", !running);
    this.els.btnReset.textContent = running ? "↻ New trial" : "↻ Reset";
    this.els.btnReset.title = running ? "Start a new trial (R)" : "Reset simulation (R)";
    this.#syncControlsFromOptions();
    this.#syncRunControls();
  }

  #syncRunControls() {
    const sim = this.app.simulation;
    const waiting = sim.isEvaluation && !sim.fixedBrain;
    const e = this.els;
    e.runEmpty.hidden = !waiting;
    e.networkCanvas.hidden = Boolean(sim.lanePilot && !sim.lanePilot.brain);
    e.runModelControl.hidden = !sim.isEvaluation || waiting;
    e.btnRestartTrial.hidden = !sim.isEvaluation || !sim.bestCar?.damaged;
    e.btnReset.disabled = waiting;
    e.btnPause.disabled = waiting;
    e.btnExport.disabled = waiting;
    e.btnPause.textContent = sim.paused ? "▶" : "⏸";
    e.btnPause.setAttribute("aria-label", sim.paused ? "Play" : "Pause");
  }

  #resetSimulation() {
    if (this.els.btnReset.disabled) return;
    const sim = this.app.simulation;
    sim.reset();
    if (sim.isEvaluation) {
      sim.paused = false;
      this.#syncRunControls();
    } else {
      this.app.chart.reset();
    }
    this.toast(sim.isEvaluation ? "New trial with fresh traffic" : "Simulation reset ↻");
  }

  async #importBrain(file) {
    const sim = this.app.simulation;
    try {
      sim.loadBrain(await Storage.importBrainFromFile(file));
      if (sim.isEvaluation) {
        sim.paused = false;
        this.els.runModelName.textContent = file.name;
        this.els.runModelName.title = file.name;
      } else {
        this.app.chart.reset();
      }
      this.#syncControlsFromOptions();
      this.#syncRunControls();
      this.toast(sim.isEvaluation ? "Model loaded for a fixed-weight trial" : "Brain imported for training");
    } catch (err) {
      this.toast("Import failed: " + err.message);
    }
  }

  #bindHotkeys() {
    document.addEventListener("keydown", (ev) => {
      const focused = document.activeElement;
      if (
        focused &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(focused.tagName)
      ) {
        return;
      }
      switch (ev.key) {
        case "p":
        case "P":
          this.togglePause();
          break;
        case "r":
        case "R":
          this.#resetSimulation();
          break;
        case "s":
        case "S":
          // S key conflict with manual driving — only save when AI mode
          if (this.app.mode === "train" && !this.app.manualMode) {
            const ok = this.app.simulation.saveBestBrain();
            this.toast(ok ? "Saved 💾" : "Save failed");
          }
          break;
        case "d":
        case "D":
          if (this.app.mode === "train" && !this.app.manualMode) {
            this.app.simulation.discardBestBrain();
            this.app.simulation.reset();
            this.app.chart.reset();
            this.toast("Discarded 🗑");
          }
          break;
        case "1":
        case "2":
        case "3":
        case "4": {
          const map = { 1: 1, 2: 2, 3: 5, 4: 10 };
          this.app.speedMultiplier = map[ev.key];
          if (this.els.slSpeed) {
            this.els.slSpeed.value = this.app.speedMultiplier;
            this.els.vSpeed.textContent = this.app.speedMultiplier + "×";
          }
          this.toast(this.app.speedMultiplier + "× speed");
          break;
        }
        case "f":
        case "F":
          this.toggleFullscreen();
          break;
        case "m":
        case "M":
          if (this.app.mode === "train") this.app.toggleManualMode();
          break;
        case "t":
        case "T":
          this.toggleTheme();
          break;
        case "?":
          this.openHelp();
          break;
        case "Escape":
          this.closeHelp();
          break;
      }
    });
  }

  #bindFileDrop() {
    const drop = document.body;
    drop.addEventListener("dragover", (e) => {
      e.preventDefault();
      drop.classList.add("dropping");
    });
    drop.addEventListener("dragleave", () => drop.classList.remove("dropping"));
    drop.addEventListener("drop", async (e) => {
      e.preventDefault();
      drop.classList.remove("dropping");
      const file = e.dataTransfer?.files?.[0];
      if (!file) return;
      await this.#importBrain(file);
    });
  }

  #applyInitialTheme() {
    const saved = Storage.get("selfDrivingCar.theme", null);
    const prefersDark =
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = saved || (prefersDark ? "dark" : "light");
    document.documentElement.setAttribute("data-theme", theme);
  }

  toggleTheme() {
    const cur = document.documentElement.getAttribute("data-theme") || "dark";
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    Storage.set("selfDrivingCar.theme", next);
    this.toast(next === "dark" ? "Dark mode 🌑" : "Light mode ☀️");
  }

  togglePause() {
    if (this.els.btnPause.disabled) return;
    const sim = this.app.simulation;
    sim.paused = !sim.paused;
    this.#syncRunControls();
    this.toast(sim.paused ? "Paused ⏸" : "Resumed ▶");
  }

  toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }

  openHelp() {
    if (this.els.modal) {
      this.els.modal.classList.add("open");
      this.els.modal.setAttribute("aria-hidden", "false");
    }
  }

  closeHelp() {
    if (this.els.modal) {
      this.els.modal.classList.remove("open");
      this.els.modal.setAttribute("aria-hidden", "true");
    }
  }

  toast(msg, ms = 1800) {
    if (!this.els.toast) return;
    this.els.toast.textContent = msg;
    this.els.toast.classList.add("show");
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.els.toast.classList.remove("show");
    }, ms);
  }

  updateHUD(stats, fps) {
    if (this.els.hudFps) this.els.hudFps.textContent = fps.toFixed(0);
    if (this.els.hudDistance)
      this.els.hudDistance.textContent = formatNumber(stats.distance);
    if (this.els.hudSpeed)
      this.els.hudSpeed.textContent = stats.speed.toFixed(1);
    if (this.app.mode === "run") {
      this.els.hudTrial.textContent = stats.trial || "—";
      this.els.hudBestRun.textContent = formatNumber(stats.bestRunDistance);
      let status = "Waiting for model";
      if (stats.trial) {
        status = stats.crashed ? "Crashed" : this.app.simulation.paused ? "Paused" : "Running";
      }
      if (this.els.hudRunStatus.textContent !== status) {
        this.els.hudRunStatus.textContent = status;
        this.els.btnRestartTrial.hidden = !stats.crashed;
      }
      return;
    }
    if (this.els.hudGen) this.els.hudGen.textContent = stats.generation;
    if (this.els.hudAlive)
      this.els.hudAlive.textContent = `${stats.alive}/${stats.population}`;
    if (this.els.hudBest)
      this.els.hudBest.textContent = formatNumber(stats.bestFitness);
    if (this.els.hudAllTime)
      this.els.hudAllTime.textContent = formatNumber(stats.allTimeBest);
    if (this.els.hudMutation)
      this.els.hudMutation.textContent = stats.mutation.toFixed(2);
  }
}
