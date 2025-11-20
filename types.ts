export interface Point2D {
  x: number;
  y: number;
}

export interface Wall {
  id: string;
  start: Point2D;
  end: Point2D;
  height: number;
  color?: string;
  opacity?: number;
  thickness?: number;
  // 2D表示用の破線パターン（例: [0.4, 0.4]）。3Dでは無視されます
  dash?: number[];
  // 材質（見た目のスタイルを決めるヒント）
  material?: WallMaterial;
}

export enum WallMaterial {
  CONCRETE = 'CONCRETE',   // コンクリート
  PLASTER = 'PLASTER',     // しっくい/石膏ボード系
  GLASS = 'GLASS',         // ガラス
  WOOD = 'WOOD',           // 木目
  PARTITION = 'PARTITION', // 低い白いパーティションなど
}
export enum FurnitureType {
  DESK = 'DESK',
  CHAIR = 'CHAIR',
  MEETING_TABLE_RECT = 'MEETING_TABLE_RECT',
  MEETING_TABLE_ROUND = 'MEETING_TABLE_ROUND',
  CABINET = 'CABINET',
  PLANT = 'PLANT',
  PARTITION = 'PARTITION',
  ENTRANCE = 'ENTRANCE',
}

export interface Furniture {
  id: string;
  type: FurnitureType;
  position: { x: number; y: number; z: number };
  rotation: number; // degrees around Y axis
  dimensions: { width: number; height: number; depth: number };
  color?: string;
  // 任意のテクスチャ（DataURLやURL）。設定時は color より優先して貼り付け。
  textureUrl?: string;
}

// Network/telecom devices and markers placed on the plan
export enum DeviceType {
  AP = 'AP',     // Wireless Access Point
  PBX = 'PBX',   // Telephone PBX or small telecom box
}

export interface Device {
  id: string;
  type: DeviceType;
  position: { x: number; y: number; z: number }; // y should typically be near ceiling for APs
  label?: string; // optional label rendered near the object
  color?: string;
}

export interface SceneData {
  width: number;
  depth: number;
  walls: Wall[];
  furniture: Furniture[];
  ceilingHeight?: number; // optional: used when placing ceiling devices like APs
  devices?: Device[];     // optional: AP/PBX markers and similar devices
}

// ===== Textures (Floor/Ceiling) =====
export interface FloorTextureSettings {
  // ベース色（全体の印象）
  baseColor: string;
  // アクセント色（タイル交互やノイズ用）
  accentColor: string;
  // 'carpet' | 'tiles' など（将来拡張）
  pattern: 'carpet' | 'tiles';
  // 1mあたりのリピート数（大きいほど細かい模様）
  scale: number;
}

export interface CeilingTextureSettings {
  // 天井パネルのベース色
  baseColor: string;
  // グリッドの線色
  gridColor: string;
  pattern: 'grid' | 'plain';
  // 1mあたりのリピート数
  scale: number;
}

export interface TextureSettings {
  floor: FloorTextureSettings;
  ceiling: CeilingTextureSettings;
}

// Extend JSX for A-Frame elements
declare global {
  namespace JSX {
    interface IntrinsicElements {
      'a-scene': any;
      'a-assets': any;
      'a-asset-item': any;
      'a-entity': any;
      'a-box': any;
      'a-sphere': any;
      'a-cylinder': any;
      'a-plane': any;
      'a-sky': any;
      'a-camera': any;
      'a-cursor': any;
      'a-light': any;
      'a-text': any;
      'a-cone': any;
      'a-ring': any;
      'a-grid': any;
      [elemName: string]: any;
    }
  }
}
