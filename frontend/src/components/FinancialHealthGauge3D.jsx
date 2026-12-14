import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

function detectSoftwareWebGL() {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") || probe.getContext("webgl");
    if (!gl) return { supported: false, isSoftwareGl: true };
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return {
      supported: true,
      isSoftwareGl: /SwiftShader|llvmpipe|software|mesa offscreen/i.test(gpu),
    };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

export default function FinancialHealthGauge3D({ score, status }) {
  const mountRef = useRef(null);
  const scoreRef = useRef(score);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;

    const { supported, isSoftwareGl } = detectSoftwareWebGL();
    if (!supported) return undefined;

    const width = Math.max(160, mount.clientWidth || 220);
    const height = Math.max(120, mount.clientHeight || 150);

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

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.position = "absolute";
    renderer.domElement.style.inset = "0";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    envScene.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 20);
    camera.position.set(0, 0, 4.0);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x111116, 1.4));
    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.4);
    keyLight.position.set(3, 5, 4);
    scene.add(keyLight);

    const masterGroup = new THREE.Group();
    scene.add(masterGroup);

    // 1. Outer Ring
    const outerRingGeo = new THREE.TorusGeometry(1.0, 0.08, 24, 48);
    const obsidianMat = new THREE.MeshPhysicalMaterial({
      color: 0x1b1b22,
      roughness: 0.28,
      metalness: 0.85,
      clearcoat: 1.0,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, obsidianMat);
    masterGroup.add(outerRing);

    // 2. Glowing Progress Arc Ring
    const arcGeo = new THREE.TorusGeometry(1.0, 0.05, 24, 48);
    const progressMat = new THREE.MeshStandardMaterial({
      color: 0x10d990,
      emissive: 0x10d990,
      emissiveIntensity: 0.8,
      roughness: 0.2,
      metalness: 0.5,
    });
    const progressRing = new THREE.Mesh(arcGeo, progressMat);
    masterGroup.add(progressRing);

    // 3. Floating Core Gem
    const coreGeo = new THREE.IcosahedronGeometry(0.48, 2);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0xff8a4c,
      emissive: 0xff5226,
      emissiveIntensity: 0.65,
      roughness: 0.12,
      metalness: 0.85,
      transmission: 0.45,
      thickness: 1.2,
      ior: 2.2,
    });
    const coreGem = new THREE.Mesh(coreGeo, coreMat);
    masterGroup.add(coreGem);

    // 4. Orbiting Satellites
    const satelliteCount = 4;
    const satelliteGroup = new THREE.Group();
    masterGroup.add(satelliteGroup);

    const satGeo = new THREE.OctahedronGeometry(0.06, 0);
    const satMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xfacc15,
      emissiveIntensity: 0.9,
      metalness: 0.9,
      roughness: 0.1,
    });
    const satellites = [];
    for (let i = 0; i < satelliteCount; i++) {
      const mesh = new THREE.Mesh(satGeo, satMat);
      const angle = (i / satelliteCount) * Math.PI * 2;
      satellites.push({ mesh, angle, speed: 0.9 + (i % 2) * 0.4, radius: 1.35 });
      satelliteGroup.add(mesh);
    }

    let disposed = false;
    let rafId = 0;
    let resizeRafId = 0;
    let lastW = width;
    let lastH = height;
    const timer = new THREE.Timer();
    timer.connect(document);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const w = Math.max(160, Math.round(entry.contentRect.width));
      const h = Math.max(120, Math.round(entry.contentRect.height));
      if (w === lastW && h === lastH) return;
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        if (disposed) return;
        lastW = w;
        lastH = h;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      });
    });
    resizeObserver.observe(mount);

    function tick() {
      if (disposed) return;
      timer.update();
      const delta = Math.min(timer.getDelta(), 0.05);
      const elapsed = timer.getElapsed();

      const s = scoreRef.current;
      const targetScore = s === null || s === undefined ? 75 : Math.max(0, Math.min(100, Number(s)));
      const targetScale = 0.4 + (targetScore / 100) * 0.55;

      masterGroup.rotation.y = elapsed * 0.45;
      masterGroup.rotation.z = Math.sin(elapsed * 0.6) * 0.15;
      coreGem.rotation.x = elapsed * 0.7;
      coreGem.rotation.y = elapsed * 0.9;

      const scalePulse = 1 + Math.sin(elapsed * 2.5) * 0.05;
      coreGem.scale.setScalar(targetScale * scalePulse);

      satellites.forEach((sat) => {
        sat.angle += delta * sat.speed;
        sat.mesh.position.set(
          Math.cos(sat.angle) * sat.radius,
          Math.sin(sat.angle * 1.5) * 0.25,
          Math.sin(sat.angle) * sat.radius
        );
      });

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(resizeRafId);
      timer.dispose();
      resizeObserver.disconnect();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  const numericScore = score === null || score === undefined ? "--" : Math.max(0, Math.min(100, Number(score)));

  return (
    <div className="bento-gauge-wrap-3d">
      <div ref={mountRef} className="bento-gauge-3d-canvas" />
      <div className="bento-gauge-readout-compact">
        <strong className="ll-tabular">
          {numericScore}
          {score !== null && <span>/100</span>}
        </strong>
        <p>{status}</p>
      </div>
    </div>
  );
}
