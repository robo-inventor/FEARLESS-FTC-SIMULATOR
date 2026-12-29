(() => {
"use strict";

const canvas = document.getElementById("field");
const ctx = canvas.getContext("2d");

const el = id => document.getElementById(id);

let W = 0, H = 0, dpr = 1;
let keys = {};

let robot = { x: 0.73, z: 0.73, a: 0 };

let speed = 0.65;
let intake = false;
let fly = false;
let practice = false;
let running = false;

let remaining = 150;
let phase = "PRE-MATCH";

let red = 0;
let blue = 0;
let collected = 0;
let launched = 0;

let last = performance.now();
let balls = [];

let camera = { x: 0, y: 0, zoom: 1 };
let drag = null;

const pollen = Array.from({ length: 40 }, (_, i) => {
  const a = i * 2.399;
  const r = 1.5 + (i % 5) * 0.48;

  return {
    x: Math.cos(a) * r,
    z: Math.sin(a) * r,
    active: true
  };
});

function resize() {
  const r = canvas.getBoundingClientRect();

  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = r.width;
  H = r.height;

  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

if ("ResizeObserver" in window) {
  new ResizeObserver(resize).observe(canvas);
} else {
  window.addEventListener("resize", resize);
}

resize();

function project(x, z, y = 0) {
  const scale = Math.min(W, H) * 0.047 * camera.zoom;

  return {
    x: W / 2 + (x - z) * scale * 0.72 + camera.x,
    y: H * 0.53 + (x + z) * scale * 0.38
       - y * scale * 0.9 + camera.y
  };
}

function poly(points, fill, stroke = "#26394c", lw = 1) {
  ctx.beginPath();

  points.forEach((p, i) => {
    const q = project(p[0], p[1], p[2] || 0);

    if (i) ctx.lineTo(q.x, q.y);
    else ctx.moveTo(q.x, q.y);
  });

  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.lineWidth = lw;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function line(a, b, color, width = 1) {
  const p = project(a[0], a[1]);
  const q = project(b[0], b[1]);

  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(q.x, q.y);

  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function circle(x, z, r, color, y = 0) {
  const p = project(x, z, y);
  const s = Math.min(W, H) * 0.047 * camera.zoom;

  ctx.beginPath();
  ctx.ellipse(
    p.x, p.y,
    r * s * 0.8,
    r * s * 0.45,
    0, 0, Math.PI * 2
  );

  ctx.fillStyle = color;
  ctx.fill();

  ctx.strokeStyle = "#172331";
  ctx.stroke();
}

function draw() {
  ctx.clearRect(0, 0, W, H);

  // Main field
  poly(
    [[-6,-6],[-6,6],[6,6],[6,-6]],
    "#555f6b",
    "#a2afbd",
    2
  );

  // Field tiles
  for (let i = -6; i <= 6; i += 2) {
    line([-6,i], [6,i], "#34424e", 1);
    line([i,-6], [i,6], "#34424e", 1);
  }

  // Alliance areas
  poly(
    [[-6.7,-6.7],[-6.7,-4.2],[-4.2,-4.2],[-4.2,-6.7]],
    "#7b2935",
    "#d74a58"
  );

  poly(
    [[4.2,4.2],[4.2,6.7],[6.7,6.7],[6.7,4.2]],
    "#204d9b",
    "#4389f0"
  );

  // Central HIVE
  poly(
    [[-1.15,-0.9],[-1.15,0.9],[1.15,0.9],[1.15,-0.9]],
    "#25394c",
    "#aab8c8",
    2
  );

  circle(-0.55, 0, 0.48, "#e84955", 0.25);
  circle(0.55, 0, 0.48, "#337fe8", 0.25);

  // Four FLOWERS
  [
    [-4.6,-4.6],
    [4.6,-4.6],
    [-4.6,4.6],
    [4.6,4.6]
  ].forEach((p, i) => {
    circle(p[0], p[1], 0.52, "#27865b", 0.05);
    circle(
      p[0], p[1], 0.28,
      i % 2 ? "#3e82db" : "#d9ad43",
      0.12
    );
  });

  // POLLEN
  pollen.forEach(p => {
    if (p.active) {
      circle(p.x, p.z, 0.14, "#f4d43e", 0.08);
    }
  });

  // Robot
  const c = Math.cos(robot.a);
  const s = Math.sin(robot.a);

  const pts = [
    [-0.52,-0.47],
    [0.52,-0.47],
    [0.52,0.47],
    [-0.52,0.47]
  ].map(([x,z]) => [
    robot.x + x*c - z*s,
    robot.z + x*s + z*c
  ]);

  poly(pts, "#aebbc8", "#e4edf7", 2);

  // Robot direction indicator
  line(
    [robot.x, robot.z],
    [
      robot.x - 0.9 * Math.sin(robot.a),
      robot.z - 0.9 * Math.cos(robot.a)
    ],
    "#61b2ff",
    4
  );

  circle(robot.x, robot.z, 0.12, "#172331", 0.2);

  // Launched POLLEN
  balls.forEach(b => {
    circle(b.x, b.z, 0.14, "#f4d43e", 0.1);
  });
}

function status(message) {
  el("status").textContent = message;
}

function updateScore() {
  el("redScore").textContent = red;
  el("blueScore").textContent = blue;
}

function toggle(which) {
  if (which === "intake") {
    intake = !intake;
    el("intakeState").textContent = intake ? "ON" : "OFF";

    status(
      intake
        ? "Intake on: drive over POLLEN to collect."
        : "Intake off."
    );
  } else {
    fly = !fly;
    el("flyState").textContent = fly ? "ON" : "OFF";

    status(
      fly
        ? "Flywheel spinning."
        : "Flywheel stopped."
    );
  }
}

function launch() {
  if (!running && !practice) {
    return status("Start a match or practice first.");
  }

  if (!fly) {
    return status("Turn on the flywheel first.");
  }

  if (!collected) {
    return status("Collect POLLEN with the intake first.");
  }

  collected--;
  launched++;

  el("collected").textContent = collected;
  el("launched").textContent = launched;

  const a = robot.a;

  balls.push({
    x: robot.x - 0.7 * Math.sin(a),
    z: robot.z - 0.7 * Math.cos(a),
    vx: -Math.sin(a) * 0.13,
    vz: -Math.cos(a) * 0.13,
    life: 65
  });

  status("POLLEN launched.");
}

function start(p) {
  practice = p;
  running = !p;

  remaining = 150;
  phase = p ? "PRACTICE" : "AUTO";

  red = 0;
  blue = 0;
  collected = 0;
  launched = 0;

  el("collected").textContent = "0";
  el("launched").textContent = "0";

  updateScore();

  el("matchState").textContent =
    p ? "Practice active" : "Match active";

  status(
    p
      ? "Practice mode started."
      : "Match started: AUTO period."
  );
}

// Buttons
el("start").onclick = () => start(false);
el("practice").onclick = () => start(true);

el("reset").onclick = () => {
  running = false;
  practice = false;

  remaining = 150;
  phase = "PRE-MATCH";

  robot = { x: 0.73, z: 0.73, a: 0 };

  intake = false;
  fly = false;

  collected = 0;
  launched = 0;
  red = 0;
  blue = 0;

  balls = [];

  pollen.forEach(p => p.active = true);

  el("intakeState").textContent = "OFF";
  el("flyState").textContent = "OFF";
  el("matchState").textContent = "Ready";

  el("collected").textContent = "0";
  el("launched").textContent = "0";

  updateScore();
  status("Simulation reset.");
};

el("intake").onclick = () => toggle("intake");
el("fly").onclick = () => toggle("fly");
el("launch").onclick = launch;

el("speed").oninput = e => {
  speed = Number(e.target.value) / 100;
  el("speedLabel").textContent = e.target.value + "%";
};

el("angle").oninput = e => {
  el("angleLabel").textContent = e.target.value + "°";
};

// On-screen drive controls
document.querySelectorAll("[data-key]").forEach(button => {
  const k = button.dataset.key;

  button.addEventListener("pointerdown", e => {
    e.preventDefault();
    keys[k] = true;
  });

  ["pointerup", "pointerleave", "pointercancel"].forEach(event => {
    button.addEventListener(event, () => {
      keys[k] = false;
    });
  });
});

// Keyboard controls
window.addEventListener("keydown", e => {
  const k = e.key.toLowerCase();

  keys[k] = true;

  if (
    [" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)
  ) {
    e.preventDefault();
  }

  if (k === "i") toggle("intake");
  if (k === "f") toggle("fly");
  if (k === " ") launch();
});

window.addEventListener("keyup", e => {
  keys[e.key.toLowerCase()] = false;
});

// Camera movement
canvas.addEventListener("pointerdown", e => {
  drag = { x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener("pointermove", e => {
  if (drag) {
    camera.x += e.clientX - drag.x;
    camera.y += e.clientY - drag.y;

    drag = {
      x: e.clientX,
      y: e.clientY
    };
  }
});

canvas.addEventListener("pointerup", () => {
  drag = null;
});

canvas.addEventListener("pointercancel", () => {
  drag = null;
});

canvas.addEventListener("wheel", e => {
  camera.zoom = Math.max(
    0.65,
    Math.min(1.7, camera.zoom - e.deltaY * 0.001)
  );

  e.preventDefault();
}, { passive: false });

// Main simulation loop
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.04);
  last = now;

  // Match timer
  if (running) {
    remaining = Math.max(0, remaining - dt);

    if (remaining === 0) {
      running = false;
      phase = "MATCH END";

      el("matchState").textContent = "Complete";
      status("Match complete. Reset to play again.");
    } else {
      phase =
        remaining > 120 ? "AUTO" :
        remaining > 112 ? "TRANSITION" :
        "TELEOP";
    }
  }

  // Drive calculations
  const forward =
    (keys.w || keys.arrowup ? 1 : 0) -
    (keys.s || keys.arrowdown ? 1 : 0);

  const turn =
    (keys.a || keys.arrowleft ? 1 : 0) -
    (keys.d || keys.arrowright ? 1 : 0);

  robot.a += turn * dt * 1.8 * speed;

  robot.x +=
    -Math.sin(robot.a) * forward * dt * 2.5 * speed;

  robot.z +=
    -Math.cos(robot.a) * forward * dt * 2.5 * speed;

  robot.x = Math.max(-5.3, Math.min(5.3, robot.x));
  robot.z = Math.max(-5.3, Math.min(5.3, robot.z));

  // Intake collection
  if (intake) {
    for (const p of pollen) {
      if (
        p.active &&
        Math.hypot(p.x - robot.x, p.z - robot.z) < 0.65
      ) {
        p.active = false;
        collected++;

        el("collected").textContent = collected;
        status("POLLEN collected.");
      }
    }
  }

  // Projectile movement and simplified target scoring
  balls = balls.filter(b => {
    b.x += b.vx;
    b.z += b.vz;
    b.life--;

    if (Math.abs(b.x) < 1.1 && Math.abs(b.z) < 1.1) {
      blue += 20;
      updateScore();

      status("Simulated HIVE target reached: +20 BLUE.");
      return false;
    }

    return b.life > 0;
  });

  // Update display
  el("phase").textContent = phase;

  const sec = Math.ceil(remaining);

  el("clock").textContent =
    String(Math.floor(sec / 60)).padStart(2, "0") +
    ":" +
    String(sec % 60).padStart(2, "0");

  draw();

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

})();
