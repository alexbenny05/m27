/**
 * M27: MISSION 2027 — 3D & Cinematic Visual Engine
 * Uses Three.js when WebGL is available, with a graceful 2D Canvas fallback.
 * Optimized for desktop and mobile performance.
 */
class M27VisualEngine {
  constructor() {
    this.canvas = document.getElementById("bg-canvas");
    this.matrixCanvas = document.getElementById("matrix-overlay");
    this.currentMode = "discovery";
    this.useThree = false;
    this.rafId = null;
    this.isMobile = window.innerWidth < 768;

    this._init();
  }

  _init() {
    if (typeof window.THREE !== "undefined") {
      try {
        this._initThree();
        this.useThree = true;
        this._animateThree();
        return;
      } catch (err) {
        console.warn("WebGL unavailable, falling back to 2D Canvas:", err);
      }
    }
    this._initFallback2D();
  }

  _initThree() {
    const THREE = window.THREE;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      55,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );
    this.camera.position.z = 7.5;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: !this.isMobile,
      powerPreference: "low-power",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    this.group = new THREE.Group();
    this.scene.add(this.group);

    this._buildModeGeometry("discovery");

    window.addEventListener("resize", () => {
      if (!this.renderer) return;
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  _clearGroup() {
    if (!this.group) return;
    while (this.group.children.length > 0) {
      const obj = this.group.children[0];
      this.group.remove(obj);
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    }
  }

  _buildModeGeometry(mode) {
    const THREE = window.THREE;
    this._clearGroup();
    this.currentMode = mode;

    const greenMat = new THREE.MeshBasicMaterial({
      color: 0x00ff41,
      wireframe: true,
      transparent: true,
      opacity: 0.24,
    });
    const dimMat = new THREE.MeshBasicMaterial({
      color: 0x008f11,
      wireframe: true,
      transparent: true,
      opacity: 0.16,
    });

    if (mode === "discovery") {
      // Surveillance wireframe globe + orbital rings
      const sphereGeo = new THREE.SphereGeometry(2.6, 22, 16);
      const sphere = new THREE.Mesh(sphereGeo, greenMat);
      this.group.add(sphere);

      const ringGeo = new THREE.RingGeometry(3.2, 3.25, 64);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x00ff41,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.28,
      });
      const ring1 = new THREE.Mesh(ringGeo, ringMat);
      ring1.rotation.x = Math.PI / 2.6;
      this.group.add(ring1);

      const ring2 = new THREE.Mesh(ringGeo.clone(), ringMat.clone());
      ring2.rotation.y = Math.PI / 3;
      ring2.rotation.x = -Math.PI / 4;
      this.group.add(ring2);
    } else if (mode === "puzzle") {
      // Holographic nested data cube + encrypted particle cloud
      const outerCube = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.8, 2.8), greenMat);
      const innerCube = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 1.6), dimMat);
      this.group.add(outerCube);
      this.group.add(innerCube);
      this._addParticles(this.isMobile ? 90 : 180, 12);
    } else if (mode === "terminal") {
      // Subtle 3D data-stream depth field
      this._addParticles(this.isMobile ? 120 : 260, 16);
    } else if (mode === "recruitment") {
      // Rotating holographic M27 insignia (icosahedron + orbital torus)
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(2.0, 1), greenMat);
      const torus = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.03, 8, 64), dimMat);
      torus.rotation.x = Math.PI / 2.3;
      this.group.add(core);
      this.group.add(torus);
      this._addParticles(this.isMobile ? 70 : 140, 14);
    }
  }

  _addParticles(count, spread) {
    const THREE = window.THREE;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count * 3; i++) {
      positions[i] = (Math.random() - 0.5) * spread;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x00ff41,
      size: 0.06,
      transparent: true,
      opacity: 0.45,
    });
    const points = new THREE.Points(geo, mat);
    this.group.add(points);
  }

  setMode(mode) {
    if (this.currentMode === mode) return;
    this.currentMode = mode;
    if (this.useThree) {
      this._buildModeGeometry(mode);
    }
  }

  _animateThree() {
    this.rafId = requestAnimationFrame(() => this._animateThree());
    if (!this.group) return;

    if (this.currentMode === "discovery") {
      this.group.rotation.y += 0.0022;
      this.group.rotation.x = Math.sin(Date.now() * 0.0003) * 0.12;
    } else if (this.currentMode === "puzzle") {
      this.group.rotation.y += 0.004;
      this.group.rotation.x += 0.002;
    } else if (this.currentMode === "terminal") {
      this.group.rotation.z += 0.0015;
      this.group.rotation.y += 0.001;
    } else {
      this.group.rotation.y += 0.003;
      this.group.rotation.z = Math.sin(Date.now() * 0.0004) * 0.1;
    }

    this.renderer.render(this.scene, this.camera);
  }

  _initFallback2D() {
    const ctx = this.canvas.getContext("2d");
    if (!ctx) return;
    let angle = 0;

    const resize = () => {
      this.canvas.width = window.innerWidth;
      this.canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const draw = () => {
      this.rafId = requestAnimationFrame(draw);
      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.clearRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(w, h) * 0.28;

      ctx.strokeStyle = "rgba(0, 255, 65, 0.18)";
      ctx.lineWidth = 1;

      // Wireframe latitude/longitude circles
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 1; i <= 4; i++) {
        const rx = Math.abs(Math.cos(angle + i * 0.6)) * r;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, r, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (let j = -2; j <= 2; j++) {
        const y = cy + (j * r) / 3;
        const halfW = Math.sqrt(Math.max(0, r * r - ((j * r) / 3) ** 2));
        ctx.beginPath();
        ctx.ellipse(cx, y, halfW, halfW * 0.18, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      angle += 0.008;
    };
    draw();
  }

  /**
   * Matrix-style green digital data stream transition
   */
  triggerMatrixTransition(durationMs = 1500) {
    return new Promise((resolve) => {
      const canvas = this.matrixCanvas;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve();
        return;
      }

      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      canvas.classList.add("active");

      const fontSize = 15;
      const columns = Math.floor(canvas.width / fontSize);
      const drops = Array.from({ length: columns }, () => Math.random() * -20);
      const chars = "01M27ABCDEFGHIJKLMNOPQRSTUVWXYZ#$%*+";

      let running = true;
      const renderRain = () => {
        if (!running) return;
        ctx.fillStyle = "rgba(3, 5, 4, 0.14)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = "#00FF41";
        ctx.font = `${fontSize}px monospace`;

        for (let i = 0; i < drops.length; i++) {
          const text = chars[Math.floor(Math.random() * chars.length)];
          ctx.fillText(text, i * fontSize, drops[i] * fontSize);
          if (drops[i] * fontSize > canvas.height && Math.random() > 0.97) {
            drops[i] = 0;
          }
          drops[i] += 1.15;
        }
        requestAnimationFrame(renderRain);
      };
      renderRain();

      setTimeout(() => {
        running = false;
        canvas.classList.remove("active");
        setTimeout(() => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          resolve();
        }, 300);
      }, durationMs);
    });
  }
}

window.M27Visuals = null;
document.addEventListener("DOMContentLoaded", () => {
  window.M27Visuals = new M27VisualEngine();
});
