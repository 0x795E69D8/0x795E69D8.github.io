import { useEffect, useMemo, useRef, useState } from 'react';
import { FaGear, FaPerson } from 'react-icons/fa6';
import { VscSettings } from 'react-icons/vsc';
import { FaChevronDown, FaChevronRight, FaCompress, FaExpand, FaWrench } from 'react-icons/fa';
import { useColor } from 'react-color-palette';
import './Live2DApp.css';
import './styles/sidebar.css';
import Live2DViewer from './components/Live2DViewer';
import ControlsPanel from './components/ControlsPanel';
import ScreenshotModal from './components/ScreenshotModal';
import {
  getAvailableModels,
  getModelDisplayName,
  getModelUrl,
  getBgUrl,
} from './live2d/lappdefine';

const MODEL_EXT = '.gf2model';

function readInitialLocale() {
  const stored = localStorage.getItem('locale');
  if (stored) return stored;
  if (typeof navigator === 'undefined') return 'en';
  return navigator.language.startsWith('zh') ? 'zh' : 'en';
}

// ?model=<full url> or ?model=<model id from the list, e.g. 0ob/Character/CHA_Groza_R_01>
function readInitialSource() {
  const param = new URLSearchParams(window.location.search).get('model');
  if (!param) return null;
  if (/^(https?:)?\/\//.test(param) || param.startsWith('/') || param.endsWith(MODEL_EXT)) return param;
  return getModelUrl(param);
}

const loadImage = (url) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });

function Live2DApp({ gameId = 0 }) {
  const [source, setSource] = useState(readInitialSource); // URL string | File | null
  const [character, setCharacter] = useState(null);
  const [loadError, setLoadError] = useState('');
  const viewRef = useRef({ x: 0, y: 0, zoom: 1 });

  const [bgColor, setBgColor] = useColor(localStorage.getItem('bgcolor') || '#ffffffff');
  const [bgImage, setBgImage] = useState(localStorage.getItem('bgimage') || '');
  const bgImageUrl = bgImage ? getBgUrl(bgImage) : '';

  const [isScreenshotModalOpen, setIsScreenshotModalOpen] = useState(false);
  const [controlsOpacity, setControlsOpacity] = useState(1.0);
  const [isLPanelOpen, setIsLPanelOpen] = useState(false);
  const [isRPanelOpen, setIsRPanelOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const rightPanelRef = useRef(null);

  const [locale, setLocale] = useState(readInitialLocale);
  const [isLPanelSettingsOpen, setIsLPanelSettingsOpen] = useState(false);
  const [displayLocalized, setDisplayLocalized] = useState(
    JSON.parse(localStorage.getItem('displayLocalized') ?? 'true')
  );
  const [displayGrouped, setDisplayGrouped] = useState(
    JSON.parse(localStorage.getItem('displayGrouped') ?? 'true')
  );
  const [expandedGroups, setExpandedGroups] = useState({});

  // ---- model list ---------------------------------------------------------
  const modelList = useMemo(() => getAvailableModels(gameId), [gameId]);

  const displayModels = useMemo(
    () =>
      modelList.map((model, index) => ({
        model,
        index,
        name: displayLocalized ? getModelDisplayName(model, locale) : model.displayName,
      })),
    [modelList, displayLocalized, locale]
  );

  const sortedModels = useMemo(
    () => [...displayModels].sort((a, b) => a.name.localeCompare(b.name, locale)),
    [displayModels, locale]
  );

  const groupedModels = useMemo(() => {
    const groups = {};
    for (const item of displayModels) {
      const group = item.model.group ?? 'Other';
      (groups[group] ??= []).push(item);
    }
    for (const group in groups) {
      groups[group].sort((a, b) => a.name.localeCompare(b.name, locale));
    }
    return groups;
  }, [displayModels, locale]);

  // ---- source selection ---------------------------------------------------
  const chooseSource = (next) => {
    setLoadError('');
    setSource(next);
  };

  const handleModelSelect = (modelIndex) => {
    const model = modelList[modelIndex];
    if (model) chooseSource(model.url);
  };

  // ---- settings handlers --------------------------------------------------
  const handleDisplayLocalized = (e) => {
    setDisplayLocalized(e.target.checked);
    localStorage.setItem('displayLocalized', JSON.stringify(e.target.checked));
  };

  const handleChangeLocale = (e) => {
    setLocale(e.target.value);
    localStorage.setItem('locale', e.target.value);
  };

  const handleDisplayGrouped = (e) => {
    setDisplayGrouped(e.target.checked);
    localStorage.setItem('displayGrouped', JSON.stringify(e.target.checked));
  };

  const toggleGroup = (group) => {
    setExpandedGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  const handleOpacityChange = (value) => {
    setControlsOpacity(value);
    if (rightPanelRef.current) rightPanelRef.current.style.opacity = value;
  };

  // ---- screenshot ---------------------------------------------------------
  const handleCaptureScreenshot = async () => {
    const canvas = document.querySelector('.l2d-canvas');
    if (!character || !canvas) return;

    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    const w = Number(localStorage.getItem('screenshotWidth')) || cw;
    let h = Number(localStorage.getItem('screenshotHeight')) || ch;
    if ((localStorage.getItem('useAspect') ?? 'true') === 'true') {
      h = Math.round((w * ch) / cw);
    }

    // Load the background BEFORE resizing: after resize() the render loop would
    // resize the canvas back on the next frame if we awaited anything.
    let bg = null;
    if (bgImageUrl) {
      try {
        bg = await loadImage(bgImageUrl);
      } catch {
        bg = null; // e.g. no CORS headers: export without the image
      }
    }

    // Everything from here to drawImage() is synchronous.
    character.resize(w, h);
    character.update(0); // redraw at the capture size without advancing time

    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    ctx.fillStyle = bgColor.hex;
    ctx.fillRect(0, 0, w, h);
    if (bg) {
      const s = Math.max(w / bg.width, h / bg.height); // same as background-size: cover
      ctx.drawImage(bg, (w - bg.width * s) / 2, (h - bg.height * s) / 2, bg.width * s, bg.height * s);
    }
    ctx.drawImage(canvas, 0, 0);

    const rawName = typeof source === 'string' ? source.split('?')[0].split('/').pop() : source?.name;
    let name = rawName || 'model';
    try {
      name = decodeURIComponent(name);
    } catch {
      /* keep raw */
    }
    name = name.replace(/\.gf2model$/i, '');

    out.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.download = `${name}.png`;
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    // the next animation frame resizes the canvas back to its on-screen size
  };

  // ---- fullscreen ---------------------------------------------------------
  const handleFullscreenToggle = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
    } else {
      document.exitFullscreen();
    }
  };

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  // ---- render -------------------------------------------------------------
  const isLoading = Boolean(source) && !character && !loadError;

  return (
    <div className="app-container">
      {/* Left Panel: Models Sidebar */}
      <div className={`l2d-panel ${isLPanelOpen ? 'open' : 'closed'}`}>
        <button className="toggle-btn" onClick={() => setIsLPanelOpen(!isLPanelOpen)}>
          <FaPerson />
        </button>
        <div className="l2d-panel-control">
          <h2>Models</h2>
          <button
            className="sidebar-settings-btn"
            onClick={() => setIsLPanelSettingsOpen(!isLPanelSettingsOpen)}
          >
            <FaGear />
          </button>
        </div>
        <div className="sidebar-content">
          {isLPanelSettingsOpen && (
            <div>
              <div className="color-picker-overlay" onClick={() => setIsLPanelSettingsOpen(false)} />
              <div className="sidebar-settings-container">
                <h3>Model Settings</h3>

                <div className="sidebar-settings-item" style={{ display: 'block' }}>
                  <label htmlFor="model-file">Open a .gf2model file</label>
                  <input
                    id="model-file"
                    type="file"
                    accept=".gf2model"
                    onChange={(e) => {
                      const file = e.target.files[0];
                      if (file) chooseSource(file);
                      e.target.value = '';
                    }}
                  />
                </div>
                <div className="sidebar-settings-item" style={{ display: 'block' }}>
                  <label htmlFor="model-url">Load from URL (press Enter)</label>
                  <input
                    id="model-url"
                    type="url"
                    placeholder="https://…/model.gf2model"
                    style={{ width: '100%' }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && e.currentTarget.value.trim()) {
                        chooseSource(e.currentTarget.value.trim());
                      }
                    }}
                  />
                </div>

                <div className="sidebar-settings-item">
                  <input
                    id="localize-checkbox"
                    type="checkbox"
                    checked={displayLocalized}
                    onChange={handleDisplayLocalized}
                  />
                  <label htmlFor="localize-checkbox">Localize Names</label>
                  <select
                    id="locale-changer"
                    value={locale}
                    onChange={handleChangeLocale}
                    disabled={!displayLocalized}
                  >
                    <option value="zh">Chinese</option>
                    <option value="en">English</option>
                  </select>
                </div>
                <div className="sidebar-settings-item">
                  <input
                    id="group-checkbox"
                    type="checkbox"
                    checked={displayGrouped}
                    onChange={handleDisplayGrouped}
                  />
                  <label htmlFor="group-checkbox">Group by patch</label>
                </div>
                <div className="text-small">
                  Report bugs and translation errors to{' '}
                  <a href="https://discord.com/users/309342762514382859" target="_blank" rel="noreferrer">
                    connection_refused
                  </a>{' '}
                  on Discord
                </div>
              </div>
            </div>
          )}

          {displayGrouped ? (
            Object.entries(groupedModels).map(([group, models]) => (
              <div key={group} className="category-section">
                <button className="category-toggle" onClick={() => toggleGroup(group)}>
                  {expandedGroups[group] ? <FaChevronDown /> : <FaChevronRight />}
                  {group} <span className="count">({models.length})</span>
                </button>
                <div className={`category-list ${expandedGroups[group] ? 'expanded' : 'collapsed'} auto`}>
                  <div>
                    {models.map(({ model, index, name }) => (
                      <button key={`${model.id}-${index}`} onClick={() => handleModelSelect(index)}>
                        {name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="category-list default">
              {sortedModels.map(({ model, index, name }) => (
                <button key={`${model.id}-${index}`} onClick={() => handleModelSelect(index)}>
                  {name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Area: model canvas */}
      <div className="main-canvas-container">
        <Live2DViewer
          source={source}
          bgColor={bgColor.hex}
          bgImageUrl={bgImageUrl}
          viewRef={viewRef}
          onCharacter={setCharacter}
          onError={setLoadError}
        />
        {(isLoading || loadError) && (
          <div
            role="status"
            style={{
              position: 'absolute',
              top: 12,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '6px 12px',
              borderRadius: 6,
              background: 'rgba(0,0,0,0.7)',
              color: loadError ? '#ff9a9a' : '#fff',
              pointerEvents: 'none',
              maxWidth: '80%',
            }}
          >
            {loadError || 'Loading model…'}
          </div>
        )}
        <div className="button-container">
          <button
            className="capture-screenshot-btn"
            onClick={handleCaptureScreenshot}
            disabled={!character}
          >
            Capture Screenshot
          </button>
          <button className="screenshot-settings-btn" onClick={handleFullscreenToggle}>
            {isFullscreen ? <FaCompress /> : <FaExpand />}
          </button>
          <button className="screenshot-settings-btn" onClick={() => setIsScreenshotModalOpen(true)}>
            <FaWrench />
          </button>
        </div>
      </div>

      {/* Right Panel: Controls */}
      <div className={`l2d-panel right ${isRPanelOpen ? 'open' : 'closed'}`} ref={rightPanelRef}>
        <button className="toggle-btn right" onClick={() => setIsRPanelOpen(!isRPanelOpen)}>
          <VscSettings />
        </button>
        <div className="sidebar-content">
          <ControlsPanel
            gameId={gameId}
            character={character}
            bgColor={bgColor}
            setBgColor={setBgColor}
            bgImage={bgImage}
            setBgImage={setBgImage}
          />
        </div>
        <div className="l2d-panel-opacity">
          <div>
            <label>Opacity</label>
            <span>{controlsOpacity}</span>
          </div>
          <input
            type="range"
            min="0.1"
            max="1.0"
            step="0.01"
            value={controlsOpacity}
            onChange={(e) => handleOpacityChange(parseFloat(e.target.value))}
          />
        </div>
      </div>

      {isScreenshotModalOpen && (
        <ScreenshotModal
          onClose={() => setIsScreenshotModalOpen(false)}
          onSave={(w, h) => {
            localStorage.setItem('screenshotWidth', w);
            localStorage.setItem('screenshotHeight', h);
          }}
        />
      )}
    </div>
  );
}

export default Live2DApp;
