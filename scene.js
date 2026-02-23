// ═══════════════════════════════════════════════════════════════
// Siyada Voice Agent — Audio-Reactive 3D Scene
// Three.js v0.160.0 via importmap
// ═══════════════════════════════════════════════════════════════

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// ── Audio Helpers ────────────────────────────────────────────
function computeEnergy(freqData) {
  if (!freqData || freqData.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < freqData.length; i++) sum += freqData[i];
  return (sum / freqData.length) / 255;
}

function computeBandEnergy(freqData, startRatio, endRatio) {
  if (!freqData || freqData.length === 0) return 0;
  const start = Math.floor(startRatio * freqData.length);
  const end = Math.floor(endRatio * freqData.length);
  if (end <= start) return 0;
  let sum = 0;
  for (let i = start; i < end; i++) sum += freqData[i];
  return (sum / (end - start)) / 255;
}

// ── Main Export ──────────────────────────────────────────────
export function initVoiceScene(canvas) {
  if (!canvas) return null;

  // ── Config ─────────────────────────────────────────────────
  const BG_COLOR = 0x040609;
  const COLORS = {
    emerald: new THREE.Color(0x10b981),
    cyan: new THREE.Color(0x06b6d4),
    purple: new THREE.Color(0xa855f7),
  };
  const isMobile = window.innerWidth < 768;
  const BLOOM_ENABLED = !isMobile;
  const NODE_COUNT = isMobile ? 20 : 50;
  const PARTICLE_COUNT = isMobile ? 80 : 150;
  const RING_PARTICLE_COUNT = isMobile ? 60 : 120;

  // ── State ──────────────────────────────────────────────────
  let mouse = { x: 0, y: 0 };
  let animationId = null;
  let disposed = false;
  let isVisible = true;

  // Audio data: updated externally via updateAudioData()
  let outputFreq = null;  // agent voice
  let inputFreq = null;   // user mic
  // Smoothed values
  let smoothEnergy = 0;
  let smoothBass = 0;
  let smoothMid = 0;
  let smoothHigh = 0;

  // ── Renderer ───────────────────────────────────────────────
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
  } catch (e) {
    console.error('WebGL not supported:', e);
    return null;
  }

  renderer.setSize(canvas.clientWidth, canvas.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(BG_COLOR, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  // ── Scene & Camera ─────────────────────────────────────────
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG_COLOR);
  scene.fog = new THREE.FogExp2(BG_COLOR, 0.02);

  const camera = new THREE.PerspectiveCamera(
    60,
    canvas.clientWidth / canvas.clientHeight,
    0.1,
    100
  );
  camera.position.set(0, 1, 18);

  // ── Post-Processing ────────────────────────────────────────
  let composer = null;
  if (BLOOM_ENABLED) {
    try {
      composer = new EffectComposer(renderer);
      composer.addPass(new RenderPass(scene, camera));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(canvas.clientWidth, canvas.clientHeight),
        1.0, 0.5, 0.15
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    } catch (e) {
      console.warn('Post-processing failed:', e);
      composer = null;
    }
  }

  // ── Lights ─────────────────────────────────────────────────
  scene.add(new THREE.AmbientLight(0x111122, 0.5));

  const emeraldLight = new THREE.PointLight(0x10b981, 1.5, 30);
  emeraldLight.position.set(5, 5, 5);
  scene.add(emeraldLight);

  const cyanLight = new THREE.PointLight(0x06b6d4, 1.0, 25);
  cyanLight.position.set(-5, -3, 8);
  scene.add(cyanLight);

  const purpleLight = new THREE.PointLight(0xa855f7, 0.8, 20);
  purpleLight.position.set(0, 6, -5);
  scene.add(purpleLight);

  // ═════════════════════════════════════════════════════════════
  // Layer 1: Central Orb
  // ═════════════════════════════════════════════════════════════
  const orbSegments = isMobile ? 48 : 64;
  const orbGeometry = new THREE.SphereGeometry(3, orbSegments, orbSegments);
  const orbMaterial = new THREE.MeshPhongMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 0.15,
    transparent: true,
    opacity: 0.25,
    wireframe: true,
    depthWrite: false,
  });
  const orb = new THREE.Mesh(orbGeometry, orbMaterial);
  scene.add(orb);

  // Store original positions (MEMORY.md lesson)
  const orbPositions = orbGeometry.attributes.position;
  const orbOriginal = new Float32Array(orbPositions.array.length);
  orbOriginal.set(orbPositions.array);

  // Inner orb solid core
  const coreGeometry = new THREE.SphereGeometry(1.5, 32, 32);
  const coreMaterial = new THREE.MeshPhongMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 0.4,
    transparent: true,
    opacity: 0.15,
  });
  const core = new THREE.Mesh(coreGeometry, coreMaterial);
  scene.add(core);

  // ═════════════════════════════════════════════════════════════
  // Layer 2: Particle Rings (bass / mid / high)
  // ═════════════════════════════════════════════════════════════
  const rings = [];
  const ringConfigs = [
    { radius: 5, color: COLORS.emerald, band: 'bass' },
    { radius: 6.5, color: COLORS.cyan, band: 'mid' },
    { radius: 8, color: COLORS.purple, band: 'high' },
  ];

  ringConfigs.forEach((cfg) => {
    const positions = new Float32Array(RING_PARTICLE_COUNT * 3);
    const basePositions = new Float32Array(RING_PARTICLE_COUNT * 3);

    for (let i = 0; i < RING_PARTICLE_COUNT; i++) {
      const angle = (i / RING_PARTICLE_COUNT) * Math.PI * 2;
      const x = Math.cos(angle) * cfg.radius;
      const y = (Math.random() - 0.5) * 0.3;
      const z = Math.sin(angle) * cfg.radius;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      basePositions[i * 3] = x;
      basePositions[i * 3 + 1] = y;
      basePositions[i * 3 + 2] = z;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const material = new THREE.PointsMaterial({
      size: isMobile ? 0.06 : 0.08,
      color: cfg.color,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

    rings.push({ points, geometry, material, basePositions, band: cfg.band, radius: cfg.radius });
  });

  // ═════════════════════════════════════════════════════════════
  // Layer 3: Neural Network (floating nodes + connections)
  // ═════════════════════════════════════════════════════════════
  const nodeGeometry = new THREE.SphereGeometry(0.1, 12, 12);
  const nodes = [];

  for (let i = 0; i < NODE_COUNT; i++) {
    const color = [COLORS.emerald, COLORS.cyan, COLORS.purple][i % 3];
    const material = new THREE.MeshBasicMaterial({ color: color.clone() });
    const mesh = new THREE.Mesh(nodeGeometry, material);

    const spread = 20;
    const x = THREE.MathUtils.randFloatSpread(spread);
    const y = THREE.MathUtils.randFloatSpread(14);
    const z = THREE.MathUtils.randFloatSpread(12);
    mesh.position.set(x, y, z);
    scene.add(mesh);

    nodes.push({
      mesh,
      basePosition: new THREE.Vector3(x, y, z),
      phase: Math.random() * Math.PI * 2,
      speed: 0.15 + Math.random() * 0.3,
      amplitude: 0.3 + Math.random() * 0.5,
    });
  }

  // Connection lines
  const connectionGroup = new THREE.Group();
  scene.add(connectionGroup);

  const CONNECTION_DISTANCE = 6;
  const lineMaterial = new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.06,
    depthWrite: false,
  });

  let frameCount = 0;

  function updateConnections(energy) {
    while (connectionGroup.children.length > 0) {
      const child = connectionGroup.children[0];
      if (child.geometry) child.geometry.dispose();
      connectionGroup.remove(child);
    }

    const dynamicDist = CONNECTION_DISTANCE + energy * 4;

    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dist = nodes[i].mesh.position.distanceTo(nodes[j].mesh.position);
        if (dist < dynamicDist) {
          const geometry = new THREE.BufferGeometry().setFromPoints([
            nodes[i].mesh.position.clone(),
            nodes[j].mesh.position.clone(),
          ]);
          const line = new THREE.Line(geometry, lineMaterial);
          line.frustumCulled = false;
          connectionGroup.add(line);
        }
      }
    }
  }

  updateConnections(0);

  // ═════════════════════════════════════════════════════════════
  // Layer 4: Background Particles
  // ═════════════════════════════════════════════════════════════
  const bgPositions = new Float32Array(PARTICLE_COUNT * 3);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const radius = 12 + Math.random() * 30;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    bgPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    bgPositions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
    bgPositions[i * 3 + 2] = radius * Math.cos(phi);
  }

  const bgParticleGeometry = new THREE.BufferGeometry();
  bgParticleGeometry.setAttribute('position', new THREE.BufferAttribute(bgPositions, 3));

  const bgParticleMaterial = new THREE.PointsMaterial({
    size: 0.06,
    color: 0xffffff,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
  });

  const bgParticles = new THREE.Points(bgParticleGeometry, bgParticleMaterial);
  scene.add(bgParticles);

  // ═════════════════════════════════════════════════════════════
  // Layer 5: Ground Grid
  // ═════════════════════════════════════════════════════════════
  const gridSize = 40;
  const gridDivisions = isMobile ? 20 : 40;
  const gridHelper = new THREE.GridHelper(gridSize, gridDivisions, 0x10b981, 0x10b981);
  gridHelper.position.y = -8;
  gridHelper.material.transparent = true;
  gridHelper.material.opacity = 0.06;
  gridHelper.material.depthWrite = false;
  scene.add(gridHelper);

  // ── Mouse Parallax ─────────────────────────────────────────
  const targetCameraPos = { x: 0, y: 1 };

  function onMouseMove(event) {
    mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
    targetCameraPos.x = mouse.x * 2;
    targetCameraPos.y = 1 + mouse.y * 1;
  }

  function onTouchMove(event) {
    if (event.touches.length > 0) {
      const touch = event.touches[0];
      mouse.x = (touch.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(touch.clientY / window.innerHeight) * 2 + 1;
      targetCameraPos.x = mouse.x * 2;
      targetCameraPos.y = 1 + mouse.y * 1;
    }
  }

  window.addEventListener('mousemove', onMouseMove, { passive: true });
  window.addEventListener('touchmove', onTouchMove, { passive: true });

  // ── Resize ─────────────────────────────────────────────────
  function onResize() {
    if (disposed) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === 0 || h === 0) return;

    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    if (composer) composer.setSize(w, h);
  }

  window.addEventListener('resize', onResize, { passive: true });

  // ── Animation Loop ─────────────────────────────────────────
  const clock = new THREE.Clock();

  function animate() {
    if (disposed) return;
    animationId = requestAnimationFrame(animate);
    if (!isVisible) return;

    const elapsed = clock.getElapsedTime();
    frameCount++;

    // Compute smoothed audio values
    const rawEnergy = computeEnergy(outputFreq);
    const rawBass = computeBandEnergy(outputFreq, 0, 0.15);
    const rawMid = computeBandEnergy(outputFreq, 0.15, 0.5);
    const rawHigh = computeBandEnergy(outputFreq, 0.5, 1.0);

    const lerpFactor = 0.12;
    smoothEnergy += (rawEnergy - smoothEnergy) * lerpFactor;
    smoothBass += (rawBass - smoothBass) * lerpFactor;
    smoothMid += (rawMid - smoothMid) * lerpFactor;
    smoothHigh += (rawHigh - smoothHigh) * lerpFactor;

    // ── Layer 1: Orb displacement ──────────────────────────
    const displacementScale = 0.3 + smoothEnergy * 2.5;
    const breathe = Math.sin(elapsed * 0.8) * 0.08;
    const posArray = orbPositions.array;

    for (let i = 0; i < orbOriginal.length; i += 3) {
      const ox = orbOriginal[i];
      const oy = orbOriginal[i + 1];
      const oz = orbOriginal[i + 2];

      const len = Math.sqrt(ox * ox + oy * oy + oz * oz);
      if (len === 0) continue;
      const nx = ox / len;
      const ny = oy / len;
      const nz = oz / len;

      // Frequency-based noise
      const noise = Math.sin(ox * 3 + elapsed * 2) *
                    Math.cos(oy * 3 + elapsed * 1.5) *
                    Math.sin(oz * 3 + elapsed * 1.8);

      const displacement = (noise * displacementScale + breathe) * 0.3;

      posArray[i] = ox + nx * displacement;
      posArray[i + 1] = oy + ny * displacement;
      posArray[i + 2] = oz + nz * displacement;
    }

    orbPositions.needsUpdate = true;

    // Orb emissive intensity
    orbMaterial.emissiveIntensity = 0.15 + smoothEnergy * 0.6;
    orbMaterial.opacity = 0.2 + smoothEnergy * 0.3;
    coreMaterial.emissiveIntensity = 0.4 + smoothEnergy * 1.2;
    coreMaterial.opacity = 0.1 + smoothEnergy * 0.25;

    // Orb slow rotation
    orb.rotation.y += 0.003 + smoothEnergy * 0.01;
    orb.rotation.x += 0.001;
    core.rotation.y -= 0.002;

    // ── Layer 2: Ring pulses ───────────────────────────────
    const bandValues = { bass: smoothBass, mid: smoothMid, high: smoothHigh };

    rings.forEach((ring) => {
      const bandVal = bandValues[ring.band];
      const positions = ring.geometry.attributes.position.array;
      const base = ring.basePositions;

      for (let i = 0; i < RING_PARTICLE_COUNT; i++) {
        const bx = base[i * 3];
        const bz = base[i * 3 + 2];
        const len = Math.sqrt(bx * bx + bz * bz);
        if (len === 0) continue;

        const expansion = 1 + bandVal * 0.5;
        const wave = Math.sin(elapsed * 2 + i * 0.15) * 0.15;

        positions[i * 3] = (bx / len) * (ring.radius * expansion + wave);
        positions[i * 3 + 1] = base[i * 3 + 1] + Math.sin(elapsed + i * 0.1) * (0.1 + bandVal * 0.4);
        positions[i * 3 + 2] = (bz / len) * (ring.radius * expansion + wave);
      }

      ring.geometry.attributes.position.needsUpdate = true;
      ring.material.opacity = 0.4 + bandVal * 0.6;
      ring.material.size = (isMobile ? 0.06 : 0.08) + bandVal * 0.12;

      ring.points.rotation.y += 0.002 + bandVal * 0.005;
    });

    // ── Layer 3: Neural network ────────────────────────────
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const t = elapsed * node.speed + node.phase;
      node.mesh.position.x = node.basePosition.x + Math.sin(t) * node.amplitude;
      node.mesh.position.y = node.basePosition.y + Math.cos(t * 0.7) * node.amplitude * 0.6;
      node.mesh.position.z = node.basePosition.z + Math.sin(t * 0.5) * node.amplitude * 0.4;

      // Scale nodes with energy
      const s = 1 + smoothEnergy * 2;
      node.mesh.scale.setScalar(s);
    }

    // Update connections every 4 frames
    if (frameCount % 4 === 0) {
      updateConnections(smoothEnergy);
    }

    lineMaterial.opacity = 0.04 + smoothEnergy * 0.12;

    // ── Layer 4: Background particles ──────────────────────
    bgParticles.rotation.y += 0.0002 + smoothEnergy * 0.001;
    bgParticles.rotation.x += 0.0001;
    bgParticleMaterial.opacity = 0.3 + smoothEnergy * 0.4;

    // ── Layer 5: Ground grid ───────────────────────────────
    gridHelper.material.opacity = 0.04 + smoothBass * 0.12;

    // ── Dynamic lights ─────────────────────────────────────
    emeraldLight.intensity = 1.5 + smoothBass * 3;
    cyanLight.intensity = 1.0 + smoothMid * 2.5;
    purpleLight.intensity = 0.8 + smoothHigh * 2;

    // ── Camera parallax ────────────────────────────────────
    camera.position.x += (targetCameraPos.x - camera.position.x) * 0.03;
    camera.position.y += (targetCameraPos.y - camera.position.y) * 0.03;
    camera.lookAt(0, 0, 0);

    // ── Render ─────────────────────────────────────────────
    if (composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  }

  // ── Visibility API ─────────────────────────────────────────
  function onVisibilityChange() {
    if (disposed) return;
    if (document.hidden) {
      isVisible = false;
      if (animationId) {
        cancelAnimationFrame(animationId);
        animationId = null;
      }
      clock.stop();
    } else {
      isVisible = true;
      clock.start();
      if (!animationId) animate();
    }
  }

  document.addEventListener('visibilitychange', onVisibilityChange);

  // ── Start ──────────────────────────────────────────────────
  animate();

  // ── Public API ─────────────────────────────────────────────
  return {
    updateAudioData(output, input) {
      outputFreq = output;
      inputFreq = input;
    },

    cleanup() {
      disposed = true;

      if (animationId) {
        cancelAnimationFrame(animationId);
        animationId = null;
      }

      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);

      // Dispose connection lines
      while (connectionGroup.children.length > 0) {
        const child = connectionGroup.children[0];
        if (child.geometry) child.geometry.dispose();
        connectionGroup.remove(child);
      }
      lineMaterial.dispose();

      // Dispose nodes
      nodes.forEach((n) => n.mesh.material.dispose());
      nodeGeometry.dispose();

      // Dispose rings
      rings.forEach((r) => {
        r.geometry.dispose();
        r.material.dispose();
      });

      // Dispose orb
      orbGeometry.dispose();
      orbMaterial.dispose();
      coreGeometry.dispose();
      coreMaterial.dispose();

      // Dispose particles & grid
      bgParticleGeometry.dispose();
      bgParticleMaterial.dispose();
      gridHelper.material.dispose();
      gridHelper.geometry.dispose();

      // Dispose composer
      if (composer) {
        composer.renderTarget1.dispose();
        composer.renderTarget2.dispose();
      }

      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
