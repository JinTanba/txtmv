import React, { useState, useRef, useEffect } from 'react';
import { SceneData, Wall, Point2D, WallMaterial, Furniture, FurnitureType } from '../types';
import { WALL_MATERIAL_STYLES } from '../constants';

interface PlanEditorProps {
  data: SceneData;
  onUpdate: (newData: SceneData) => void;
}

// マウス座標をSVG内座標に変換するヘルパー
const getSVGPoint = (svg: SVGSVGElement, clientX: number, clientY: number) => {
  const point = svg.createSVGPoint();
  point.x = clientX;
  point.y = clientY;
  return point.matrixTransform(svg.getScreenCTM()?.inverse());
};

// ID生成ヘルパー（簡易版）
const generateId = () => Math.random().toString(36).substr(2, 9);

// ベクトルを角度スナップ（既定45°）させるヘルパー
function snapVectorToAngle(dx: number, dy: number, stepDeg = 45) {
  const r = Math.hypot(dx, dy);
  if (r === 0) return { dx, dy };
  const angle = Math.atan2(dy, dx);
  const step = (Math.PI / 180) * stepDeg;
  const snapped = Math.round(angle / step) * step;
  return { dx: Math.cos(snapped) * r, dy: Math.sin(snapped) * r };
}

export const PlanEditor: React.FC<PlanEditorProps> = ({ data, onUpdate }) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [selected, setSelected] = useState<Array<{ type: 'wall' | 'furniture', id: string }>>([]);

  // ズームとパンの状態
  const [viewState, setViewState] = useState({
    scale: 1, // 1 unit = 1 meter (基準) からの倍率
    offsetX: -2, // 左上のX座標
    offsetY: -2, // 左上のY座標
  });

  const [dragState, setDragState] = useState<{
    mode: 'move_object' | 'pan_view' | 'marquee_select';
    targetType?: 'wall' | 'furniture';
    handleType?: 'start' | 'end' | 'whole' | 'position';
    id?: string;
    startMousePos: { x: number, y: number }; // clientX, clientY for pan / SVG coords for objects
    originalStart?: Point2D;
    originalEnd?: Point2D;
    originalPos?: { x: number; y: number; z: number };
    originalViewOffset?: { x: number, y: number }; // for pan
    marqueeAnchor?: Point2D; // for marquee
    initialSelected?: Array<{ type: 'wall' | 'furniture', id: string }>;
    group?: {
      walls: Array<{ id: string; start: Point2D; end: Point2D }>;
      furniture: Array<{ id: string; position: { x: number; y: number; z: number } }>;
    };
    undoPushed?: boolean;
  } | null>(null);

  // ツールパレット
  type ToolMode = 'select' | 'draw_wall' | 'draw_glass' | 'draw_line';
  const [tool, setTool] = useState<ToolMode>('select');

  // 線分の作図ドラフト
  const [draft, setDraft] = useState<{ start: Point2D; end: Point2D; style: 'wall' | 'glass' | 'line' } | null>(null);
  const [marquee, setMarquee] = useState<{ start: Point2D; end: Point2D } | null>(null);

  // プロパティ編集（長さ入力など）
  const [anchor, setAnchor] = useState<'start' | 'end' | 'center'>('start');
  const [lengthInput, setLengthInput] = useState<string>('');
  // クリップボード
  const [clipboard, setClipboard] = useState<{ walls?: Wall[]; furniture?: Furniture[] } | null>(null);

  // 背景画像設定（ローカル保存）
  const [bg, setBg] = useState<{ src: string | null; x: number; y: number; width: number; height: number; opacity: number }>(() => {
    try {
      const raw = localStorage.getItem('officevr.bg');
      if (raw) return JSON.parse(raw);
    } catch { }
    return { src: null, x: 0, y: 0, width: data.width, height: data.depth, opacity: 0.6 };
  });
  useEffect(() => {
    try {
      localStorage.setItem('officevr.bg', JSON.stringify(bg));
    } catch { }
  }, [bg]);
  const bgFileInputRef = useRef<HTMLInputElement>(null);
  const onPickBg = () => bgFileInputRef.current?.click();
  const [keepAspect, setKeepAspect] = useState<boolean>(true);
  const onChangeBgFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const src = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const aspect = img.height / img.width;
        setBg(prev => ({ ...prev, src, width: data.width, height: data.width * aspect }));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
    // reset input value so same file can be chosen again
    e.target.value = '';
  };

  // マーキーと矩形判定
  const makeRect = (a: Point2D, b: Point2D) => {
    const x1 = Math.min(a.x, b.x);
    const y1 = Math.min(a.y, b.y);
    const x2 = Math.max(a.x, b.x);
    const y2 = Math.max(a.y, b.y);
    return { x1, y1, x2, y2 };
  };
  const rectsIntersect = (r1: { x1: number; y1: number; x2: number; y2: number }, r2: { x1: number; y1: number; x2: number; y2: number }) =>
    !(r2.x1 > r1.x2 || r2.x2 < r1.x1 || r2.y1 > r1.y2 || r2.y2 < r1.y1);

  const computeMarqueeSelection = (rect: { x1: number; y1: number; x2: number; y2: number }) => {
    const selectedWalls = data.walls.filter(w => {
      const r = makeRect(w.start, w.end);
      return rectsIntersect(rect, r);
    }).map(w => ({ type: 'wall' as const, id: w.id }));
    const selectedFurniture = data.furniture.filter(f => {
      const halfW = f.dimensions.width / 2;
      const halfD = f.dimensions.depth / 2;
      const r = { x1: f.position.x - halfW, y1: f.position.z - halfD, x2: f.position.x + halfW, y2: f.position.z + halfD };
      return rectsIntersect(rect, r);
    }).map(f => ({ type: 'furniture' as const, id: f.id }));
    return [...selectedWalls, ...selectedFurniture];
  };

  // Undo（Cmd/Ctrl+Z）: シンプルな履歴スタック
  const [history, setHistory] = useState<SceneData[]>([]);
  const deepClone = <T,>(obj: T): T => JSON.parse(JSON.stringify(obj));
  const pushHistory = () => setHistory(prev => [deepClone(data), ...prev].slice(0, 50));
  const undo = () => {
    if (history.length === 0) return;
    const [prev, ...rest] = history;
    setHistory(rest);
    onUpdate(prev);
  };

  // 選択中の壁の長さをUIに反映
  useEffect(() => {
    const selectedId = selected.length === 1 && selected[0].type === 'wall' ? selected[0].id : null;
    if (!selectedId) {
      setLengthInput('');
      return;
    }
    const wall = data.walls.find(w => w.id === selectedId);
    if (!wall) {
      setLengthInput('');
      return;
    }
    const dx = wall.end.x - wall.start.x;
    const dy = wall.end.y - wall.start.y;
    const len = Math.hypot(dx, dy); // meters
    setLengthInput((len * 1000).toFixed(0)); // mm 表示
  }, [selected, data.walls]);

  const applyLengthChange = () => {
    if (!(selected.length === 1 && selected[0].type === 'wall')) return;
    const wallIndex = data.walls.findIndex(w => w.id === selected[0].id);
    if (wallIndex < 0) return;
    const wall = data.walls[wallIndex];
    const targetLenMm = parseFloat(lengthInput);
    if (!isFinite(targetLenMm) || targetLenMm <= 0) return;
    const targetLen = targetLenMm / 1000; // convert mm -> m

    const dx0 = wall.end.x - wall.start.x;
    const dy0 = wall.end.y - wall.start.y;
    const curLen = Math.hypot(dx0, dy0);
    const ux = curLen === 0 ? 1 : dx0 / curLen;
    const uy = curLen === 0 ? 0 : dy0 / curLen;

    let newStart = { ...wall.start };
    let newEnd = { ...wall.end };
    if (anchor === 'start') {
      newStart = { ...wall.start };
      newEnd = { x: wall.start.x + ux * targetLen, y: wall.start.y + uy * targetLen };
    } else if (anchor === 'end') {
      newEnd = { ...wall.end };
      newStart = { x: wall.end.x - ux * targetLen, y: wall.end.y - uy * targetLen };
    } else {
      const cx = (wall.start.x + wall.end.x) / 2;
      const cy = (wall.start.y + wall.end.y) / 2;
      newStart = { x: cx - ux * targetLen / 2, y: cy - uy * targetLen / 2 };
      newEnd = { x: cx + ux * targetLen / 2, y: cy + uy * targetLen / 2 };
    }

    const newWalls = data.walls.map((w, i) => i === wallIndex ? { ...w, start: newStart, end: newEnd } : w);
    pushHistory();
    onUpdate({ ...data, walls: newWalls });
  };

  // 初期表示位置の調整（初回のみ）
  useEffect(() => {
    // data.width, data.depth に応じて画面中央に配置するロジックを入れても良いが
    // とりあえず初期値は左上(-2, -2)固定でシンプルにする
  }, []);

  // viewState から viewBox 文字列を生成
  // width/height は SVG の clientWidth/clientHeight に依存するが、
  // ここでは「表示する論理領域の幅・高さ」を動的に変えることでズームを表現する。
  // viewState.scale が小さいほど（ズームアウト）、表示領域は広くなる。
  // 実際のDOM要素のサイズを取得して計算する必要がある。
  const [svgSize, setSvgSize] = useState({ width: 800, height: 600 });

  useEffect(() => {
    if (!svgRef.current) return;
    const updateSize = () => {
      if (svgRef.current) {
        const { clientWidth, clientHeight } = svgRef.current;
        setSvgSize({ width: clientWidth, height: clientHeight });
      }
    };
    window.addEventListener('resize', updateSize);
    updateSize();
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // scale=1 のとき、1px = ? meter ではなく、1 meter = N px としたいが、
  // viewBoxの仕組み上、viewBox="x y w h" の w, h が大きくなると縮小表示される。
  // ここでは、scale = 1 のとき、画面の短辺に 20m が収まるくらいを基準とする。
  // あるいはシンプルに、viewBox width = svgWidth / (pixelsPerMeter * scale)

  const pixelsPerMeter = 20; // 基準: 1m = 20px
  const viewWidth = svgSize.width / (pixelsPerMeter * viewState.scale);
  const viewHeight = svgSize.height / (pixelsPerMeter * viewState.scale);
  const viewBox = `${viewState.offsetX} ${viewState.offsetY} ${viewWidth} ${viewHeight}`;

  // ホイールでのズーム
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    // ズーム感度を高速化（従来の約3倍）
    const scaleAmount = -e.deltaY * 0.003;
    const newScale = Math.max(0.1, Math.min(10, viewState.scale * (1 + scaleAmount)));

    // マウス位置を中心にズームするためのオフセット補正
    // 現在のマウス位置（SVG座標）を取得
    if (!svgRef.current) return;
    const point = getSVGPoint(svgRef.current, e.clientX, e.clientY);

    // ズーム前のマウス位置とビュー左上の差分
    const dx = point.x - viewState.offsetX;
    const dy = point.y - viewState.offsetY;

    // 新しいスケールでの差分（比率を維持）
    // scaleが大きくなる -> 表示領域(viewWidth)が小さくなる -> 同じスクリーン座標に対応する論理距離は小さくなる？
    // いえ、scale倍になるので、論理座標上の距離は変わりません。
    // viewBoxの左上を調整して、pointの位置が動かないようにする。

    // 正確には：
    // ScreenX = (LogX - OffsetX) * Scale * ppm
    // LogX は不変。ScreenX も不変にしたい。
    // (LogX - NewOffsetX) * NewScale = (LogX - OldOffsetX) * OldScale
    // LogX - NewOffsetX = (LogX - OldOffsetX) * (OldScale / NewScale)
    // NewOffsetX = LogX - (LogX - OldOffsetX) * (OldScale / NewScale)

    const ratio = viewState.scale / newScale;
    const newOffsetX = point.x - dx * ratio;
    const newOffsetY = point.y - dy * ratio;

    setViewState({
      scale: newScale,
      offsetX: newOffsetX,
      offsetY: newOffsetY
    });
  };

  const handleMouseDown = (e: React.MouseEvent, targetType?: 'wall' | 'furniture', id?: string, handleType?: 'start' | 'end' | 'whole' | 'position') => {
    e.stopPropagation();
    e.preventDefault();
    if (!svgRef.current) return;

    // 左クリック以外（中クリックや右クリックなど）での操作を区別してもいいが、
    // 今回は背景ドラッグ＝パン、オブジェクトドラッグ＝移動とする。

    // 背景クリックの場合
    if (!targetType) {
      // 作図モードなら作図開始
      if (tool !== 'select') {
        const p = getSVGPoint(svgRef.current, e.clientX, e.clientY);
        const style: 'wall' | 'glass' | 'line' =
          tool === 'draw_wall' ? 'wall' : tool === 'draw_glass' ? 'glass' : 'line';
        setDraft({ start: { x: p.x, y: p.y }, end: { x: p.x, y: p.y }, style });
        return;
      }
      if (e.altKey) {
        // マーキー選択開始（Option/Alt + ドラッグ）
        const p = getSVGPoint(svgRef.current, e.clientX, e.clientY);
        if (!e.shiftKey) setSelected([]);
        setDragState({
          mode: 'marquee_select',
          startMousePos: { x: e.clientX, y: e.clientY },
          marqueeAnchor: { x: p.x, y: p.y },
          initialSelected: [...selected],
        });
        setMarquee({ start: { x: p.x, y: p.y }, end: { x: p.x, y: p.y } });
      } else {
        if (!e.shiftKey) setSelected([]);
        // パン開始
        setDragState({
          mode: 'pan_view',
          startMousePos: { x: e.clientX, y: e.clientY },
          originalViewOffset: { x: viewState.offsetX, y: viewState.offsetY }
        });
      }
      return;
    }

    // オブジェクトクリックの場合
    const point = getSVGPoint(svgRef.current, e.clientX, e.clientY);

    if (targetType === 'wall' && id) {
      const wall = data.walls.find(w => w.id === id);
      if (!wall) return;
      if (handleType === 'whole' && e.shiftKey) {
        setSelected(prev => {
          const exists = prev.some(s => s.type === 'wall' && s.id === id);
          return exists ? prev.filter(s => !(s.type === 'wall' && s.id === id)) : [...prev, { type: 'wall', id }];
        });
      } else {
        setSelected([{ type: 'wall', id }]);
      }
      // グループ移動: 選択が複数 & whole のとき、全選択対象を記録
      const isGroup = (handleType === 'whole') && selected.some(s => s.type === 'wall' && s.id === id) && selected.length > 1;
      const groupWalls = isGroup ? selected.filter(s => s.type === 'wall')
        .map(s => {
          const w = data.walls.find(x => x.id === s.id)!;
          return { id: w.id, start: { ...w.start }, end: { ...w.end } };
        }) : [];
      const groupFurniture = isGroup ? selected.filter(s => s.type === 'furniture')
        .map(s => {
          const f = data.furniture.find(x => x.id === s.id)!;
          return { id: f.id, position: { ...f.position } };
        }) : [];
      setDragState({
        mode: 'move_object',
        targetType: 'wall',
        handleType,
        id,
        startMousePos: { x: point.x, y: point.y },
        originalStart: { ...wall.start },
        originalEnd: { ...wall.end },
        group: isGroup ? { walls: groupWalls, furniture: groupFurniture } : undefined,
        undoPushed: false,
      });
    } else if (targetType === 'furniture' && id) {
      const item = data.furniture.find(f => f.id === id);
      if (!item) return;
      if (handleType === 'position' && e.shiftKey) {
        setSelected(prev => {
          const exists = prev.some(s => s.type === 'furniture' && s.id === id);
          return exists ? prev.filter(s => !(s.type === 'furniture' && s.id === id)) : [...prev, { type: 'furniture', id }];
        });
      } else {
        setSelected([{ type: 'furniture', id }]);
      }
      const isGroup = (handleType === 'position') && selected.some(s => s.type === 'furniture' && s.id === id) && selected.length > 1;
      const groupWalls = isGroup ? selected.filter(s => s.type === 'wall')
        .map(s => {
          const w = data.walls.find(x => x.id === s.id)!;
          return { id: w.id, start: { ...w.start }, end: { ...w.end } };
        }) : [];
      const groupFurniture = isGroup ? selected.filter(s => s.type === 'furniture')
        .map(s => {
          const f = data.furniture.find(x => x.id === s.id)!;
          return { id: f.id, position: { ...f.position } };
        }) : [];
      setDragState({
        mode: 'move_object',
        targetType: 'furniture',
        handleType,
        id,
        startMousePos: { x: point.x, y: point.y },
        originalPos: { ...item.position },
        group: isGroup ? { walls: groupWalls, furniture: groupFurniture } : undefined,
        undoPushed: false,
      });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!svgRef.current) return;
    // ドラフト作図中
    if (draft) {
      const p = getSVGPoint(svgRef.current, e.clientX, e.clientY);
      let endX = p.x;
      let endY = p.y;
      if (e.shiftKey) {
        const v = snapVectorToAngle(endX - draft.start.x, endY - draft.start.y, 45);
        endX = draft.start.x + v.dx;
        endY = draft.start.y + v.dy;
      }
      setDraft(prev => (prev ? { ...prev, end: { x: endX, y: endY } } : prev));
      return;
    }
    if (!dragState) return;

    if (dragState.mode === 'marquee_select') {
      const p = getSVGPoint(svgRef.current, e.clientX, e.clientY);
      setMarquee(prev => prev ? ({ start: prev.start, end: { x: p.x, y: p.y } }) : prev);
      const rect = makeRect(dragState.marqueeAnchor!, p);
      const current = computeMarqueeSelection(rect);
      const base = dragState.initialSelected || [];
      // 追加選択（重複を避ける）
      const merged = [...base];
      current.forEach(item => {
        if (!merged.some(m => m.type === item.type && m.id === item.id)) merged.push(item);
      });
      setSelected(merged);
      return;
    } else if (dragState.mode === 'pan_view') {
      // パン処理
      // スクリーン座標での移動量を計算
      const dxPx = e.clientX - dragState.startMousePos.x;
      const dyPx = e.clientY - dragState.startMousePos.y;

      // 論理座標への変換 (pixelsPerMeter * scale)
      const dxLog = dxPx / (pixelsPerMeter * viewState.scale);
      const dyLog = dyPx / (pixelsPerMeter * viewState.scale);

      setViewState(prev => ({
        ...prev,
        offsetX: dragState.originalViewOffset!.x - dxLog,
        offsetY: dragState.originalViewOffset!.y - dyLog
      }));

    } else if (dragState.mode === 'move_object') {
      // オブジェクト移動処理
      const point = getSVGPoint(svgRef.current, e.clientX, e.clientY);
      const dx = point.x - dragState.startMousePos.x;
      const dy = point.y - dragState.startMousePos.y;

      // 移動開始時にUndoを一度だけ積む
      if (!dragState.undoPushed && (Math.abs(dx) > 0 || Math.abs(dy) > 0)) {
        pushHistory();
        setDragState(prev => prev ? { ...prev, undoPushed: true } : prev);
      }

      if (dragState.targetType === 'wall') {
        // グループ移動（wholeのみ）
        if (dragState.group && dragState.handleType === 'whole') {
          const movedIds = new Set(dragState.group.walls.map(w => w.id));
          const newWalls = data.walls.map(wall => {
            if (!movedIds.has(wall.id)) return wall;
            const original = dragState.group!.walls.find(w => w.id === wall.id)!;
            return {
              ...wall,
              start: { x: original.start.x + dx, y: original.start.y + dy },
              end: { x: original.end.x + dx, y: original.end.y + dy },
            };
          });
          // 家具も一緒に
          const movedFIds = new Set(dragState.group.furniture.map(f => f.id));
          const newFurniture = data.furniture.map(item => {
            if (!movedFIds.has(item.id)) return item;
            const original = dragState.group!.furniture.find(f => f.id === item.id)!;
            return {
              ...item,
              position: { ...original.position, x: original.position.x + dx, z: original.position.z + dy },
            };
          });
          onUpdate({ ...data, walls: newWalls, furniture: newFurniture });
          return;
        }
        const newWalls = data.walls.map(wall => {
          if (wall.id !== dragState.id) return wall;
          const newWall = { ...wall };

          if (dragState.handleType === 'start' || dragState.handleType === 'whole') {
            let nx = dragState.originalStart!.x + dx;
            let ny = dragState.originalStart!.y + dy;
            if (e.shiftKey && dragState.handleType === 'start') {
              // アンカーは end
              const ax = dragState.originalEnd!.x;
              const ay = dragState.originalEnd!.y;
              const v = snapVectorToAngle(nx - ax, ny - ay, 45);
              nx = ax + v.dx;
              ny = ay + v.dy;
            }
            newWall.start = { x: nx, y: ny };
          }

          if (dragState.handleType === 'end' || dragState.handleType === 'whole') {
            let nx = dragState.originalEnd!.x + dx;
            let ny = dragState.originalEnd!.y + dy;
            if (e.shiftKey && dragState.handleType === 'end') {
              // アンカーは start
              const ax = dragState.originalStart!.x;
              const ay = dragState.originalStart!.y;
              const v = snapVectorToAngle(nx - ax, ny - ay, 45);
              nx = ax + v.dx;
              ny = ay + v.dy;
            }
            newWall.end = { x: nx, y: ny };
          }
          return newWall;
        });
        onUpdate({ ...data, walls: newWalls });
      } else if (dragState.targetType === 'furniture') {
        if (dragState.group && dragState.handleType === 'position') {
          const movedWIds = new Set(dragState.group.walls.map(w => w.id));
          const newWalls = data.walls.map(w => {
            if (!movedWIds.has(w.id)) return w;
            const o = dragState.group!.walls.find(x => x.id === w.id)!;
            return { ...w, start: { x: o.start.x + dx, y: o.start.y + dy }, end: { x: o.end.x + dx, y: o.end.y + dy } };
          });
          const movedFIds = new Set(dragState.group.furniture.map(f => f.id));
          const newFurniture = data.furniture.map(item => {
            if (!movedFIds.has(item.id)) return item;
            const o = dragState.group!.furniture.find(x => x.id === item.id)!;
            return { ...item, position: { ...o.position, x: o.position.x + dx, z: o.position.z + dy } };
          });
          onUpdate({ ...data, walls: newWalls, furniture: newFurniture });
          return;
        }
        const newFurniture = data.furniture.map(item => {
          if (item.id !== dragState.id) return item;
          return {
            ...item,
            position: {
              ...item.position,
              x: dragState.originalPos!.x + dx,
              z: dragState.originalPos!.z + dy, // Note: 2D Y maps to 3D Z
            }
          };
        });
        onUpdate({ ...data, furniture: newFurniture });
      }
    }
  };

  const handleMouseUp = () => {
    // ドラフト確定
    if (draft) {
      // クリックのみ（点）で終わった場合は設置しない
      const dx = draft.end.x - draft.start.x;
      const dy = draft.end.y - draft.start.y;
      const len = Math.hypot(dx, dy); // meters
      if (len < 0.001) { // 1mm 未満は点として無視
        setDraft(null);
        return;
      }
      pushHistory();
      const style = draft.style;
      const base: Partial<Wall> =
        style === 'glass'
          ? { thickness: 0.05, color: '#aaddff', dash: [0.4, 0.4], height: 3, material: WallMaterial.GLASS }
          : style === 'line'
            ? { thickness: 0.08, color: '#111', height: 0.1 }
            : { thickness: 0.2, color: '#555', height: 3, material: WallMaterial.PLASTER };

      const newWall: Wall = {
        id: generateId(),
        start: { ...draft.start },
        end: { ...draft.end },
        height: base.height ?? 3,
        color: base.color,
        thickness: base.thickness,
        dash: base.dash,
        material: base.material as WallMaterial | undefined
      };
      onUpdate({ ...data, walls: [...data.walls, newWall] });
      setSelected([{ type: 'wall', id: newWall.id }]);
      setDraft(null);
      return;
    } else if (dragState?.mode === 'marquee_select') {
      // マーキー確定
      setMarquee(null);
      setDragState(null);
      return;
    }
    setDragState(null);
  };

  // コピー/ペースト
  const handleCopy = () => {
    if (selected.length === 0) return;
    const walls: Wall[] = [];
    const furn: Furniture[] = [];
    selected.forEach(s => {
      if (s.type === 'wall') {
        const w = data.walls.find(x => x.id === s.id);
        if (w) walls.push({ ...w, start: { ...w.start }, end: { ...w.end } });
      } else {
        const f = data.furniture.find(x => x.id === s.id);
        if (f) furn.push({ ...f, position: { ...f.position }, dimensions: { ...f.dimensions } });
      }
    });
    setClipboard({ walls: walls.length ? walls : undefined, furniture: furn.length ? furn : undefined });
  };

  const handlePaste = () => {
    if (!clipboard) return;
    // グループ全体を等しく平行移動して貼り付け（レイアウトを保つ）
    const offsetX = 0.6; // m
    const offsetY = 0.6; // m
    pushHistory();
    const newWalls: Wall[] = [];
    const newFurniture: Furniture[] = [];
    const newSelected: Array<{ type: 'wall' | 'furniture', id: string }> = [];
    clipboard.walls?.forEach((w) => {
      const pasted: Wall = {
        ...w,
        id: generateId(),
        start: { x: w.start.x + offsetX, y: w.start.y + offsetY },
        end: { x: w.end.x + offsetX, y: w.end.y + offsetY },
      };
      newWalls.push(pasted);
      newSelected.push({ type: 'wall', id: pasted.id });
    });
    clipboard.furniture?.forEach((f) => {
      const pasted: Furniture = {
        ...f,
        id: generateId(),
        position: { ...f.position, x: f.position.x + offsetX, z: f.position.z + offsetY },
      } as Furniture;
      newFurniture.push(pasted);
      newSelected.push({ type: 'furniture', id: pasted.id });
    });
    if (newWalls.length || newFurniture.length) {
      onUpdate({ ...data, walls: [...data.walls, ...newWalls], furniture: [...data.furniture, ...newFurniture] });
      setSelected(newSelected);
    }
  };

  // キーボードショートカット（Cmd/Ctrl + C / V）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // 入力中のフィールドにフォーカスがある場合は無視
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        const isEditable = target.getAttribute && target.getAttribute('contenteditable') === 'true';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || isEditable) return;
      }

      const isCopy = (e.key === 'c' || e.key === 'C') && (e.metaKey || e.ctrlKey);
      const isUndo = (e.key === 'z' || e.key === 'Z') && (e.metaKey || e.ctrlKey);
      const isPaste = (e.key === 'v' || e.key === 'V') && (e.metaKey || e.ctrlKey);
      const isDelete = e.key === 'Delete' || e.key === 'Backspace';
      const isRotate = e.key === 'r' || e.key === 'R';
      if (isUndo) {
        e.preventDefault();
        undo();
      } else if (isCopy) {
        e.preventDefault();
        handleCopy();
      } else if (isPaste) {
        e.preventDefault();
        handlePaste();
      } else if (isDelete) {
        if (selected.length === 0) return;
        e.preventDefault();
        pushHistory();
        const deleteWallIds = new Set(selected.filter(s => s.type === 'wall').map(s => s.id));
        const deleteFurnitureIds = new Set(selected.filter(s => s.type === 'furniture').map(s => s.id));
        const newWalls = data.walls.filter(w => !deleteWallIds.has(w.id));
        const newFurniture = data.furniture.filter(f => !deleteFurnitureIds.has(f.id));
        if (newWalls.length !== data.walls.length || newFurniture.length !== data.furniture.length) {
          onUpdate({ ...data, walls: newWalls, furniture: newFurniture });
          setSelected([]);
        }
      } else if (isRotate) {
        if (selected.length === 0) return;
        e.preventDefault();
        pushHistory();
        const rotatePoint = (p: Point2D, cx: number, cy: number): Point2D => {
          const dx = p.x - cx;
          const dy = p.y - cy;
          // 90度回転: (x,y) -> (-y, x)
          return { x: cx - dy, y: cy + dx };
        };
        // グループの外接矩形中心を回転の軸にする
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        const isSelectedWall = (id: string) => selected.some(s => s.type === 'wall' && s.id === id);
        const isSelectedFurniture = (id: string) => selected.some(s => s.type === 'furniture' && s.id === id);
        data.walls.forEach(w => {
          if (!isSelectedWall(w.id)) return;
          minX = Math.min(minX, w.start.x, w.end.x);
          maxX = Math.max(maxX, w.start.x, w.end.x);
          minY = Math.min(minY, w.start.y, w.end.y);
          maxY = Math.max(maxY, w.start.y, w.end.y);
        });
        data.furniture.forEach(f => {
          if (!isSelectedFurniture(f.id)) return;
          minX = Math.min(minX, f.position.x);
          maxX = Math.max(maxX, f.position.x);
          minY = Math.min(minY, f.position.z);
          maxY = Math.max(maxY, f.position.z);
        });
        // フォールバック: 何も無ければ中心(0,0)
        const cx = Number.isFinite(minX) ? (minX + maxX) / 2 : 0;
        const cy = Number.isFinite(minY) ? (minY + maxY) / 2 : 0;

        const newWalls = data.walls.map(w => {
          if (!isSelectedWall(w.id)) return w;
          return { ...w, start: rotatePoint(w.start, cx, cy), end: rotatePoint(w.end, cx, cy) };
        });
        const newFurniture = data.furniture.map(f => {
          if (!isSelectedFurniture(f.id)) return f;
          // 位置をグループ中心で回転し、向きは+90°
          const rotatedPos = rotatePoint({ x: f.position.x, y: f.position.z }, cx, cy);
          const rot = ((Math.round((f.rotation || 0) / 90) * 90 + 90) % 360);
          return { ...f, position: { ...f.position, x: rotatedPos.x, z: rotatedPos.y }, rotation: rot };
        });
        onUpdate({ ...data, walls: newWalls, furniture: newFurniture });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clipboard, selected, data]);

  const addWall = () => {
    // 画面中央（現在のビューの中心）に追加
    const centerX = viewState.offsetX + viewWidth / 2;
    const centerY = viewState.offsetY + viewHeight / 2;

    const newWall: Wall = {
      id: generateId(),
      start: { x: centerX - 1, y: centerY },
      end: { x: centerX + 1, y: centerY },
      height: 2.5,
      thickness: 0.2,
      color: WALL_MATERIAL_STYLES[WallMaterial.PLASTER].color,
      material: WallMaterial.PLASTER
    };

    pushHistory();
    onUpdate({
      ...data,
      walls: [...data.walls, newWall]
    });

    // 選択状態にする
    setSelected([{ type: 'wall', id: newWall.id }]);
  };

  const addPlant = () => {
    const centerX = viewState.offsetX + viewWidth / 2;
    const centerY = viewState.offsetY + viewHeight / 2;
    const newItem: Furniture = {
      id: generateId(),
      type: FurnitureType.PLANT,
      position: { x: centerX, y: 0, z: centerY },
      rotation: 0,
      dimensions: { width: 0.5, height: 1.5, depth: 0.5 },
    };
    pushHistory();
    onUpdate({ ...data, furniture: [...data.furniture, newItem] });
    setSelected([{ type: 'furniture', id: newItem.id }]);
  };

  const addEntrance = () => {
    const centerX = viewState.offsetX + viewWidth / 2;
    const centerY = viewState.offsetY + viewHeight / 2;
    const newItem: Furniture = {
      id: generateId(),
      type: FurnitureType.ENTRANCE,
      position: { x: centerX, y: 0, z: centerY },
      rotation: 0,
      dimensions: { width: 2, height: 2, depth: 2 },
    };
    pushHistory();
    onUpdate({ ...data, furniture: [...data.furniture, newItem] });
    setSelected([{ type: 'furniture', id: newItem.id }]);
  };

  return (
    <div className="w-full h-full bg-white overflow-hidden flex flex-col relative">
      <div className="p-2 bg-gray-100 text-gray-600 text-xs border-b flex justify-between items-center z-10">
        <div className="flex items-center gap-4">
          <span>背景ドラッグ=パン / スクロール=ズーム / Shift=45°スナップ</span>
          <div className="flex items-center gap-1 bg-white rounded border px-1 py-0.5">
            <button
              onClick={() => setTool('select')}
              className={`px-2 py-1 rounded ${tool === 'select' ? 'bg-gray-700 text-white' : 'text-gray-700 hover:bg-gray-200'}`}
            >選択</button>
            <button
              onClick={() => setTool('draw_wall')}
              className={`px-2 py-1 rounded ${tool === 'draw_wall' ? 'bg-gray-700 text-white' : 'text-gray-700 hover:bg-gray-200'}`}
            >壁</button>
            <button
              onClick={() => setTool('draw_glass')}
              className={`px-2 py-1 rounded ${tool === 'draw_glass' ? 'bg-gray-700 text-white' : 'text-gray-700 hover:bg-gray-200'}`}
            >ガラス</button>
            <button
              onClick={() => setTool('draw_line')}
              className={`px-2 py-1 rounded ${tool === 'draw_line' ? 'bg-gray-700 text-white' : 'text-gray-700 hover:bg-gray-200'}`}
            >直線</button>
          </div>
          {/* 家具の追加 */}
          <div className="flex items-center gap-1 bg-white rounded border px-1 py-0.5">
            <button
              onClick={addPlant}
              className="px-2 py-1 rounded text-gray-700 hover:bg-gray-200"
            >植物</button>
            <button
              onClick={addEntrance}
              className="px-2 py-1 rounded text-gray-700 hover:bg-gray-200"
            >エントランス</button>
          </div>
          {/* 背景画像操作 */}
          <div className="flex items-center gap-2">
            <input ref={bgFileInputRef} type="file" accept="image/*" className="hidden" onChange={onChangeBgFile} />
            <button onClick={onPickBg} className="px-2 py-1 rounded border bg-white text-gray-700 hover:bg-gray-200">背景画像...</button>
            <label className="flex items-center gap-1">
              <span className="text-gray-500">幅(m)</span>
              <input
                type="number"
                step="0.1"
                value={bg.width}
                onChange={(e) => {
                  const val = Math.max(0.1, parseFloat(e.target.value || '0'));
                  // 高さは比率維持（現在の高さ/幅で計算）
                  if (keepAspect) {
                    const aspect = bg.height / Math.max(0.0001, bg.width);
                    setBg(prev => ({ ...prev, width: val, height: val * aspect }));
                  } else {
                    setBg(prev => ({ ...prev, width: val }));
                  }
                }}
                className="w-20 border rounded px-1 py-0.5"
              />
            </label>
            <label className="flex items-center gap-1">
              <span className="text-gray-500">高(m)</span>
              <input
                type="number"
                step="0.1"
                value={bg.height}
                onChange={(e) => {
                  const val = Math.max(0.1, parseFloat(e.target.value || '0'));
                  if (keepAspect) {
                    const aspect = Math.max(0.0001, bg.height) / Math.max(0.0001, bg.width);
                    setBg(prev => ({ ...prev, height: val, width: val / aspect }));
                  } else {
                    setBg(prev => ({ ...prev, height: val }));
                  }
                }}
                className="w-20 border rounded px-1 py-0.5"
              />
            </label>
            <label className="flex items-center gap-1">
              <input type="checkbox" checked={keepAspect} onChange={(e) => setKeepAspect(e.target.checked)} />
              <span className="text-gray-500">比率固定</span>
            </label>
            <label className="flex items-center gap-1">
              <span className="text-gray-500">不透明度</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={bg.opacity}
                onChange={(e) => setBg(prev => ({ ...prev, opacity: parseFloat(e.target.value) }))}
              />
            </label>
          </div>
        </div>
        <span>Scale: {viewState.scale.toFixed(2)}x</span>
      </div>
      <div className="flex-1 relative cursor-crosshair overflow-hidden">
        <svg
          ref={svgRef}
          className="w-full h-full block touch-none"
          viewBox={viewBox}
          preserveAspectRatio="xMidYMid meet"
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onMouseDown={(e) => handleMouseDown(e)}
          onWheel={handleWheel}
        >
          {/* Grid */}
          <defs>
            <pattern id="grid" width="1" height="1" patternUnits="userSpaceOnUse">
              <path d="M 1 0 L 0 0 0 1" fill="none" stroke="#eee" strokeWidth="0.05" />
            </pattern>
          </defs>
          {/* マーキー矩形表示（前景） */}
          {marquee && (
            <rect
              x={Math.min(marquee.start.x, marquee.end.x)}
              y={Math.min(marquee.start.y, marquee.end.y)}
              width={Math.abs(marquee.end.x - marquee.start.x)}
              height={Math.abs(marquee.end.y - marquee.start.y)}
              fill="rgba(59,130,246,0.15)"
              stroke="#3b82f6"
              strokeWidth={0.05}
              pointerEvents="none"
            />
          )}
          {/* 背景画像（グリッドの下に敷く） */}
          {bg.src && (
            <image
              href={bg.src}
              x={bg.x}
              y={bg.y}
              width={bg.width}
              height={bg.height}
              opacity={bg.opacity}
              preserveAspectRatio="none"
            />
          )}
          {/* グリッド背景も無限に広がるように大きく描画 */}
          <rect x={viewState.offsetX - 100} y={viewState.offsetY - 100} width={viewWidth + 200} height={viewHeight + 200} fill="url(#grid)" />

          {/* Draft preview */}
          {draft && (
            <g>
              <line
                x1={draft.start.x}
                y1={draft.start.y}
                x2={draft.end.x}
                y2={draft.end.y}
                stroke={draft.style === 'glass' ? '#aaddff' : draft.style === 'line' ? '#111' : '#555'}
                strokeWidth={draft.style === 'glass' ? 0.05 : draft.style === 'line' ? 0.08 : 0.2}
                strokeDasharray={draft.style === 'glass' ? '0.4 0.4' : undefined}
              />
              <circle cx={draft.start.x} cy={draft.start.y} r={0.25 / viewState.scale} fill="#fff" stroke="#2563eb" strokeWidth={0.08 / viewState.scale} />
              <circle cx={draft.end.x} cy={draft.end.y} r={0.25 / viewState.scale} fill="#fff" stroke="#2563eb" strokeWidth={0.08 / viewState.scale} />
            </g>
          )}

          {/* Furniture */}
          {data.furniture.map(item => {
            const isSelected = selected.some(s => s.type === 'furniture' && s.id === item.id);
            return (
              <g
                key={item.id}
                transform={`translate(${item.position.x}, ${item.position.z}) rotate(${-item.rotation})`}
                onMouseDown={(e) => handleMouseDown(e, 'furniture', item.id, 'position')}
                className="cursor-move"
                opacity={isSelected ? 0.8 : 0.5}
              >
                <rect
                  x={-item.dimensions.width / 2}
                  y={-item.dimensions.depth / 2}
                  width={item.dimensions.width}
                  height={item.dimensions.depth}
                  fill={isSelected ? '#3b82f6' : (item.color || '#ccc')}
                  stroke={isSelected ? '#2563eb' : '#999'}
                  strokeWidth={isSelected ? 0.1 : 0.05}
                />
                {/* Direction Indicator */}
                <line x1="0" y1="0" x2="0" y2={-item.dimensions.depth / 2} stroke="black" strokeWidth="0.05" />
              </g>
            );
          })}

          {/* Walls */}
          {data.walls.map(wall => {
            const isSelected = selected.some(s => s.type === 'wall' && s.id === wall.id);
            const isPrimary = selected.length === 1 && selected[0].type === 'wall' && selected[0].id === wall.id;
            const matStyle = wall.material ? WALL_MATERIAL_STYLES[wall.material] : undefined;
            const strokeColor = isSelected ? '#2563eb' : (wall.color ?? matStyle?.color ?? '#555');
            const visibleWidth = wall.thickness ?? matStyle?.thickness ?? 0.2;
            const dash = wall.dash ?? matStyle?.dash;

            return (
              <g key={wall.id}>
                {/* Wall Line (Hit area wider) */}
                <line
                  x1={wall.start.x}
                  y1={wall.start.y}
                  x2={wall.end.x}
                  y2={wall.end.y}
                  stroke="transparent"
                  strokeWidth={Math.max(0.5, visibleWidth)}
                  className="cursor-move"
                  onMouseDown={(e) => handleMouseDown(e, 'wall', wall.id, 'whole')}
                />
                {/* Visible Wall */}
                <line
                  x1={wall.start.x}
                  y1={wall.start.y}
                  x2={wall.end.x}
                  y2={wall.end.y}
                  stroke={strokeColor}
                  strokeWidth={visibleWidth}
                  strokeLinecap="square"
                  strokeDasharray={dash ? dash.join(' ') : undefined}
                  className="pointer-events-none"
                />
                {/* Always show tiny endpoints (non-interactive) */}
                <circle
                  cx={wall.start.x}
                  cy={wall.start.y}
                  r={0.15 / viewState.scale}
                  fill="#ffffff"
                  stroke="#bbb"
                  strokeWidth={0.06 / viewState.scale}
                  className="pointer-events-none"
                />
                <circle
                  cx={wall.end.x}
                  cy={wall.end.y}
                  r={0.15 / viewState.scale}
                  fill="#ffffff"
                  stroke="#bbb"
                  strokeWidth={0.06 / viewState.scale}
                  className="pointer-events-none"
                />

                {/* Endpoints (only visible/interactive if selected) */}
                {isPrimary && (
                  <>
                    <circle
                      cx={wall.start.x}
                      cy={wall.start.y}
                      r={0.3 / viewState.scale} // スケールに応じてサイズ調整（常に一定の見た目サイズにするため）
                      fill="white"
                      stroke="#2563eb"
                      strokeWidth={0.1 / viewState.scale}
                      className="cursor-pointer hover:fill-blue-100"
                      onMouseDown={(e) => handleMouseDown(e, 'wall', wall.id, 'start')}
                    />
                    <circle
                      cx={wall.end.x}
                      cy={wall.end.y}
                      r={0.3 / viewState.scale}
                      fill="white"
                      stroke="#2563eb"
                      strokeWidth={0.1 / viewState.scale}
                      className="cursor-pointer hover:fill-blue-100"
                      onMouseDown={(e) => handleMouseDown(e, 'wall', wall.id, 'end')}
                    />
                  </>
                )}
              </g>
            );
          })}
        </svg>
        {/* Inspector: 選択中の線分の長さ編集 */}
        {selected.length === 1 && selected[0].type === 'wall' && (
          <div className="absolute top-2 right-2 bg-white border border-gray-200 rounded shadow p-3 text-sm text-gray-800 w-64">
            <div className="font-semibold mb-2 text-gray-700">線分プロパティ</div>
            {/* 材質 */}
            <div className="mb-2">
              <label className="block text-xs text-gray-500 mb-1">材質</label>
              <select
                value={(() => {
                  const w = data.walls.find(w => w.id === selected[0].id);
                  return w?.material ?? 'NONE';
                })() as any}
                onChange={(e) => {
                  const value = e.target.value as keyof typeof WallMaterial | 'NONE';
                  const wallIndex = data.walls.findIndex(w => w.id === selected[0].id);
                  if (wallIndex < 0) return;
                  if (value === 'NONE') {
                    // 未設定に戻す（色や厚みは維持）
                    const newWalls = data.walls.map((w, i) => i === wallIndex ? { ...w, material: undefined } : w);
                    pushHistory();
                    onUpdate({ ...data, walls: newWalls });
                    return;
                  }
                  const mat = WallMaterial[value];
                  const style = WALL_MATERIAL_STYLES[mat];
                  const newWalls = data.walls.map((w, i) => i === wallIndex ? {
                    ...w,
                    material: mat,
                    color: style.color,
                    opacity: style.opacity,
                    thickness: style.thickness,
                    dash: style.dash
                  } : w);
                  pushHistory();
                  onUpdate({ ...data, walls: newWalls });
                }}
                className="w-full border rounded px-2 py-1 bg-white"
              >
                <option value="NONE">未設定（手動色/線種を優先）</option>
                <option value="CONCRETE">コンクリート</option>
                <option value="PLASTER">しっくい/ボード</option>
                <option value="GLASS">ガラス</option>
                <option value="WOOD">木目</option>
                <option value="PARTITION">パーティション</option>
              </select>
            </div>
            {/* 色（材質に依らず上書き可能） */}
            <div className="mb-2">
              <label className="block text-xs text-gray-500 mb-1">色</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={(() => {
                    const w = data.walls.find(w => w.id === selected[0].id);
                    if (!w) return '#555555';
                    const matStyle = w.material ? WALL_MATERIAL_STYLES[w.material] : undefined;
                    return w.color ?? matStyle?.color ?? '#555555';
                  })()}
                  onChange={(e) => {
                    const wallIndex = data.walls.findIndex(w => w.id === selected[0].id);
                    if (wallIndex < 0) return;
                    const newWalls = data.walls.map((w, i) => i === wallIndex ? { ...w, color: e.target.value } : w);
                    pushHistory();
                    onUpdate({ ...data, walls: newWalls });
                  }}
                />
                <button
                  className="px-2 py-1 rounded border text-gray-700 bg-white"
                  title="材質既定色に戻す"
                  onClick={() => {
                    const wallIndex = data.walls.findIndex(w => w.id === selected[0].id);
                    if (wallIndex < 0) return;
                    const w = data.walls[wallIndex];
                    // 色指定を解除（材質の既定色へフォールバック）
                    const newWalls = data.walls.map((x, i) => i === wallIndex ? { ...x, color: undefined } : x);
                    pushHistory();
                    onUpdate({ ...data, walls: newWalls });
                  }}
                >リセット</button>
              </div>
            </div>
            <div className="mb-2">
              <label className="block text-xs text-gray-500 mb-1">長さ (mm)</label>
              <input
                type="number"
                step="1"
                min="1"
                value={lengthInput}
                onChange={(e) => setLengthInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') applyLengthChange(); }}
                className="w-full border rounded px-2 py-1 outline-none focus:ring focus:ring-blue-200"
              />
            </div>
            <div className="mb-3">
              <label className="block text-xs text-gray-500 mb-1">基準点</label>
              <div className="flex gap-1">
                <button
                  className={`px-2 py-1 rounded border ${anchor === 'start' ? 'bg-gray-700 text-white' : 'bg-white text-gray-700'}`}
                  onClick={() => setAnchor('start')}
                >始点固定</button>
                <button
                  className={`px-2 py-1 rounded border ${anchor === 'end' ? 'bg-gray-700 text-white' : 'bg-white text-gray-700'}`}
                  onClick={() => setAnchor('end')}
                >終点固定</button>
                <button
                  className={`px-2 py-1 rounded border ${anchor === 'center' ? 'bg-gray-700 text-white' : 'bg-white text-gray-700'}`}
                  onClick={() => setAnchor('center')}
                >中心固定</button>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                onClick={applyLengthChange}
                className="px-3 py-1 rounded bg-blue-600 text-white hover:bg-blue-700"
              >適用</button>
            </div>
          </div>
        )}
        {/* Inspector: 家具（複数選択対応） */}
        {selected.some(s => s.type === 'furniture') && (
          <div className="absolute top-2 left-2 bg-white border border-gray-200 rounded shadow p-3 text-sm text-gray-800 w-[320px]">
            <div className="font-semibold mb-2 text-gray-700">家具の見た目（色/テクスチャ）</div>
            <div className="text-xs text-gray-500 mb-2">
              選択: 家具 {selected.filter(s => s.type === 'furniture').length} 件
            </div>
            <FurnitureInspector
              data={data}
              selectedIds={selected.filter(s => s.type === 'furniture').map(s => s.id)}
              onUpdate={onUpdate}
              pushHistory={pushHistory}
            />
          </div>
        )}
      </div>
    </div>
  );
};

