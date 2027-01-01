"use client";

import * as React from "react";
import * as THREE from "three";

type CardKey = "ledger" | "pos" | "loyalty";

interface CardSpec {
  key: CardKey;
  eyebrow: string;
  title: string;
  metric: string;
  subline: string;
  accentHex: string;
  badgeText: string;
}

const CARD_SPECS: CardSpec[] = [
  {
    key: "ledger",
    eyebrow: "01 · OWNER LEDGER",
    title: "Daily Profit & Stock",
    metric: "₹28,450",
    subline: "Net Margin +18.4%  ·  2 Expiry Alerts",
    accentHex: "#2563eb",
    badgeText: "LIVE SYNC",
  },
  {
    key: "pos",
    eyebrow: "02 · COUNTER POS",
    title: "Shop UPI QR & Bill",
    metric: "INV-0482",
    subline: "Direct Bank UPI  ·  SMS + WA + Email",
    accentHex: "#f97316",
    badgeText: "1-TAP PRINT",
  },
  {
    key: "loyalty",
    eyebrow: "03 · RETENTION",
    title: "Customer Loyalty Pass",
    metric: "4 / 5 Visits",
    subline: "1 Reward Ready  ·  Auto Coupon",
    accentHex: "#10b981",
    badgeText: "SCAN QR",
  },
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createCardTexture(spec: CardSpec, isDark: boolean): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 420;
  const ctx = canvas.getContext("2d")!;

  // 60-30-10 card surface
  ctx.fillStyle = isDark ? "#120d21" : "#ffffff";
  drawRoundedRect(ctx, 0, 0, 640, 420, 36);
  ctx.fill();

  // Crisp subtle 1px structural border
  ctx.strokeStyle = isDark ? "rgba(139, 92, 246, 0.45)" : "#cbd5e1";
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, 6, 6, 628, 408, 32);
  ctx.stroke();

  // Top accent bar (10% focused accent)
  ctx.fillStyle = spec.accentHex;
  drawRoundedRect(ctx, 32, 32, 88, 8, 4);
  ctx.fill();

  // Live pill badge
  ctx.fillStyle = isDark ? "rgba(250, 204, 21, 0.14)" : "rgba(37, 99, 235, 0.08)";
  drawRoundedRect(ctx, 476, 26, 132, 34, 17);
  ctx.fill();
  ctx.fillStyle = isDark ? "#facc15" : spec.accentHex;
  ctx.font = "700 15px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(spec.badgeText, 542, 49);

  // Eyebrow
  ctx.textAlign = "left";
  ctx.fillStyle = isDark ? "#a78bfa" : "#64748b";
  ctx.font = "700 17px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(spec.eyebrow, 32, 92);

  // Title
  ctx.fillStyle = isDark ? "#f8fafc" : "#0f172a";
  ctx.font = "800 32px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(spec.title, 32, 136);

  // Hero numeric figure
  ctx.fillStyle = spec.accentHex;
  ctx.font = "800 58px 'JetBrains Mono', monospace";
  ctx.fillText(spec.metric, 32, 238);

  // Mini structured bar graph / QR pattern for visual authenticity
  if (spec.key === "ledger") {
    const heights = [36, 56, 44, 72, 62, 92, 108];
    heights.forEach((h, i) => {
      ctx.fillStyle = i >= 5 ? spec.accentHex : isDark ? "#2e2249" : "#e2e8f0";
      drawRoundedRect(ctx, 410 + i * 28, 286 - h, 18, h, 5);
      ctx.fill();
    });
  } else if (spec.key === "pos") {
    // Crisp 5x5 geometric QR motif
    const cell = 14;
    const baseX = 486;
    const baseY = 172;
    const pattern = [
      [1, 1, 1, 0, 1, 1, 1],
      [1, 0, 1, 1, 1, 0, 1],
      [1, 1, 1, 0, 1, 1, 1],
      [0, 1, 0, 1, 0, 1, 0],
      [1, 1, 1, 1, 0, 1, 1],
      [1, 0, 1, 0, 1, 0, 1],
      [1, 1, 1, 0, 1, 1, 1],
    ];
    ctx.fillStyle = "#ffffff";
    drawRoundedRect(ctx, baseX - 10, baseY - 10, 118, 118, 14);
    ctx.fill();
    ctx.fillStyle = "#0f172a";
    pattern.forEach((row, r) =>
      row.forEach((on, c) => {
        if (on) ctx.fillRect(baseX + c * cell, baseY + r * cell, cell - 2, cell - 2);
      })
    );
  } else {
    // 5 Loyalty stamps
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(432 + i * 38, 232, 13, 0, Math.PI * 2);
      ctx.fillStyle = i < 4 ? spec.accentHex : isDark ? "#2e2249" : "#e2e8f0";
      ctx.fill();
    }
  }

  // Bottom divider & subline
  ctx.fillStyle = isDark ? "rgba(139, 92, 246, 0.25)" : "#e2e8f0";
  ctx.fillRect(32, 328, 576, 2);

  ctx.fillStyle = isDark ? "#cbd5e1" : "#475569";
  ctx.font = "600 18px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(spec.subline, 32, 372);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function ThreeHeroCards() {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [activeKey, setActiveKey] = React.useState<CardKey>("ledger");
  const activeKeyRef = React.useRef<CardKey>("ledger");
  const [webglFailed, setWebglFailed] = React.useState(false);

  React.useEffect(() => {
    activeKeyRef.current = activeKey;
  }, [activeKey]);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === "undefined") return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      window.setTimeout(() => setWebglFailed(true), 0);
      return;
    }

    const width = container.clientWidth || 520;
    const height = container.clientHeight || 380;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 0.1, 8.2);

    const ambientLight = new THREE.AmbientLight(0xffffff, 1.45);
    scene.add(ambientLight);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.25);
    keyLight.position.set(3, 5, 6);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(0x2563eb, 1.1, 18);
    rimLight.position.set(-4, -2, 3);
    scene.add(rimLight);

    const group = new THREE.Group();
    scene.add(group);

    const isDarkTheme =
      document.documentElement.dataset.theme === "dark" ||
      document.documentElement.classList.contains("dark");

    const meshes: Record<CardKey, THREE.Mesh> = {} as Record<CardKey, THREE.Mesh>;
    const textures: THREE.CanvasTexture[] = [];

    const cardGeom = new THREE.BoxGeometry(3.45, 2.26, 0.08);

    CARD_SPECS.forEach((spec) => {
      const frontTex = createCardTexture(spec, isDarkTheme);
      textures.push(frontTex);

      const edgeMat = new THREE.MeshStandardMaterial({
        color: isDarkTheme ? 0x1e1635 : 0xe2e8f0,
        roughness: 0.4,
        metalness: 0.15,
      });
      const frontMat = new THREE.MeshStandardMaterial({
        map: frontTex,
        roughness: 0.35,
        metalness: 0.05,
      });

      const mesh = new THREE.Mesh(cardGeom, [
        edgeMat,
        edgeMat,
        edgeMat,
        edgeMat,
        frontMat,
        edgeMat,
      ]);
      meshes[spec.key] = mesh;
      group.add(mesh);
    });

    // Cursor tracking state
    let targetPtrX = 0;
    let targetPtrY = 0;
    let curPtrX = 0;
    let curPtrY = 0;
    let visible = true;

    function handlePointerMove(e: PointerEvent) {
      if (!container) return;
      const rect = container.getBoundingClientRect();
      // Normalize pointer even slightly outside stage for effortless feel
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      targetPtrX = Math.max(-1.2, Math.min(1.2, nx));
      targetPtrY = Math.max(-1.2, Math.min(1.2, ny));
    }

    function handlePointerLeave() {
      targetPtrX = 0;
      targetPtrY = 0;
    }

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    container.addEventListener("pointerleave", handlePointerLeave);

    const observer = new IntersectionObserver(
      (entries) => {
        visible = Boolean(entries[0]?.isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(container);

    const resizeObserver = new ResizeObserver(() => {
      if (!container || !renderer) return;
      const w = container.clientWidth || 520;
      const h = container.clientHeight || 380;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let clock = 0;

    const slots: Record<CardKey, Record<CardKey, { x: number; y: number; z: number; ry: number; rx: number }>> = {
      ledger: {
        ledger: { x: 0, y: 0.14, z: 0.65, ry: -0.04, rx: 0.02 },
        pos: { x: 1.48, y: -0.32, z: -0.55, ry: -0.34, rx: 0.08 },
        loyalty: { x: -1.48, y: -0.22, z: -0.75, ry: 0.34, rx: -0.05 },
      },
      pos: {
        pos: { x: 0, y: 0.14, z: 0.65, ry: -0.02, rx: 0.02 },
        ledger: { x: -1.48, y: -0.25, z: -0.65, ry: 0.32, rx: -0.04 },
        loyalty: { x: 1.48, y: -0.28, z: -0.75, ry: -0.32, rx: 0.06 },
      },
      loyalty: {
        loyalty: { x: 0, y: 0.14, z: 0.65, ry: 0.02, rx: 0.02 },
        pos: { x: 1.45, y: -0.28, z: -0.7, ry: -0.32, rx: 0.05 },
        ledger: { x: -1.45, y: -0.24, z: -0.6, ry: 0.32, rx: -0.05 },
      },
    };

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!visible || !renderer) return;

      clock += prefersReducedMotion ? 0 : 0.016;
      curPtrX += (targetPtrX - curPtrX) * 0.08;
      curPtrY += (targetPtrY - curPtrY) * 0.08;

      group.rotation.y = curPtrX * 0.24;
      group.rotation.x = -curPtrY * 0.16;

      const layout = slots[activeKeyRef.current];
      CARD_SPECS.forEach((spec, idx) => {
        const mesh = meshes[spec.key];
        const target = layout[spec.key];
        const bob = prefersReducedMotion ? 0 : Math.sin(clock * 1.4 + idx * 1.3) * 0.06;

        mesh.position.x += (target.x + curPtrX * (0.28 - idx * 0.08) - mesh.position.x) * 0.09;
        mesh.position.y += (target.y + bob - curPtrY * 0.15 - mesh.position.y) * 0.09;
        mesh.position.z += (target.z - mesh.position.z) * 0.09;
        mesh.rotation.y += (target.ry + curPtrX * 0.1 - mesh.rotation.y) * 0.09;
        mesh.rotation.x += (target.rx - curPtrY * 0.08 - mesh.rotation.x) * 0.09;
      });

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("pointerleave", handlePointerLeave);
      observer.disconnect();
      resizeObserver.disconnect();
      cardGeom.dispose();
      textures.forEach((t) => t.dispose());
      renderer?.dispose();
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="ll-card-surface grid gap-3 rounded-2xl border p-6">
        {CARD_SPECS.map((c) => (
          <div
            key={c.key}
            className="flex items-center justify-between rounded-xl border p-4"
          >
            <div>
              <p className="ll-type-label text-slate-500">{c.eyebrow}</p>
              <p className="font-bold text-slate-900 dark:text-white">{c.title}</p>
              <p className="text-xs text-slate-500">{c.subline}</p>
            </div>
            <span className="font-mono text-lg font-extrabold text-blue-600 dark:text-yellow-400">
              {c.metric}
            </span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="relative flex flex-col gap-3">
      <div
        ref={containerRef}
        className="h-[290px] w-full cursor-grab active:cursor-grabbing sm:h-[360px]"
        aria-label="Interactive 3D cards showing LocalLoop Ledger, Counter POS UPI QR, and Digital Loyalty Pass"
      />
      <div className="flex flex-wrap items-center justify-center gap-2">
        {CARD_SPECS.map((spec) => {
          const isActive = activeKey === spec.key;
          return (
            <button
              key={spec.key}
              type="button"
              onClick={() => setActiveKey(spec.key)}
              className={`ll-btn-motion inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition cursor-pointer ${
                isActive
                  ? "border-blue-600 bg-blue-600 text-white shadow-sm dark:border-yellow-400 dark:bg-yellow-400 dark:text-slate-950"
                  : "border-slate-200 bg-white text-slate-700 hover:border-blue-400 dark:border-purple-500/35 dark:bg-[#100b1a] dark:text-slate-200"
              }`}
            >
              <span>{spec.title}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
