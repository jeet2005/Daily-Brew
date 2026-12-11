import * as THREE from '/vendor/three.module.js';

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const IS_MOBILE = window.matchMedia('(max-width: 768px)').matches || window.matchMedia('(pointer: coarse)').matches;

/**
 * Generates a soft studio equirectangular reflection texture on an offscreen canvas
 * so MeshPhysicalMaterial ceramic, glass, and metallic surfaces catch realistic highlights.
 */
function createStudioEnvTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#2a221d');
  bg.addColorStop(0.5, '#111110');
  bg.addColorStop(1, '#0b0a09');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Key softbox (Warm Cream)
  const key = ctx.createRadialGradient(140, 82, 6, 140, 82, 95);
  key.addColorStop(0, 'rgba(241, 233, 216, 0.95)');
  key.addColorStop(0.4, 'rgba(241, 233, 216, 0.32)');
  key.addColorStop(1, 'rgba(241, 233, 216, 0)');
  ctx.fillStyle = key;
  ctx.fillRect(40, 0, 220, 180);

  // Molten Orange rim strip
  const molten = ctx.createRadialGradient(390, 110, 4, 390, 110, 105);
  molten.addColorStop(0, 'rgba(255, 90, 36, 0.95)');
  molten.addColorStop(0.45, 'rgba(255, 90, 36, 0.25)');
  molten.addColorStop(1, 'rgba(255, 90, 36, 0)');
  ctx.fillStyle = molten;
  ctx.fillRect(280, 0, 230, 220);

  // Cosmic Purple bounce
  const cosmic = ctx.createRadialGradient(260, 200, 6, 260, 200, 90);
  cosmic.addColorStop(0, 'rgba(166, 138, 255, 0.65)');
  cosmic.addColorStop(1, 'rgba(166, 138, 255, 0)');
  ctx.fillStyle = cosmic;
  ctx.fillRect(160, 110, 200, 146);

  // Acid Lime crisp edge highlight
  ctx.fillStyle = 'rgba(217, 255, 67, 0.55)';
  ctx.fillRect(44, 52, 8, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a wrap-around typography label texture for the 3D coffee cup.
 */
function createCupWrapTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#EDE3CF';
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle horizontal ceramic banding
  ctx.fillStyle = 'rgba(17, 17, 16, 0.045)';
  ctx.fillRect(0, 38, 1024, 2);
  ctx.fillRect(0, 466, 1024, 2);

  // Front emblem (aligned around u = 0.5)
  ctx.fillStyle = '#111110';
  ctx.textAlign = 'center';
  ctx.font = '700 84px "Space Grotesk", Arial, sans-serif';
  ctx.fillText('DB', 512, 235);

  ctx.font = '600 18px "DM Mono", monospace';
  ctx.fillStyle = '#FF5A24';
  ctx.fillText('DAILY BREW // NO. 001', 512, 276);

  ctx.font = '500 13px "DM Mono", monospace';
  ctx.fillStyle = 'rgba(17, 17, 16, 0.62)';
  ctx.fillText('SLOW STEEPED · ARABICA · 12H', 512, 308);

  // Back subtle serial stamp
  ctx.fillStyle = 'rgba(17, 17, 16, 0.4)';
  ctx.font = '500 14px "DM Mono", monospace';
  ctx.fillText('UNORDINARY RITUALS', 130, 260);
  ctx.fillText('BATCH 2026 // 150MG', 894, 260);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds a realistic sculpted 3D coffee bean geometry with a pinched center crease.
 */
function createCoffeeBeanGeometry() {
  const geom = new THREE.SphereGeometry(0.18, 20, 16);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    // Elongate along Y, flatten along Z
    y *= 1.42;
    z *= 0.68;

    // Carve S-curve crease on the +Z face
    if (z > 0) {
      const sCurve = Math.sin(y * 9.0) * 0.018;
      const distToCrease = Math.abs(x - sCurve);
      if (distToCrease < 0.042) {
        const depth = Math.cos((distToCrease / 0.042) * Math.PI * 0.5) * 0.055;
        z -= depth;
      }
    } else {
      z *= 0.85;
    }

    pos.setXYZ(i, x, y, z);
  }
  geom.computeVertexNormals();
  return geom;
}

/**
 * Shared visibility-aware WebGL renderer loop helper.
 */
