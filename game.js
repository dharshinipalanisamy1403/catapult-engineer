(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const levelDisplay = document.getElementById("level-display");
  const scoreDisplay = document.getElementById("score-display");
  const shotsDisplay = document.getElementById("shots-display");
  const targetsDisplay = document.getElementById("targets-display");
  const aimReadout = document.getElementById("aim-readout");
  const angleDownBtn = document.getElementById("angle-down-btn");
  const angleUpBtn = document.getElementById("angle-up-btn");
  const powerSlider = document.getElementById("power-slider");
  const launchBtn = document.getElementById("launch-btn");
  const resetBtn = document.getElementById("reset-btn");

  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayMessage = document.getElementById("overlay-message");
  const overlayBtn = document.getElementById("overlay-btn");

  const GROUND_Y = 475;
  const GRAVITY = 0.42;
  const MAX_PULL = 115;
  const LAUNCH_SCALE = 0.21;

  const CATAPULT_ANCHOR = { x: 165, y: GROUND_Y - 78 };

  const LEVELS = [
    {
      shots: 5,
      blocks: [
        { x: 640, y: GROUND_Y - 60, w: 24, h: 60, type: "wood", hp: 40 },
        { x: 720, y: GROUND_Y - 60, w: 24, h: 60, type: "wood", hp: 40 },
        { x: 632, y: GROUND_Y - 82, w: 120, h: 22, type: "wood", hp: 40 },
      ],
      targets: [
        { x: 692, y: GROUND_Y - 22, r: 18, hp: 25 },
      ],
    },
    {
      shots: 6,
      blocks: [
        { x: 580, y: GROUND_Y - 70, w: 24, h: 70, type: "stone", hp: 80 },
        { x: 680, y: GROUND_Y - 70, w: 24, h: 70, type: "stone", hp: 80 },
        { x: 572, y: GROUND_Y - 92, w: 140, h: 22, type: "wood", hp: 45 },
        { x: 605, y: GROUND_Y - 152, w: 20, h: 60, type: "wood", hp: 35 },
        { x: 660, y: GROUND_Y - 152, w: 20, h: 60, type: "wood", hp: 35 },
        { x: 598, y: GROUND_Y - 172, w: 90, h: 20, type: "wood", hp: 35 },
      ],
      targets: [
        { x: 642, y: GROUND_Y - 22, r: 18, hp: 25 },
        { x: 642, y: GROUND_Y - 112, r: 16, hp: 25 },
      ],
    },
    {
      shots: 6,
      blocks: [
        { x: 540, y: GROUND_Y - 80, w: 26, h: 80, type: "stone", hp: 90 },
        { x: 640, y: GROUND_Y - 80, w: 26, h: 80, type: "stone", hp: 90 },
        { x: 740, y: GROUND_Y - 80, w: 26, h: 80, type: "stone", hp: 90 },
        { x: 532, y: GROUND_Y - 102, w: 242, h: 22, type: "stone", hp: 85 },
        { x: 590, y: GROUND_Y - 162, w: 22, h: 60, type: "wood", hp: 40 },
        { x: 690, y: GROUND_Y - 162, w: 22, h: 60, type: "wood", hp: 40 },
        { x: 582, y: GROUND_Y - 182, w: 138, h: 20, type: "wood", hp: 40 },
      ],
      targets: [
        { x: 602, y: GROUND_Y - 22, r: 18, hp: 25 },
        { x: 702, y: GROUND_Y - 22, r: 18, hp: 25 },
        { x: 652, y: GROUND_Y - 122, r: 18, hp: 25 },
      ],
    },
  ];

  let currentLevelIndex = 0;
  let score = 0;
  let shotsLeft = 0;
  let gameState = "menu"; // menu | aiming | flying | level_clear | game_over | victory

  let isDragging = false;
  let aimAngleDeg = 45;
  let aimPowerPct = 75;
  let pullPos = { x: CATAPULT_ANCHOR.x, y: CATAPULT_ANCHOR.y };
  let projectile = null;
  let blocks = [];
  let targets = [];
  let particles = [];
  let trail = [];
  let settleTimer = 0;

  function loadLevel(index) {
    const level = LEVELS[index];
    currentLevelIndex = index;
    shotsLeft = level.shots;
    blocks = level.blocks.map((b) => ({ ...b, maxHp: b.hp, vx: 0, vy: 0 }));
    targets = level.targets.map((t) => ({ ...t, maxHp: t.hp, hitFlash: 0 }));
    particles = [];
    trail = [];
    projectile = null;
    isDragging = false;
    pullPos = { x: CATAPULT_ANCHOR.x, y: CATAPULT_ANCHOR.y };
    settleTimer = 0;
    updateHUD();
  }

  function updateHUD() {
    levelDisplay.textContent = `Level ${currentLevelIndex + 1} / ${LEVELS.length}`;
    scoreDisplay.textContent = score;
    shotsDisplay.textContent = shotsLeft;
    targetsDisplay.textContent = targets.length;
    const canAim = gameState === "aiming";
    launchBtn.disabled = !canAim;
    angleDownBtn.disabled = !canAim;
    angleUpBtn.disabled = !canAim;
    powerSlider.disabled = !canAim;
  }

  function showOverlay(title, message, btnText, nextAction) {
    overlayTitle.textContent = title;
    overlayMessage.textContent = message;
    overlayBtn.textContent = btnText;
    overlay.classList.remove("hidden");
    overlayBtn.onclick = () => {
      overlay.classList.add("hidden");
      nextAction();
    };
  }

  function getCanvasCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function clampPull(x, y) {
    const dx = x - CATAPULT_ANCHOR.x;
    const dy = y - CATAPULT_ANCHOR.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= MAX_PULL) {
      return { x, y };
    }
    const angle = Math.atan2(dy, dx);
    return {
      x: CATAPULT_ANCHOR.x + Math.cos(angle) * MAX_PULL,
      y: CATAPULT_ANCHOR.y + Math.sin(angle) * MAX_PULL,
    };
  }

  function syncPullFromAnglePower() {
    const rad = (aimAngleDeg * Math.PI) / 180;
    const dist = (aimPowerPct / 100) * MAX_PULL;
    pullPos = {
      x: CATAPULT_ANCHOR.x - Math.cos(rad) * dist,
      y: CATAPULT_ANCHOR.y + Math.sin(rad) * dist,
    };
    updateAimReadout();
  }

  function adjustAngle(delta) {
    if (gameState !== "aiming") return;
    aimAngleDeg = Math.max(10, Math.min(80, aimAngleDeg + delta));
    syncPullFromAnglePower();
  }

  function updateAimReadout() {
    if (isDragging) {
      const dx = CATAPULT_ANCHOR.x - pullPos.x;
      const dy = CATAPULT_ANCHOR.y - pullPos.y;
      aimPowerPct = Math.round((Math.hypot(dx, dy) / MAX_PULL) * 100);
      aimAngleDeg = Math.round((Math.atan2(-dy, dx) * 180) / Math.PI);
      powerSlider.value = Math.max(15, Math.min(100, aimPowerPct));
    }
    aimReadout.textContent = `Angle: ${aimAngleDeg}° | Power: ${aimPowerPct}%`;
  }

  function spawnParticles(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 4.5;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.5,
        life: 25 + Math.random() * 20,
        maxLife: 45,
        size: 2 + Math.random() * 3.5,
        color,
      });
    }
  }

  function launchProjectile() {
    const dx = CATAPULT_ANCHOR.x - pullPos.x;
    const dy = CATAPULT_ANCHOR.y - pullPos.y;
    const pullDist = Math.hypot(dx, dy);
    if (pullDist < 12) {
      pullPos = { x: CATAPULT_ANCHOR.x, y: CATAPULT_ANCHOR.y };
      return;
    }

    projectile = {
      x: pullPos.x,
      y: pullPos.y,
      vx: dx * LAUNCH_SCALE,
      vy: dy * LAUNCH_SCALE,
      r: 12,
      active: true,
    };
    shotsLeft -= 1;
    trail = [];
    settleTimer = 0;
    gameState = "flying";
    updateHUD();
  }

  function circleRectCollide(cx, cy, cr, rect) {
    const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy < cr * cr;
  }

  function updatePhysics() {
    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.15;
      p.life -= 1;
      if (p.life <= 0) {
        particles.splice(i, 1);
      }
    }

    if (gameState !== "flying" || !projectile) return;

    projectile.vy += GRAVITY;
    projectile.vx *= 0.997;
    projectile.x += projectile.vx;
    projectile.y += projectile.vy;

    trail.push({ x: projectile.x, y: projectile.y });
    if (trail.length > 28) trail.shift();

    // Ground collision
    if (projectile.y + projectile.r >= GROUND_Y) {
      projectile.y = GROUND_Y - projectile.r;
      projectile.vy *= -0.45;
      projectile.vx *= 0.78;
      if (Math.abs(projectile.vy) < 1.2) {
        projectile.vy = 0;
      }
    }

    // Block collisions
    for (let i = blocks.length - 1; i >= 0; i--) {
      const b = blocks[i];
      if (circleRectCollide(projectile.x, projectile.y, projectile.r, b)) {
        const speed = Math.hypot(projectile.vx, projectile.vy);
        const damage = speed * 4.2;
        b.hp -= damage;

        // Bounce projectile
        projectile.vx *= -0.45;
        projectile.vy *= -0.45;
        spawnParticles(
          projectile.x,
          projectile.y,
          b.type === "stone" ? "#94a3b8" : "#d97706",
          10
        );

        if (b.hp <= 0) {
          score += b.type === "stone" ? 100 : 50;
          spawnParticles(
            b.x + b.w / 2,
            b.y + b.h / 2,
            b.type === "stone" ? "#cbd5e1" : "#f59e0b",
            18
          );
          blocks.splice(i, 1);
          updateHUD();
        }
      }
    }

    // Target collisions
    for (let i = targets.length - 1; i >= 0; i--) {
      const t = targets[i];
      const dist = Math.hypot(projectile.x - t.x, projectile.y - t.y);
      if (dist < projectile.r + t.r) {
        const speed = Math.hypot(projectile.vx, projectile.vy);
        t.hp -= Math.max(25, speed * 5);
        t.hitFlash = 8;
        projectile.vx *= 0.6;
        projectile.vy *= 0.6;
        spawnParticles(t.x, t.y, "#ef4444", 16);

        if (t.hp <= 0) {
          score += 250;
          spawnParticles(t.x, t.y, "#22c55e", 24);
          targets.splice(i, 1);
          updateHUD();
        }
      }
    }

    // Check if level cleared
    if (targets.length === 0) {
      score += shotsLeft * 150;
      updateHUD();
      if (currentLevelIndex + 1 < LEVELS.length) {
        gameState = "level_clear";
        showOverlay(
          "Level Cleared!",
          `Great engineering! Bonus for ${shotsLeft} unused shot(s): +${shotsLeft * 150} pts.`,
          "Next Level",
          () => {
            loadLevel(currentLevelIndex + 1);
            gameState = "aiming";
          }
        );
      } else {
        gameState = "victory";
        showOverlay(
          "All Levels Complete!",
          `You conquered every fortress with a final score of ${score} points!`,
          "Play Again",
          () => {
            score = 0;
            loadLevel(0);
            gameState = "aiming";
          }
        );
      }
      return;
    }

    // Check if projectile stopped or went off-screen
    const speed = Math.hypot(projectile.vx, projectile.vy);
    const offScreen =
      projectile.x > canvas.width + 60 ||
      projectile.x < -60 ||
      projectile.y > canvas.height + 60;

    if (speed < 0.6 && projectile.y + projectile.r >= GROUND_Y - 2) {
      settleTimer += 1;
    } else {
      settleTimer = 0;
    }

    if (offScreen || settleTimer > 45) {
      projectile = null;
      if (shotsLeft > 0) {
        gameState = "aiming";
        pullPos = { x: CATAPULT_ANCHOR.x, y: CATAPULT_ANCHOR.y };
        updateHUD();
      } else {
        gameState = "game_over";
        showOverlay(
          "Out of Shots!",
          `You ran out of ammunition on Level ${currentLevelIndex + 1}.`,
          "Retry Level",
          () => {
            loadLevel(currentLevelIndex);
            gameState = "aiming";
          }
        );
      }
    }
  }

  function drawCloud(x, y, scale) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.beginPath();
    ctx.arc(x, y, 18 * scale, 0, Math.PI * 2);
    ctx.arc(x + 18 * scale, y - 6 * scale, 22 * scale, 0, Math.PI * 2);
    ctx.arc(x + 38 * scale, y, 17 * scale, 0, Math.PI * 2);
    ctx.arc(x + 19 * scale, y + 6 * scale, 16 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawMountain(peakX, peakY, baseWidth, color, snowColor) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(peakX - baseWidth / 2, GROUND_Y);
    ctx.lineTo(peakX, peakY);
    ctx.lineTo(peakX + baseWidth / 2, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Snow cap
    if (snowColor) {
      const capHeight = (GROUND_Y - peakY) * 0.28;
      const capHalfW = (baseWidth / 2) * 0.28;
      ctx.fillStyle = snowColor;
      ctx.beginPath();
      ctx.moveTo(peakX, peakY);
      ctx.lineTo(peakX - capHalfW, peakY + capHeight);
      ctx.lineTo(peakX - capHalfW * 0.3, peakY + capHeight * 0.85);
      ctx.lineTo(peakX + capHalfW * 0.25, peakY + capHeight * 1.05);
      ctx.lineTo(peakX + capHalfW, peakY + capHeight);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawBackground() {
    // Bright blue sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    skyGrad.addColorStop(0, "#38bdf8");
    skyGrad.addColorStop(0.55, "#7dd3fc");
    skyGrad.addColorStop(1, "#bae6fd");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, canvas.width, GROUND_Y);

    // Warm sun with soft glow
    ctx.fillStyle = "rgba(254, 240, 138, 0.35)";
    ctx.beginPath();
    ctx.arc(130, 85, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fde047";
    ctx.beginPath();
    ctx.arc(130, 85, 30, 0, Math.PI * 2);
    ctx.fill();

    // Fluffy clouds
    drawCloud(240, 90, 0.9);
    drawCloud(520, 68, 1.15);
    drawCloud(780, 110, 0.85);

    // Distant mountain range
    drawMountain(180, 220, 320, "#64748b", "#f1f5f9");
    drawMountain(410, 175, 380, "#475569", "#f8fafc");
    drawMountain(660, 200, 340, "#64748b", "#f1f5f9");
    drawMountain(870, 230, 300, "#475569", "#e2e8f0");

    // Rolling green hills (midground)
    ctx.fillStyle = "#4ade80";
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.quadraticCurveTo(150, GROUND_Y - 95, 340, GROUND_Y - 25);
    ctx.quadraticCurveTo(540, GROUND_Y - 110, 760, GROUND_Y - 20);
    ctx.quadraticCurveTo(880, GROUND_Y - 65, 960, GROUND_Y - 15);
    ctx.lineTo(960, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Foreground darker green hill
    ctx.fillStyle = "#22c55e";
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.quadraticCurveTo(220, GROUND_Y - 55, 460, GROUND_Y);
    ctx.quadraticCurveTo(700, GROUND_Y - 60, 960, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    // Ground platform (soil + grass top layer)
    const dirtGrad = ctx.createLinearGradient(0, GROUND_Y, 0, canvas.height);
    dirtGrad.addColorStop(0, "#78350f");
    dirtGrad.addColorStop(1, "#451a03");
    ctx.fillStyle = dirtGrad;
    ctx.fillRect(0, GROUND_Y, canvas.width, canvas.height - GROUND_Y);

    // Grass top strip
    ctx.fillStyle = "#16a34a";
    ctx.fillRect(0, GROUND_Y, canvas.width, 14);
    ctx.fillStyle = "#22c55e";
    ctx.fillRect(0, GROUND_Y, canvas.width, 5);

    // Grass blades along the ground platform
    ctx.fillStyle = "#16a34a";
    for (let x = 8; x < canvas.width; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y);
      ctx.lineTo(x + 4, GROUND_Y - 7);
      ctx.lineTo(x + 8, GROUND_Y);
      ctx.fill();
    }

    // Subtle pebbles in the ground platform
    ctx.fillStyle = "rgba(120, 53, 15, 0.55)";
    for (let x = 35; x < canvas.width; x += 75) {
      ctx.beginPath();
      ctx.ellipse(x, GROUND_Y + 32, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + 32, GROUND_Y + 46, 6, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stone launch pad under the catapult
    ctx.fillStyle = "#64748b";
    ctx.fillRect(CATAPULT_ANCHOR.x - 45, GROUND_Y - 4, 90, 10);
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 2;
    ctx.strokeRect(CATAPULT_ANCHOR.x - 45, GROUND_Y - 4, 90, 10);
  }

  function drawCatapult() {
    const baseX = CATAPULT_ANCHOR.x;
    const baseY = GROUND_Y;
    const pivotX = baseX + 4;
    const pivotY = baseY - 46;

    // Determine arm angle from pull position (or resting angle)
    let armAngle = -Math.PI * 0.68; // Resting forward-up angle
    if (gameState === "aiming" && isDragging) {
      armAngle = Math.atan2(pullPos.y - pivotY, pullPos.x - pivotX);
    } else if (gameState === "flying") {
      armAngle = -Math.PI * 0.28; // Snapped forward after launch
    }

    const armLength = 68;
    const cupX = pivotX + Math.cos(armAngle) * armLength;
    const cupY = pivotY + Math.sin(armAngle) * armLength;

    // 1. Back wheel (behind base)
    ctx.fillStyle = "#5c2d0c";
    ctx.beginPath();
    ctx.arc(baseX - 28, baseY - 12, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#291405";
    ctx.lineWidth = 3;
    ctx.stroke();

    // 2. Wooden A-frame support structure
    ctx.strokeStyle = "#291405";
    ctx.lineWidth = 13;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(baseX - 26, baseY - 14);
    ctx.lineTo(pivotX, pivotY);
    ctx.lineTo(baseX + 28, baseY - 14);
    ctx.stroke();

    ctx.strokeStyle = "#92400e";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(baseX - 26, baseY - 14);
    ctx.lineTo(pivotX, pivotY);
    ctx.lineTo(baseX + 28, baseY - 14);
    ctx.stroke();

    // Crossbeam
    ctx.strokeStyle = "#78350f";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(baseX - 16, baseY - 26);
    ctx.lineTo(baseX + 18, baseY - 26);
    ctx.stroke();

    // 3. Rotating launching arm
    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(armAngle);

    // Arm outline
    ctx.fillStyle = "#291405";
    ctx.fillRect(-14, -6, armLength + 14, 12);
    // Arm wood fill
    ctx.fillStyle = "#b45309";
    ctx.fillRect(-12, -4, armLength + 10, 8);

    // Wooden spoon / cup at the end of the arm
    ctx.fillStyle = "#78350f";
    ctx.strokeStyle = "#291405";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(armLength, 0, 14, -Math.PI * 0.55, Math.PI * 0.55, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();

    // 4. Visible round stone projectile sitting inside the catapult cup
    if (gameState === "aiming") {
      const projX = cupX;
      const projY = cupY;

      ctx.fillStyle = "#94a3b8";
      ctx.beginPath();
      ctx.arc(projX, projY, 12, 0, Math.PI * 2);
      ctx.fill();

      // Stone shading & highlight
      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.arc(projX - 3, projY - 3, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(projX, projY, 12, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 5. Heavy wooden base beam
    ctx.fillStyle = "#78350f";
    ctx.strokeStyle = "#291405";
    ctx.lineWidth = 3;
    ctx.fillRect(baseX - 42, baseY - 20, 86, 12);
    ctx.strokeRect(baseX - 42, baseY - 20, 86, 12);

    // 6. Front wheels with iron rims & hubs
    const wheelPositions = [baseX - 24, baseX + 24];
    for (const wx of wheelPositions) {
      const wy = baseY - 11;
      ctx.fillStyle = "#78350f";
      ctx.beginPath();
      ctx.arc(wx, wy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 3;
      ctx.stroke();

      // Iron hub
      ctx.fillStyle = "#94a3b8";
      ctx.beginPath();
      ctx.arc(wx, wy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Iron pivot bolt
    ctx.fillStyle = "#cbd5e1";
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pivotX, pivotY, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  function drawTrajectoryPreview() {
    if (!isDragging || gameState !== "aiming") return;
    const dx = CATAPULT_ANCHOR.x - pullPos.x;
    const dy = CATAPULT_ANCHOR.y - pullPos.y;
    if (Math.hypot(dx, dy) < 12) return;

    let simX = pullPos.x;
    let simY = pullPos.y;
    let simVx = dx * LAUNCH_SCALE;
    let simVy = dy * LAUNCH_SCALE;

    ctx.fillStyle = "rgba(56, 189, 248, 0.7)";
    for (let i = 0; i < 24; i++) {
      simVy += GRAVITY;
      simVx *= 0.997;
      simX += simVx;
      simY += simVy;
      if (i % 2 === 0 && simY < GROUND_Y) {
        ctx.beginPath();
        ctx.arc(simX, simY, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawBlocks() {
    for (const b of blocks) {
      const hpRatio = Math.max(0, b.hp / b.maxHp);
      ctx.fillStyle = b.type === "stone" ? "#64748b" : "#b45309";
      ctx.fillRect(b.x, b.y, b.w, b.h);

      ctx.strokeStyle = b.type === "stone" ? "#cbd5e1" : "#f59e0b";
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, b.y, b.w, b.h);

      // Damage cracks indicator
      if (hpRatio < 0.65) {
        ctx.strokeStyle = "rgba(15, 23, 42, 0.7)";
        ctx.beginPath();
        ctx.moveTo(b.x + 4, b.y + 4);
        ctx.lineTo(b.x + b.w - 4, b.y + b.h - 4);
        ctx.stroke();
      }
    }
  }

  function drawTargets() {
    for (const t of targets) {
      ctx.fillStyle = t.hitFlash > 0 ? "#ffffff" : "#ef4444";
      if (t.hitFlash > 0) t.hitFlash -= 1;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#fca5a5";
      ctx.lineWidth = 3;
      ctx.stroke();

      // Target core bullseye
      ctx.fillStyle = "#fef08a";
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawProjectileAndTrail() {
    for (let i = 0; i < trail.length; i++) {
      const pt = trail[i];
      const alpha = (i + 1) / trail.length;
      ctx.fillStyle = `rgba(248, 250, 252, ${alpha * 0.45})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 4 * alpha, 0, Math.PI * 2);
      ctx.fill();
    }

    if (projectile) {
      ctx.fillStyle = "#94a3b8";
      ctx.beginPath();
      ctx.arc(projectile.x, projectile.y, projectile.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.arc(projectile.x - 3, projectile.y - 3, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(projectile.x, projectile.y, projectile.r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    drawBackground();
    drawBlocks();
    drawTargets();
    drawTrajectoryPreview();
    drawCatapult();
    drawProjectileAndTrail();
    drawParticles();
  }

  function gameLoop() {
    updatePhysics();
    render();
    requestAnimationFrame(gameLoop);
  }

  // Pointer Events (Mouse & Touch)
  function onPointerDown(e) {
    if (gameState !== "aiming") return;
    const pos = getCanvasCoords(e.clientX, e.clientY);
    const dist = Math.hypot(pos.x - CATAPULT_ANCHOR.x, pos.y - CATAPULT_ANCHOR.y);
    if (dist <= 65) {
      isDragging = true;
      pullPos = clampPull(pos.x, pos.y);
      updateAimReadout();
    }
  }

  function onPointerMove(e) {
    if (!isDragging || gameState !== "aiming") return;
    const pos = getCanvasCoords(e.clientX, e.clientY);
    pullPos = clampPull(pos.x, pos.y);
    updateAimReadout();
  }

  function onPointerUp() {
    if (!isDragging || gameState !== "aiming") return;
    isDragging = false;
    updateAimReadout();
    launchProjectile();
  }

  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);

  angleDownBtn.addEventListener("click", () => adjustAngle(-3));
  angleUpBtn.addEventListener("click", () => adjustAngle(3));
  powerSlider.addEventListener("input", () => {
    if (gameState !== "aiming") return;
    aimPowerPct = Number(powerSlider.value);
    syncPullFromAnglePower();
  });
  launchBtn.addEventListener("click", () => {
    if (gameState === "aiming") {
      syncPullFromAnglePower();
      launchProjectile();
    }
  });

  window.addEventListener("keydown", (e) => {
    if (gameState !== "aiming") return;
    if (e.key === "ArrowUp" || e.key === "ArrowRight") {
      e.preventDefault();
      adjustAngle(2);
    } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
      e.preventDefault();
      adjustAngle(-2);
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      syncPullFromAnglePower();
      launchProjectile();
    }
  });

  resetBtn.addEventListener("click", () => {
    overlay.classList.add("hidden");
    loadLevel(currentLevelIndex);
    gameState = "aiming";
  });

  // Initialize
  loadLevel(0);
  showOverlay(
    "Catapult Engineer",
    "Drag the catapult pouch back to aim and set power. Release to launch and destroy all target cores!",
    "Start Game",
    () => {
      gameState = "aiming";
    }
  );
  requestAnimationFrame(gameLoop);
})();
