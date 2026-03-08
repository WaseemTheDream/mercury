"use client";

import { useEffect, useRef, useState, useCallback } from "react";

// ─── Types ───────────────────────────────────────────────────────
interface Obstacle {
  x: number;
  gapY: number;
  gapSize: number;
  passed: boolean;
  color: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface Star {
  x: number;
  y: number;
  size: number;
  speed: number;
  brightness: number;
}

interface ScoreEntry {
  name: string;
  score: number;
  city: string;
  date: string;
}

// ─── City Themes ─────────────────────────────────────────────────
const CITIES = [
  { name: "Seattle", sky: ["#0a1628", "#1a2a4a", "#2a3a5a"], accent: "#4fc3f7", ground: "#1a237e", buildingColors: ["#263238", "#37474f", "#455a64"] },
  { name: "New York", sky: ["#1a0a2e", "#2d1b4e", "#4a2c6e"], accent: "#ff6b6b", ground: "#311b92", buildingColors: ["#1a1a2e", "#2d2d4e", "#3d3d5e"] },
  { name: "San Francisco", sky: ["#1b0a00", "#3d1f00", "#6b3a1a"], accent: "#ffb74d", ground: "#e65100", buildingColors: ["#3e2723", "#4e342e", "#5d4037"] },
  { name: "London", sky: ["#0d1117", "#1a2332", "#273344"], accent: "#81c784", ground: "#1b5e20", buildingColors: ["#212121", "#303030", "#424242"] },
  { name: "Houston", sky: ["#0a0a1a", "#1a1a3a", "#2a1a4a"], accent: "#ce93d8", ground: "#4a148c", buildingColors: ["#1a0033", "#2a0044", "#3a0055"] },
  { name: "Menlo Park", sky: ["#001a0a", "#003a1a", "#005a2a"], accent: "#aed581", ground: "#33691e", buildingColors: ["#1b3a1a", "#2a4a2a", "#3a5a3a"] },
];

const PLANE_SIZE = 20;
const GRAVITY = 0.35;
const THRUST = -6.5;
const BASE_SPEED = 3;
const SPEED_INCREMENT = 0.15;
const GAP_SIZE_MIN = 120;
const GAP_SIZE_MAX = 180;
const OBSTACLE_SPACING = 280;

export default function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameStateRef = useRef({
    planeY: 0,
    planeVY: 0,
    planeAngle: 0,
    obstacles: [] as Obstacle[],
    particles: [] as Particle[],
    stars: [] as Star[],
    buildings: [] as { x: number; w: number; h: number; color: string }[],
    score: 0,
    speed: BASE_SPEED,
    cityIndex: 0,
    distance: 0,
    gameOver: false,
    started: false,
    frameCount: 0,
    screenShake: 0,
    lastObstacleX: 0,
    bestScore: 0,
    transitioning: false,
    transitionAlpha: 0,
  });
  const keysRef = useRef<Set<string>>(new Set());
  const touchRef = useRef(false);
  const animFrameRef = useRef<number>(0);

  const [uiState, setUiState] = useState<"menu" | "playing" | "dead">("menu");
  const [displayScore, setDisplayScore] = useState(0);
  const [displayCity, setDisplayCity] = useState("Seattle");
  const [displaySpeed, setDisplaySpeed] = useState(1);
  const [bestScore, setBestScore] = useState(0);
  const [leaderboard, setLeaderboard] = useState<ScoreEntry[]>([]);
  const [playerName, setPlayerName] = useState("");
  const [submitted, setSubmitted] = useState(false);

  // Load leaderboard
  useEffect(() => {
    fetch("/api/leaderboard")
      .then((r) => r.json())
      .then((d) => setLeaderboard(d.scores || []))
      .catch(() => {});
    const saved = localStorage.getItem("mercury-best");
    if (saved) setBestScore(parseInt(saved));
    const savedName = localStorage.getItem("mercury-name");
    if (savedName) setPlayerName(savedName);
  }, []);

  const isThrusting = useCallback(() => {
    return keysRef.current.has(" ") || keysRef.current.has("ArrowUp") || keysRef.current.has("w") || touchRef.current;
  }, []);