function createManagedScene(canvas, initFn) {
  if (!canvas) return null;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !IS_MOBILE,
      alpha: true,
      powerPreference: 'high-performance'
    });
  } catch {
    return null;
  }

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 1.35 : 2));

  const scene = new THREE.Scene();
  const state = initFn(scene, renderer);

  let width = 0;
  let height = 0;
  let isVisible = true;
  let rafId = 0;
  const clock = new THREE.Clock();

  function resize() {
    const rect = canvas.parentElement?.getBoundingClientRect() || canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    if (w === width && h === height) return;
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    if (state.camera) {
      state.camera.aspect = w / h;
      state.camera.updateProjectionMatrix();
    }
    state.onResize?.(w, h);
  }

  const ro = new ResizeObserver(resize);
  if (canvas.parentElement) ro.observe(canvas.parentElement);
  resize();

  const io = new IntersectionObserver(
    entries => {
      isVisible = entries[0]?.isIntersecting ?? true;
    },
    { threshold: 0.02 }
  );
  io.observe(canvas);

  function frame() {
    rafId = requestAnimationFrame(frame);
    if (!isVisible) return;
    const elapsed = clock.getElapsedTime();
    state.update?.(elapsed);
    if (state.camera) renderer.render(scene, state.camera);
  }

  // Render first frame immediately so nothing flickers
  resize();
  state.update?.(0);
  if (state.camera) renderer.render(scene, state.camera);

  if (!REDUCED_MOTION) {
    rafId = requestAnimationFrame(frame);
  }

  return {
    state,
    renderOnce: () => {
      state.update?.(clock.getElapsedTime());
      if (state.camera) renderer.render(scene, state.camera);
    },
    destroy: () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      renderer.dispose();
    }
  };
}

/**
 * 1. HERO 3D PORTAL: Realistic floating coffee cup, crema shader, rotating espresso rings,
 *    floating 3D beans, particles, and mouse-responsive parallax.
 */
