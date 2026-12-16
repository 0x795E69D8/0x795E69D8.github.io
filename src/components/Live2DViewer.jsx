// src/components/Live2DViewer.jsx
import { useEffect, useRef } from 'react';
import { loadCharacter } from 'gf2-model-runtime';
import { ViewMinScale, ViewMaxScale, ViewPanLimit } from '../live2d/lappdefine';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const clampView = (v) => ({
  zoom: clamp(v.zoom, ViewMinScale, ViewMaxScale),
  x: clamp(v.x, -ViewPanLimit, ViewPanLimit),
  y: clamp(v.y, -ViewPanLimit, ViewPanLimit),
});

/**
 * Props
 *  source      string URL | Blob/File of a .gf2model package (null = nothing loaded)
 *  bgColor     CSS color behind the model
 *  bgImageUrl  optional background image (static, "cover" fit)
 *  viewRef     ref holding { x, y, zoom }; survives model switches
 *  onCharacter called with the loaded character, or null while unloaded
 *  onError     called with an error message string
 */
export default function Live2DViewer({ source, bgColor, bgImageUrl, viewRef, onCharacter, onError }) {
  const canvasRef = useRef(null);
  const modelRef = useRef(null);
  const pointers = useRef(new Map());

  // Load the package and run the render loop
  useEffect(() => {
    if (!source) return;
    const canvas = canvasRef.current;
    const ac = new AbortController();
    let raf = 0, dead = false, last = null;

    (async () => {
      try {
        const model = await loadCharacter(source, { canvas, signal: ac.signal });
        if (dead) return model.dispose();
        modelRef.current = model;
        model.setView(viewRef.current);
        onCharacter(model);
        const tick = (t) => {
          const dpr = window.devicePixelRatio || 1;
          model.resize(canvas.clientWidth * dpr, canvas.clientHeight * dpr);
          model.update(last === null ? 0 : t - last);
          last = t;
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      } catch (e) {
        if (e.name !== 'AbortError') onError?.(e.message || String(e));
      }
    })();

    return () => {
      dead = true;
      ac.abort();
      cancelAnimationFrame(raf);
      modelRef.current?.dispose();
      modelRef.current = null;
      onCharacter(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source]);

  const setView = (v) => {
    const next = clampView(v);
    viewRef.current = next;
    modelRef.current?.setView(next);
  };

  // pointer position in clip space (x right, y up)
  const ndc = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2];
  };

  // zoom about a point so it stays under the cursor / pinch center
  const zoomAt = (factor, [px, py]) => {
    const v = viewRef.current;
    const zoom = clamp(v.zoom * factor, ViewMinScale, ViewMaxScale);
    const k = zoom / v.zoom;
    setView({ zoom, x: px - (px - v.x) * k, y: py - (py - v.y) * k });
  };

  const pinchDistance = () => {
    const [a, b] = [...pointers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };

  const onPointerMove = (e) => {
    const p = pointers.current.get(e.pointerId);
    if (!p) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (pointers.current.size === 1) {
      const v = viewRef.current;
      setView({
        ...v,
        x: v.x + ((e.clientX - p.x) / r.width) * 2,
        y: v.y - ((e.clientY - p.y) / r.height) * 2,
      });
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    } else if (pointers.current.size === 2) {
      const before = pinchDistance();
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...pointers.current.values()];
      if (before > 0) {
        zoomAt(pinchDistance() / before, ndc({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }));
      }
    }
  };

  const onPointerEnd = (e) => pointers.current.delete(e.pointerId);

  // Wheel needs a non-passive listener to preventDefault (React's onWheel is passive)
  useEffect(() => {
    const canvas = canvasRef.current;
    const onWheel = (e) => {
      e.preventDefault();
      zoomAt(Math.exp(-e.deltaY * 0.001), ndc(e));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        backgroundColor: bgColor,
        backgroundImage: bgImageUrl ? `url("${bgImageUrl}")` : 'none',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
      }}
    >
      <canvas
        ref={canvasRef}
        className="l2d-canvas"
        style={{
          width: '100%',
          height: '100%',
          display: 'block',
          touchAction: 'none',
          cursor: 'grab',
          background: 'transparent',
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onDoubleClick={() => setView({ x: 0, y: 0, zoom: 1 })}
      />
    </div>
  );
}