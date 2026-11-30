// Drawing only: world state and the current screen in, pixels out. The camera follows the
// player through the city; the HUD, minimap and menus are drawn in screen space on top.
// Night is a translucent overlay plus light glows, so the same city reads at noon and 2 am.
import { FONT, PALETTE, PLAYER, TILE, WORLD } from './config.js?v=16';
import { T_GROUND, T_PARK, T_PIER, T_ROAD, T_SAND, T_WATER } from './city.js?v=16';
import { hash2 } from './random.js?v=16';
import { STORY_INTRO } from './missions.js?v=16';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const MAP_W = 196;
const MAP_H = 140;

function shade(hex, f) {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

/** 1 in full day, 0 in deep night, from the world's clock. */
export function daylight(timeOfDay) {
  const sun = Math.sin((timeOfDay - 0.25) * Math.PI * 2);
  return Math.min(1, Math.max(0, sun * 1.5 + 0.12));
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const camera = { x: 0, y: 0, w: 1280, h: 720 };
  let mapCanvas = null;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    camera.w = canvas.clientWidth;
    camera.h = canvas.clientHeight;
  }
  window.addEventListener('resize', resize);
  resize();

  function buildMap(city) {
    mapCanvas = document.createElement('canvas');
    mapCanvas.width = MAP_W;
    mapCanvas.height = MAP_H;
    const m = mapCanvas.getContext('2d');
    const sx = MAP_W / WORLD.width;
    const sy = MAP_H / WORLD.height;
    for (let r = 0; r < city.tiles.length / 56; r += 1) {
      for (let c = 0; c < 56; c += 1) {
        const t = city.tileAt(c, r);
        m.fillStyle = t === T_ROAD ? '#565d66' : t === T_WATER ? '#14486b' : t === T_PARK ? '#3e6b35' : t === T_PIER ? '#6e5136' : t === T_SAND ? '#c2b280' : '#43484f';
        m.fillRect(Math.floor(c * TILE * sx), Math.floor(r * TILE * sy), Math.ceil(TILE * sx), Math.ceil(TILE * sy));
      }
    }
  }

  function drawTiles(state, cam) {
    const city = state.city;
    const c0 = Math.max(0, Math.floor(cam.x / TILE));
    const r0 = Math.max(0, Math.floor(cam.y / TILE));
    const c1 = Math.min(55, Math.ceil((cam.x + cam.w) / TILE));
    const r1 = Math.min(39, Math.ceil((cam.y + cam.h) / TILE));
    for (let r = r0; r <= r1; r += 1) {
      for (let c = c0; c <= c1; c += 1) {
        const t = city.tileAt(c, r);
        const x = c * TILE;
        const y = r * TILE;
        if (t === T_ROAD) {
          ctx.fillStyle = PALETTE.road;
          ctx.fillRect(x, y, TILE, TILE);
          ctx.fillStyle = 'rgba(255,255,255,0.05)';
          if ((c + r) % 2 === 0) ctx.fillRect(x, y, TILE, 2);
        } else if (t === T_WATER) {
          const deep = (c * 7 + r * 13) % 5 === 0;
          ctx.fillStyle = deep ? PALETTE.waterDeep : PALETTE.water;
          ctx.fillRect(x, y, TILE, TILE);
          ctx.fillStyle = 'rgba(140,200,240,0.13)';
          const off = (state.time * 14 + c * 23 + r * 41) % 48;
          ctx.fillRect(x + off - 8, y + ((c * 31 + r * 17) % 40) + 8, 18, 2);
        } else if (t === T_PARK) {
          ctx.fillStyle = PALETTE.grass;
          ctx.fillRect(x, y, TILE, TILE);
          if ((c + r) % 3 === 0) {
            ctx.fillStyle = PALETTE.parkPath;
            ctx.fillRect(x, y + TILE / 2 - 3, TILE, 6);
          }
        } else if (t === T_PIER) {
          ctx.fillStyle = PALETTE.pier;
          ctx.fillRect(x, y, TILE, TILE);
          ctx.fillStyle = 'rgba(0,0,0,0.18)';
          ctx.fillRect(x, y + 20, TILE, 3);
          ctx.fillRect(x, y + 44, TILE, 3);
        } else if (t === T_SAND) {
          ctx.fillStyle = PALETTE.sand;
          ctx.fillRect(x, y, TILE, TILE);
        } else {
          // Block ground: sidewalk-bright if it touches a road, plain concrete inside.
          const nearRoad = city.tileAt(c + 1, r) === T_ROAD || city.tileAt(c - 1, r) === T_ROAD || city.tileAt(c, r + 1) === T_ROAD || city.tileAt(c, r - 1) === T_ROAD;
          ctx.fillStyle = nearRoad ? PALETTE.sidewalk : PALETTE.blockGround;
          ctx.fillRect(x, y, TILE, TILE);
        }
      }
    }
    // Lane dashes: along the middle of every road band.
    ctx.fillStyle = PALETTE.lane;
    for (let c = 0; c < 56; c += 1) {
      if (c % 8 !== 6) continue;
      const x = (c + 1) * TILE - 2;
      for (let y = Math.floor(cam.y / 64) * 64; y < cam.y + cam.h; y += 64) {
        if (y > 36 * TILE) break;
        ctx.fillRect(x, y + 14, 4, 36);
      }
    }
    for (let r = 0; r < 40; r += 1) {
      if (r % 8 !== 6 || r >= 36) continue; // no lane paint on the sand, pier or bay
      const y = (r + 1) * TILE - 2;
      for (let x = Math.floor(cam.x / 64) * 64; x < cam.x + cam.w; x += 64) {
        ctx.fillRect(x + 14, y, 36, 4);
      }
    }
  }

  function drawBuilding(b, night) {
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(b.x + 7, b.y + 9, b.w, b.h);
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = shade(b.color, 1.18);
    ctx.fillRect(b.x + 5, b.y + 5, b.w - 10, b.h - 10);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    const iw = Math.max(8, b.w * 0.34);
    const ih = Math.max(8, b.h * 0.34);
    ctx.fillRect(b.x + (b.w - iw) / 2, b.y + (b.h - ih) / 2, iw, ih);
    if (night > 0.25) {
      const cols = Math.max(1, Math.floor(b.w / 30));
      const rows = Math.max(1, Math.floor(b.h / 30));
      for (let i = 0; i < cols; i += 1) {
        for (let j = 0; j < rows; j += 1) {
          if (hash2(b.seed, i * 31 + j) < night * 0.55) {
            ctx.fillStyle = 'rgba(255,205,110,0.9)';
            ctx.fillRect(b.x + 10 + i * 30, b.y + 10 + j * 30, 7, 9);
          }
        }
      }
    }
  }

  function drawCar(car, state) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(-21, -9, 46, 24);
    ctx.fillStyle = car.hp <= 0 ? '#26262a' : car.color;
    ctx.beginPath();
    ctx.roundRect(-23, -12, 46, 24, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(16,24,32,0.85)';
    ctx.beginPath();
    ctx.roundRect(-6, -9, 15, 18, 3);
    ctx.fill();
    ctx.fillStyle = shade(car.color === '#26262a' ? '#26262a' : car.color, 1.25);
    ctx.fillRect(-13, -8, 8, 16);
    ctx.fillStyle = '#14181d';
    ctx.fillRect(-19, -14, 9, 4);
    ctx.fillRect(-19, 10, 9, 4);
    ctx.fillRect(11, -14, 9, 4);
    ctx.fillRect(11, 10, 9, 4);
    if (car.kind === 'taxi') {
      ctx.fillStyle = '#ffd23e';
      ctx.fillRect(-2, -12, 5, 24);
    }
    if (car.kind === 'sport') {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(-21, -3, 40, 6);
      ctx.fillStyle = '#1c1f24';
      ctx.fillRect(-24, -11, 4, 22);
    }
    if (car.kind === 'police') {
      ctx.fillStyle = '#eef1f5';
      ctx.fillRect(-11, -12, 13, 24);
      const flash = Math.floor(state.time * 4) % 2 === 0;
      ctx.fillStyle = flash ? '#ff3b30' : '#3b82f6';
      ctx.fillRect(-4, -6, 7, 12);
    }
    if (car.hp < 45 && car.hp > 0) {
      ctx.fillStyle = 'rgba(20,20,20,0.35)';
      ctx.fillRect(6, -10, 12, 20);
    }
    ctx.restore();
  }

  function drawPerson(x, y, angle, color, opts = {}) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(1, 3, 11, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    if (opts.down) {
      ctx.rotate(angle);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8c39e';
      ctx.beginPath();
      ctx.arc(13, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = opts.head || '#e8c39e';
    ctx.beginPath();
    ctx.arc(2, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    if (opts.gun) {
      ctx.strokeStyle = '#14181d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(6, 3);
      ctx.lineTo(17, 3);
      ctx.stroke();
    }
    if (opts.swing) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 24, -0.7, 0.7);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWorld(state, screen) {
    const p = state.player;
    const focusX = p.car ? p.car.x : p.x;
    const focusY = p.car ? p.car.y : p.y;
    const shakeX = state.shake ? (Math.random() - 0.5) * state.shake : 0;
    const shakeY = state.shake ? (Math.random() - 0.5) * state.shake : 0;
    camera.x = Math.min(Math.max(focusX - camera.w / 2, 0), Math.max(0, WORLD.width - camera.w)) + shakeX;
    camera.y = Math.min(Math.max(focusY - camera.h / 2, 0), Math.max(0, WORLD.height - camera.h)) + shakeY;
    if (WORLD.width < camera.w) camera.x = (WORLD.width - camera.w) / 2;
    if (WORLD.height < camera.h) camera.y = (WORLD.height - camera.h) / 2;

    const day = daylight(state.timeOfDay);
    const night = 1 - day;
    ctx.fillStyle = '#20262e';
    ctx.fillRect(0, 0, camera.w, camera.h);
    ctx.save();
    ctx.translate(-camera.x, -camera.y);

    drawTiles(state, camera);
    const city = state.city;
    for (const crate of city.crates) {
      if (!onScreen(crate.x, crate.y, 60)) continue;
      ctx.fillStyle = '#7a5c38';
      ctx.fillRect(crate.x, crate.y, crate.w, crate.h);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(crate.x + 2, crate.y + 2, crate.w - 4, crate.h - 4);
    }
    for (const tree of city.trees) {
      if (!onScreen(tree.x, tree.y, 60)) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.arc(tree.x + 3, tree.y + 5, tree.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2d5427';
      ctx.beginPath();
      ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3f7038';
      ctx.beginPath();
      ctx.arc(tree.x - tree.r * 0.25, tree.y - tree.r * 0.25, tree.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const b of city.buildings) {
      if (b.x + b.w < camera.x - 40 || b.y + b.h < camera.y - 40 || b.x > camera.x + camera.w + 40 || b.y > camera.y + camera.h + 40) continue;
      drawBuilding(b, night);
    }
    // Tap-to-move destination marker.
    if (typeof window !== 'undefined' && window.__kotaTap && onScreen(window.__kotaTap.x, window.__kotaTap.y, 40)) {
      const tp = window.__kotaTap;
      const pulse = 8 + Math.sin(state.time * 6) * 2.5;
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(tp.x - pulse, tp.y - pulse);
      ctx.lineTo(tp.x + pulse, tp.y + pulse);
      ctx.moveTo(tp.x + pulse, tp.y - pulse);
      ctx.lineTo(tp.x - pulse, tp.y + pulse);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
    // Pickups.
    for (const pk of state.pickups) {
      if (!pk.active || !onScreen(pk.x, pk.y, 50)) continue;
      const bob = Math.sin(state.time * 3 + pk.bob) * 3;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.arc(pk.x, pk.y + bob, 15, 0, Math.PI * 2);
      ctx.fill();
      if (pk.kind === 'cash') {
        ctx.fillStyle = PALETTE.cash;
        ctx.beginPath();
        ctx.arc(pk.x, pk.y + bob, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0d3312';
        ctx.font = `700 12px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('$', pk.x, pk.y + bob + 4);
      } else if (pk.kind === 'health') {
        ctx.fillStyle = '#f4f6f8';
        ctx.fillRect(pk.x - 9, pk.y + bob - 9, 18, 18);
        ctx.fillStyle = PALETTE.health;
        ctx.fillRect(pk.x - 2.5, pk.y + bob - 6, 5, 12);
        ctx.fillRect(pk.x - 6, pk.y + bob - 2.5, 12, 5);
      } else if (pk.kind === 'ammo') {
        ctx.fillStyle = PALETTE.ammo;
        ctx.fillRect(pk.x - 8, pk.y + bob - 6, 16, 12);
        ctx.fillStyle = '#5c4303';
        ctx.fillRect(pk.x - 8, pk.y + bob - 6, 16, 4);
      } else if (pk.kind === 'pistol') {
        ctx.fillStyle = '#ffd23e';
        ctx.beginPath();
        ctx.arc(pk.x, pk.y + bob, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#14181d';
        ctx.fillRect(pk.x - 8, pk.y + bob - 3, 15, 5);
        ctx.fillRect(pk.x + 2, pk.y + bob + 1, 4, 7);
      }
    }
    // People, then cars, then the player.
    for (const ped of state.peds) {
      if (!onScreen(ped.x, ped.y, 40)) continue;
      drawPerson(ped.x, ped.y, ped.angle, ped.color, { down: ped.state === 'down' });
    }
    for (const g of state.guards) {
      if (!onScreen(g.x, g.y, 40)) continue;
      drawPerson(g.x, g.y, g.angle, '#7a1f1f', { gun: true, head: '#d8b08c' });
    }
    for (const car of state.cars) {
      if (!onScreen(car.x, car.y, 70)) continue;
      if (state.missionCar === car && car.driver === 'parked') {
        ctx.fillStyle = 'rgba(255,60,60,0.25)';
        ctx.beginPath();
        ctx.arc(car.x, car.y, 30 + Math.sin(state.time * 4) * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      drawCar(car, state);
    }
    if (!p.car) {
      drawPerson(p.x, p.y, p.angle, PALETTE.player, { swing: p.swingT > 0.2, gun: p.hasPistol, head: PALETTE.playerTrim });
      if (p.bust > 0.02) {
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 22, -Math.PI / 2, -Math.PI / 2 + p.bust * Math.PI * 2);
        ctx.stroke();
      }
    }
    // Tracers and particles.
    for (const t of state.tracers) {
      ctx.strokeStyle = `rgba(255,220,120,${1 - t.t / t.life})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(t.x1, t.y1);
      ctx.lineTo(t.x2, t.y2);
      ctx.stroke();
    }
    for (const pt of state.particles) {
      ctx.globalAlpha = 1 - pt.t / pt.life;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // Night: dim the world, then punch the lights back in.
    if (night > 0.03) {
      ctx.fillStyle = `rgba(7,10,38,${night * 0.52})`;
      ctx.fillRect(0, 0, camera.w, camera.h);
      ctx.save();
      ctx.translate(-camera.x, -camera.y);
      ctx.globalCompositeOperation = 'lighter';
      for (const l of state.city.lights) {
        if (!onScreen(l.x, l.y, 120)) continue;
        const grad = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, 92);
        grad.addColorStop(0, `rgba(255,196,92,${0.20 * night})`);
        grad.addColorStop(1, 'rgba(255,196,92,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(l.x - 92, l.y - 92, 184, 184);
      }
      for (const car of state.cars) {
        if (!onScreen(car.x, car.y, 200)) continue;
        const grad = ctx.createRadialGradient(car.x, car.y, 6, car.x + car.dirX * 90, car.y + car.dirY * 90, 110);
        grad.addColorStop(0, `rgba(255,240,190,${0.13 * night})`);
        grad.addColorStop(1, 'rgba(255,240,190,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(car.x + car.dirX * 60, car.y + car.dirY * 60, 80, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
    }
    return { day, night };
  }

  function onScreen(x, y, pad) {
    return x > camera.x - pad && y > camera.y - pad && x < camera.x + camera.w + pad && y < camera.y + camera.h + pad;
  }

  function panel(x, y, w, h, alpha = 0.72) {
    ctx.fillStyle = `rgba(10,16,24,${alpha})`;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
  }
  function text(str, x, y, size, color, align = 'left', weight = 600) {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }
  function stars(wanted) {
    const n = Math.ceil(wanted);
    let s = '';
    for (let i = 0; i < 5; i += 1) s += i < n ? '★' : '☆';
    return s;
  }
  function clockText(timeOfDay) {
    const mins = Math.floor(timeOfDay * 24 * 60);
    const hh = String(Math.floor(mins / 60)).padStart(2, '0');
    const mm = String(mins % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function drawHUD(state, world, screen) {
    const p = state.player;
    const w = camera.w;
    // Health and cash, top-left.
    panel(14, 14, 218, 62);
    ctx.fillStyle = '#3a1216';
    ctx.fillRect(24, 24, 160, 13);
    const hpFrac = Math.max(0, p.health / PLAYER.maxHealth);
    ctx.fillStyle = hpFrac > 0.3 ? '#69d66f' : '#ff5d5d';
    ctx.fillRect(24, 24, 160 * hpFrac, 13);
    text('HP', 192, 35, 12, PALETTE.muted);
    text(`$ ${Math.floor(p.cash)}`, 24, 66, 21, '#8be28b');
    if (p.car) {
      const carHp = Math.max(0, Math.round(p.car.hp));
      ctx.fillStyle = '#22262c';
      ctx.fillRect(120, 52, 90, 8);
      ctx.fillStyle = carHp > 35 ? '#7fb2e0' : '#ff5d5d';
      ctx.fillRect(120, 52, 90 * (carHp / 100), 8);
      text('CAR', 120, 48, 9, PALETTE.muted);
    }
    // Wanted and clock, top-right.
    const starText = stars(state.wanted);
    panel(w - 196, 14, 182, 62);
    text(starText, w - 105, 44, 25, state.wanted > 0 ? '#ffd23e' : '#5a6672', 'center');
    text(clockText(state.timeOfDay), w - 105, 68, 13, PALETTE.muted, 'center');
    text('v16', w - 16, 90, 10, 'rgba(245,240,230,0.4)', 'right');
    // Objective, top-centre.
    const objective = world.objectiveText();
    if (screen === SCREEN_PLAY && objective) {
      ctx.font = `600 15px ${FONT}`;
      const tw = Math.min(ctx.measureText(objective).width + 34, w - 480);
      panel((w - tw) / 2, 14, tw, 40);
      text(objective, w / 2, 40, 15, PALETTE.text, 'center');
      const target = world.stepTarget();
      if (target) {
        const d = Math.round(Math.hypot(target.x - p.x, target.y - p.y) / 10);
        text(`${d} m`, w / 2, 68, 12, PALETTE.marker, 'center');
      }
      if (state.missionTimer !== null) {
        const left = Math.max(0, state.missionTimer);
        const label = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
        text(label, w / 2 + tw / 2 + 34, 41, 19, left < 15 ? '#ff5d5d' : PALETTE.text, 'left');
      }
    }
    // Mission banner.
    if (state.banner) {
      const b = state.banner;
      const alpha = Math.min(1, (b.dur - b.t) / 0.8, b.t / 0.3 + 0.2);
      ctx.globalAlpha = Math.max(0, alpha);
      panel(w / 2 - 300, 86, 600, 74, 0.8);
      text(b.title, w / 2, 116, 19, PALETTE.marker, 'center', 700);
      wrapText(b.text, w / 2, 140, 560, 15, PALETTE.text);
      ctx.globalAlpha = 1;
    }
    // Minimap: bottom-left on desktop; on touch screens it shrinks and moves to
    // the top-left under the HUD so it never covers the road ahead of the player.
    if (mapCanvas) {
      const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      const dispW = touch ? 148 : MAP_W;
      const dispH = touch ? 106 : MAP_H;
      const mx0 = touch ? 10 : 18;
      const my = touch ? 118 : camera.h - MAP_H - 26;
      ctx.fillStyle = 'rgba(8,12,18,0.8)';
      ctx.fillRect(mx0 - 4, my - 4, dispW + 8, dispH + 8);
      ctx.drawImage(mapCanvas, mx0, my, dispW, dispH);
      const sx = dispW / WORLD.width;
      const sy = dispH / WORLD.height;
      const target = world.stepTarget();
      if (target && screen === SCREEN_PLAY) {
        ctx.fillStyle = PALETTE.marker;
        ctx.beginPath();
        ctx.arc(mx0 + target.x * sx, my + target.y * sy, 4 + Math.sin(state.time * 5) * 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const car of state.cars) {
        if (car.driver !== 'police') continue;
        ctx.fillStyle = '#6ea8ff';
        ctx.fillRect(mx0 + car.x * sx - 2, my + car.y * sy - 2, 4, 4);
      }
      for (const g of state.guards) {
        ctx.fillStyle = '#ff5d5d';
        ctx.fillRect(mx0 + g.x * sx - 2, my + g.y * sy - 2, 4, 4);
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(mx0 + p.x * sx, my + p.y * sy, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.strokeRect(mx0 + camera.x * sx, my + camera.y * sy, camera.w * sx, camera.h * sy);
    }
    // Weapon and speed, bottom-right.
    panel(w - 196, camera.h - 76, 182, 62);
    if (p.car) {
      const kmh = Math.round(Math.abs(p.car.speed) * 0.36);
      text(`${kmh} km/h`, w - 105, camera.h - 38, 21, PALETTE.text, 'center');
      text(p.car.kind.toUpperCase(), w - 105, camera.h - 58, 11, PALETTE.muted, 'center');
    } else if (p.hasPistol) {
      text('PISTOL', w - 105, camera.h - 52, 13, PALETTE.muted, 'center');
      text(`${p.ammo}`, w - 105, camera.h - 26, 22, PALETTE.text, 'center');
    } else {
      text('FISTS — F to punch', w - 105, camera.h - 38, 13, PALETTE.muted, 'center');
    }
    // Context prompt.
    if (screen === SCREEN_PLAY) {
      let prompt = '';
      if (p.car) prompt = 'E — get out · H — horn';
      else {
        let nearCar = false;
        for (const car of state.cars) {
          if (Math.hypot(car.x - p.x, car.y - p.y) < 56) {
            nearCar = true;
            break;
          }
        }
        if (nearCar) prompt = 'E — take the car';
      }
      if (prompt) text(prompt, w / 2, camera.h - 18, 14, 'rgba(238,241,245,0.85)', 'center');
      if (p.bust > 0.02) text('BUSTED…', w / 2, camera.h - 120, 22, '#6ea8ff', 'center', 800);
    }
    // Off-screen objective arrow.
    const target = world.stepTarget();
    if (target && screen === SCREEN_PLAY) {
      const sx = target.x - camera.x;
      const sy = target.y - camera.y;
      if (sx < 0 || sy < 0 || sx > w || sy > camera.h) {
        const cx = w / 2;
        const cy = camera.h / 2;
        const a = Math.atan2(sy - cy, sx - cx);
        const ex = cx + Math.cos(a) * (Math.min(w, camera.h) / 2 - 60);
        const ey = cy + Math.sin(a) * (Math.min(w, camera.h) / 2 - 60);
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(a);
        ctx.fillStyle = PALETTE.marker;
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-8, -10);
        ctx.lineTo(-8, 10);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        // On-screen beacon pillar.
        ctx.save();
        ctx.translate(-camera.x, -camera.y);
        const grad = ctx.createLinearGradient(0, target.y - 190, 0, target.y);
        grad.addColorStop(0, 'rgba(255,210,62,0)');
        grad.addColorStop(1, 'rgba(255,210,62,0.4)');
        ctx.fillStyle = grad;
        ctx.fillRect(target.x - 9, target.y - 190, 18, 190);
        ctx.strokeStyle = 'rgba(255,210,62,0.85)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(target.x, target.y, 24 + Math.sin(state.time * 4) * 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    // Hurt vignette.
    if (p.hurtT > 0) {
      ctx.fillStyle = `rgba(200,30,30,${p.hurtT * 0.35})`;
      ctx.fillRect(0, 0, w, camera.h);
    }
    if (p.health < 30 && screen === SCREEN_PLAY) {
      const pulse = 0.1 + 0.06 * Math.sin(state.time * 6);
      ctx.fillStyle = `rgba(160,10,10,${pulse})`;
      ctx.fillRect(0, 0, w, camera.h);
    }
  }

  function wrapText(str, x, y, maxW, size, color) {
    ctx.font = `500 ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    const words = str.split(' ');
    let line = '';
    let ly = y;
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > maxW && line) {
        ctx.fillText(line, x, ly);
        line = word;
        ly += size + 4;
      } else {
        line = next;
      }
    }
    if (line) ctx.fillText(line, x, ly);
  }

  function drawTitle(state, extra) {
    const w = camera.w;
    const h = camera.h;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(8,8,24,0.55)');
    grad.addColorStop(0.6, 'rgba(20,8,32,0.72)');
    grad.addColorStop(1, 'rgba(40,10,30,0.85)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    text('KOTA SENJA', w / 2, h * 0.26, 74, '#ffd23e', 'center', 800);
    text('N E O N   U N D E R W O R L D', w / 2, h * 0.26 + 44, 21, '#ff7ab0', 'center', 700);
    let ly = h * 0.26 + 96;
    for (const line of STORY_INTRO) {
      text(line, w / 2, ly, 16, PALETTE.text, 'center', 500);
      ly += 24;
    }
    ly += 14;
    const controls = [
      'WASD / arrows — move · Shift — sprint · E — enter & leave cars',
      'In a car: W/S — throttle & brake/reverse · A/D — steer · H — horn',
      'F — punch · Mouse + click / Space — shoot (once you have the pistol)',
      'P / Esc — pause · M — mute',
    ];
    for (const line of controls) {
      text(line, w / 2, ly, 14, PALETTE.muted, 'center', 500);
      ly += 21;
    }
    ly += 22;
    const diffName = typeof window !== 'undefined' ? window.__kotaDifficulty : undefined;
    const diffLabel = diffName === 'mudah' ? 'MUDAH' : diffName === 'susah' ? 'SUSAH' : 'NORMAL';
    text(`LEVEL POLISI: ${diffLabel} — tekan 1 / 2 / 3 atau tombol Lv buat ganti`, w / 2, ly, 15, '#ffd23e', 'center', 700);
    ly += 30;
    if (extra.canContinue) {
      text('ENTER — Continue', w / 2, ly, 20, PALETTE.text, 'center', 700);
      text(`saved: $${extra.saveSummary.cash} · job ${Math.min(extra.saveSummary.missionIndex + 1, 6)} of 6 · N — New game`, w / 2, ly + 30, 15, '#8be28b', 'center', 600);
    } else {
      text('ENTER or CLICK — Start', w / 2, ly, 21, PALETTE.text, 'center', 700);
    }
  }

  function drawOver(state) {
    const w = camera.w;
    const h = camera.h;
    ctx.fillStyle = 'rgba(5,6,12,0.66)';
    ctx.fillRect(0, 0, w, h);
    const kind = state.over;
    if (kind === 'busted') {
      text('BUSTED', w / 2, h * 0.42, 72, '#6ea8ff', 'center', 800);
      text('The Senja police close the net.', w / 2, h * 0.42 + 42, 17, PALETTE.text, 'center', 500);
    } else if (kind === 'wasted') {
      text('WASTED', w / 2, h * 0.42, 72, '#ff5d5d', 'center', 800);
      text('The city chews you up — this time.', w / 2, h * 0.42 + 42, 17, PALETTE.text, 'center', 500);
    } else {
      text('NEON DAWN', w / 2, h * 0.4, 66, '#ffd23e', 'center', 800);
      text('Every job done. The debt is ash, and Kota Senja is yours.', w / 2, h * 0.4 + 42, 17, PALETTE.text, 'center', 500);
      text(`Total earned: $${state.earned}`, w / 2, h * 0.4 + 74, 16, '#8be28b', 'center', 600);
    }
    text('ENTER — Continue', w / 2, h * 0.62, 19, PALETTE.text, 'center', 700);
  }

  function draw(state, screen, world, extra = {}) {
    if (!mapCanvas && state.city) buildMap(state.city);
    drawWorld(state, screen);
    if (screen !== SCREEN_TITLE) drawHUD(state, world, screen);
    if (screen === SCREEN_TITLE) drawTitle(state, extra);
    else if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(5,6,12,0.55)';
      ctx.fillRect(0, 0, camera.w, camera.h);
      text('PAUSED', camera.w / 2, camera.h * 0.44, 46, PALETTE.text, 'center', 800);
      text('P / Esc — resume · Your progress is saved', camera.w / 2, camera.h * 0.44 + 38, 16, PALETTE.muted, 'center', 500);
    } else if (screen === SCREEN_OVER) {
      drawOver(state);
    }
    if (extra.muted) text('MUTED', camera.w - 52, camera.h - 16, 12, PALETTE.muted, 'center');
  }

  return { draw, camera, resize };
}
