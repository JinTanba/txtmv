import { FurnitureType, SceneData, Furniture, DeviceType, WallMaterial } from './types';

// Helper to generate IDs
const id = () => Math.random().toString(36).substr(2, 9);

// 壁材質ごとのスタイル（2D/3Dの既定値）
export const WALL_MATERIAL_STYLES: Record<WallMaterial, { color: string; opacity?: number; thickness?: number; dash?: number[] }> = {
  [WallMaterial.CONCRETE]: { color: '#bfbfbf', thickness: 0.25 },
  [WallMaterial.PLASTER]: { color: '#e0e0e0', thickness: 0.2 },
  [WallMaterial.GLASS]: { color: '#aaddff', opacity: 0.3, thickness: 0.05, dash: [0.4, 0.4] },
  [WallMaterial.WOOD]: { color: '#c9a66b', thickness: 0.2 },
  [WallMaterial.PARTITION]: { color: '#ffffff', thickness: 0.2 },
};

// Accurate reproduction of the LIDDELL Co., Ltd. floor plan
export const DEMO_SCENE_DATA: SceneData = {
  // 横幅は図面の 7.200 + 7.200 + 6.200 = 20.6m
  width: 20.6,
  // 縦は図面バランスを優先して約23.0m（必要に応じ調整可）
  depth: 23.0,
  ceilingHeight: 2.8,
  walls: [
    // --- 外周 ---
    { id: id(), start: { x: 0.0, y: 0.0 }, end: { x: 20.6, y: 0.0 }, height: 3, thickness: 0.2, color: '#e0e0e0' }, // 上辺
    { id: id(), start: { x: 20.6, y: 0.0 }, end: { x: 20.6, y: 23.0 }, height: 3, thickness: 0.2, color: '#e0e0e0' }, // 右辺
    { id: id(), start: { x: 20.6, y: 23.0 }, end: { x: 14.4, y: 23.0 }, height: 3, thickness: 0.2, color: '#e0e0e0' }, // 下辺(右→中央)
    { id: id(), start: { x: 14.4, y: 23.0 }, end: { x: 14.4, y: 22.0 }, height: 3, thickness: 0.2, color: '#e0e0e0' }, // 段差
    { id: id(), start: { x: 14.4, y: 22.0 }, end: { x: 5.0, y: 22.0 }, height: 3, thickness: 0.2, color: '#e0e0e0' },
    { id: id(), start: { x: 5.0, y: 22.0 }, end: { x: 5.0, y: 23.0 }, height: 3, thickness: 0.2, color: '#e0e0e0' },
    { id: id(), start: { x: 5.0, y: 23.0 }, end: { x: -3.0, y: 23.0 }, height: 3, thickness: 0.2, color: '#e0e0e0' }, // 左下張り出しへ
    { id: id(), start: { x: -3.0, y: 23.0 }, end: { x: -3.0, y: 14.855 }, height: 3, thickness: 0.2, color: '#e0e0e0' },
    { id: id(), start: { x: -3.0, y: 14.855 }, end: { x: 0.0, y: 14.855 }, height: 3, thickness: 0.2, color: '#e0e0e0' },
    { id: id(), start: { x: 0.0, y: 14.855 }, end: { x: 0.0, y: 0.0 }, height: 3, thickness: 0.2, color: '#e0e0e0' }, // 左辺

    // --- 右側 会議室ブロック（ガラス） ---
    { id: id(), start: { x: 14.4, y: 6.8 }, end: { x: 14.4, y: 23.0 }, height: 3, thickness: 0.05, color: '#aaddff', opacity: 0.3 }, // 縦ガラス
    { id: id(), start: { x: 14.4, y: 12.0 }, end: { x: 20.6, y: 12.0 }, height: 3, thickness: 0.05, color: '#aaddff', opacity: 0.3 }, // 横1
    { id: id(), start: { x: 14.4, y: 16.0 }, end: { x: 20.6, y: 16.0 }, height: 3, thickness: 0.05, color: '#aaddff', opacity: 0.3 }, // 横2
    { id: id(), start: { x: 14.4, y: 20.0 }, end: { x: 20.6, y: 20.0 }, height: 3, thickness: 0.05, color: '#aaddff', opacity: 0.3 }, // 横3

    // --- PBX 小部屋（右上） ---
    { id: id(), start: { x: 19.1, y: 2.4 }, end: { x: 20.6, y: 2.4 }, height: 2.5, thickness: 0.1, color: '#ccc' },
    { id: id(), start: { x: 19.1, y: 2.4 }, end: { x: 19.1, y: 4.1 }, height: 2.5, thickness: 0.1, color: '#ccc' },
    { id: id(), start: { x: 19.1, y: 4.1 }, end: { x: 20.6, y: 4.1 }, height: 2.5, thickness: 0.1, color: '#ccc' },

    // --- 入口付近の低いパーティション ---
    { id: id(), start: { x: 0.0, y: 14.855 }, end: { x: 4.0, y: 14.855 }, height: 1.2, thickness: 0.2, color: '#ffffff' },
  ],
  furniture: [
    // 上部窓際 丸テーブル
    { id: id(), type: FurnitureType.MEETING_TABLE_ROUND, position: { x: 3.5, y: 0, z: 1.2 }, rotation: 0, dimensions: { width: 0.9, height: 0.75, depth: 0.9 } },
    { id: id(), type: FurnitureType.MEETING_TABLE_ROUND, position: { x: 7.2, y: 0, z: 1.2 }, rotation: 0, dimensions: { width: 0.9, height: 0.75, depth: 0.9 } },
    { id: id(), type: FurnitureType.MEETING_TABLE_ROUND, position: { x: 11.0, y: 0, z: 1.2 }, rotation: 0, dimensions: { width: 0.9, height: 0.75, depth: 0.9 } },

    // 上部メインワークエリア（背中合わせ島×3列）
    ...createDeskIsland(2.2, 4.0, 6, 3),
    ...createDeskIsland(2.2, 9.2, 6, 3),
    ...createDeskIsland(2.2, 14.4, 6, 2),

    // 中央カウンター
    { id: id(), type: FurnitureType.CABINET, position: { x: 7.2, y: 0, z: 13.2 }, rotation: 0, dimensions: { width: 4.0, height: 1.0, depth: 0.7 }, color: '#8a8a8a' },

    // 右側 会議室テーブル
    { id: id(), type: FurnitureType.MEETING_TABLE_RECT, position: { x: 17.5, y: 0, z: 14.0 }, rotation: 0, dimensions: { width: 1.8, height: 0.75, depth: 0.9 } },
    { id: id(), type: FurnitureType.MEETING_TABLE_RECT, position: { x: 17.5, y: 0, z: 18.0 }, rotation: 0, dimensions: { width: 1.8, height: 0.75, depth: 0.9 } },
    { id: id(), type: FurnitureType.MEETING_TABLE_RECT, position: { x: 17.5, y: 0, z: 22.0 }, rotation: 90, dimensions: { width: 2.6, height: 0.75, depth: 1.0 } },

    // 右下カフェ角
    ...roundTableGrid(15.4, 20.2, 2, 2, 1.6),

    // EV シャフト（目印）
    { id: id(), type: FurnitureType.CABINET, position: { x: -1.9, y: 0, z: 16.5 }, rotation: 0, dimensions: { width: 1.4, height: 2.2, depth: 1.2 }, color: '#777' },
    { id: id(), type: FurnitureType.CABINET, position: { x: -1.9, y: 0, z: 18.8 }, rotation: 0, dimensions: { width: 1.4, height: 2.2, depth: 1.2 }, color: '#777' },
    { id: id(), type: FurnitureType.CABINET, position: { x: -1.9, y: 0, z: 21.1 }, rotation: 0, dimensions: { width: 1.4, height: 2.2, depth: 1.2 }, color: '#777' },

    // 観葉植物
    { id: id(), type: FurnitureType.PLANT, position: { x: 1.2, y: 0, z: 1.0 }, rotation: 0, dimensions: { width: 0.5, height: 1.5, depth: 0.5 } },
    { id: id(), type: FurnitureType.PLANT, position: { x: 13.8, y: 0, z: 7.5 }, rotation: 0, dimensions: { width: 0.5, height: 1.5, depth: 0.5 } },
    { id: id(), type: FurnitureType.PLANT, position: { x: 4.2, y: 0, z: 15.0 }, rotation: 0, dimensions: { width: 0.5, height: 1.5, depth: 0.5 } },
  ],
  devices: [
    { id: id(), type: DeviceType.AP, position: { x: 6.2, y: 2.7, z: 6.2 }, label: 'AP', color: '#ffffff' },
    { id: id(), type: DeviceType.AP, position: { x: 6.8, y: 2.7, z: 12.6 }, label: 'AP', color: '#ffffff' },
    { id: id(), type: DeviceType.AP, position: { x: 10.6, y: 2.7, z: 15.0 }, label: 'AP', color: '#ffffff' },
    { id: id(), type: DeviceType.PBX, position: { x: 19.8, y: 0.9, z: 3.2 }, label: 'PBX', color: '#ffa94d' },
  ],
};

