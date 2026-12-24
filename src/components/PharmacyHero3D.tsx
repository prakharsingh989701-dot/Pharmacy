import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Box, Image as ImageIcon, RotateCcw } from 'lucide-react';
import { PHARMACY_HERO_URL } from '../data/defaultData';
import { useI18n } from '../i18n/I18nContext';

interface PharmacyHero3DProps {
  pharmacyName: string;
  operatingHours: string;
  contactPhone: string;
}

// Reusable module-scoped math helpers to avoid GC in the render loop
const _dummy = new THREE.Object3D();
const _targetColor = new THREE.Color();

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(11, 79, 138, 0.26)');
  grad.addColorStop(0.45, 'rgba(11, 79, 138, 0.1)');
  grad.addColorStop(1, 'rgba(11, 79, 138, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVialLabelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F6F8FB';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle horizontal clinical stripe
  ctx.fillStyle = '#0B4F8A';
  ctx.fillRect(0, 0, 512, 42);
  ctx.fillStyle = '#0F766E';
  ctx.fillRect(0, 42, 512, 10);

  // Minimal medical cross mark
  ctx.fillStyle = '#0B4F8A';
  ctx.fillRect(36, 92, 14, 44);
  ctx.fillRect(21, 107, 44, 14);

  // Clean technical line bars representing label copy
  ctx.fillStyle = '#0B1B2B';
  ctx.fillRect(88, 96, 210, 12);
  ctx.fillStyle = '#4B6075';
  ctx.fillRect(88, 120, 150, 7);
  ctx.fillRect(88, 138, 180, 7);

  ctx.fillStyle = '#D7E1EC';
  ctx.fillRect(24, 182, 464, 2);
  ctx.fillStyle = '#4B6075';
  ctx.fillRect(24, 200, 120, 6);
  ctx.fillRect(356, 200, 132, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function PharmacyHero3D({
  pharmacyName,
  operatingHours,
  contactPhone,
}: PharmacyHero3DProps) {
  const { dict } = useI18n();
  const mountRef = useRef<HTMLDivElement>(null);
  const [viewMode, setViewMode] = useState<'3d' | 'photo'>('3d');
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const resetRotationRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (viewMode !== '3d') return;
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Detect software WebGL strictly for rendering cost
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 320);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#EAF0F6', 8.5, 18);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.set(0, 0.45, 7.6);

    // Studio RoomEnvironment reflection map
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // Balanced 3-point warm/cool studio lighting
    const hemiLight = new THREE.HemisphereLight('#EBF3FA', '#C0CEDC', 0.98);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF7EC', 2.4);
    keyLight.position.set(5, 7, 6);
    keyLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      keyLight.shadow.camera.left = -4;
      keyLight.shadow.camera.right = 4;
      keyLight.shadow.camera.top = 4;
      keyLight.shadow.camera.bottom = -4;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#5EEAD4', 1.45);
    rimLight.position.set(-5, 3, -5);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight('#FFFFFF', 0.72);
    fillLight.position.set(-4, -2, 4);
    scene.add(fillLight);

    // Track disposable resources
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      textures.push(t);
      return t;
    };

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Shared PBR materials with Swiss Clinical Sapphire + Platinum contrast
    const tealLacquerMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#0B4F8A',
        roughness: 0.14,
        metalness: 0.1,
        clearcoat: 1.0,
        clearcoatRoughness: 0.07,
      })
    );

    const pearlCeramicMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#F8FAFC',
        roughness: 0.22,
        metalness: 0.02,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
      })
    );

    const brushedSilverMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#D2DCE6',
        metalness: 0.94,
        roughness: 0.2,
        anisotropy: 0.75,
      })
    );

    const champagneGoldMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#0F766E',
        metalness: 0.65,
        roughness: 0.22,
        clearcoat: 0.8,
      })
    );

    const glassShellMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#DCEEFB',
        metalness: 0,
        roughness: 0.05,
        transmission: isSoftwareGl ? 0 : 0.88,
        transparent: true,
        opacity: isSoftwareGl ? 0.36 : 1,
        ior: 1.52,
        thickness: 0.9,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );

    const amberGlassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#0E7490',
        metalness: 0,
        roughness: 0.1,
        transmission: isSoftwareGl ? 0 : 0.72,
        transparent: true,
        opacity: isSoftwareGl ? 0.52 : 1,
        ior: 1.48,
        thickness: 0.6,
        clearcoat: 0.95,
        depthWrite: false,
      })
    );

    // Master hero assembly
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    // Soft grounded radial shadow beneath the floating assembly
    const shadowTex = trackTex(createContactShadowTexture());
    const shadowPlane = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(5.6, 5.6)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.8,
        })
      )
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -2.05;
    stageGroup.add(shadowPlane);

    // --- 1. Composite Two-Tone Hero Pharmaceutical Capsule (centerpiece) ---
    const capsuleGroup = new THREE.Group();
    capsuleGroup.position.set(-0.25, 0.22, 0.35);
    capsuleGroup.rotation.set(0.24, -0.35, -0.58);
    stageGroup.add(capsuleGroup);

    const capRadius = 0.72;
    const capBodyLen = 1.05;

    // Top opaque clinical-teal dome + barrel
    const tealBarrel = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(capRadius, capRadius, capBodyLen, 48)),
      tealLacquerMat
    );
    tealBarrel.position.y = capBodyLen / 2;
    tealBarrel.castShadow = !isSoftwareGl;
    capsuleGroup.add(tealBarrel);

    const tealDome = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(capRadius, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2)),
      tealLacquerMat
    );
    tealDome.position.y = capBodyLen;
    tealDome.castShadow = !isSoftwareGl;
    capsuleGroup.add(tealDome);

    // Precision metallic collar band at the seam
    const seamCollar = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(capRadius + 0.015, 0.055, 24, 64)),
      brushedSilverMat
    );
    seamCollar.rotation.x = Math.PI / 2;
    capsuleGroup.add(seamCollar);

    const innerTrimRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(capRadius - 0.01, 0.025, 16, 64)),
      champagneGoldMat
    );
    innerTrimRing.rotation.x = Math.PI / 2;
    innerTrimRing.position.y = -0.075;
    capsuleGroup.add(innerTrimRing);

    // Lower crystal-clear glass shell housing micro-granules
    const glassBarrel = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(capRadius - 0.02, capRadius - 0.02, capBodyLen, 48)),
      glassShellMat
    );
    glassBarrel.position.y = -capBodyLen / 2;
    glassBarrel.renderOrder = 3;
    capsuleGroup.add(glassBarrel);

    const glassDome = new THREE.Mesh(
      trackGeo(
        new THREE.SphereGeometry(capRadius - 0.02, 48, 24, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)
      ),
      glassShellMat
    );
    glassDome.position.y = -capBodyLen;
    glassDome.renderOrder = 3;
    capsuleGroup.add(glassDome);

    // Instanced micro-beads inside the transparent capsule chamber
    const pelletCount = 58;
    const pelletGeo = trackGeo(new THREE.SphereGeometry(0.115, 16, 16));
    const pelletMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#FFFFFF',
        roughness: 0.28,
        metalness: 0.05,
        clearcoat: 0.6,
      })
    );
    const pellets = new THREE.InstancedMesh(pelletGeo, pelletMat, pelletCount);
    const palette = ['#0B4F8A', '#0F766E', '#EBF3FA', '#38BDF8', '#5EEAD4'];
    for (let i = 0; i < pelletCount; i++) {
      // Deterministic golden-angle packing inside bottom dome & barrel
      const t = (i + 0.5) / pelletCount;
      const angle = i * 2.3999632;
      const yPos = -0.18 - t * 1.25;
      const maxR = yPos < -capBodyLen ? Math.sqrt(Math.max(0.02, (capRadius - 0.16) ** 2 - (yPos + capBodyLen) ** 2)) : capRadius - 0.18;
      const r = maxR * Math.sqrt((i % 7) / 6.5) * 0.92;
      _dummy.position.set(Math.cos(angle) * r, yPos, Math.sin(angle) * r);
      const s = 0.78 + ((i * 37) % 10) * 0.04;
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      pellets.setMatrixAt(i, _dummy.matrix);
      _targetColor.set(palette[i % palette.length]);
      pellets.setColorAt(i, _targetColor);
    }
    pellets.instanceMatrix.needsUpdate = true;
    if (pellets.instanceColor) pellets.instanceColor.needsUpdate = true;
    pellets.computeBoundingSphere();
    pellets.renderOrder = 1;
    capsuleGroup.add(pellets);

    // --- 2. Extruded Beveled Medical Cross Emblem ---
    const crossGroup = new THREE.Group();
    crossGroup.position.set(1.55, 1.05, -0.85);
    crossGroup.rotation.set(0.18, -0.45, 0.22);
    stageGroup.add(crossGroup);

    const arm = 0.28;
    const ext = 0.74;
    const crossShape = new THREE.Shape();
    crossShape.moveTo(-arm, ext);
    crossShape.lineTo(arm, ext);
    crossShape.lineTo(arm, arm);
    crossShape.lineTo(ext, arm);
    crossShape.lineTo(ext, -arm);
    crossShape.lineTo(arm, -arm);
    crossShape.lineTo(arm, -ext);
    crossShape.lineTo(-arm, -ext);
    crossShape.lineTo(-arm, -arm);
    crossShape.lineTo(-ext, -arm);
    crossShape.lineTo(-ext, arm);
    crossShape.lineTo(-arm, arm);
    crossShape.closePath();

    const crossGeo = trackGeo(
      new THREE.ExtrudeGeometry(crossShape, {
        depth: 0.24,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.055,
        bevelSegments: 5,
      })
    );
    crossGeo.center();
    const crossMesh = new THREE.Mesh(crossGeo, pearlCeramicMat);
    crossMesh.castShadow = !isSoftwareGl;
    crossGroup.add(crossMesh);

    const crossRimRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.96, 0.032, 16, 64)),
      champagneGoldMat
    );
    crossGroup.add(crossRimRing);

    // --- 3. Lathe-Turned Glass Medicine Vial (bottom right anchor) ---
    const vialGroup = new THREE.Group();
    vialGroup.position.set(1.52, -0.78, 0.15);
    vialGroup.rotation.set(0.08, -0.55, 0.12);
    stageGroup.add(vialGroup);

    const vialPoints = [
      new THREE.Vector2(0.01, -0.75),
      new THREE.Vector2(0.46, -0.75),
      new THREE.Vector2(0.5, -0.68),
      new THREE.Vector2(0.5, 0.22),
      new THREE.Vector2(0.46, 0.34),
      new THREE.Vector2(0.28, 0.45),
      new THREE.Vector2(0.28, 0.65),
      new THREE.Vector2(0.32, 0.68),
      new THREE.Vector2(0.32, 0.75),
      new THREE.Vector2(0.24, 0.75),
    ];
    const vialGeo = trackGeo(new THREE.LatheGeometry(vialPoints, 48));
    const vialMesh = new THREE.Mesh(vialGeo, amberGlassMat);
    vialMesh.renderOrder = 2;
    vialGroup.add(vialMesh);

    // Procedural label band around vial
    const labelTex = trackTex(createVialLabelTexture());
    labelTex.anisotropy = maxAniso;
    const vialLabel = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.506, 0.506, 0.62, 48, 1, true, -Math.PI * 0.7, Math.PI * 1.4)),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: labelTex,
          roughness: 0.65,
          metalness: 0.0,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      )
    );
    vialLabel.position.y = -0.22;
    vialGroup.add(vialLabel);

    // Metallic crimp seal & cap
    const vialCrimp = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.335, 0.335, 0.17, 40)),
      brushedSilverMat
    );
    vialCrimp.position.y = 0.74;
    vialGroup.add(vialCrimp);

    const vialCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.29, 0.31, 0.09, 36)),
      tealLacquerMat
    );
    vialCap.position.y = 0.85;
    vialGroup.add(vialCap);

    // --- 4. Delicate Orbital Rings & Floating Clinical Nodes ---
    const orbitGroup = new THREE.Group();
    orbitGroup.rotation.set(0.32, 0.25, -0.28);
    stageGroup.add(orbitGroup);

    const ringPrimary = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(2.35, 0.014, 16, 120)),
      brushedSilverMat
    );
    ringPrimary.rotation.x = Math.PI * 0.44;
    orbitGroup.add(ringPrimary);

    const ringSecondary = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(2.75, 0.009, 12, 120)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: '#0F4C5C',
          roughness: 0.4,
          metalness: 0.4,
          transparent: true,
          opacity: 0.35,
        })
      )
    );
    ringSecondary.rotation.set(Math.PI * 0.56, 0.42, 0);
    orbitGroup.add(ringSecondary);

    // Floating ceramic accent tablets/spheres along the orbit
    const nodeGeo = trackGeo(new THREE.SphereGeometry(0.11, 24, 24));
    const floatingNodes: Array<{ mesh: THREE.Mesh; radius: number; angle: number; yOff: number; speed: number }> = [];
    const nodeConfigs = [
      { radius: 2.35, angle: 0.3, yOff: 0.4, speed: 0.25, mat: tealLacquerMat, scale: 1.1 },
      { radius: 2.35, angle: 2.4, yOff: -0.35, speed: 0.25, mat: pearlCeramicMat, scale: 0.9 },
      { radius: 2.75, angle: 4.1, yOff: 0.6, speed: -0.18, mat: champagneGoldMat, scale: 0.72 },
      { radius: 2.1, angle: 5.2, yOff: -0.85, speed: 0.2, mat: brushedSilverMat, scale: 0.65 },
    ];
    nodeConfigs.forEach((cfg) => {
      const m = new THREE.Mesh(nodeGeo, cfg.mat);
      m.scale.setScalar(cfg.scale);
      orbitGroup.add(m);
      floatingNodes.push({
        mesh: m,
        radius: cfg.radius,
        angle: cfg.angle,
        yOff: cfg.yOff,
        speed: cfg.speed,
      });
    });

    // Subtle pointer drag + parallax state
    let pointerX = 0;
    let pointerY = 0;
    let isDragging = false;
    let lastClientX = 0;
    let lastClientY = 0;
    let dragRotY = 0;
    let dragRotX = 0;

    resetRotationRef.current = () => {
      dragRotX = 0;
      dragRotY = 0;
    };

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      if (isDragging) {
        dragRotY += (e.clientX - lastClientX) * 0.009;
        dragRotX = THREE.MathUtils.clamp(dragRotX + (e.clientY - lastClientY) * 0.006, -0.55, 0.55);
        lastClientX = e.clientX;
        lastClientY = e.clientY;
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      isDragging = false;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
    };
    const onPointerLeave = () => {
      if (!isDragging) {
        pointerX = 0;
        pointerY = 0;
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 200);
        const h = Math.max(entry.contentRect.height, 260);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (sync && state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    // Track subtle scroll offset so 3D assembly gently responds as the user scrolls past the hero
    let scrollFactor = 0;
    const onScroll = () => {
      const vh = window.innerHeight || 800;
      scrollFactor = Math.min(Math.max(window.scrollY / vh, 0), 1.4);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (!prefersReducedMotion) {
        elapsed += delta;
      }

      // Smooth exponential damping for interactive tilt + drag + scroll choreography
      const targetRotY = dragRotY + pointerX * 0.28 + Math.sin(elapsed * 0.4) * 0.14 + scrollFactor * 0.85;
      const targetRotX = dragRotX + pointerY * 0.16 + Math.cos(elapsed * 0.35) * 0.04 + scrollFactor * 0.18;
      stageGroup.rotation.y = THREE.MathUtils.damp(stageGroup.rotation.y, targetRotY, 4.5, delta);
      stageGroup.rotation.x = THREE.MathUtils.damp(stageGroup.rotation.x, targetRotX, 4.5, delta);

      // Gentle alive floating choreography
      capsuleGroup.position.y = 0.22 + Math.sin(elapsed * 1.15) * 0.14 - scrollFactor * 0.28;
      capsuleGroup.rotation.y = -0.35 + Math.sin(elapsed * 0.55) * 0.22;
      capsuleGroup.rotation.z = -0.58 + scrollFactor * 0.32;

      crossGroup.position.y = 1.05 + Math.sin(elapsed * 0.9 + 1.4) * 0.12 + scrollFactor * 0.2;
      crossGroup.rotation.z = 0.22 + elapsed * 0.16;

      vialGroup.position.y = -0.78 + Math.cos(elapsed * 1.05 + 0.7) * 0.1 + scrollFactor * 0.16;
      vialGroup.rotation.y = -0.55 + Math.sin(elapsed * 0.45) * 0.18;

      floatingNodes.forEach((node) => {
        const a = node.angle + elapsed * node.speed;
        node.mesh.position.set(
          Math.cos(a) * node.radius,
          Math.sin(a * 1.5) * 0.3 + node.yOff,
          Math.sin(a) * node.radius * 0.42
        );
      });

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('scroll', onScroll);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTarget.dispose();
      renderer.dispose();
    };
  }, [viewMode]);

  const showPhoto = viewMode === 'photo' || webglUnavailable;

  return (
    <div className="lg:col-span-5 min-w-0 w-full flex flex-col mist-rise-3">
      <div className="relative rounded-2xl overflow-hidden border border-[#C6D6E5] bg-[radial-gradient(circle_at_35%_22%,#FFFFFF_0%,#EDF3F9_54%,#D9E5F0_100%)] shadow-[0_26px_64px_-24px_rgba(11,79,138,0.28)] aspect-[4/3] lg:aspect-auto lg:flex-1 lg:min-h-[420px]">
        {showPhoto ? (
          photoFailed ? (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
              <p className="font-serif text-xl text-[#0B1B2B]">{pharmacyName}</p>
              <p className="text-xs text-[#4B6075] mt-1">{operatingHours}</p>
            </div>
          ) : (
            <img
              src={PHARMACY_HERO_URL}
              alt={`${pharmacyName} dispensing counter interior`}
              referrerPolicy="no-referrer"
              onError={() => setPhotoFailed(true)}
              className="w-full h-full object-cover"
            />
          )
        ) : (
          <div
            ref={mountRef}
            className="w-full h-full cursor-grab active:cursor-grabbing select-none"
            aria-label="Interactive 3D pharmacy sculpture — drag to rotate"
          />
        )}

        {/* Solid translucent-free bottom control strip (no backdrop-blur over WebGL) */}
        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
          <div className="inline-flex items-center p-1 bg-white/95 border border-[#D7E1EC] rounded-lg shadow-xs pointer-events-auto">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              disabled={webglUnavailable}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 ${
                !showPhoto
                  ? 'bg-[#0B4F8A] text-white'
                  : 'text-[#4B6075] hover:text-[#0B1B2B]'
              }`}
            >
              <Box className="w-3 h-3" aria-hidden="true" />
              {dict.hero.view3d}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('photo')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showPhoto
                  ? 'bg-[#0B4F8A] text-white'
                  : 'text-[#4B6075] hover:text-[#0B1B2B]'
              }`}
            >
              <ImageIcon className="w-3 h-3" aria-hidden="true" />
              {dict.hero.counterPhoto}
            </button>
          </div>

          {!showPhoto && (
            <button
              type="button"
              onClick={() => resetRotationRef.current()}
              title={dict.hero.resetView}
              className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-white/95 border border-[#D7E1EC] text-[#4B6075] hover:text-[#0B1B2B] rounded-lg shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              {dict.hero.resetView}
            </button>
          )}
        </div>
      </div>

      <p className="mt-2.5 text-xs text-[#4B6075] flex items-center justify-between gap-2">
        <span>
          {operatingHours} · {contactPhone}
        </span>
        {!showPhoto && <span className="hidden sm:inline">{dict.hero.dragToRotate}</span>}
      </p>
    </div>
  );
}
