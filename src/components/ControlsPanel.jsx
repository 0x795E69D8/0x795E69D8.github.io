// src/components/ControlsPanel.jsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { ColorPicker } from 'react-color-palette';
import 'react-color-palette/css';
import { getAvailableBackgrounds } from '../live2d/lappdefine';
import '../styles/controlspanel.css';

function BuyMeACoffeeButton({ user }) {
  const handleClick = () => {
    window.open(`https://www.buymeacoffee.com/${user}`, '_blank', 'noopener');
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.75rem',
        backgroundColor: '#ffdd00',
        color: '#0d0c22',
        padding: '0.6rem 1.4rem',
        border: 'none',
        borderRadius: '999px',
        fontWeight: 700,
        fontSize: '0.95rem',
        cursor: 'pointer',
        boxShadow: '0 4px 12px rgba(0,0,0,0.18)',
        transition: 'transform 0.2s ease, box-shadow 0.2s ease',
      }}
      onMouseEnter={(event) => {
        event.currentTarget.style.transform = 'translateY(-1px)';
        event.currentTarget.style.boxShadow = '0 6px 14px rgba(0,0,0,0.2)';
      }}
      onMouseLeave={(event) => {
        event.currentTarget.style.transform = 'translateY(0)';
        event.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.18)';
      }}
    >
      <img
        src="https://cdn.buymeacoffee.com/buttons/bmc-new-btn-logo.svg"
        alt=""
        width="22"
        height="22"
        style={{ display: 'block' }}
      />
      Buy Bingle a coffee
    </button>
  );
}

function Slider({ label, value, min = 0, max = 1, step = 0.01, disabled, onChange, format = (v) => v.toFixed(2) }) {
  return (
    <div style={{ marginBottom: '0.5rem' }}>
      <label>{label}</label>
      <span style={{ float: 'right' }}>{format(value)}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(+e.target.value)}
      />
    </div>
  );
}

function ControlsPanel({ gameId, character, bgColor, setBgColor, bgImage, setBgImage }) {
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);
  const bgList = useMemo(() => getAvailableBackgrounds(gameId), [gameId]);

  const pickImage = (name) => {
    setBgImage(name);
    if (name) localStorage.setItem('bgimage', name);
    else localStorage.removeItem('bgimage');
  };

  return (
    <div>
      <BuyMeACoffeeButton user="jarari" />
      <div>
        Original project{' '}
        <a href="https://srpg-kr.github.io/live2d/" target="_blank" rel="noreferrer">
          here
        </a>
      </div>

      <h2>Background</h2>
      <button onClick={() => setIsColorPickerOpen(!isColorPickerOpen)}>Change Color</button>
      {isColorPickerOpen && (
        <div>
          <div className="color-picker-overlay" onClick={() => setIsColorPickerOpen(false)} />
          <div className="color-picker-container">
            <ColorPicker
              color={bgColor}
              onChange={setBgColor}
              onChangeComplete={(c) => localStorage.setItem('bgcolor', c.hex)}
            />
          </div>
        </div>
      )}
      <div style={{ marginTop: '0.75rem' }}>
        <label>Background Image:</label>
        <select value={bgImage} onChange={(e) => pickImage(e.target.value)}>
          <option value="">-- Select Background --</option>
          {bgList.map((bg) => (
            <option key={bg} value={bg}>
              {bg.split('/').pop()}
            </option>
          ))}
        </select>
        {bgImage && (
          <button type="button" style={{ marginTop: '0.5rem' }} onClick={() => pickImage('')}>
            Clear background
          </button>
        )}
      </div>

      {/* Unmounts whenever the model changes (character becomes null), which resets every control */}
      {character ? <ModelControls character={character} /> : <p>No model loaded.</p>}
    </div>
  );
}