// 家具インスペクタ（共通化）
const FurnitureInspector: React.FC<{
  data: SceneData;
  selectedIds: string[];
  onUpdate: (d: SceneData) => void;
  pushHistory: () => void;
}> = ({ data, selectedIds, onUpdate, pushHistory }) => {
  const [color, setColor] = useState<string>('#cccccc');
  const [deskOnly, setDeskOnly] = useState<boolean>(true);

  useEffect(() => {
    // 単一選択時は現在色を初期表示
    if (selectedIds.length === 1) {
      const f = data.furniture.find(x => x.id === selectedIds[0]);
      if (f?.color) setColor(f.color);
    }
  }, [selectedIds.join(','), data.furniture]);

  const targetIds = (deskOnly
    ? selectedIds.filter(id => {
      const f = data.furniture.find(x => x.id === id);
      return f && f.type === FurnitureType.DESK;
    })
    : selectedIds
  );

  const applyColor = () => {
    if (targetIds.length === 0) return;
    pushHistory();
    const target = new Set(targetIds);
    const updated = data.furniture.map(f => target.has(f.id) ? { ...f, color } : f);
    onUpdate({ ...data, furniture: updated });
  };

  const onPickTexture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      pushHistory();
      const target = new Set(targetIds);
      const updated = data.furniture.map(f => target.has(f.id) ? { ...f, textureUrl: url } : f);
      onUpdate({ ...data, furniture: updated });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const clearTexture = () => {
    if (targetIds.length === 0) return;
    pushHistory();
    const target = new Set(targetIds);
    const updated = data.furniture.map(f => target.has(f.id) ? { ...f, textureUrl: undefined } : f);
    onUpdate({ ...data, furniture: updated });
  };

  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={deskOnly} onChange={(e) => setDeskOnly(e.target.checked)} />
        <span className="text-gray-700">机のみ適用（DESK）</span>
      </label>
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-600 w-16">色</span>
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        <button onClick={applyColor} className="px-2 py-1 rounded bg-blue-600 text-white hover:bg-blue-700 text-xs">色を適用</button>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-600 w-16">テクスチャ</span>
        <label className="px-2 py-1 rounded border bg-white text-gray-700 text-xs cursor-pointer">
          画像を選択
          <input type="file" accept="image/*" className="hidden" onChange={onPickTexture} />
        </label>
        <button onClick={clearTexture} className="px-2 py-1 rounded border bg-white text-gray-700 text-xs">クリア</button>
      </div>
      <div className="text-[10px] text-gray-500">
        ヒント: 複数選択は Shift クリック または Option/Alt + ドラッグ（マーキー）で行えます。
      </div>
    </div>
  );
};