/**
 * Creates a block of desks arranged in face-to-face islands.
 * @param startX Top-left X coordinate
 * @param startZ Top-left Z coordinate
 * @param cols Number of desks side-by-side
 * @param islandRows Number of "islands" (an island is 2 rows of desks facing each other)
 */
function createDeskIsland(startX: number, startZ: number, cols: number, islandRows: number): Furniture[] {
  const items: Furniture[] = [];
  const deskWidth = 1.4;
  const deskDepth = 0.7;
  const spacingX = 0.05; // Gap between desks side-by-side
  const aisleWidth = 1.5; // Gap between islands

  for (let i = 0; i < islandRows; i++) {
    const islandZ = startZ + i * (deskDepth * 2 + aisleWidth);
    
    for (let c = 0; c < cols; c++) {
      const x = startX + c * (deskWidth + spacingX);
      
      // Row 1 of Island (Faces South / +Z)
      const z1 = islandZ;
      items.push({
        id: id(),
        type: FurnitureType.DESK,
        position: { x, y: 0, z: z1 },
        rotation: 0, // Faces South (A-Frame 0 faces +Z? No, usually 0 faces +Z in basic box, but let's assume standard)
        // Actually, if rotation is 0, box is aligned. 
        dimensions: { width: deskWidth, height: 0.72, depth: deskDepth },
        color: '#f5f5f5'
      });
      // Chair for Row 1 (North of desk)
      items.push({
        id: id(),
        type: FurnitureType.CHAIR,
        position: { x, y: 0, z: z1 - 0.6 },
        rotation: 0, // Face South
        dimensions: { width: 0.5, height: 0.5, depth: 0.5 },
        color: '#333'
      });

      // Row 2 of Island (Faces North / -Z)
      const z2 = islandZ + deskDepth; // Desks touch back-to-back? 
      // Usually islands have monitors touching. So desk 1 at Z, desk 2 at Z+depth. 
      // Front of Desk 1 is at Z+depth/2? No, center position.
      // Let's handle positions carefully.
      // Desk 1 Center: z1. Front is z1 + depth/2. Back is z1 - depth/2.
      // Desk 2 Center: z2. Back is z2 + depth/2. Front is z2 - depth/2.
      // If backs touch: z1 - depth/2 = z2 + depth/2? No.
      // Let's say Desk 1 faces South (+Z). User sits at North side.
      // Desk 2 faces North (-Z). User sits at South side.
      // Backs touch.
      // Desk 1 Center Z = islandZ. Back edge = islandZ + 0.35. Front edge = islandZ - 0.35.
      // User 1 sits at islandZ - 0.6.
      // Desk 2 Center Z = islandZ + 0.7. Back edge = islandZ + 0.35. Front edge = islandZ + 1.05.
      // User 2 sits at islandZ + 0.7 + 0.6.
      
      items.push({
        id: id(),
        type: FurnitureType.DESK,
        position: { x, y: 0, z: z1 + deskDepth },
        rotation: 180, // Faces North
        dimensions: { width: deskWidth, height: 0.72, depth: deskDepth },
        color: '#f5f5f5'
      });
      // Chair for Row 2 (South of desk)
      items.push({
        id: id(),
        type: FurnitureType.CHAIR,
        position: { x, y: 0, z: z1 + deskDepth + 0.6 },
        rotation: 180, // Face North
        dimensions: { width: 0.5, height: 0.5, depth: 0.5 },
        color: '#333'
      });
    }
  }
  return items;
}