function ModelControls({ character: c }) {
  const [, tick] = useState(0);
  const [expr, setExpr] = useState('');
  const [motion, setMotion] = useState('');

  // The runtime changes blink and lip-sync values by itself, so poll them for display
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, []);

  // Start on an idle expression when the model has one
  useEffect(() => {
    const i = c.expressions.findIndex((n) => n && /idle/i.test(n));
    if (i >= 0) {
      c.setExpression(i);
      setExpr(String(i));
    }
  }, [c]);

  return (
    <>
      <h2>Expressions</h2>
      <select
        value={expr}
        disabled={!c.expressions.some(Boolean)}
        onChange={(e) => {
          setExpr(e.target.value);
          c.setExpression(e.target.value === '' ? null : Number(e.target.value));
        }}
      >
        <option value="">-- {c.expressions.some(Boolean) ? 'Base pose' : 'No Expressions'} --</option>
        {c.expressions.map((n, i) =>
          n != null ? (
            <option key={i} value={i}>
              {n}
            </option>
          ) : null
        )}
      </select>

      <h2>Motions</h2>
      <select value={motion} disabled={!c.motions.length} onChange={(e) => setMotion(e.target.value)}>
        <option value="">-- {c.motions.length ? 'Select Motion' : 'No Motions'} --</option>
        {c.motions.map((n, i) => (
          <option key={i} value={i}>
            {n}
          </option>
        ))}
      </select>
      <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.5rem' }}>
        <button disabled={motion === ''} onClick={() => c.playMotion(c.motions[Number(motion)])}>
          Start Motion
        </button>
        <button onClick={() => c.playMotion(null)}>Stop Motion</button>
      </div>

      <h2>Eyes &amp; Mouth</h2>
      <label>
        <input
          type="checkbox"
          disabled={!c.eyeAvailable}
          checked={c.autoBlink && c.eyeAvailable}
          onChange={(e) => c.setAutoBlink(e.target.checked)}
        />
        Do Blinks
      </label>
      <Slider
        label="Eye opening"
        value={c.eyeOpening}
        disabled={!c.eyeAvailable || c.autoBlink}
        onChange={(v) => c.setEyeOpening(v)}
      />
      <Slider
        label="Mouth opening"
        value={c.mouthOpening}
        disabled={!c.mouthAvailable}
        onChange={(v) => c.setMouthOpening(v)}
      />

      <VoiceControls character={c} />
      <PartWeights character={c} />
    </>
  );
}

function VoiceControls({ character: c }) {
  const audioRef = useRef(null);
  const graph = useRef(null); // { ctx, analyser, samples }, created on first play
  const raf = useRef(0);
  const urlRef = useRef(null);
  const gainRef = useRef(3.5);
  const [gain, setGain] = useState(3.5);
  const [src, setSrc] = useState('');
  const [status, setStatus] = useState('');

  const loop = () => {
    const { analyser, samples } = graph.current;
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const v of samples) sum += v * v;
    c.setVoiceRms(Math.sqrt(sum / samples.length), gainRef.current);
    raf.current = requestAnimationFrame(loop);
  };

  const stop = () => {
    cancelAnimationFrame(raf.current);
    c.stopVoice();
  };

  const onPlay = async () => {
    const audio = audioRef.current;
    try {
      if (!graph.current) {
        // An element can only ever have ONE MediaElementSource, so create it once
        const ctx = new AudioContext();
        const source = ctx.createMediaElementSource(audio);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        const split = ctx.createChannelSplitter(2);
        source.connect(ctx.destination);
        source.connect(split);
        split.connect(analyser, 0);
        graph.current = { ctx, analyser, samples: new Float32Array(analyser.fftSize) };
      }
      await graph.current.ctx.resume();
      if (audio.paused) return; // paused while the context was resuming
      cancelAnimationFrame(raf.current);
      loop();
    } catch (e) {
      audio.pause();
      setStatus(e.message);
    }
  };

  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      c.stopVoice();
      graph.current?.ctx.close();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  return (
    <>
      <h2>Voice</h2>
      <input
        type="file"
        accept="audio/*"
        onChange={(e) => {
          const f = e.target.files[0];
          if (!f) return;
          audioRef.current?.pause();
          if (urlRef.current) URL.revokeObjectURL(urlRef.current);
          urlRef.current = URL.createObjectURL(f);
          setSrc(urlRef.current);
          setStatus('');
        }}
      />
      {src && (
        <audio
          ref={audioRef}
          src={src}
          controls
          preload="metadata"
          style={{ width: '100%', marginTop: 8 }}
          onPlay={onPlay}
          onPause={stop}
          onEnded={stop}
          onError={() => setStatus('Audio could not be played.')}
        />
      )}
      <small>{status}</small>
      <Slider
        label="Lip sync sensitivity"
        value={gain}
        min={0.5}
        max={8}
        step={0.1}
        format={(v) => v.toFixed(1) + '×'}
        onChange={(v) => {
          gainRef.current = v;
          setGain(v);
        }}
      />
    </>
  );
}

function PartWeights({ character: c }) {
  const [w, setW] = useState(() => Object.fromEntries(c.drawables.map((n) => [n, 100])));

  const set = (name, value) => {
    c.setDrawableWeight(name, value / 100);
    setW((prev) => ({ ...prev, [name]: value }));
  };

  return (
    <details>
      <summary>Drawable pose weights</summary>
      <button onClick={() => c.drawables.forEach((n) => set(n, 100))}>Reset weights</button>
      {c.drawables.map((n) => (
        <Slider
          key={n}
          label={n}
          value={w[n]}
          min={0}
          max={100}
          step={1}
          format={(v) => v + '%'}
          onChange={(v) => set(n, v)}
        />
      ))}
    </details>
  );
}

export default ControlsPanel;