export function initHeroPortal3D(canvas) {
  const envTex = createStudioEnvTexture();
  const beanGeo = createCoffeeBeanGeometry();

  return createManagedScene(canvas, (scene) => {
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
    camera.position.set(0, 0.55, IS_MOBILE ? 8.1 : 6.7);

    // Dramatic studio lighting
    const ambient = new THREE.AmbientLight('#f1e9d8', 0.45);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight('#fff4df', 2.8);
    keyLight.position.set(4.5, 6.2, 5.0);
    scene.add(keyLight);

    const moltenRim = new THREE.PointLight('#ff5a24', 18, 16, 1.6);
    moltenRim.position.set(-3.4, 1.2, -2.1);
    scene.add(moltenRim);

    const cosmicFill = new THREE.PointLight('#a68aff', 14, 16, 1.7);
    cosmicFill.position.set(3.8, -1.8, 1.4);
    scene.add(cosmicFill);

    const acidAccent = new THREE.PointLight('#d9ff43', 8, 12, 1.8);
    acidAccent.position.set(0.2, 3.6, -2.5);
    scene.add(acidAccent);

    const root = new THREE.Group();
    scene.add(root);

    // --- 3D Ceramic Coffee Cup ---
    const cupGroup = new THREE.Group();
    cupGroup.rotation.set(0.24, -0.35, -0.09);
    root.add(cupGroup);

    // Outer lathe profile
    const outerPts = [
      new THREE.Vector2(0.0, -1.02),
      new THREE.Vector2(0.68, -1.02),
      new THREE.Vector2(0.74, -0.92),
      new THREE.Vector2(0.71, -0.82),
      new THREE.Vector2(0.84, -0.45),
      new THREE.Vector2(1.02, 0.15),
      new THREE.Vector2(1.13, 0.78),
      new THREE.Vector2(1.16, 0.94),
      new THREE.Vector2(1.10, 0.98),
      new THREE.Vector2(1.04, 0.94),
      new THREE.Vector2(1.01, 0.72),
      new THREE.Vector2(0.82, 0.10),
      new THREE.Vector2(0.64, -0.68),
      new THREE.Vector2(0.0, -0.72)
    ];
    const cupGeo = new THREE.LatheGeometry(outerPts, 64);
    const cupMat = new THREE.MeshPhysicalMaterial({
      map: createCupWrapTexture(),
      roughness: 0.22,
      metalness: 0.04,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.35
    });
    const cupMesh = new THREE.Mesh(cupGeo, cupMat);
    cupGroup.add(cupMesh);

    // Sculpted ergonomic cup handle
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.05, 0.62, 0),
      new THREE.Vector3(1.52, 0.60, 0),
      new THREE.Vector3(1.68, 0.15, 0),
      new THREE.Vector3(1.45, -0.35, 0),
      new THREE.Vector3(0.89, -0.46, 0)
    ]);
    const handleGeo = new THREE.TubeGeometry(handleCurve, 36, 0.115, 16, false);
    const handleMat = new THREE.MeshPhysicalMaterial({
      color: '#EAE0CC',
      roughness: 0.2,
      metalness: 0.04,
      clearcoat: 0.9,
      envMapIntensity: 1.3
    });
    const handleMesh = new THREE.Mesh(handleGeo, handleMat);
    cupGroup.add(handleMesh);

    // Animated Espresso Crema Shader Surface
    const cremaGeo = new THREE.CircleGeometry(1.02, 64);
    cremaGeo.rotateX(-Math.PI / 2);
    const cremaUniforms = {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) }
    };
    const cremaMat = new THREE.ShaderMaterial({
      uniforms: cremaUniforms,
      vertexShader: `
        varying vec2 vUv;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float r = length(pos.xz);
          pos.y += sin(r * 11.0 - uTime * 2.2) * 0.012 * (1.0 - smoothstep(0.0, 1.0, r));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform vec2 uPointer;

        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          float angle = atan(p.y, p.x);

          // Swirl distortion
          float swirl = sin(angle * 3.0 + r * 6.5 - uTime * 0.9 + uPointer.x * 1.6);
          float ring = sin(r * 16.0 - uTime * 1.4 + swirl * 0.8);

          vec3 darkEspresso = vec3(0.11, 0.045, 0.025);
          vec3 richRoast = vec3(0.36, 0.15, 0.07);
          vec3 goldenCrema = vec3(0.87, 0.56, 0.28);
          vec3 highlight = vec3(0.98, 0.80, 0.55);

          float foamMask = smoothstep(0.18, 0.96, r + swirl * 0.14);
          vec3 col = mix(darkEspresso, richRoast, smoothstep(-0.3, 0.6, ring * 0.5 + foamMask));
          col = mix(col, goldenCrema, smoothstep(0.45, 0.92, foamMask + ring * 0.18));

          // Specular center sheen
          float spec = pow(max(0.0, 1.0 - length(p - vec2(-0.22, 0.25) - uPointer * 0.15)), 5.0);
          col += highlight * spec * 0.45;

          // Subtle rim vignette inside cup wall
          col *= smoothstep(1.04, 0.84, r);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    const cremaMesh = new THREE.Mesh(cremaGeo, cremaMat);
    cremaMesh.position.y = 0.72;
    cupGroup.add(cremaMesh);

    // --- Rotating Espresso Liquid Rings ---
    const ringsGroup = new THREE.Group();
    root.add(ringsGroup);

    function createLiquidWaveRing(radius, tubeRadius, amp, freq, color, emissive) {
      const pts = [];
      const segments = 96;
      for (let i = 0; i < segments; i++) {
        const t = (i / segments) * Math.PI * 2;
        const y = Math.sin(t * freq) * amp;
        const rMod = radius + Math.cos(t * (freq + 1)) * (amp * 0.65);
        pts.push(new THREE.Vector3(Math.cos(t) * rMod, y, Math.sin(t) * rMod));
      }
      const curve = new THREE.CatmullRomCurve3(pts, true);
      const geo = new THREE.TubeGeometry(curve, 128, tubeRadius, 14, true);
      const mat = new THREE.MeshPhysicalMaterial({
        color,
        emissive,
        emissiveIntensity: 0.45,
        roughness: 0.12,
        metalness: 0.25,
        clearcoat: 1.0,
        envMapIntensity: 1.6
      });
      return new THREE.Mesh(geo, mat);
    }

    const liquidRing1 = createLiquidWaveRing(2.05, 0.042, 0.12, 3, '#4e2011', '#ff5a24');
    liquidRing1.rotation.set(0.42, 0.2, -0.34);
    ringsGroup.add(liquidRing1);

    const liquidRing2 = createLiquidWaveRing(2.38, 0.024, 0.09, 4, '#241838', '#a68aff');
    liquidRing2.rotation.set(-0.55, 0.4, 0.48);
    ringsGroup.add(liquidRing2);

    // Precision Acid Lime orbital ring
    const acidRingGeo = new THREE.TorusGeometry(2.62, 0.011, 10, 140);
    const acidRingMat = new THREE.MeshBasicMaterial({ color: '#d9ff43', transparent: true, opacity: 0.78 });
    const acidRing = new THREE.Mesh(acidRingGeo, acidRingMat);
    acidRing.rotation.set(1.22, -0.25, 0.35);
    ringsGroup.add(acidRing);

    // Orbiting energy nodes on rings
    const nodeGeo = new THREE.SphereGeometry(0.065, 16, 16);
    const acidNode = new THREE.Mesh(nodeGeo, new THREE.MeshBasicMaterial({ color: '#d9ff43' }));
    const moltenNode = new THREE.Mesh(nodeGeo, new THREE.MeshBasicMaterial({ color: '#ff5a24' }));
    const cosmicNode = new THREE.Mesh(nodeGeo, new THREE.MeshBasicMaterial({ color: '#a68aff' }));
    ringsGroup.add(acidNode, moltenNode, cosmicNode);

    // --- Floating 3D Coffee Beans ---
    const beanMat = new THREE.MeshPhysicalMaterial({
      color: '#3f2014',
      roughness: 0.38,
      metalness: 0.05,
      clearcoat: 0.35,
      envMapIntensity: 1.1
    });

    const beans = [];
    const beanCount = IS_MOBILE ? 8 : 14;
    for (let i = 0; i < beanCount; i++) {
      const bean = new THREE.Mesh(beanGeo, beanMat);
      const angle = (i / beanCount) * Math.PI * 2;
      const dist = 2.0 + (i % 3) * 0.58;
      const height = ((i % 5) - 2) * 0.55;
      const scale = 0.68 + (i % 4) * 0.16;
      bean.scale.setScalar(scale);
      bean.position.set(Math.cos(angle) * dist, height, Math.sin(angle) * dist * 0.75);
      bean.rotation.set(i * 0.9, i * 1.4, i * 0.5);
      root.add(bean);
      beans.push({
        mesh: bean,
        baseAngle: angle,
        dist,
        baseY: height,
        speed: 0.18 + (i % 3) * 0.07,
        phase: i * 1.15
      });
    }

    // --- Floating Particle Mist / Sparks ---
    const particleCount = IS_MOBILE ? 90 : 210;
    const pPositions = new Float32Array(particleCount * 3);
    const pColors = new Float32Array(particleCount * 3);
    const palette = [new THREE.Color('#d9ff43'), new THREE.Color('#ff5a24'), new THREE.Color('#f1e9d8'), new THREE.Color('#a68aff')];

    for (let i = 0; i < particleCount; i++) {
      const r = 1.6 + Math.random() * 3.4;
      const theta = Math.random() * Math.PI * 2;
      pPositions[i * 3] = Math.cos(theta) * r;
      pPositions[i * 3 + 1] = (Math.random() - 0.5) * 4.6;
      pPositions[i * 3 + 2] = Math.sin(theta) * r * 0.85;

      const c = palette[i % palette.length];
      pColors[i * 3] = c.r;
      pColors[i * 3 + 1] = c.g;
      pColors[i * 3 + 2] = c.b;
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));

    const pMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) } },
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        uniform float uTime;
        uniform float uPixelRatio;
        varying vec3 vColor;
        void main() {
          vColor = color;
          vec3 pos = position;
          pos.y = mod(pos.y + 2.3 + uTime * 0.18, 4.6) - 2.3;
          pos.x += sin(uTime * 0.6 + position.z * 2.0) * 0.08;
          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_PointSize = (18.0 * uPixelRatio) / -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          float alpha = smoothstep(0.5, 0.05, d) * 0.72;
          gl_FragColor = vec4(vColor, alpha);
        }
      `
    });
    const particles = new THREE.Points(pGeo, pMat);
    root.add(particles);

    // Interactive pointer tracking
    const targetPointer = { x: 0, y: 0 };
    const currentPointer = { x: 0, y: 0 };
    let scrollFactor = 0;

    if (!IS_MOBILE && !REDUCED_MOTION) {
      window.addEventListener('pointermove', (e) => {
        targetPointer.x = (e.clientX / window.innerWidth - 0.5) * 2;
        targetPointer.y = (e.clientY / window.innerHeight - 0.5) * 2;
      }, { passive: true });
    }

    return {
      camera,
      setScrollProgress(p) {
        scrollFactor = p;
      },
      update(t) {
        currentPointer.x += (targetPointer.x - currentPointer.x) * 0.06;
        currentPointer.y += (targetPointer.y - currentPointer.y) * 0.06;

        cremaUniforms.uTime.value = t;
        cremaUniforms.uPointer.value.set(currentPointer.x, currentPointer.y);
        pMat.uniforms.uTime.value = t;

        // Cup float + pointer tilt + scroll sink
        cupGroup.position.y = Math.sin(t * 1.15) * 0.14 - scrollFactor * 0.75;
        cupGroup.rotation.x = 0.24 - currentPointer.y * 0.16 + scrollFactor * 0.25;
        cupGroup.rotation.y = -0.35 + currentPointer.x * 0.28 + t * 0.12;

        // Rings spin smoothly
        liquidRing1.rotation.z = -0.34 + t * 0.28;
        liquidRing1.rotation.y = 0.2 + t * 0.15;
        liquidRing2.rotation.z = 0.48 - t * 0.22;
        liquidRing2.rotation.x = -0.55 + Math.sin(t * 0.4) * 0.08;
        acidRing.rotation.z = 0.35 + t * 0.14;

        // Orbiting glowing droplets
        const a1 = t * 0.85;
        acidNode.position.set(Math.cos(a1) * 2.62, Math.sin(a1) * 0.85, Math.sin(a1) * 2.1);
        const a2 = -t * 0.65 + 2.1;
        moltenNode.position.set(Math.cos(a2) * 2.05, Math.sin(a2 * 2) * 0.55, Math.sin(a2) * 2.05);
        const a3 = t * 0.5 + 4.2;
        cosmicNode.position.set(Math.cos(a3) * 2.38, Math.cos(a3) * 1.15, Math.sin(a3) * 1.8);

        // Floating beans orbit
        for (const b of beans) {
          const ang = b.baseAngle + t * b.speed;
          b.mesh.position.x = Math.cos(ang) * b.dist;
          b.mesh.position.z = Math.sin(ang) * b.dist * 0.75;
          b.mesh.position.y = b.baseY + Math.sin(t * 1.1 + b.phase) * 0.18;
          b.mesh.rotation.x += 0.004;
          b.mesh.rotation.y += 0.006;
        }

        root.rotation.y = currentPointer.x * 0.12;
        root.rotation.x = currentPointer.y * 0.08;
      }
    };
  });
}

