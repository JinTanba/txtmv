import React, { useEffect, useMemo, useState } from 'react';
import { TextureSettings } from '../types';
import { analyzeReferenceImage } from '../services/textures';

interface TextureModalProps {
  open: boolean;
  initial: TextureSettings;
  onClose: () => void;
  onApply: (settings: TextureSettings) => void;
}

export const TextureModal: React.FC<TextureModalProps> = ({ open, initial, onClose, onApply }) => {
  const [local, setLocal] = useState<TextureSettings>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setLocal(initial);
      setError(null);
    }
  }, [open, initial]);

  if (!open) return null;

  const update = (path: (draft: TextureSettings) => void) => {
    setLocal(prev => {
      const copy = JSON.parse(JSON.stringify(prev)) as TextureSettings;
      path(copy);
      return copy;
    });
  };

  const onPickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const res = await analyzeReferenceImage(file);
      update(draft => {
        draft.floor.baseColor = res.floorBase;
        draft.floor.accentColor = res.floorAccent;
        draft.ceiling.baseColor = res.ceilingBase;
        draft.ceiling.gridColor = res.ceilingGrid;
      });
    } catch (err: any) {
      setError('画像の解析に失敗しました。別の写真をお試しください。');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-2xl w-[680px] max-w-[90vw] text-gray-800">
        <div className="px-5 py-4 border-b flex items-center justify-between">
          <div className="font-semibold">テクスチャ設定</div>
          <button className="text-gray-500 hover:text-gray-700" onClick={onClose}>×</button>
        </div>

        <div className="p-5 grid grid-cols-2 gap-6">
          {/* Floor */}
          <div>
            <div className="font-medium text-gray-700 mb-2">床（カーペット）</div>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm text-gray-600 w-24">ベース色</label>
                <input
                  type="color"
                  value={local.floor.baseColor}
                  onChange={(e) => update(d => { d.floor.baseColor = e.target.value; })}
                />
                <div className="flex-1 h-8 rounded border" style={{ background: local.floor.baseColor }} />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm text-gray-600 w-24">アクセント</label>
                <input
                  type="color"
                  value={local.floor.accentColor}
                  onChange={(e) => update(d => { d.floor.accentColor = e.target.value; })}
                />
                <div className="flex-1 h-8 rounded border" style={{ background: `linear-gradient(90deg, ${local.floor.baseColor} 0%, ${local.floor.accentColor} 100%)` }} />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm text-gray-600 w-24">スケール</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={local.floor.scale}
                  onChange={(e) => update(d => { d.floor.scale = Math.max(0.1, parseFloat(e.target.value || '0.1')); })}
                  className="border rounded px-2 py-1 w-24"
                />
                <span className="text-xs text-gray-500">1mあたりの模様リピート数</span>
              </div>
            </div>
          </div>

          {/* Ceiling */}
          <div>
            <div className="font-medium text-gray-700 mb-2">天井（グリッド）</div>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm text-gray-600 w-24">ベース色</label>
                <input
                  type="color"
                  value={local.ceiling.baseColor}
                  onChange={(e) => update(d => { d.ceiling.baseColor = e.target.value; })}
                />
                <div className="flex-1 h-8 rounded border" style={{ background: local.ceiling.baseColor }} />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm text-gray-600 w-24">グリッド線</label>
                <input
                  type="color"
                  value={local.ceiling.gridColor}
                  onChange={(e) => update(d => { d.ceiling.gridColor = e.target.value; })}
                />
                <div className="flex-1 h-8 rounded border" style={{ background: `linear-gradient(90deg, ${local.ceiling.baseColor} 0%, ${local.ceiling.gridColor} 100%)` }} />
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="text-sm text-gray-600 w-24">スケール</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={local.ceiling.scale}
                  onChange={(e) => update(d => { d.ceiling.scale = Math.max(0.1, parseFloat(e.target.value || '0.1')); })}
                  className="border rounded px-2 py-1 w-24"
                />
                <span className="text-xs text-gray-500">1mあたりの模様リピート数</span>
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 pb-5">
          {error && <div className="text-red-600 text-sm mb-2">{error}</div>}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <label className="text-sm">
                <span className="px-2 py-1 border rounded bg-gray-50">参照写真</span>
                <input type="file" accept="image/*" onChange={onPickPhoto} className="hidden" />
              </label>
              {busy && <span className="text-xs text-gray-500">解析中...</span>}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={onClose} className="px-3 py-1 rounded border bg-white text-gray-700">キャンセル</button>
              <button
                onClick={() => onApply(local)}
                className="px-3 py-1 rounded bg-blue-600 text-white hover:bg-blue-700"
              >
                適用
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};


