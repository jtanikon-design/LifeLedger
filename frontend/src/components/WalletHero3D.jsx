import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { useLanguage } from "../context/LanguageContext";

function createRoundedRectShape(width, height, radius) {
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);
  const shape = new THREE.Shape();
  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + height - r);
  shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  shape.lineTo(x + r, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

function createGradientTexture(stops, angle = "diagonal", addGrain = false) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  const grad =
    angle === "horizontal"
      ? ctx.createLinearGradient(0, 256, 512, 256)
      : angle === "vertical"
        ? ctx.createLinearGradient(256, 0, 256, 512)
        : ctx.createLinearGradient(0, 0, 512, 512);

  stops.forEach(([offset, color]) => {
    grad.addColorStop(offset, color);
  });

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle sheen highlight band
  const sheen = ctx.createRadialGradient(135, 110, 12, 160, 140, 280);
  sheen.addColorStop(0, "rgba(255, 255, 255, 0.28)");
  sheen.addColorStop(0.5, "rgba(255, 240, 200, 0.08)");
  sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 512, 512);

  if (addGrain) {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.045)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 64; i++) {
      const y = (i / 64) * 512;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function detectSoftwareWebGL() {
  try {
    const testCanvas = document.createElement("canvas");
    const gl =
      testCanvas.getContext("webgl2") || testCanvas.getContext("webgl");
    if (!gl) return { supported: false, isSoftwareGl: true };
    const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
    const rendererStr = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || "")
      : "";
    const isSoftwareGl = /swiftshader|llvmpipe|software|mesa offscreen/i.test(
      rendererStr
    );
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

export default function WalletHero3D({ accentColor = "#ff5226" }) {
  const { t } = useLanguage();
  const stageRef = useRef(null);
  const mountRef = useRef(null);
  const accentColorRef = useRef(accentColor);
  const rimLightRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0, hovering: false });

  useEffect(() => {
    accentColorRef.current = accentColor;
    if (rimLightRef.current) {
      rimLightRef.current.color.set(accentColor);
    }
  }, [accentColor]);

  useEffect(() => {
    const mount = mountRef.current;
    const stage = stageRef.current;
    if (!mount || !stage) return undefined;

    const { supported, isSoftwareGl } = detectSoftwareWebGL();
    if (!supported) return undefined;

    const width = Math.max(200, mount.clientWidth || 260);
    const height = Math.max(150, mount.clientHeight || 176);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      return undefined;
    }

    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.style.position = "absolute";
    renderer.domElement.style.inset = "0";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Studio IBL reflections on all devices
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    envScene.dispose();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    camera.position.set(0.18, 0.36, 5.45);
    camera.lookAt(0, 0.02, 0);

    // Three-point studio lighting
    const hemiLight = new THREE.HemisphereLight(0xf6f0ff, 0x2a1829, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.25);
    keyLight.position.set(3.4, 4.8, 4.6);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xc4b5fd, 1.05);
    fillLight.position.set(-4.2, 1.8, 2.6);
    scene.add(fillLight);

    const rimLight = new THREE.PointLight(accentColorRef.current, 2.8, 12, 1.6);
    rimLight.position.set(2.4, -1.6, 2.8);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    // Collect disposable resources
    const geometries = [];
    const materials = [];
    const textures = [];

    const trackGeo = (g) => {
      geometries.push(g);
      return g;
    };
    const trackMat = (m) => {
      materials.push(m);
      return m;
    };
    const trackTex = (t) => {
      textures.push(t);
      return t;
    };

    // Procedural PBR textures
    const walletTex = trackTex(
      createGradientTexture(
        [
          [0, "#ffe07d"],
          [0.34, "#ff8b2e"],
          [0.72, "#ff4d2e"],
          [1, "#c8233f"],
        ],
        "diagonal",
        true
      )
    );

    const goldCardTex = trackTex(
      createGradientTexture(
        [
          [0, "#fff2b2"],
          [0.45, "#f7c04a"],
          [1, "#e58328"],
        ],
        "diagonal",
        true
      )
    );

    const violetCardTex = trackTex(
      createGradientTexture(
        [
          [0, "#d8c4ff"],
          [0.45, "#9b6dff"],
          [1, "#5b21b6"],
        ],
        "diagonal",
        false
      )
    );

    const claspTex = trackTex(
      createGradientTexture(
        [
          [0, "#c09dff"],
          [0.5, "#8347f5"],
          [1, "#551eb8"],
        ],
        "diagonal",
        false
      )
    );

    // Master wallet group
    const walletRoot = new THREE.Group();
    walletRoot.rotation.set(0.16, -0.34, 0.04);
    scene.add(walletRoot);

    // 1. Main Sculpted Beveled Wallet Body
    const bodyShape = createRoundedRectShape(2.58, 1.72, 0.34);
    const bodyGeo = trackGeo(
      new THREE.ExtrudeGeometry(bodyShape, {
        depth: 0.42,
        bevelEnabled: true,
        bevelSegments: isSoftwareGl ? 3 : 6,
        steps: 1,
        bevelSize: 0.14,
        bevelThickness: 0.14,
        curveSegments: isSoftwareGl ? 10 : 18,
      })
    );
    bodyGeo.center();

    const bodyMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: walletTex,
        roughness: 0.24,
        metalness: 0.18,
        clearcoat: 1.0,
        clearcoatRoughness: 0.14,
        reflectivity: 0.9,
      })
    );
    const walletBody = new THREE.Mesh(bodyGeo, bodyMat);
    walletBody.position.set(0, -0.14, 0);
    walletRoot.add(walletBody);

    // 2. Inner Pocket Recess Band (gives realistic opening depth at top)
    const recessShape = createRoundedRectShape(2.26, 0.18, 0.08);
    const recessGeo = trackGeo(
      new THREE.ExtrudeGeometry(recessShape, {
        depth: 0.22,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.03,
        bevelThickness: 0.03,
      })
    );
    recessGeo.center();
    const recessMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b121b,
        roughness: 0.65,
        metalness: 0.15,
      })
    );
    const pocketRecess = new THREE.Mesh(recessGeo, recessMat);
    pocketRecess.position.set(0, 0.72, 0.02);
    walletRoot.add(pocketRecess);

    // 3. Peeking Gold Metallic Card + EMV Chip
    const goldCardGroup = new THREE.Group();
    const cardShape = createRoundedRectShape(1.94, 1.18, 0.18);
    const cardGeo = trackGeo(
      new THREE.ExtrudeGeometry(cardShape, {
        depth: 0.055,
        bevelEnabled: true,
        bevelSegments: 3,
        bevelSize: 0.025,
        bevelThickness: 0.025,
        curveSegments: 12,
      })
    );
    cardGeo.center();

    const goldCardMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: goldCardTex,
        roughness: 0.2,
        metalness: 0.82,
        clearcoat: 0.75,
        clearcoatRoughness: 0.18,
      })
    );
    const goldCard = new THREE.Mesh(cardGeo, goldCardMat);
    goldCardGroup.add(goldCard);

    // Raised metallic chip on gold card
    const chipShape = createRoundedRectShape(0.28, 0.2, 0.05);
    const chipGeo = trackGeo(
      new THREE.ExtrudeGeometry(chipShape, {
        depth: 0.02,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.01,
        bevelThickness: 0.01,
      })
    );
    chipGeo.center();
    const chromeMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf8fafc,
        roughness: 0.12,
        metalness: 0.94,
        clearcoat: 0.9,
      })
    );
    const goldChip = new THREE.Mesh(chipGeo, chromeMat);
    goldChip.position.set(-0.5, 0.24, 0.048);
    goldCardGroup.add(goldChip);

    goldCardGroup.position.set(-0.08, 0.56, 0.05);
    goldCardGroup.rotation.set(0, 0, -0.09);
    walletRoot.add(goldCardGroup);

    // 4. Peeking Electric Violet Card (tucked behind gold card)
    const violetCardGroup = new THREE.Group();
    const violetCardMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: violetCardTex,
        roughness: 0.22,
        metalness: 0.42,
        clearcoat: 0.95,
        clearcoatRoughness: 0.14,
      })
    );
    const violetCard = new THREE.Mesh(cardGeo, violetCardMat);
    violetCardGroup.add(violetCard);

    // Sleek metallic accent dot on violet card
    const dotGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 20));
    dotGeo.rotateX(Math.PI / 2);
    const violetDot = new THREE.Mesh(dotGeo, chromeMat);
    violetDot.position.set(0.5, 0.28, 0.045);
    violetCardGroup.add(violetDot);

    violetCardGroup.position.set(0.26, 0.72, -0.09);
    violetCardGroup.rotation.set(0, 0, -0.22);
    walletRoot.add(violetCardGroup);

    // 5. Front Violet Magnetic Clasp Strap
    const claspGroup = new THREE.Group();
    const claspShape = createRoundedRectShape(1.16, 0.62, 0.22);
    const claspGeo = trackGeo(
      new THREE.ExtrudeGeometry(claspShape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelSegments: 4,
        bevelSize: 0.05,
        bevelThickness: 0.05,
        curveSegments: 14,
      })
    );
    claspGeo.center();
    const claspMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: claspTex,
        roughness: 0.2,
        metalness: 0.28,
        clearcoat: 0.95,
        clearcoatRoughness: 0.12,
      })
    );
    const claspMesh = new THREE.Mesh(claspGeo, claspMat);
    claspGroup.add(claspMesh);

    // 6. Clasp Snap Button + Chrome Bezel
    const snapRingGeo = trackGeo(new THREE.TorusGeometry(0.145, 0.032, 12, 24));
    const snapRing = new THREE.Mesh(snapRingGeo, chromeMat);
    snapRing.position.set(0.24, 0, 0.12);
    claspGroup.add(snapRing);

    const snapBtnGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.13, 0.08, 22));
    snapBtnGeo.rotateX(Math.PI / 2);
    const snapBtnMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x3b137c,
        roughness: 0.16,
        metalness: 0.48,
        clearcoat: 1.0,
      })
    );
    const snapBtn = new THREE.Mesh(snapBtnGeo, snapBtnMat);
    snapBtn.position.set(0.24, 0, 0.125);
    claspGroup.add(snapBtn);

    claspGroup.position.set(-0.92, -0.22, 0.36);
    claspGroup.rotation.set(0, -0.06, -0.1);
    walletRoot.add(claspGroup);

    // 7. Decorative Sculpted Side Accent Straps
    const strapTopShape = createRoundedRectShape(0.92, 0.18, 0.09);
    const strapTopGeo = trackGeo(
      new THREE.ExtrudeGeometry(strapTopShape, {
        depth: 0.12,
        bevelEnabled: true,
        bevelSegments: 3,
        bevelSize: 0.03,
        bevelThickness: 0.03,
      })
    );
    strapTopGeo.center();
    const strapTop = new THREE.Mesh(strapTopGeo, claspMat);
    strapTop.position.set(1.06, -0.34, 0.31);
    strapTop.rotation.set(0, 0.14, -0.08);
    walletRoot.add(strapTop);

    const strapBotShape = createRoundedRectShape(0.76, 0.16, 0.08);
    const strapBotGeo = trackGeo(
      new THREE.ExtrudeGeometry(strapBotShape, {
        depth: 0.11,
        bevelEnabled: true,
        bevelSegments: 3,
        bevelSize: 0.028,
        bevelThickness: 0.028,
      })
    );
    strapBotGeo.center();
    const strapBot = new THREE.Mesh(strapBotGeo, violetCardMat);
    strapBot.position.set(1.12, -0.62, 0.29);
    strapBot.rotation.set(0, 0.14, -0.08);
    walletRoot.add(strapBot);

    // 8. Floating Ambient Gold & Violet Sparkle Motes (InstancedMesh)
    const moteCount = isSoftwareGl ? 10 : 18;
    const moteGeo = trackGeo(new THREE.IcosahedronGeometry(0.055, 0));
    moteGeo.computeBoundingSphere();
    const moteMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xffb347,
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.65,
      })
    );
    const motes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    motes.frustumCulled = false;
    scene.add(motes);

    const motePalette = [
      new THREE.Color("#ffd166"),
      new THREE.Color("#ff8b2e"),
      new THREE.Color("#c4b5fd"),
      new THREE.Color("#fde047"),
    ];
    const moteSeeds = Array.from({ length: moteCount }, (_, i) => {
      const angle = (i / moteCount) * Math.PI * 2;
      const radius = 1.65 + (i % 4) * 0.28;
      motes.setColorAt(i, motePalette[i % motePalette.length]);
      return {
        angle,
        radius,
        yOffset: ((i % 5) - 2) * 0.34,
        speed: 0.28 + (i % 3) * 0.14,
        scale: 0.45 + (i % 4) * 0.22,
        phase: i * 1.15,
      };
    });
    if (motes.instanceColor) motes.instanceColor.needsUpdate = true;

    // Pre-allocated animation helpers (zero GC inside loop)
    const dummy = new THREE.Object3D();
    const timer = new THREE.Timer();
    timer.connect(document);

    // Pointer interaction on the hero card
    const onPointerMove = (e) => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      pointerRef.current.x = Math.max(-1, Math.min(1, nx));
      pointerRef.current.y = Math.max(-1, Math.min(1, ny));
      pointerRef.current.hovering = true;
    };

    const onPointerLeave = () => {
      pointerRef.current.x = 0;
      pointerRef.current.y = 0;
      pointerRef.current.hovering = false;
    };

    stage.addEventListener("pointermove", onPointerMove, { passive: true });
    stage.addEventListener("pointerleave", onPointerLeave);

    // Software WebGL GPU-paced frame scheduler
    const gl = renderer.getContext();
    let disposed = false;
    let rafId = 0;
    let resizeRafId = 0;
    let timerId = 0;
    let lastW = width;
    let lastH = height;
    let introProgress = 0;

    // ResizeObserver for crisp responsive sizing (deferred to rAF to avoid loop notifications)
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const nextW = Math.max(160, Math.round(entry.contentRect.width));
      const nextH = Math.max(120, Math.round(entry.contentRect.height));
      if (nextW === lastW && nextH === lastH) return;
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        if (disposed) return;
        lastW = nextW;
        lastH = nextH;
        camera.aspect = nextW / nextH;
        camera.updateProjectionMatrix();
        renderer.setSize(nextW, nextH, false);
      });
    });
    resizeObserver.observe(mount);

    function afterDraw(next) {
      if (disposed) return;
      if (!isSoftwareGl) {
        rafId = requestAnimationFrame(next);
        return;
      }
      if (gl && typeof gl.fenceSync === "function") {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const status = gl.clientWaitSync(sync, 0, 0);
          if (status === gl.TIMEOUT_EXPIRED) {
            timerId = window.setTimeout(poll, 16);
          } else {
            gl.deleteSync(sync);
            timerId = window.setTimeout(next, 70);
          }
        };
        timerId = window.setTimeout(poll, 16);
      } else {
        timerId = window.setTimeout(next, 90);
      }
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function tick() {
      if (disposed) return;

      timer.update();
      const delta = Math.min(timer.getDelta(), 0.05);
      const elapsed = timer.getElapsed();

      // Crisp 3D entrance settle
      introProgress = Math.min(1, introProgress + delta * 1.45);
      const easeOut = 1 - Math.pow(1 - introProgress, 3);
      const introSpin = prefersReducedMotion ? 0 : (1 - easeOut) * 0.85;
      const introDrop = prefersReducedMotion ? 0 : (1 - easeOut) * -0.45;

      const targetYRot =
        -0.34 +
        introSpin +
        (pointerRef.current.hovering
          ? pointerRef.current.x * 0.42
          : Math.sin(elapsed * 0.7) * 0.14);

      const targetXRot =
        0.16 +
        (pointerRef.current.hovering
          ? -pointerRef.current.y * 0.26
          : Math.cos(elapsed * 0.55) * 0.05);

      walletRoot.rotation.y = THREE.MathUtils.damp(
        walletRoot.rotation.y,
        targetYRot,
        5.5,
        delta
      );
      walletRoot.rotation.x = THREE.MathUtils.damp(
        walletRoot.rotation.x,
        targetXRot,
        5.5,
        delta
      );

      // Gentle floating levitation + card peek breathing
      const floatY = prefersReducedMotion ? 0 : Math.sin(elapsed * 1.45) * 0.085;
      walletRoot.position.y = floatY + introDrop;

      const peekBoost = pointerRef.current.hovering ? 0.16 : 0;
      goldCardGroup.position.y = THREE.MathUtils.damp(
        goldCardGroup.position.y,
        0.56 + peekBoost + (prefersReducedMotion ? 0 : Math.sin(elapsed * 1.6) * 0.025),
        6,
        delta
      );
      violetCardGroup.position.y = THREE.MathUtils.damp(
        violetCardGroup.position.y,
        0.72 +
          peekBoost * 1.35 +
          (prefersReducedMotion ? 0 : Math.sin(elapsed * 1.6 + 0.9) * 0.03),
        6,
        delta
      );

      // Orbit sparkle motes
      for (let i = 0; i < moteCount; i++) {
        const seed = moteSeeds[i];
        const a = seed.angle + (prefersReducedMotion ? 0 : elapsed * seed.speed);
        const bob = prefersReducedMotion
          ? 0
          : Math.sin(elapsed * 1.8 + seed.phase) * 0.18;
        dummy.position.set(
          Math.cos(a) * seed.radius,
          seed.yOffset + bob,
          Math.sin(a) * 0.85 - 0.35
        );
        dummy.rotation.set(elapsed * 0.6 + seed.phase, elapsed * 0.8, 0);
        const s =
          seed.scale *
          (0.85 + 0.25 * Math.sin(elapsed * 2.2 + seed.phase));
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        motes.setMatrixAt(i, dummy.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);

      if (!prefersReducedMotion) {
        afterDraw(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(resizeRafId);
      window.clearTimeout(timerId);
      timer.dispose();
      resizeObserver.disconnect();
      stage.removeEventListener("pointermove", onPointerMove);
      stage.removeEventListener("pointerleave", onPointerLeave);
      rimLightRef.current = null;

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envRT.dispose();
      pmremGenerator.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={stageRef}
      className="bento-wallet-3d-stage"
      aria-label={t("a11y.wallet3dLabel")}
      title={t("a11y.wallet3dTooltip")}
    >
      <div
        className="bento-wallet-3d-glow"
        style={{
          background: `radial-gradient(circle at 60% 52%, ${accentColor}52 0%, rgba(250, 176, 5, 0.16) 46%, transparent 74%)`,
        }}
        aria-hidden="true"
      />
      <div ref={mountRef} className="bento-wallet-3d-canvas" />
    </div>
  );
}