/**
 * 2. THE COFFEE REACTOR 3D: Scroll-driven transformation across 5 coffee stages:
 *    0: Raw Beans -> 1: Roasting -> 2: Grinding -> 3: Brewing -> 4: Final Cup
 */
export function initCoffeeReactor3D(canvas) {
  const envTex = createStudioEnvTexture();
  const beanGeo = createCoffeeBeanGeometry();

  return createManagedScene(canvas, (scene) => {
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
    camera.position.set(0, 0.4, 6.2);

    scene.add(new THREE.AmbientLight('#f1e9d8', 0.4));
    const key = new THREE.DirectionalLight('#fff5e4', 2.4);
    key.position.set(3, 5, 4);
    scene.add(key);

    const reactorLight = new THREE.PointLight('#ff5a24', 12, 14, 1.5);
    reactorLight.position.set(0, 0, 1.5);
    scene.add(reactorLight);

    const purpleLight = new THREE.PointLight('#a68aff', 9, 14, 1.6);
    purpleLight.position.set(-3, 2, -1);
    scene.add(purpleLight);

    const group = new THREE.Group();
    scene.add(group);

    // Outer glass chamber cylinder (fades in for stages 3-4)
    const chamberGeo = new THREE.CylinderGeometry(1.12, 1.0, 2.55, 40, 1, true);
    const chamberMat = new THREE.MeshPhysicalMaterial({
      color: '#f1e9d8',
      transparent: true,
      opacity: 0.16,
      roughness: 0.08,
      metalness: 0.05,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const chamber = new THREE.Mesh(chamberGeo, chamberMat);
    group.add(chamber);

    // Liquid column inside reactor (rises during brewing -> final cup)
    const liquidGeo = new THREE.CylinderGeometry(0.98, 0.9, 2.1, 36);
    const liquidMat = new THREE.MeshPhysicalMaterial({
      color: '#2c130b',
      emissive: '#3f190c',
      emissiveIntensity: 0.4,
      roughness: 0.15,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.92
    });
    const liquidMesh = new THREE.Mesh(liquidGeo, liquidMat);
    liquidMesh.position.y = -0.18;
    group.add(liquidMesh);

    // Grinding / Reactor Gyroscope Rings
    const ringMat1 = new THREE.MeshStandardMaterial({ color: '#d9ff43', emissive: '#d9ff43', emissiveIntensity: 0.35, metalness: 0.7, roughness: 0.25 });
    const ringMat2 = new THREE.MeshStandardMaterial({ color: '#ff5a24', emissive: '#ff5a24', emissiveIntensity: 0.5, metalness: 0.6, roughness: 0.25 });
    const gyro1 = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.018, 12, 96), ringMat1);
    const gyro2 = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.022, 12, 96), ringMat2);
    group.add(gyro1, gyro2);

    // Beans swarm (16 beans that morph color from raw pale green -> dark roast)
    const reactorBeans = [];
    const rawColor = new THREE.Color('#b5c490');
    const roastColor = new THREE.Color('#3b1b0f');
    const beanMat = new THREE.MeshPhysicalMaterial({
      color: rawColor.clone(),
      roughness: 0.42,
      clearcoat: 0.3
    });

    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(beanGeo, beanMat);
      m.scale.setScalar(0.75 + (i % 3) * 0.15);
      group.add(m);
      reactorBeans.push({
        mesh: m,
        angle: (i / 16) * Math.PI * 2,
        y: ((i % 4) - 1.5) * 0.55,
        radius: 0.75 + (i % 3) * 0.42
      });
    }

    // Grind particle cloud (for stage 2 -> 3)
    const grindCount = IS_MOBILE ? 200 : 420;
    const gPos = new Float32Array(grindCount * 3);
    for (let i = 0; i < grindCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 1.1;
      gPos[i * 3] = Math.cos(a) * r;
      gPos[i * 3 + 1] = (Math.random() - 0.5) * 2.0;
      gPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
    const gMat = new THREE.PointsMaterial({
      color: '#c97b42',
      size: 0.048,
      transparent: true,
      opacity: 0
    });
    const grindCloud = new THREE.Points(gGeo, gMat);
    group.add(grindCloud);

    // Chilled ice cubes for Final Cup stage (stage 4)
    const iceGeo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: '#f1e9d8',
      transparent: true,
      opacity: 0.52,
      roughness: 0.08,
      clearcoat: 1.0,
      envMapIntensity: 1.8
    });
    const ice1 = new THREE.Mesh(iceGeo, iceMat);
    const ice2 = new THREE.Mesh(iceGeo, iceMat);
    ice1.position.set(-0.32, 0.72, 0.22);
    ice2.position.set(0.36, 0.58, -0.18);
    group.add(ice1, ice2);

    let targetStage = 0;
    let currentStage = 0;

    return {
      camera,
      setStage(stageFloat) {
        targetStage = Math.max(0, Math.min(4, stageFloat));
      },
      update(t) {
        currentStage += (targetStage - currentStage) * 0.08;
        const s = currentStage; // 0..4

        // Bean color morphs between stage 0 (raw) and stage 1.5 (roasted)
        const roastBlend = THREE.MathUtils.clamp(s, 0, 1);
        beanMat.color.copy(rawColor).lerp(roastColor, roastBlend);

        // Beans visibility & radius shrink as we move past Grind (stage 2)
        const beansScale = 1.0 - THREE.MathUtils.smoothstep(s, 1.8, 2.7);
        for (let i = 0; i < reactorBeans.length; i++) {
          const b = reactorBeans[i];
          const swirlSpeed = 0.35 + roastBlend * 1.1;
          const ang = b.angle + t * swirlSpeed;
          const r = b.radius * (1.0 - THREE.MathUtils.smoothstep(s, 1.3, 2.3) * 0.65);
          b.mesh.position.set(
            Math.cos(ang) * r,
            b.y + Math.sin(t * 1.5 + i) * 0.14,
            Math.sin(ang) * r
          );
          b.mesh.rotation.set(t * 0.6 + i, t * 0.8, i);
          b.mesh.scale.setScalar(Math.max(0.001, (0.72 + (i % 3) * 0.14) * beansScale));
          b.mesh.visible = beansScale > 0.02;
        }

        // Grind particle cloud peaks at stage 2 (Grind)
        const grindVis = 1.0 - Math.min(1.0, Math.abs(s - 2.0) * 1.15);
        gMat.opacity = Math.max(0, grindVis * 0.88);
        grindCloud.rotation.y = t * (0.8 + grindVis * 2.4);
        grindCloud.visible = gMat.opacity > 0.02;

        // Glass chamber & dark cold brew liquid emerge from stage 2.5 -> 4
        const brewLevel = THREE.MathUtils.smoothstep(s, 2.2, 3.6);
        chamberMat.opacity = 0.06 + brewLevel * 0.22;
        liquidMesh.scale.y = Math.max(0.001, brewLevel);
        liquidMesh.position.y = -1.2 + brewLevel * 1.02;
        liquidMesh.visible = brewLevel > 0.02;

        // Ice cubes float in at stage 3.5 -> 4
        const iceVis = THREE.MathUtils.smoothstep(s, 3.3, 4.0);
        ice1.scale.setScalar(Math.max(0.001, iceVis));
        ice2.scale.setScalar(Math.max(0.001, iceVis * 0.85));
        ice1.visible = ice2.visible = iceVis > 0.02;
        ice1.position.y = 0.65 + Math.sin(t * 1.4) * 0.06;
        ice2.position.y = 0.48 + Math.cos(t * 1.2) * 0.06;
        ice1.rotation.set(t * 0.3, t * 0.4, 0.3);
        ice2.rotation.set(-t * 0.25, t * 0.35, -0.4);

        // Reactor light color shifts by stage
        if (s < 1.5) {
          reactorLight.color.set('#ff5a24');
          reactorLight.intensity = 10 + roastBlend * 14;
        } else if (s < 3.0) {
          reactorLight.color.set('#d9ff43');
          reactorLight.intensity = 12;
        } else {
          reactorLight.color.set('#a68aff');
          reactorLight.intensity = 14;
        }

        // Gyroscope rings speed up during Roast & Grind
        const gyroSpin = 0.35 + (1.0 - Math.min(1.0, Math.abs(s - 1.5) / 1.5)) * 1.2;
        gyro1.rotation.set(0.7 + Math.sin(t * 0.3) * 0.2, t * gyroSpin * 0.6, t * 0.3);
        gyro2.rotation.set(-0.6, -t * gyroSpin * 0.8, 0.5);

        group.rotation.y = Math.sin(t * 0.25) * 0.16;
      }
    };
  });
}

