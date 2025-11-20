import React, { useState, useEffect, useMemo, useRef } from 'react';
import { VRScene } from './components/VRScene';
import { PlanEditor } from './components/PlanEditor';
import { DEMO_SCENE_DATA } from './constants';
import { SceneData, TextureSettings } from './types';
import { TextureModal } from './components/TextureModal';
import { generateTextureDataURLs } from './services/textures';

function App() {
  const [sceneData, setSceneData] = useState<SceneData>(() => {
    try {
      const raw = localStorage.getItem('officevr.scene');
      if (raw) return JSON.parse(raw);
    } catch {}
    return DEMO_SCENE_DATA;
  });
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('2d'); // Default to 2D as requested
  // Autosave (暫定の上書き保存)
  useEffect(() => {
    try {
      localStorage.setItem('officevr.scene', JSON.stringify(sceneData));
    } catch {}
  }, [sceneData]);

  // Texture settings state (保存)
  const [textures, setTextures] = useState<TextureSettings>(() => {
    try {
      const raw = localStorage.getItem('officevr.textures');
      if (raw) return JSON.parse(raw);
    } catch {}
    const defaults: TextureSettings = {
      floor: {
        baseColor: '#b7b7bd', // グレー系カーペット
        accentColor: '#9fa1a8',
        pattern: 'carpet',
        scale: 1.2,
      },
      ceiling: {
        baseColor: '#f3f3f5',
        gridColor: '#9ea0a6',
        pattern: 'grid',
        scale: 0.8,
      }
    };
    return defaults;
  });
  useEffect(() => {
    try {
      localStorage.setItem('officevr.textures', JSON.stringify(textures));
    } catch {}
  }, [textures]);

  const textureUrls = useMemo(() => generateTextureDataURLs(textures), [textures]);
  const textureRepeat = useMemo(() => {
    return {
      floorRepeat: {
        x: Math.max(1, Math.round(sceneData.width * textures.floor.scale)),
        y: Math.max(1, Math.round(sceneData.depth * textures.floor.scale))
      },
      ceilingRepeat: {
        x: Math.max(1, Math.round(sceneData.width * textures.ceiling.scale)),
        y: Math.max(1, Math.round(sceneData.depth * textures.ceiling.scale))
      }
    };
  }, [sceneData.width, sceneData.depth, textures]);

  const [openTextureModal, setOpenTextureModal] = useState(false);

  const saveScene = () => {
    const data = { scene: sceneData, textures };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'officevr-save.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const onPickLoad = () => fileInputRef.current?.click();
  const onChangeLoadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = reader.result as string;
        const parsed: any = JSON.parse(text);
        const maybeScene = parsed?.scene ?? parsed?.sceneData ?? (parsed?.width && parsed?.depth && parsed?.walls && parsed?.furniture ? parsed : null);
        const maybeTextures = parsed?.textures ?? parsed?.textureSettings ?? (parsed?.floor && parsed?.ceiling ? parsed : null);
        if (!maybeScene && !maybeTextures) {
          alert('ファイル形式が不正です（scene / textures が見つかりません）');
        } else {
          if (maybeScene) setSceneData(maybeScene as SceneData);
          if (maybeTextures && maybeTextures.floor && maybeTextures.ceiling) setTextures(maybeTextures as TextureSettings);
        }
      } catch (err) {
        alert('読み込みに失敗しました: ' + (err instanceof Error ? err.message : String(err)));
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="w-full h-screen flex flex-col bg-gray-900 text-white overflow-hidden">
      
      {/* Header / Controls */}
      <header className="bg-gray-800 p-4 shadow-lg z-10 flex flex-wrap gap-4 items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-purple-500">
                OfficeVR
            </h1>
            {viewMode === '3d' && (
                <span className="text-xs text-gray-400 border border-gray-600 px-2 py-1 rounded">WASD + Mouse to Navigate</span>
            )}
        </div>

        <div className="flex items-center gap-4">
            <div className="flex bg-gray-700 rounded-lg p-1 gap-1">
                <button
                    onClick={() => setViewMode('2d')}
                    className={`px-3 py-1 rounded text-sm transition-colors ${viewMode === '2d' ? 'bg-gray-600 text-white shadow' : 'text-gray-400 hover:text-gray-200'}`}
                >
                    2D Plan
                </button>
                <button
                    onClick={() => setViewMode('3d')}
                    className={`px-3 py-1 rounded text-sm transition-colors ${viewMode === '3d' ? 'bg-gray-600 text-white shadow' : 'text-gray-400 hover:text-gray-200'}`}
                >
                    3D View
                </button>
            </div>

            <button
                onClick={() => setOpenTextureModal(true)}
                className="px-4 py-2 rounded text-sm font-medium transition-colors bg-emerald-600 text-white"
            >
                テクスチャ
            </button>

            <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={onChangeLoadFile}
            />
            <button
                onClick={onPickLoad}
                className="px-4 py-2 rounded text-sm font-medium transition-colors bg-gray-600 text-white"
            >
                読み込み
            </button>

            <button 
                onClick={saveScene}
                className="px-4 py-2 rounded text-sm font-medium transition-colors bg-blue-600 text-white"
            >
                保存
            </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 relative">
        {viewMode === '3d' ? (
            <VRScene
              data={sceneData}
              textures={{
                floorUrl: textureUrls.floor,
                ceilingUrl: textureUrls.ceiling,
                floorRepeat: textureRepeat.floorRepeat,
                ceilingRepeat: textureRepeat.ceilingRepeat
              }}
            />
        ) : (
            <PlanEditor data={sceneData} onUpdate={setSceneData} />
        )}

        {/* Instructions Overlay (3D only) */}
        {viewMode === '3d' && (
            <div className="absolute bottom-6 left-6 pointer-events-none">
                <div className="bg-black/50 backdrop-blur-md p-4 rounded-lg text-sm text-gray-200 max-w-xs">
                    <h3 className="font-bold mb-2 text-white">Controls</h3>
                    <ul className="space-y-1 list-disc list-inside">
                        <li><kbd className="bg-gray-700 px-1 rounded">W</kbd> <kbd className="bg-gray-700 px-1 rounded">A</kbd> <kbd className="bg-gray-700 px-1 rounded">S</kbd> <kbd className="bg-gray-700 px-1 rounded">D</kbd> to Move</li>
                        <li>Click & Drag mouse to Look</li>
                        <li>Requires Hardware Acceleration</li>
                    </ul>
                </div>
            </div>
        )}
      </main>

      {/* Texture Modal */}
      <TextureModal
        open={openTextureModal}
        initial={textures}
        onClose={() => setOpenTextureModal(false)}
        onApply={(s) => { setTextures(s); setOpenTextureModal(false); }}
      />
    </div>
  );
}

export default App;
