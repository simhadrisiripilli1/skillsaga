import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge, Button, Card } from './ui/index.js';

const CANVAS_W = 960;
const CANVAS_H = 540;

const MOOD_PALETTES = {
  sunny: { top: '#fef08a', bottom: '#fed7aa', hill: '#86efac', accent: '#ea580c' },
  sky: { top: '#bae6fd', bottom: '#e0f2fe', hill: '#6ee7b7', accent: '#0284c7' },
  mint: { top: '#a7f3d0', bottom: '#ecfdf5', hill: '#34d399', accent: '#047857' },
  sunset: { top: '#fecdd3', bottom: '#fde68a', hill: '#fdba74', accent: '#be123c' },
  night: { top: '#1e1b4b', bottom: '#312e81', hill: '#0f172a', accent: '#fbbf24' },
  lavender: { top: '#e9d5ff', bottom: '#fce7f3', hill: '#c4b5fd', accent: '#7c3aed' },
};

function wrapText(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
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

function drawCloud(ctx, x, y, scale, dark) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.86)';
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.arc(28, -10, 32, 0, Math.PI * 2);
  ctx.arc(62, 0, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSceneFrame(ctx, video, scene, sceneElapsedSec, globalSec) {
  const palette = MOOD_PALETTES[scene.bgMood] || MOOD_PALETTES.sky;
  const isDark = scene.bgMood === 'night';
  const isWarning = scene.characterMood === 'warning';

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  grad.addColorStop(0, palette.top);
  grad.addColorStop(1, palette.bottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Drifting clouds / stars
  if (isDark) {
    for (let i = 0; i < 16; i += 1) {
      const sx = ((i * 97 + globalSec * 4) % CANVAS_W);
      const sy = 36 + ((i * 53) % 210);
      const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(globalSec * 2.2 + i));
      ctx.fillStyle = `rgba(254, 240, 138, ${twinkle.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.5 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    drawCloud(ctx, ((globalSec * 18) % (CANVAS_W + 180)) - 90, 92, 1.0, false);
    drawCloud(ctx, ((globalSec * 11 + 420) % (CANVAS_W + 180)) - 90, 136, 0.85, false);
    drawCloud(ctx, ((globalSec * 14 + 740) % (CANVAS_W + 180)) - 90, 74, 0.72, false);
  }

  // Rolling cartoon hills
  ctx.fillStyle = palette.hill;
  ctx.strokeStyle = '#1e1b2e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, CANVAS_H);
  ctx.lineTo(0, 392);
  ctx.quadraticCurveTo(240, 338, 490, 388);
  ctx.quadraticCurveTo(730, 428, CANVAS_W, 358);
  ctx.lineTo(CANVAS_W, CANVAS_H);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Top progress indicator bar
  const totalScenes = video.scenes.length;
  const barW = (CANVAS_W - 64 - (totalScenes - 1) * 10) / totalScenes;
  for (let i = 0; i < totalScenes; i += 1) {
    const bx = 32 + i * (barW + 10);
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.22)' : 'rgba(30,27,46,0.18)';
    drawRoundedRect(ctx, bx, 20, barW, 8, 4);
    ctx.fill();

    let fillFrac = 0;
    if (i < scene.sceneNumber - 1) fillFrac = 1;
    else if (i === scene.sceneNumber - 1) {
      fillFrac = Math.min(1, sceneElapsedSec / Math.max(1, scene.durationSec));
    }
    if (fillFrac > 0) {
      ctx.fillStyle = isWarning ? '#ef4444' : palette.accent;
      drawRoundedRect(ctx, bx, 20, barW * fillFrac, 8, 4);
      ctx.fill();
    }
  }

  // Smooth scene entrance scale
  const enter = Math.min(1, sceneElapsedSec / 0.35);
  const ease = 1 - Math.pow(1 - enter, 3);

  // Sticker badge top-left
  ctx.save();
  ctx.translate(42, 62);
  ctx.rotate(-0.04);
  ctx.fillStyle = isWarning ? '#dc2626' : '#fbbf24';
  ctx.strokeStyle = '#1e1b2e';
  ctx.lineWidth = 3.5;
  drawRoundedRect(ctx, 0, 0, Math.max(132, scene.badgeText.length * 14 + 34), 40, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isWarning ? '#ffffff' : '#1e1b2e';
  ctx.font = '800 18px Fredoka, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(scene.badgeText.toUpperCase(), 16, 26);
  ctx.restore();

  // Scene title top-right pill
  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(15,23,42,0.85)' : 'rgba(255,255,255,0.92)';
  ctx.strokeStyle = '#1e1b2e';
  ctx.lineWidth = 3;
  ctx.font = '700 22px Fredoka, system-ui, sans-serif';
  const titleLabel = `Scene ${scene.sceneNumber}: ${scene.title}`;
  const tw = Math.min(580, ctx.measureText(titleLabel).width + 38);
  drawRoundedRect(ctx, CANVAS_W - tw - 32, 54, tw, 46, 16);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isDark ? '#f8fafc' : '#1e1b2e';
  ctx.textAlign = 'right';
  ctx.fillText(titleLabel, CANVAS_W - 50, 84, tw - 30);
  ctx.restore();

  // Animated tutor character badge (left)
  const bob =
    scene.characterMood === 'excited' || scene.characterMood === 'celebrating'
      ? Math.abs(Math.sin(globalSec * 6)) * -18
      : scene.characterMood === 'warning'
      ? Math.sin(globalSec * 14) * 5
      : Math.sin(globalSec * 3.1) * 7;

  const charX = 185 + (scene.characterMood === 'warning' ? bob : 0);
  const charY = 278 + (scene.characterMood === 'warning' ? 0 : bob);

  // Character shadow
  ctx.fillStyle = 'rgba(30,27,46,0.22)';
  ctx.beginPath();
  ctx.ellipse(185, 386, 68 - Math.abs(bob) * 0.4, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(charX, charY);
  ctx.scale(0.85 + 0.15 * ease, 0.85 + 0.15 * ease);

  // Hard cartoon shadow behind disc
  ctx.fillStyle = '#1e1b2e';
  ctx.beginPath();
  ctx.arc(6, 7, 82, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isWarning ? '#fee2e2' : '#ffffff';
  ctx.strokeStyle = '#1e1b2e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 82, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.font = '84px "Apple Color Emoji", "Segoe UI Emoji", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(scene.characterEmoji || '🤖', 0, 6);

  // Host name pill
  ctx.fillStyle = '#1e1b2e';
  drawRoundedRect(ctx, -74, 70, 148, 30, 15);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 14px Fredoka, system-ui, sans-serif';
  ctx.fillText(video.characterName.slice(0, 18), 0, 86);
  ctx.restore();

  // Animated speech bubble (center-right)
  ctx.save();
  ctx.translate(302, 156 + (1 - ease) * 20);
  ctx.globalAlpha = ease;

  const bubbleW = 470;
  const bubbleH = 196;
  // Offset comic shadow
  ctx.fillStyle = '#1e1b2e';
  drawRoundedRect(ctx, 7, 8, bubbleW, bubbleH, 24);
  ctx.fill();

  ctx.fillStyle = isWarning ? '#fff1f2' : '#ffffff';
  ctx.strokeStyle = isWarning ? '#dc2626' : '#1e1b2e';
  ctx.lineWidth = 4.5;
  drawRoundedRect(ctx, 0, 0, bubbleW, bubbleH, 24);
  ctx.fill();
  ctx.stroke();

  // Pointer triangle
  ctx.fillStyle = isWarning ? '#fff1f2' : '#ffffff';
  ctx.beginPath();
  ctx.moveTo(2, 92);
  ctx.lineTo(-28, 114);
  ctx.lineTo(2, 130);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 92);
  ctx.lineTo(-28, 114);
  ctx.lineTo(0, 130);
  ctx.stroke();

  ctx.fillStyle = '#1e1b2e';
  ctx.font = '700 24px Nunito, Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const lines = wrapText(ctx, scene.narration, bubbleW - 56).slice(0, 5);
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, 28, 28 + idx * 33);
  });
  ctx.restore();

  // Floating animated prop icon (far right)
  const propY = 236 + Math.sin(globalSec * 2.8 + 1.2) * 14;
  ctx.save();
  ctx.translate(858, propY);
  ctx.rotate(Math.sin(globalSec * 2.1) * 0.12);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.strokeStyle = '#1e1b2e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.font = '56px "Apple Color Emoji", "Segoe UI Emoji", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(scene.propEmoji || '💡', 0, 4);
  ctx.restore();

  // Celebration confetti sparkles
  if (scene.characterMood === 'celebrating') {
    const colors = ['#ec4899', '#fbbf24', '#0284c7', '#22c55e', '#a855f7'];
    for (let i = 0; i < 18; i += 1) {
      const px = ((i * 71 + Math.sin(globalSec + i) * 30) % CANVAS_W);
      const py = ((globalSec * 70 + i * 47) % (CANVAS_H - 90));
      ctx.fillStyle = colors[i % colors.length];
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(globalSec * 3 + i);
      ctx.fillRect(-5, -8, 10, 16);
      ctx.restore();
    }
  }

  // Burned-in subtitle bar at bottom
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  drawRoundedRect(ctx, 40, CANVAS_H - 92, CANVAS_W - 80, 68, 16);
  ctx.fill();
  ctx.fillStyle = '#fef08a';
  ctx.font = '700 20px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const subLines = wrapText(ctx, scene.subtitle, CANVAS_W - 130).slice(0, 2);
  if (subLines.length === 1) {
    ctx.fillText(subLines[0], CANVAS_W / 2, CANVAS_H - 58);
  } else if (subLines.length >= 2) {
    ctx.fillText(subLines[0], CANVAS_W / 2, CANVAS_H - 70);
    ctx.fillText(subLines[1], CANVAS_W / 2, CANVAS_H - 44);
  }
}

export function CartoonVideoPlayer({
  video,
  language = 'en',
  onRegenerate,
  regenerating = false,
}) {
  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const lastTsRef = useRef(0);
  const sceneIdxRef = useRef(0);
  const sceneElapsedRef = useRef(0);
  const globalTimeRef = useRef(0);
  const lastSpokenRef = useRef(-1);

  const [playing, setPlaying] = useState(false);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [voiceOn, setVoiceOn] = useState(true);
  const [exporting, setExporting] = useState(false);

  const scenes = video?.scenes || [];
  const canRecord =
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    'captureStream' in HTMLCanvasElement.prototype;

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speakScene = useCallback(
    (idx) => {
      if (!voiceOn || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      const sc = scenes[idx];
      if (!sc) return;
      const voices = window.speechSynthesis.getVoices() || [];
      let chosen = null;
      if (language === 'te') {
        chosen = voices.find((v) => v.lang?.toLowerCase().startsWith('te')) || null;
      } else {
        chosen =
          voices.find((v) => v.lang?.toLowerCase().startsWith('en-')) ||
          voices.find((v) => v.lang?.toLowerCase().startsWith('en')) ||
          null;
      }
      if (!chosen && language === 'te') return;

      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(sc.narration);
      if (chosen) {
        u.voice = chosen;
        u.lang = chosen.lang;
      }
      u.rate = Math.min(1.3, Math.max(0.75, speed));
      window.speechSynthesis.speak(u);
    },
    [voiceOn, scenes, language, speed]
  );

  // Draw initial / paused frame immediately whenever scene or video changes.
  const drawNow = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !video || scenes.length === 0) return;
    const ctx = canvas.getContext('2d');
    const sc = scenes[sceneIdxRef.current] || scenes[0];
    drawSceneFrame(ctx, video, sc, sceneElapsedRef.current, globalTimeRef.current);
  }, [video, scenes]);

  useEffect(() => {
    sceneIdxRef.current = 0;
    sceneElapsedRef.current = 0;
    lastSpokenRef.current = -1;
    setSceneIdx(0);
    setPlaying(false);
    stopSpeech();
    drawNow();
  }, [video, stopSpeech, drawNow]);

  useEffect(() => {
    if (!playing) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    lastTsRef.current = performance.now();
    if (lastSpokenRef.current !== sceneIdxRef.current) {
      lastSpokenRef.current = sceneIdxRef.current;
      speakScene(sceneIdxRef.current);
    }

    const tick = (now) => {
      const dt = Math.min(0.1, (now - lastTsRef.current) / 1000) * speed;
      lastTsRef.current = now;
      globalTimeRef.current += dt;
      sceneElapsedRef.current += dt;

      const currentScene = scenes[sceneIdxRef.current];
      if (currentScene && sceneElapsedRef.current >= currentScene.durationSec) {
        if (sceneIdxRef.current < scenes.length - 1) {
          sceneIdxRef.current += 1;
          sceneElapsedRef.current = 0;
          setSceneIdx(sceneIdxRef.current);
          lastSpokenRef.current = sceneIdxRef.current;
          speakScene(sceneIdxRef.current);
        } else {
          // Video ended cleanly.
          sceneElapsedRef.current = currentScene.durationSec;
          drawNow();
          setPlaying(false);
          stopSpeech();
          return;
        }
      }

      drawNow();
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playing, speed, scenes, drawNow, speakScene, stopSpeech]);

  useEffect(() => () => stopSpeech(), [stopSpeech]);

  function jumpToScene(idx) {
    const clamped = Math.max(0, Math.min(scenes.length - 1, idx));
    sceneIdxRef.current = clamped;
    sceneElapsedRef.current = 0;
    lastSpokenRef.current = -1;
    setSceneIdx(clamped);
    stopSpeech();
    drawNow();
    if (playing) {
      lastSpokenRef.current = clamped;
      speakScene(clamped);
    }
  }

  function handleTogglePlay() {
    if (playing) {
      setPlaying(false);
      stopSpeech();
    } else {
      const last = scenes[scenes.length - 1];
      if (
        sceneIdxRef.current === scenes.length - 1 &&
        last &&
        sceneElapsedRef.current >= last.durationSec
      ) {
        sceneIdxRef.current = 0;
        sceneElapsedRef.current = 0;
        lastSpokenRef.current = -1;
        setSceneIdx(0);
      }
      setPlaying(true);
    }
  }

  async function handleExportWebm() {
    const canvas = canvasRef.current;
    if (!canvas || !canRecord || exporting) return;
    setExporting(true);
    stopSpeech();
    setPlaying(false);

    const stream = canvas.captureStream(30);
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType: mime });
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    const done = new Promise((resolve) => {
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(video.title || 'skillsaga-cartoon').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.webm`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        resolve();
      };
    });

    recorder.start();
    // Play through every scene silently at fast 1x render speed to record a crisp WebM file.
    const ctx = canvas.getContext('2d');
    for (let i = 0; i < scenes.length; i += 1) {
      const sc = scenes[i];
      const frames = Math.ceil(Math.min(sc.durationSec, 6) * 20);
      for (let f = 0; f < frames; f += 1) {
        const t = (f / 20);
        drawSceneFrame(ctx, video, sc, t, i * 6 + t);
        // eslint-disable-next-line no-await-in-loop
        await new Promise((r) => setTimeout(r, 45));
      }
    }
    recorder.stop();
    await done;
    setExporting(false);
    drawNow();
  }

  if (!video || scenes.length === 0) return null;

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="primary" icon="🎬">
            Cartoon Video
          </Badge>
          <h3 className="font-bold text-base sm:text-lg">{video.title}</h3>
        </div>
        {onRegenerate && (
          <Button variant="ghost" size="sm" onClick={onRegenerate} disabled={regenerating || exporting}>
            {regenerating ? 'Regenerating…' : '↻ New script'}
          </Button>
        )}
      </div>

      {/* 16:9 animated canvas stage */}
      <div
        className="relative w-full overflow-hidden rounded-xl border-2"
        style={{ borderColor: 'var(--border)', backgroundColor: '#0f172a' }}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          className="w-full h-auto block cursor-pointer"
          onClick={handleTogglePlay}
          aria-label={`Animated cartoon explanation video: ${video.title}`}
        />
        {!playing && !exporting && (
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label="Play cartoon video"
            className="absolute inset-0 flex items-center justify-center bg-black/25 hover:bg-black/35 transition-colors cursor-pointer"
          >
            <span
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center text-3xl pl-1 border-4"
              style={{
                backgroundColor: 'var(--primary)',
                color: '#ffffff',
                borderColor: '#1e1b2e',
                boxShadow: '4px 4px 0 #1e1b2e',
              }}
            >
              ▶
            </span>
          </button>
        )}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={handleTogglePlay} disabled={exporting}>
            {playing ? '⏸ Pause' : '▶ Play'}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => jumpToScene(sceneIdx - 1)}
            disabled={sceneIdx === 0 || exporting}
            aria-label="Previous scene"
          >
            ⏮
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => jumpToScene(sceneIdx + 1)}
            disabled={sceneIdx >= scenes.length - 1 || exporting}
            aria-label="Next scene"
          >
            ⏭
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => jumpToScene(0)}
            disabled={exporting}
          >
            ↻ Restart
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={voiceOn ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => {
              if (voiceOn) stopSpeech();
              setVoiceOn((v) => !v);
            }}
            aria-pressed={voiceOn}
          >
            {voiceOn ? '🔊 Voice on' : '🔇 Muted'}
          </Button>

          <select
            aria-label="Playback speed"
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
            className="ss-input px-2 py-1 text-xs font-bold cursor-pointer"
          >
            <option value={0.85}>0.85×</option>
            <option value={1}>1×</option>
            <option value={1.25}>1.25×</option>
          </select>

          {canRecord && (
            <Button
              variant="secondary"
              size="sm"
              disabled={exporting}
              onClick={handleExportWebm}
            >
              {exporting ? 'Recording WebM…' : '⬇ Download WebM'}
            </Button>
          )}
        </div>
      </div>

      {/* Scene timeline chips */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Video scenes">
        {scenes.map((sc, i) => (
          <button
            key={sc.sceneNumber}
            type="button"
            disabled={exporting}
            onClick={() => jumpToScene(i)}
            aria-pressed={sceneIdx === i}
            className="px-2.5 py-1 rounded-full text-xs font-bold cursor-pointer border transition-colors"
            style={{
              backgroundColor: sceneIdx === i ? 'var(--primary)' : 'var(--surface-alt)',
              color: sceneIdx === i ? 'var(--primary-text)' : 'var(--text)',
              borderColor: 'var(--border)',
            }}
          >
            {sc.sceneNumber}. {sc.title}
          </button>
        ))}
      </div>
    </Card>
  );
}