/**
 * 3. BREW BUDDY AI 3D ORB: Living morphing liquid-plasma orb with blinking eyes & reactive states.
 */
export function initBrewBuddyOrb3D(canvas) {
  return createManagedScene(canvas, (scene) => {
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 30);
    camera.position.set(0, 0, 4.4);

    const group = new THREE.Group();
    scene.add(group);

    const orbUniforms = {
      uTime: { value: 0 },
      uActivity: { value: 0.25 } // 0.25 idle, 1.0 thinking
    };

    const orbGeo = new THREE.IcosahedronGeometry(1.05, IS_MOBILE ? 4 : 6);
    const orbMat = new THREE.ShaderMaterial({
      uniforms: orbUniforms,
      vertexShader: `
        uniform float uTime;
        uniform float uActivity;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying float vNoise;

        void main() {
          vec3 p = position;
          float speed = 1.4 + uActivity * 2.8;
          float amp = 0.055 + uActivity * 0.065;
          float n = sin(p.x * 3.2 + uTime * speed) * cos(p.y * 3.1 - uTime * speed * 0.8) * sin(p.z * 3.4 + uTime * speed * 0.6);
          vNoise = n;
          p += normal * (n * amp);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vViewPos = -mv.xyz;
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uActivity;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying float vNoise;

        void main() {
          vec3 N = normalize(vNormal);
          vec3 V = normalize(vViewPos);
          float fresnel = pow(1.0 - max(0.0, dot(N, V)), 2.6);

          vec3 coreDark = vec3(0.11, 0.05, 0.04);
          vec3 molten = vec3(1.0, 0.35, 0.14);
          vec3 cosmic = vec3(0.65, 0.54, 1.0);
          vec3 acid = vec3(0.85, 1.0, 0.26);

          vec3 base = mix(coreDark, molten, smoothstep(-0.3, 0.7, vNoise + 0.3));
          vec3 rimColor = mix(cosmic, acid, 0.5 + 0.5 * sin(uTime * 1.2));
          vec3 finalCol = mix(base, rimColor, fresnel * (0.75 + uActivity * 0.35));

          // Soft upper studio spec
          float spec = pow(max(0.0, dot(N, normalize(vec3(-0.4, 0.7, 0.8)))), 14.0);
          finalCol += vec3(0.95, 0.91, 0.85) * spec * 0.4;

          gl_FragColor = vec4(finalCol, 1.0);
        }
      `
    });
    const orbMesh = new THREE.Mesh(orbGeo, orbMat);
    group.add(orbMesh);

    // Character digital eyes
    const eyesGroup = new THREE.Group();
    group.add(eyesGroup);
    const eyeGeo = new THREE.CapsuleGeometry(0.058, 0.11, 8, 12);
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#d9ff43' });
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.26, 0.08, 1.03);
    rightEye.position.set(0.26, 0.08, 1.03);
    eyesGroup.add(leftEye, rightEye);

    // Orbital halo rings
    const haloMat1 = new THREE.MeshBasicMaterial({ color: '#111110', transparent: true, opacity: 0.45 });
    const haloMat2 = new THREE.MeshBasicMaterial({ color: '#f1e9d8', transparent: true, opacity: 0.65 });
    const halo1 = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.014, 10, 96), haloMat1);
    const halo2 = new THREE.Mesh(new THREE.TorusGeometry(1.66, 0.011, 10, 96), haloMat2);
    halo1.rotation.set(1.1, 0.4, 0);
    halo2.rotation.set(-0.9, -0.5, 0.4);
    group.add(halo1, halo2);

    let targetActivity = 0.25;
    let currentActivity = 0.25;
    let lookTarget = { x: 0, y: 0 };

    if (!IS_MOBILE && !REDUCED_MOTION) {
      window.addEventListener('pointermove', (e) => {
        lookTarget.x = (e.clientX / window.innerWidth - 0.5) * 0.45;
        lookTarget.y = (e.clientY / window.innerHeight - 0.5) * 0.3;
      }, { passive: true });
    }

    return {
      camera,
      setMood(mood) {
        targetActivity = mood === 'thinking' ? 1.0 : mood === 'reply' ? 0.65 : 0.25;
        eyeMat.color.set(mood === 'error' ? '#ff5a24' : '#d9ff43');
      },
      update(t) {
        currentActivity += (targetActivity - currentActivity) * 0.07;
        orbUniforms.uTime.value = t;
        orbUniforms.uActivity.value = currentActivity;

        // Gentle float
        group.position.y = Math.sin(t * 1.6) * 0.09;

        // Blink every ~4.5s
        const blinkCycle = t % 4.5;
        const blinkScale = blinkCycle > 4.34 ? Math.max(0.1, Math.abs(Math.cos((blinkCycle - 4.34) * 19.0))) : 1.0;
        leftEye.scale.y = blinkScale;
        rightEye.scale.y = blinkScale;

        // Smooth eye look
        eyesGroup.rotation.y += (lookTarget.x - eyesGroup.rotation.y) * 0.08;
        eyesGroup.rotation.x += (lookTarget.y - eyesGroup.rotation.x) * 0.08;

        const spinSpeed = 0.4 + currentActivity * 1.6;
        halo1.rotation.z = t * spinSpeed;
        halo2.rotation.z = -t * spinSpeed * 0.75;
      }
    };
  });
}

