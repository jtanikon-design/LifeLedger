import { useEffect, useRef, useState } from "react";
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

function createPedestalGridTexture(maxAnisotropy) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#111116";
  ctx.fillRect(0, 0, 512, 512);

  // Fine architectural ledger grid
  ctx.strokeStyle = "rgba(255, 255, 255, 0.065)";
  ctx.lineWidth = 1;
  const step = 32;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Subtle accent crosshair coordinates
  ctx.strokeStyle = "rgba(255, 82, 38, 0.24)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(24, 24, 464, 464);

  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 256);
  grad.addColorStop(0, "rgba(255, 130, 70, 0.08)");
  grad.addColorStop(1, "rgba(9, 9, 11, 0.45)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function createObsidianCardTexture(maxAnisotropy) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext("2d");

  // Brushed dark titanium base
  const bg = ctx.createLinearGradient(0, 0, 1024, 640);
  bg.addColorStop(0, "#1c1c24");
  bg.addColorStop(0.5, "#111116");
  bg.addColorStop(1, "#18151d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 640);

  // Subtle horizontal brushed metal grain
  ctx.strokeStyle = "rgba(255, 255, 255, 0.025)";
  ctx.lineWidth = 1;
  for (let y = 0; y < 640; y += 4) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  // Diagonal architectural light sheen
  const sheen = ctx.createLinearGradient(0, 0, 740, 520);
  sheen.addColorStop(0, "rgba(255, 120, 64, 0.16)");
  sheen.addColorStop(0.45, "rgba(255, 255, 255, 0.04)");
  sheen.addColorStop(1, "rgba(16, 217, 144, 0.08)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 1024, 640);

  // Subtle inner architectural hairline border
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, 952, 568);

  // Brand wordmark
  ctx.fillStyle = "#f4f4f5";
  ctx.font = "700 44px 'Plus Jakarta Sans', 'DM Sans', sans-serif";
  ctx.fillText("LifeLedger", 78, 122);

  // Coral-amber precision accent underline
  const accentGrad = ctx.createLinearGradient(78, 138, 256, 138);
  accentGrad.addColorStop(0, "#ff5226");
  accentGrad.addColorStop(1, "#facc15");
  ctx.fillStyle = accentGrad;
  ctx.fillRect(78, 138, 146, 5);

  // Top-right currency label
  ctx.fillStyle = "rgba(244, 244, 245, 0.56)";
  ctx.font = "600 22px 'DM Sans', sans-serif";
  ctx.fillText("MULTI-CURRENCY VAULT", 648, 114);

  // Mini architectural telemetry ticks on bottom
  ctx.fillStyle = "rgba(244, 244, 245, 0.48)";
  ctx.font = "500 20px 'DM Sans', sans-serif";
  ctx.fillText("NET LIQUIDITY", 78, 434);

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 58px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText("$24,860.40", 78, 502);

  // Positive pace indicator
  ctx.fillStyle = "#10d990";
  ctx.font = "600 24px 'DM Sans', sans-serif";
  ctx.fillText("+14.2% SAVINGS PACE", 78, 548);

  // Right corner contactless wave lines
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  [24, 42, 60].forEach((r) => {
    ctx.beginPath();
    ctx.arc(890, 490, r, -0.7, 0.7);
    ctx.stroke();
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function createContactShadowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  grad.addColorStop(0, "rgba(0, 0, 0, 0.72)");
  grad.addColorStop(0.55, "rgba(0, 0, 0, 0.3)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function detectWebGLProfile() {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") || probe.getContext("webgl");
    if (!gl) return { supported: false, isSoftwareGl: true };
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    const isSoftwareGl =
      /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Mesa OffScreen/i.test(
        gpu
      );
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

const CAMERA_PRESETS = {
  overview: {
    pos: new THREE.Vector3(0.45, 1.85, 7.25),
    target: new THREE.Vector3(0, 0.18, 0),
  },
  exploded: {
    pos: new THREE.Vector3(1.65, 2.35, 7.85),
    target: new THREE.Vector3(0, 0.35, 0),
  },
  cashflow: {
    pos: new THREE.Vector3(-1.35, 1.32, 6.25),
    target: new THREE.Vector3(0.18, 0.05, 0.3),
  },
};

// Pre-allocated animation helpers (zero GC inside render loop)
const _dummy = new THREE.Object3D();
const _camLook = new THREE.Vector3(0, 0.18, 0);

export default function LandingHero3D({ viewMode = "overview" }) {
  const stageRef = useRef(null);
  const mountRef = useRef(null);
  const viewModeRef = useRef(viewMode);
  const pointerRef = useRef({
    hoverX: 0,
    hoverY: 0,
    hovering: false,
    dragging: false,
    lastX: 0,
    lastY: 0,
    orbitYaw: 0,
    orbitPitch: 0,
  });

  const { t } = useLanguage();
  const [webglReady, setWebglReady] = useState(true);

  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  useEffect(() => {
    const mount = mountRef.current;
    const stage = stageRef.current;
    if (!mount || !stage) return undefined;

    const { supported, isSoftwareGl } = detectWebGLProfile();
    if (!supported) {
      const raf = requestAnimationFrame(() => setWebglReady(false));
      return () => cancelAnimationFrame(raf);
    }

    const width = Math.max(300, mount.clientWidth || 620);
    const height = Math.max(320, mount.clientHeight || 520);

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      const raf = requestAnimationFrame(() => setWebglReady(false));
      return () => cancelAnimationFrame(raf);
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.position = "absolute";
    renderer.domElement.style.inset = "0";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    mount.appendChild(renderer.domElement);

    const maxAnisotropy = Math.min(
      8,
      renderer.capabilities.getMaxAnisotropy() || 1
    );

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0b0b0f, 0.042);

    // Mandatory studio IBL environment map on every device
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    envScene.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 60);
    camera.position.copy(CAMERA_PRESETS.overview.pos);
    _camLook.copy(CAMERA_PRESETS.overview.target);
    camera.lookAt(_camLook);

    // Balanced 3-point warm/cool studio lighting
    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x16121f, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    keyLight.position.set(4.5, 6.2, 5.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      keyLight.shadow.camera.left = -4.2;
      keyLight.shadow.camera.right = 4.2;
      keyLight.shadow.camera.top = 4.2;
      keyLight.shadow.camera.bottom = -4.2;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x93c5fd, 0.9);
    fillLight.position.set(-5.0, 2.6, 3.2);
    scene.add(fillLight);

    const rimCoral = new THREE.PointLight(0xff5226, 3.4, 14, 1.5);
    rimCoral.position.set(3.2, 0.8, -2.6);
    scene.add(rimCoral);

    const rimEmerald = new THREE.PointLight(0x10d990, 2.2, 12, 1.6);
    rimEmerald.position.set(-3.2, -0.4, 2.4);
    scene.add(rimEmerald);

    // Resource tracking for clean disposal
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

    const pedestalTex = trackTex(createPedestalGridTexture(maxAnisotropy));
    const cardTex = trackTex(createObsidianCardTexture(maxAnisotropy));
    const shadowTex = trackTex(createContactShadowTexture());

    // Master sculpture group
    const sculptureRoot = new THREE.Group();
    sculptureRoot.position.set(0, -0.25, 0);
    sculptureRoot.rotation.set(0.06, -0.26, 0);
    scene.add(sculptureRoot);

    // 1. Contact shadow plane directly beneath the pedestal
    const shadowPlaneGeo = trackGeo(new THREE.PlaneGeometry(6.6, 4.6));
    shadowPlaneGeo.rotateX(-Math.PI / 2);
    const shadowPlaneMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    const contactShadow = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    contactShadow.position.set(0, -1.12, 0);
    sculptureRoot.add(contactShadow);

    // 2. Architectural Obsidian Pedestal Slab + Grid Deck + Brushed Gold Trim
    const pedestalGroup = new THREE.Group();
    pedestalGroup.position.set(0, -0.92, 0);
    sculptureRoot.add(pedestalGroup);

    const slabShape = createRoundedRectShape(4.4, 2.8, 0.28);
    const slabGeo = trackGeo(
      new THREE.ExtrudeGeometry(slabShape, {
        depth: 0.16,
        bevelEnabled: true,
        bevelSegments: isSoftwareGl ? 2 : 4,
        bevelSize: 0.04,
        bevelThickness: 0.04,
        curveSegments: 14,
      })
    );
    slabGeo.rotateX(-Math.PI / 2);
    slabGeo.center();

    const obsidianMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x14141a,
        roughness: 0.56,
        metalness: 0.34,
      })
    );
    const pedestalSlab = new THREE.Mesh(slabGeo, obsidianMat);
    pedestalSlab.receiveShadow = !isSoftwareGl;
    pedestalGroup.add(pedestalSlab);

    // Pedestal grid deck plane (offset +0.02 Y with polygonOffset to avoid Z-fighting)
    const deckGeo = trackGeo(new THREE.PlaneGeometry(4.06, 2.46));
    deckGeo.rotateX(-Math.PI / 2);
    const deckMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: pedestalTex,
        roughness: 0.72,
        metalness: 0.16,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const pedestalDeck = new THREE.Mesh(deckGeo, deckMat);
    pedestalDeck.position.set(0, 0.125, 0);
    pedestalDeck.receiveShadow = !isSoftwareGl;
    pedestalGroup.add(pedestalDeck);

    // Brushed gold chamfer accent rail around front edge
    const railGeo = trackGeo(new THREE.BoxGeometry(3.7, 0.032, 0.04));
    const brushedGoldMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf4c468,
        metalness: 0.94,
        roughness: 0.18,
        anisotropy: 0.8,
        clearcoat: 0.55,
      })
    );
    const frontRail = new THREE.Mesh(railGeo, brushedGoldMat);
    frontRail.position.set(0, 0.11, 1.38);
    pedestalGroup.add(frontRail);

    // 3. Sculpted Rising 3D Cashflow Pillars (6 columns + brushed chrome caps)
    const barsGroup = new THREE.Group();
    barsGroup.position.set(0.32, -0.78, 0.46);
    sculptureRoot.add(barsGroup);

    const barConfigs = [
      { x: -1.35, h: 0.58, color: 0x2c2d38 },
      { x: -0.81, h: 0.86, color: 0x383948 },
      { x: -0.27, h: 0.72, color: 0x10d990 },
      { x: 0.27, h: 1.18, color: 0xfacc15 },
      { x: 0.81, h: 1.44, color: 0xff7a3d },
      { x: 1.35, h: 1.78, color: 0xff5226 },
    ];

    const pillarShape = createRoundedRectShape(0.32, 0.32, 0.07);
    const unitPillarGeo = trackGeo(
      new THREE.ExtrudeGeometry(pillarShape, {
        depth: 1,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.02,
        bevelThickness: 0.02,
        curveSegments: 8,
      })
    );
    unitPillarGeo.rotateX(-Math.PI / 2);

    const chromeMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf1f5f9,
        metalness: 0.94,
        roughness: 0.14,
        clearcoat: 0.85,
      })
    );
    const capGeo = trackGeo(new THREE.BoxGeometry(0.3, 0.036, 0.3));

    const barEntries = barConfigs.map((cfg, idx) => {
      const holder = new THREE.Group();
      holder.position.set(cfg.x, 0, 0);

      const barMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: cfg.color,
          roughness: 0.38,
          metalness: 0.26,
          clearcoat: 0.6,
          clearcoatRoughness: 0.24,
        })
      );
      const mesh = new THREE.Mesh(unitPillarGeo, barMat);
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = !isSoftwareGl;
      mesh.scale.set(1, cfg.h, 1);
      holder.add(mesh);

      const cap = new THREE.Mesh(capGeo, chromeMat);
      cap.position.set(0, cfg.h + 0.03, 0);
      holder.add(cap);

      barsGroup.add(holder);
      return { holder, mesh, cap, baseHeight: cfg.h, phase: idx * 0.65 };
    });

    // 4. 3D Curved Growth Trajectory Ribbon sweeping above the bars
    const ribbonGroup = new THREE.Group();
    ribbonGroup.position.set(0.32, -0.78, 0.46);
    sculptureRoot.add(ribbonGroup);

    const curvePoints = barConfigs.map(
      (c, i) => new THREE.Vector3(c.x, c.h + 0.28 + i * 0.03, 0.26)
    );
    const trendCurve = new THREE.CatmullRomCurve3(curvePoints);
    const ribbonGeo = trackGeo(new THREE.TubeGeometry(trendCurve, 44, 0.032, 10, false));
    const ribbonMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xff8a4c,
        emissive: 0xff5226,
        emissiveIntensity: 0.45,
        metalness: 0.72,
        roughness: 0.2,
      })
    );
    const trendRibbon = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbonGroup.add(trendRibbon);

    const apexPoint = curvePoints[curvePoints.length - 1];
    const beaconGeo = trackGeo(new THREE.SphereGeometry(0.095, 20, 20));
    const beaconMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffe4b5,
        emissive: 0xff6b35,
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.5,
      })
    );
    const apexBeacon = new THREE.Mesh(beaconGeo, beaconMat);
    apexBeacon.position.copy(apexPoint);
    ribbonGroup.add(apexBeacon);

    // 5. Hero Sculpted Obsidian Titanium Ledger Card
    const heroCardGroup = new THREE.Group();
    heroCardGroup.position.set(-0.55, 0.72, -0.35);
    heroCardGroup.rotation.set(-0.08, 0.28, 0.04);
    sculptureRoot.add(heroCardGroup);

    const heroCardGeo = trackGeo(new THREE.BoxGeometry(2.68, 1.66, 0.075));
    const edgeMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x262630,
        metalness: 0.88,
        roughness: 0.22,
        clearcoat: 0.8,
      })
    );
    const frontFaceMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: cardTex,
        metalness: 0.72,
        roughness: 0.26,
        clearcoat: 0.95,
        clearcoatRoughness: 0.16,
      })
    );
    const heroCardMesh = new THREE.Mesh(heroCardGeo, [
      edgeMat,
      edgeMat,
      edgeMat,
      edgeMat,
      frontFaceMat,
      edgeMat,
    ]);
    heroCardMesh.castShadow = !isSoftwareGl;
    heroCardGroup.add(heroCardMesh);

    // Raised metallic gold EMV chip on front of hero card
    const chipShape = createRoundedRectShape(0.32, 0.24, 0.045);
    const chipGeo = trackGeo(
      new THREE.ExtrudeGeometry(chipShape, {
        depth: 0.018,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.008,
        bevelThickness: 0.008,
      })
    );
    chipGeo.center();
    const chipMesh = new THREE.Mesh(chipGeo, brushedGoldMat);
    chipMesh.position.set(-0.88, 0.06, 0.048);
    heroCardGroup.add(chipMesh);

    // Coral precision side strip along top edge of card
    const cardAccentStripGeo = trackGeo(new THREE.BoxGeometry(2.4, 0.022, 0.086));
    const coralEmissiveMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff5226,
        emissive: 0xff5226,
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.55,
      })
    );
    const cardAccentStrip = new THREE.Mesh(cardAccentStripGeo, coralEmissiveMat);
    cardAccentStrip.position.set(0, 0.835, 0);
    heroCardGroup.add(cardAccentStrip);

    // 6. Layered Frosted Emerald Glass Savings Slab (tucked behind hero card)
    const glassCardGroup = new THREE.Group();
    glassCardGroup.position.set(0.35, 0.95, -0.82);
    glassCardGroup.rotation.set(-0.04, 0.14, -0.06);
    sculptureRoot.add(glassCardGroup);

    const glassShape = createRoundedRectShape(2.26, 1.4, 0.16);
    const glassGeo = trackGeo(
      new THREE.ExtrudeGeometry(glassShape, {
        depth: 0.05,
        bevelEnabled: true,
        bevelSegments: 3,
        bevelSize: 0.02,
        bevelThickness: 0.02,
        curveSegments: 12,
      })
    );
    glassGeo.center();

    const glassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x34d399,
        roughness: 0.14,
        metalness: 0.08,
        transmission: isSoftwareGl ? 0 : 0.84,
        transparent: true,
        opacity: isSoftwareGl ? 0.36 : 1.0,
        ior: 1.52,
        thickness: 0.65,
        attenuationColor: new THREE.Color(0x10d990),
        attenuationDistance: 1.8,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    const glassCard = new THREE.Mesh(glassGeo, glassMat);
    glassCard.renderOrder = 3;
    glassCardGroup.add(glassCard);

    const glassBarGeo = trackGeo(new THREE.BoxGeometry(1.5, 0.055, 0.075));
    const glassBar = new THREE.Mesh(glassBarGeo, chromeMat);
    glassBar.position.set(-0.18, 0.36, 0.01);
    glassCardGroup.add(glassBar);

    // 7. Dual Precision Orbital Gimbal Rings
    const ringsGroup = new THREE.Group();
    ringsGroup.position.set(0, 0.42, -0.2);
    sculptureRoot.add(ringsGroup);

    const outerRingGeo = trackGeo(new THREE.TorusGeometry(2.55, 0.018, 12, 96));
    const outerRing = new THREE.Mesh(outerRingGeo, brushedGoldMat);
    outerRing.rotation.set(Math.PI * 0.42, 0.25, 0);
    ringsGroup.add(outerRing);

    const innerRingGeo = trackGeo(new THREE.TorusGeometry(2.15, 0.014, 10, 84));
    const slateMetalMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x94a3b8,
        metalness: 0.9,
        roughness: 0.24,
      })
    );
    const innerRing = new THREE.Mesh(innerRingGeo, slateMetalMat);
    innerRing.rotation.set(Math.PI * 0.56, -0.45, 0.2);
    ringsGroup.add(innerRing);

    // 8. Instanced Architectural Data Nodes
    const nodeCount = 24;
    const nodeGeo = trackGeo(new THREE.OctahedronGeometry(0.055, 0));
    nodeGeo.computeBoundingSphere();
    const nodeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.24,
        metalness: 0.78,
        emissive: 0x221610,
        emissiveIntensity: 0.35,
      })
    );
    const dataNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    dataNodes.frustumCulled = false;
    sculptureRoot.add(dataNodes);

    const nodePalette = [
      new THREE.Color("#ff5226"),
      new THREE.Color("#facc15"),
      new THREE.Color("#10d990"),
      new THREE.Color("#e4e4e7"),
    ];
    const nodeSeeds = Array.from({ length: nodeCount }, (_, i) => {
      dataNodes.setColorAt(i, nodePalette[i % nodePalette.length]);
      return {
        angle: (i / nodeCount) * Math.PI * 2,
        radius: 2.35 + (i % 4) * 0.36,
        yBase: -0.3 + ((i % 5) - 2) * 0.42,
        speed: 0.16 + (i % 3) * 0.07,
        scale: 0.55 + (i % 4) * 0.18,
        phase: i * 1.1,
      };
    });
    if (dataNodes.instanceColor) dataNodes.instanceColor.needsUpdate = true;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer drag + hover interaction
    const onPointerDown = (e) => {
      pointerRef.current.dragging = true;
      pointerRef.current.lastX = e.clientX;
      pointerRef.current.lastY = e.clientY;
    };

    const onPointerMove = (e) => {
      const rect = stage.getBoundingClientRect();
      if (rect.width && rect.height) {
        const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
        pointerRef.current.hoverX = Math.max(-1, Math.min(1, nx));
        pointerRef.current.hoverY = Math.max(-1, Math.min(1, ny));
        pointerRef.current.hovering = true;
      }

      if (pointerRef.current.dragging) {
        const dx = e.clientX - pointerRef.current.lastX;
        const dy = e.clientY - pointerRef.current.lastY;
        pointerRef.current.lastX = e.clientX;
        pointerRef.current.lastY = e.clientY;
        pointerRef.current.orbitYaw = THREE.MathUtils.clamp(
          pointerRef.current.orbitYaw + dx * 0.008,
          -1.15,
          1.15
        );
        pointerRef.current.orbitPitch = THREE.MathUtils.clamp(
          pointerRef.current.orbitPitch + dy * 0.006,
          -0.42,
          0.42
        );
      }
    };

    const onPointerUp = () => {
      pointerRef.current.dragging = false;
    };

    const onPointerLeave = () => {
      pointerRef.current.dragging = false;
      pointerRef.current.hovering = false;
      pointerRef.current.hoverX = 0;
      pointerRef.current.hoverY = 0;
    };

    stage.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);
    stage.addEventListener("pointermove", onPointerMove, { passive: true });
    stage.addEventListener("pointerleave", onPointerLeave);

    // WebGL context loss safety
    const onContextLost = (event) => {
      event.preventDefault();
      setWebglReady(false);
    };
    const onContextRestored = () => {
      setWebglReady(true);
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost);
    renderer.domElement.addEventListener(
      "webglcontextrestored",
      onContextRestored
    );

    const gl = renderer.getContext();
    let disposed = false;
    let rafId = 0;
    let resizeRafId = 0;
    let timerId = 0;
    let lastW = width;
    let lastH = height;
    let introProgress = 0;
    const timer = new THREE.Timer();
    timer.connect(document);

    // ResizeObserver for crisp viewport sizing (deferred to rAF to avoid loop notifications)
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const nextW = Math.max(240, Math.round(entry.contentRect.width));
      const nextH = Math.max(240, Math.round(entry.contentRect.height));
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

    function afterDraw(cb) {
      if (disposed) return;
      if (!isSoftwareGl) {
        rafId = requestAnimationFrame(cb);
        return;
      }
      if (gl && typeof gl.fenceSync === "function") {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            timerId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            timerId = window.setTimeout(cb, 80);
          }
        };
        timerId = window.setTimeout(poll, 8);
      } else {
        timerId = window.setTimeout(cb, 90);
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
      const mode = viewModeRef.current;
      const preset = CAMERA_PRESETS[mode] || CAMERA_PRESETS.overview;
      const isExploded = mode === "exploded";
      const isCashflow = mode === "cashflow";

      // Smooth architectural entrance settle
      introProgress = Math.min(1, introProgress + delta * 1.15);
      const easeOut = 1 - Math.pow(1 - introProgress, 3);
      const introDrop = prefersReducedMotion ? 0 : (1 - easeOut) * -0.55;

      // Smooth camera transition between presets
      camera.position.x = THREE.MathUtils.damp(
        camera.position.x,
        preset.pos.x,
        4.2,
        delta
      );
      camera.position.y = THREE.MathUtils.damp(
        camera.position.y,
        preset.pos.y,
        4.2,
        delta
      );
      camera.position.z = THREE.MathUtils.damp(
        camera.position.z,
        preset.pos.z,
        4.2,
        delta
      );
      _camLook.x = THREE.MathUtils.damp(_camLook.x, preset.target.x, 4.5, delta);
      _camLook.y = THREE.MathUtils.damp(_camLook.y, preset.target.y, 4.5, delta);
      _camLook.z = THREE.MathUtils.damp(_camLook.z, preset.target.z, 4.5, delta);
      camera.lookAt(_camLook);

      // Gentle return of manual orbit when not dragging
      if (!pointerRef.current.dragging) {
        pointerRef.current.orbitYaw = THREE.MathUtils.damp(
          pointerRef.current.orbitYaw,
          0,
          1.4,
          delta
        );
        pointerRef.current.orbitPitch = THREE.MathUtils.damp(
          pointerRef.current.orbitPitch,
          0,
          1.4,
          delta
        );
      }

      const idleYaw = prefersReducedMotion ? 0 : Math.sin(elapsed * 0.42) * 0.14;
      const idlePitch = prefersReducedMotion ? 0 : Math.cos(elapsed * 0.36) * 0.03;

      const targetYaw =
        -0.26 +
        idleYaw +
        pointerRef.current.orbitYaw +
        (pointerRef.current.hovering ? pointerRef.current.hoverX * 0.22 : 0);
      const targetPitch =
        0.06 +
        idlePitch +
        pointerRef.current.orbitPitch +
        (pointerRef.current.hovering ? -pointerRef.current.hoverY * 0.12 : 0);

      sculptureRoot.rotation.y = THREE.MathUtils.damp(
        sculptureRoot.rotation.y,
        targetYaw,
        5.0,
        delta
      );
      sculptureRoot.rotation.x = THREE.MathUtils.damp(
        sculptureRoot.rotation.x,
        targetPitch,
        5.0,
        delta
      );
      sculptureRoot.position.y = -0.25 + introDrop;

      // Exploded / Overview / Cashflow layer offsets with exponential damping
      const floatWave = prefersReducedMotion ? 0 : Math.sin(elapsed * 1.25) * 0.06;

      pedestalGroup.position.y = THREE.MathUtils.damp(
        pedestalGroup.position.y,
        isExploded ? -1.22 : -0.92,
        5.2,
        delta
      );

      heroCardGroup.position.y = THREE.MathUtils.damp(
        heroCardGroup.position.y,
        (isExploded ? 1.28 : isCashflow ? 1.15 : 0.72) + floatWave,
        5.2,
        delta
      );
      heroCardGroup.position.z = THREE.MathUtils.damp(
        heroCardGroup.position.z,
        isExploded ? -0.15 : isCashflow ? -0.88 : -0.35,
        5.2,
        delta
      );

      glassCardGroup.position.y = THREE.MathUtils.damp(
        glassCardGroup.position.y,
        (isExploded ? 1.62 : 0.95) - floatWave * 0.75,
        5.2,
        delta
      );
      glassCardGroup.position.z = THREE.MathUtils.damp(
        glassCardGroup.position.z,
        isExploded ? -1.42 : -0.82,
        5.2,
        delta
      );

      barsGroup.position.y = THREE.MathUtils.damp(
        barsGroup.position.y,
        isExploded ? -0.58 : -0.78,
        5.2,
        delta
      );
      barsGroup.position.z = THREE.MathUtils.damp(
        barsGroup.position.z,
        isExploded ? 0.92 : 0.46,
        5.2,
        delta
      );

      ribbonGroup.position.y = THREE.MathUtils.damp(
        ribbonGroup.position.y,
        isExploded ? -0.18 : -0.78,
        5.2,
        delta
      );
      ribbonGroup.position.z = THREE.MathUtils.damp(
        ribbonGroup.position.z,
        isExploded ? 1.12 : 0.46,
        5.2,
        delta
      );

      // Animate 3D cashflow bars smoothly
      for (let i = 0; i < barEntries.length; i++) {
        const entry = barEntries[i];
        const pulse = prefersReducedMotion
          ? 0
          : Math.sin(elapsed * 1.4 + entry.phase) * 0.055;
        const modeScale = isCashflow ? 1.18 : 1.0;
        const targetH = Math.max(0.25, entry.baseHeight * modeScale + pulse);
        entry.mesh.scale.y = THREE.MathUtils.damp(
          entry.mesh.scale.y,
          targetH,
          5.5,
          delta
        );
        entry.cap.position.y = entry.mesh.scale.y + 0.03;
      }

      // Counter-rotate precision gimbal rings
      if (!prefersReducedMotion) {
        outerRing.rotation.z = elapsed * 0.16;
        innerRing.rotation.z = -elapsed * 0.22;
      }
      ringsGroup.scale.setScalar(
        THREE.MathUtils.damp(
          ringsGroup.scale.x,
          isExploded ? 1.16 : 1.0,
          4.8,
          delta
        )
      );

      // Update instanced architectural facets
      for (let i = 0; i < nodeCount; i++) {
        const seed = nodeSeeds[i];
        const a = seed.angle + (prefersReducedMotion ? 0 : elapsed * seed.speed);
        const r = seed.radius * (isExploded ? 1.18 : 1.0);
        const bob = prefersReducedMotion
          ? 0
          : Math.sin(elapsed * 1.3 + seed.phase) * 0.14;
        _dummy.position.set(
          Math.cos(a) * r,
          seed.yBase + bob,
          Math.sin(a) * (r * 0.58)
        );
        _dummy.rotation.set(elapsed * 0.5 + seed.phase, elapsed * 0.7, 0);
        _dummy.scale.setScalar(seed.scale);
        _dummy.updateMatrix();
        dataNodes.setMatrixAt(i, _dummy.matrix);
      }
      dataNodes.instanceMatrix.needsUpdate = true;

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
      stage.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      stage.removeEventListener("pointermove", onPointerMove);
      stage.removeEventListener("pointerleave", onPointerLeave);
      renderer.domElement.removeEventListener(
        "webglcontextlost",
        onContextLost
      );
      renderer.domElement.removeEventListener(
        "webglcontextrestored",
        onContextRestored
      );

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (!webglReady) {
    return (
      <div
        className="ll-hero3d-fallback"
        role="img"
        aria-label={t("a11y.hero3dFallbackLabel")}
      >
        <div className="ll-hero3d-fallback-card">
          <span className="ll-hero3d-fallback-label">
            {t("welcome.cards.vaultLabel")}
          </span>
          <strong>$24,860.40</strong>
          <small>{t("welcome.cards.monthlySavingsPaceSample")}</small>
        </div>
        <div className="ll-hero3d-fallback-bars" aria-hidden="true">
          <span style={{ height: "34%" }} />
          <span style={{ height: "52%" }} />
          <span style={{ height: "46%" }} />
          <span style={{ height: "72%" }} />
          <span style={{ height: "86%" }} />
          <span style={{ height: "100%" }} />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={stageRef}
      className="ll-hero3d-stage"
      aria-label={t("a11y.hero3dLabel")}
    >
      <div ref={mountRef} className="ll-hero3d-canvas" />
    </div>
  );
}