  const spawnParticles = useCallback((x: number, y: number, count: number, color: string, explosive = false) => {
    const gs = gameStateRef.current;
    for (let i = 0; i < count; i++) {
      const angle = explosive ? Math.random() * Math.PI * 2 : Math.PI + (Math.random() - 0.5) * 1.5;
      const speed = explosive ? 2 + Math.random() * 5 : 1 + Math.random() * 3;
      gs.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 20 + Math.random() * 30,
        color,
        size: explosive ? 2 + Math.random() * 4 : 1 + Math.random() * 2,
      });
    }
  }, []);

  const initGame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gs = gameStateRef.current;
    const h = canvas.height;

    gs.planeY = h / 2;
    gs.planeVY = 0;
    gs.planeAngle = 0;
    gs.obstacles = [];
    gs.particles = [];
    gs.score = 0;
    gs.speed = BASE_SPEED;
    gs.cityIndex = 0;
    gs.distance = 0;
    gs.gameOver = false;
    gs.started = true;
    gs.frameCount = 0;
    gs.screenShake = 0;
    gs.lastObstacleX = canvas.width + 200;
    gs.transitioning = false;
    gs.transitionAlpha = 0;

    // Init stars
    gs.stars = [];
    for (let i = 0; i < 100; i++) {
      gs.stars.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height * 0.6,
        size: Math.random() * 2,
        speed: 0.2 + Math.random() * 0.5,
        brightness: 0.3 + Math.random() * 0.7,
      });
    }

    // Init buildings
    gs.buildings = [];
    const city = CITIES[0];
    let bx = 0;
    while (bx < canvas.width + 200) {
      const w = 30 + Math.random() * 60;
      gs.buildings.push({
        x: bx,
        w,
        h: 50 + Math.random() * 150,
        color: city.buildingColors[Math.floor(Math.random() * city.buildingColors.length)],
      });
      bx += w + 5 + Math.random() * 15;
    }

    setUiState("playing");
    setDisplayScore(0);
    setDisplayCity("Seattle");
    setDisplaySpeed(1);
    setSubmitted(false);
  }, []);

  const endGame = useCallback(() => {
    const gs = gameStateRef.current;
    gs.gameOver = true;
    gs.screenShake = 15;
    spawnParticles(80, gs.planeY, 40, CITIES[gs.cityIndex].accent, true);

    if (gs.score > gs.bestScore) {
      gs.bestScore = gs.score;
      setBestScore(gs.score);
      localStorage.setItem("mercury-best", gs.score.toString());
    }
    setDisplayScore(gs.score);
    setUiState("dead");
  }, [spawnParticles]);

  const submitScore = useCallback(async () => {
    const gs = gameStateRef.current;
    if (!playerName.trim() || submitted) return;
    localStorage.setItem("mercury-name", playerName);
    try {
      const res = await fetch("/api/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: playerName.trim(),
          score: gs.score,
          city: CITIES[gs.cityIndex].name,
        }),
      });
      const data = await res.json();
      setLeaderboard(data.scores || []);
      setSubmitted(true);
    } catch {}
  }, [playerName, submitted]);

  // Game loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const handleKeyDown = (e: KeyboardEvent) => {
      keysRef.current.add(e.key);
      if (e.key === " ") e.preventDefault();
    };
    const handleKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.key);
    const handleTouchStart = (e: TouchEvent) => { e.preventDefault(); touchRef.current = true; };
    const handleTouchEnd = () => { touchRef.current = false; };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    canvas.addEventListener("touchstart", handleTouchStart, { passive: false });
    canvas.addEventListener("touchend", handleTouchEnd);
    canvas.addEventListener("mousedown", () => { touchRef.current = true; });
    canvas.addEventListener("mouseup", () => { touchRef.current = false; });

    const gameLoop = () => {
      const gs = gameStateRef.current;
      const W = canvas.width;
      const H = canvas.height;
      const city = CITIES[gs.cityIndex];

      // ── Update ──
      if (gs.started && !gs.gameOver) {
        gs.frameCount++;

        // Speed increases
        if (gs.frameCount % 300 === 0) {
          gs.speed += SPEED_INCREMENT;
          setDisplaySpeed(Math.round((gs.speed / BASE_SPEED) * 10) / 10);
        }

        // City transitions every 20 points
        const newCityIndex = Math.min(Math.floor(gs.score / 20), CITIES.length - 1);
        if (newCityIndex !== gs.cityIndex) {
          gs.transitioning = true;
          gs.transitionAlpha = 1;
          gs.cityIndex = newCityIndex;
          setDisplayCity(CITIES[gs.cityIndex].name);
        }

        if (gs.transitioning) {
          gs.transitionAlpha -= 0.02;
          if (gs.transitionAlpha <= 0) gs.transitioning = false;
        }

        // Physics
        if (isThrusting()) {
          gs.planeVY += THRUST * 0.15;
          if (gs.frameCount % 2 === 0) {
            spawnParticles(60, gs.planeY + 5, 2, city.accent);
          }
        }
        gs.planeVY += GRAVITY;
        gs.planeVY = Math.max(-8, Math.min(8, gs.planeVY));
        gs.planeY += gs.planeVY;
        gs.planeAngle = gs.planeVY * 3;

        // Bounds
        if (gs.planeY < PLANE_SIZE || gs.planeY > H - PLANE_SIZE) {
          endGame();
        }

        // Obstacles
        if (gs.lastObstacleX < W - OBSTACLE_SPACING + gs.speed * 20) {
          const gapSize = GAP_SIZE_MAX - (gs.speed - BASE_SPEED) * 8;
          const clampedGap = Math.max(GAP_SIZE_MIN, gapSize);
          const gapY = clampedGap / 2 + Math.random() * (H - clampedGap);
          gs.obstacles.push({
            x: W + 50,
            gapY,
            gapSize: clampedGap,
            passed: false,
            color: city.accent,
          });
          gs.lastObstacleX = W + 50;
        }

        for (const obs of gs.obstacles) {
          obs.x -= gs.speed;

          // Score
          if (!obs.passed && obs.x + 20 < 80) {
            obs.passed = true;
            gs.score++;
            setDisplayScore(gs.score);
            spawnParticles(obs.x, obs.gapY, 8, obs.color);
          }

          // Collision
          const planeLeft = 60;
          const planeRight = 100;
          const planeTop = gs.planeY - PLANE_SIZE / 2;
          const planeBottom = gs.planeY + PLANE_SIZE / 2;
          if (planeRight > obs.x && planeLeft < obs.x + 30) {
            if (planeTop < obs.gapY - obs.gapSize / 2 || planeBottom > obs.gapY + obs.gapSize / 2) {
              endGame();
            }
          }
        }

        gs.obstacles = gs.obstacles.filter((o) => o.x > -50);
        gs.lastObstacleX -= gs.speed;

        // Stars
        for (const star of gs.stars) {
          star.x -= star.speed * gs.speed * 0.3;
          if (star.x < 0) { star.x = W; star.y = Math.random() * H * 0.6; }
        }

        // Buildings
        for (const b of gs.buildings) {
          b.x -= gs.speed * 0.6;
        }
        gs.buildings = gs.buildings.filter((b) => b.x + b.w > -10);
        const lastB = gs.buildings[gs.buildings.length - 1];
        if (lastB && lastB.x + lastB.w < W + 100) {
          const w = 30 + Math.random() * 60;
          gs.buildings.push({
            x: lastB.x + lastB.w + 5 + Math.random() * 15,
            w,
            h: 50 + Math.random() * 150,
            color: city.buildingColors[Math.floor(Math.random() * city.buildingColors.length)],
          });
        }
      }

      // Particles
      gs.particles = gs.particles.filter((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.life += 1;
        p.vy += 0.05;
        return p.life < p.maxLife;
      });

      // Screen shake
      if (gs.screenShake > 0) gs.screenShake *= 0.9;

      // ── Draw ──
      ctx.save();
      if (gs.screenShake > 0.5) {
        ctx.translate(
          (Math.random() - 0.5) * gs.screenShake * 2,
          (Math.random() - 0.5) * gs.screenShake * 2
        );
      }

      // Sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      city.sky.forEach((c, i) => skyGrad.addColorStop(i / (city.sky.length - 1), c));
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      // Stars
      for (const star of gs.stars) {
        const flicker = 0.7 + Math.sin(gs.frameCount * 0.05 + star.x) * 0.3;
        ctx.globalAlpha = star.brightness * flicker;
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Buildings (skyline)
      for (const b of gs.buildings) {
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x, H - b.h, b.w, b.h);
        // Windows
        ctx.fillStyle = `${city.accent}33`;
        for (let wy = H - b.h + 10; wy < H - 10; wy += 15) {
          for (let wx = b.x + 5; wx < b.x + b.w - 5; wx += 12) {
            if (Math.random() > 0.3) {
              ctx.fillRect(wx, wy, 5, 8);
            }
          }
        }
      }

      // Ground line
      ctx.strokeStyle = city.accent + "44";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, H - 2);
      ctx.lineTo(W, H - 2);
      ctx.stroke();

      // Obstacles
      for (const obs of gs.obstacles) {
        const topH = obs.gapY - obs.gapSize / 2;
        const bottomY = obs.gapY + obs.gapSize / 2;

        // Top pillar
        const tGrad = ctx.createLinearGradient(obs.x, 0, obs.x + 30, 0);
        tGrad.addColorStop(0, obs.color + "cc");
        tGrad.addColorStop(1, obs.color + "66");
        ctx.fillStyle = tGrad;
        ctx.fillRect(obs.x, 0, 30, topH);

        // Bottom pillar
        ctx.fillStyle = tGrad;
        ctx.fillRect(obs.x, bottomY, 30, H - bottomY);

        // Glow edges
        ctx.shadowColor = obs.color;
        ctx.shadowBlur = 10;
        ctx.strokeStyle = obs.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(obs.x, topH);
        ctx.lineTo(obs.x + 30, topH);
        ctx.moveTo(obs.x, bottomY);
        ctx.lineTo(obs.x + 30, bottomY);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // Particles
      for (const p of gs.particles) {
        const alpha = 1 - p.life / p.maxLife;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Plane
      if (gs.started) {
        ctx.save();
        ctx.translate(80, gs.planeY);
        ctx.rotate((gs.planeAngle * Math.PI) / 180);

        // Engine glow
        if (isThrusting() && !gs.gameOver) {
          ctx.shadowColor = city.accent;
          ctx.shadowBlur = 20;
          ctx.fillStyle = city.accent;
          ctx.beginPath();
          ctx.moveTo(-PLANE_SIZE, 0);
          ctx.lineTo(-PLANE_SIZE - 10 - Math.random() * 10, -3);
          ctx.lineTo(-PLANE_SIZE - 10 - Math.random() * 10, 3);
          ctx.closePath();
          ctx.fill();
          ctx.shadowBlur = 0;
        }

        // Fuselage
        ctx.fillStyle = "#e0e0e0";
        ctx.beginPath();
        ctx.moveTo(PLANE_SIZE, 0);
        ctx.lineTo(-PLANE_SIZE, -6);
        ctx.lineTo(-PLANE_SIZE, 6);
        ctx.closePath();
        ctx.fill();

        // Wing
        ctx.fillStyle = city.accent;
        ctx.beginPath();
        ctx.moveTo(-5, -2);
        ctx.lineTo(-12, -14);
        ctx.lineTo(2, -2);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-5, 2);
        ctx.lineTo(-12, 14);
        ctx.lineTo(2, 2);
        ctx.closePath();
        ctx.fill();

        // Tail
        ctx.fillStyle = city.accent + "aa";
        ctx.beginPath();
        ctx.moveTo(-PLANE_SIZE, -6);
        ctx.lineTo(-PLANE_SIZE - 5, -12);
        ctx.lineTo(-PLANE_SIZE + 3, -6);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }

      // City transition flash
      if (gs.transitioning) {
        ctx.fillStyle = `rgba(255,255,255,${gs.transitionAlpha * 0.3})`;
        ctx.fillRect(0, 0, W, H);
      }

      ctx.restore();

      animFrameRef.current = requestAnimationFrame(gameLoop);
    };

    animFrameRef.current = requestAnimationFrame(gameLoop);

    return () => {
      cancelAnimationFrame(animFrameRef.current);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [isThrusting, spawnParticles, endGame]);

  return (
    <div className="relative w-screen h-screen">
      <canvas ref={canvasRef} className="absolute inset-0" />

      {/* HUD */}
      {uiState === "playing" && (
        <div className="absolute top-0 left-0 right-0 p-4 flex justify-between items-start pointer-events-none">
          <div>
            <div className="text-4xl font-bold tabular-nums" style={{ textShadow: "0 0 20px rgba(255,255,255,0.3)" }}>
              {displayScore}
            </div>
            <div className="text-xs text-zinc-400 uppercase tracking-widest mt-1">{displayCity}</div>
          </div>
          <div className="text-right">
            <div className="text-sm text-zinc-400">
              {displaySpeed}x
            </div>
          </div>
        </div>
      )}

      {/* Menu */}
      {uiState === "menu" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="text-center max-w-md px-6">
            <h1 className="text-6xl md:text-8xl font-black tracking-tighter mb-2"
                style={{ background: "linear-gradient(135deg, #4fc3f7, #ff6b6b, #ffb74d)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
              MERCURY
            </h1>
            <p className="text-zinc-400 text-lg mb-1">Skyline Rush</p>
            <p className="text-zinc-600 text-sm mb-8">Pilot through procedurally generated cityscapes at blistering speed</p>

            {bestScore > 0 && (
              <p className="text-zinc-500 text-sm mb-4">Best: {bestScore}</p>
            )}

            <button
              onClick={initGame}
              className="px-8 py-3 bg-white text-black font-bold rounded-full hover:scale-105 transition-transform text-lg"
            >
              FLY
            </button>
            <p className="text-zinc-600 text-xs mt-4">
              Space / Tap / Click to thrust · Don&apos;t hit anything
            </p>

            {leaderboard.length > 0 && (
              <div className="mt-8 text-left">
                <h3 className="text-xs uppercase tracking-widest text-zinc-500 mb-2">Global Leaderboard</h3>
                <div className="space-y-1">
                  {leaderboard.slice(0, 10).map((entry, i) => (
                    <div key={i} className="flex justify-between text-sm">
                      <span className="text-zinc-400">
                        <span className="text-zinc-600 w-6 inline-block">{i + 1}.</span>
                        {entry.name}
                      </span>
                      <span className="text-zinc-500 tabular-nums">{entry.score}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Death screen */}
      {uiState === "dead" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="text-center max-w-sm px-6">
            <div className="text-6xl font-black tabular-nums mb-2">{displayScore}</div>
            <p className="text-zinc-400 mb-6">
              {displayScore > bestScore ? "New best!" : `Best: ${bestScore}`}
            </p>

            {!submitted ? (
              <div className="mb-6">
                <input
                  type="text"
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && submitScore()}
                  placeholder="Your name"
                  maxLength={20}
                  className="w-full px-4 py-2 bg-zinc-900 border border-zinc-700 rounded-lg text-center text-white placeholder-zinc-600 focus:outline-none focus:border-zinc-500 mb-2"
                />
                <button
                  onClick={submitScore}
                  disabled={!playerName.trim()}
                  className="px-6 py-2 bg-zinc-800 text-white rounded-lg hover:bg-zinc-700 transition-colors disabled:opacity-30 text-sm"
                >
                  Submit Score
                </button>
              </div>
            ) : (
              <p className="text-green-400 text-sm mb-6">Score submitted!</p>
            )}

            <button
              onClick={initGame}
              className="px-8 py-3 bg-white text-black font-bold rounded-full hover:scale-105 transition-transform"
            >
              RETRY
            </button>

            {leaderboard.length > 0 && (
              <div className="mt-6 text-left">
                <h3 className="text-xs uppercase tracking-widest text-zinc-500 mb-2">Leaderboard</h3>
                <div className="space-y-1">
                  {leaderboard.slice(0, 5).map((entry, i) => (
                    <div key={i} className="flex justify-between text-sm">
                      <span className="text-zinc-400">
                        <span className="text-zinc-600 w-6 inline-block">{i + 1}.</span>
                        {entry.name}
                      </span>
                      <span className="text-zinc-500 tabular-nums">{entry.score}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