/**
 * 4. FINAL CTA PORTAL 3D: Atmospheric closing orbital horizon.
 */
export function initFinalPortal3D(canvas) {
  return createManagedScene(canvas, (scene) => {
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 40);
    camera.position.set(0, 0, 7);

    const group = new THREE.Group();
    scene.add(group);

    const ringA = new THREE.Mesh(
      new THREE.TorusGeometry(2.8, 0.015, 10, 120),
      new THREE.MeshBasicMaterial({ color: '#ff5a24', transparent: true, opacity: 0.5 })
    );
    const ringB = new THREE.Mesh(
      new THREE.TorusGeometry(3.35, 0.012, 10, 120),
      new THREE.MeshBasicMaterial({ color: '#a68aff', transparent: true, opacity: 0.42 })
    );
    const ringC = new THREE.Mesh(
      new THREE.TorusGeometry(2.25, 0.01, 10, 120),
      new THREE.MeshBasicMaterial({ color: '#d9ff43', transparent: true, opacity: 0.48 })
    );
    ringA.rotation.set(1.2, 0.3, 0);
    ringB.rotation.set(-1.05, -0.35, 0.4);
    ringC.rotation.set(1.35, -0.2, 0.2);
    group.add(ringA, ringB, ringC);

    const count = IS_MOBILE ? 60 : 140;
    const pts = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.6 + Math.random() * 2.8;
      pts[i * 3] = Math.cos(a) * r;
      pts[i * 3 + 1] = (Math.random() - 0.5) * 3.2;
      pts[i * 3 + 2] = Math.sin(a) * r * 0.6;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    const pMat = new THREE.PointsMaterial({ color: '#d9ff43', size: 0.04, transparent: true, opacity: 0.55 });
    group.add(new THREE.Points(pGeo, pMat));

    return {
      camera,
      update(t) {
        ringA.rotation.z = t * 0.18;
        ringB.rotation.z = -t * 0.14;
        ringC.rotation.z = t * 0.24;
        group.rotation.y = Math.sin(t * 0.2) * 0.15;
      }
    };
  });
}