/**
 * Create a small grid of round meeting tables with two facing chairs per table.
 * topLeftX/topLeftZ: top-left of the grid
 * cols/rows: number of tables
 * pitch: center-to-center spacing
 */
function roundTableGrid(topLeftX: number, topLeftZ: number, cols: number, rows: number, pitch: number): Furniture[] {
  const items: Furniture[] = [];
  const tableDiameter = 0.9;
  const chairOffset = tableDiameter / 2 + 0.35;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = topLeftX + c * pitch;
      const cz = topLeftZ + r * pitch;
      const tableId = id();
      items.push({
        id: tableId,
        type: FurnitureType.MEETING_TABLE_ROUND,
        position: { x: cx, y: 0, z: cz },
        rotation: 0,
        dimensions: { width: tableDiameter, height: 0.75, depth: tableDiameter }
      });
      // Two opposite chairs
      items.push({
        id: id(),
        type: FurnitureType.CHAIR,
        position: { x: cx, y: 0, z: cz - chairOffset },
        rotation: 0,
        dimensions: { width: 0.5, height: 0.5, depth: 0.5 },
        color: '#8B4513'
      });
      items.push({
        id: id(),
        type: FurnitureType.CHAIR,
        position: { x: cx, y: 0, z: cz + chairOffset },
        rotation: 180,
        dimensions: { width: 0.5, height: 0.5, depth: 0.5 },
        color: '#8B4513'
      });
    }
  }
  return items;
}
