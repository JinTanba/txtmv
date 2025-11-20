import React, { useEffect, useRef } from 'react';
import { SceneData, Wall, Furniture, FurnitureType, Device, DeviceType } from '../types';
import { WALL_MATERIAL_STYLES } from '../constants';
import indoorPlantObjUrl from '../indoor_plant_02.obj?url';
import { Entrance } from './Entrance';

interface VRSceneProps {
  data: SceneData;
  textures?: {
    floorUrl: string;
    ceilingUrl: string;
    floorRepeat: { x: number; y: number };
    ceilingRepeat: { x: number; y: number };
  };
}

// Component for rendering a single wall
const WallEntity: React.FC<{ wall: Wall }> = ({ wall }) => {
  // Calculate position, rotation and length based on start/end points
  const dx = wall.end.x - wall.start.x;
  const dz = wall.end.y - wall.start.y; // Note: 2D Y is 3D Z
  const length = Math.sqrt(dx * dx + dz * dz);
  const angle = Math.atan2(dz, dx) * (180 / Math.PI);

  const cx = (wall.start.x + wall.end.x) / 2;
  const cz = (wall.start.y + wall.end.y) / 2;

  const mat = wall.material ? WALL_MATERIAL_STYLES[wall.material] : undefined;
  const depth = wall.thickness ?? mat?.thickness ?? 0.2;
  const color = wall.color ?? mat?.color ?? '#888';
  const opacity = wall.opacity ?? mat?.opacity ?? 1;

  return (
    <a-box
      position={`${cx} ${wall.height / 2} ${cz}`}
      rotation={`0 ${-angle} 0`} // A-Frame rotation is counter-clockwise
      width={length}
      height={wall.height}
      depth={depth}
      color={color}
      opacity={opacity}
      static-body
    />
  );
};

// Component for rendering furniture
const FurnitureEntity: React.FC<{ item: Furniture }> = ({ item }) => {
  const { position, rotation, dimensions, color, type } = item;
  const yPos = position.y + dimensions.height / 2;

  // Render different primitives based on type
  if (type === FurnitureType.CHAIR) {
    return (
      <a-entity position={`${position.x} 0 ${position.z}`} rotation={`0 ${rotation} 0`}>
        {/* Seat */}
        <a-cylinder
          position={`0 ${0.5 / 2} 0`}
          height="0.5"
          radius="0.25"
          color={color || '#333'}
        />
        {/* Backrest */}
        <a-box
          position={`0 0.6 -0.2`}
          width="0.4"
          height="0.4"
          depth="0.05"
          color={color || '#333'}
        />
      </a-entity>
    );
  }

  if (type === FurnitureType.PLANT) {
    // 暫定スケール: 多くのOBJがcm単位のため 0.01 を掛ける
    const baseScale = 0.05;
    return (
      <a-entity position={`${position.x} 0 ${position.z}`} rotation={`0 ${rotation} 0`}>
        <a-entity
          obj-model={`obj: #indoor-plant-obj`}
          scale={`${baseScale} ${baseScale} ${baseScale}`}
        />
      </a-entity>
    );
  }

  if (type === FurnitureType.ENTRANCE) {
    return <Entrance item={item} />;
  }

  if (type === FurnitureType.MEETING_TABLE_ROUND) {
    return (
      <a-cylinder
        position={`${position.x} ${yPos} ${position.z}`}
        radius={dimensions.width / 2}
        height={dimensions.height}
        color={color || '#e0e0e0'}
      />
    );
  }

  // Default Box shape for desks, cabinets, rect tables
  const materialAttr = item.textureUrl ? `src: url(${item.textureUrl}); roughness: 0.7; metalness: 0.05` : undefined;
  return (
    <a-box
      position={`${position.x} ${yPos} ${position.z}`}
      rotation={`0 ${rotation} 0`}
      width={dimensions.width}
      height={dimensions.height}
      depth={dimensions.depth}
      material={materialAttr}
      color={item.textureUrl ? undefined : (color || (type === FurnitureType.DESK ? '#ffffff' : '#8B4513'))}
      shadow
    />
  );
};

// Render devices like APs and PBX markers
const DeviceEntity: React.FC<{ device: Device; ceilingHeight: number }> = ({ device, ceilingHeight }) => {
  const { position, type, color, label } = device;
  const baseColor = color || (type === DeviceType.AP ? '#ffffff' : '#ffa94d');

  if (type === DeviceType.AP) {
    // Place a small ring just below the ceiling to represent an access point
    const y = position.y || Math.max(ceilingHeight - 0.1, 0.1);
    return (
      <a-entity position={`${position.x} ${y} ${position.z}`}>
        <a-ring radius-inner="0.07" radius-outer="0.12" rotation="-90 0 0" color={baseColor} />
        {label && <a-text value={label} align="center" position={`0 -0.05 0`} rotation="-90 0 0" width="1" color="#333" />}
      </a-entity>
    );
  }

  // PBX or other small device as a box/pedestal
  const pbxY = position.y || 0.9;
  return (
    <a-entity position={`${position.x} ${pbxY} ${position.z}`}>
      <a-box width="0.3" height="0.3" depth="0.2" color={baseColor} />
      {label && <a-text value={label} align="center" position={`0 0.25 0`} rotation="0 0 0" width="1" color="#333" />}
    </a-entity>
  );
};

export const VRScene: React.FC<VRSceneProps> = ({ data, textures }) => {
  const sceneRef = useRef<any>(null);
  const ceilingHeight = data.ceilingHeight || 3;
  // シーン外周の描画範囲を拡張（以前は 2x。より広い床/天井を描画）
  const EXTENT_MULTIPLIER = 8; // 大きくしたい場合は値を上げる

  useEffect(() => {
    // Force resize to handle window changes if needed
    const handleResize = () => {
      if (sceneRef.current) {
        sceneRef.current.resize();
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const floorWidth = data.width * EXTENT_MULTIPLIER;
  const floorHeight = data.depth * EXTENT_MULTIPLIER;
  const repeatScaleFactor = EXTENT_MULTIPLIER / 2; // 以前の2倍描画からの相対倍率
  const floorRepeatStr = textures
    ? `${Math.max(1, Math.round(textures.floorRepeat.x * repeatScaleFactor))} ${Math.max(1, Math.round(textures.floorRepeat.y * repeatScaleFactor))}`
    : undefined;
  const ceilingRepeatStr = textures
    ? `${Math.max(1, Math.round(textures.ceilingRepeat.x * repeatScaleFactor))} ${Math.max(1, Math.round(textures.ceilingRepeat.y * repeatScaleFactor))}`
    : undefined;

  return (
    <div className="w-full h-full relative">
      <a-scene ref={sceneRef} embedded renderer="antialias: true; colorManagement: true;">
        <a-assets>
          {/* Preload if needed */}
          <a-asset-item id="indoor-plant-obj" src={indoorPlantObjUrl}></a-asset-item>
        </a-assets>

        {/* Environment / Sky */}
        <a-sky color="#ECECEC"></a-sky>
        {/* Floor */}
        <a-plane
          position={`${data.width / 2} 0 ${data.depth / 2}`}
          rotation="-90 0 0"
          width={floorWidth}
          height={floorHeight}
          material={
            textures
              ? `src: url(${textures.floorUrl}); repeat: ${floorRepeatStr}; roughness: 1; metalness: 0; side: double`
              : undefined
          }
          color={textures ? undefined : "#f0f0f0"}
          shadow
        ></a-plane>
        <a-grid
          position={`${data.width / 2} 0.01 ${data.depth / 2}`}
          width={floorWidth}
          height={floorHeight}
          color="#ddd"
        ></a-grid>
        {/* Ceiling (double-sided so underside is visible) */}
        <a-plane
          position={`${data.width / 2} ${ceilingHeight} ${data.depth / 2}`}
          rotation="-90 0 0"
          width={floorWidth}
          height={floorHeight}
          material={
            textures
              ? `src: url(${textures.ceilingUrl}); repeat: ${ceilingRepeatStr}; side: double; roughness: 0.9; metalness: 0`
              : undefined
          }
          color={textures ? undefined : "#f7f7f7"}
          opacity="0.98"
        ></a-plane>

        {/* Lighting */}
        <a-entity light="type: ambient; color: #BBB"></a-entity>
        <a-entity light="type: directional; color: #FFF; intensity: 0.6" position="-0.5 1 1"></a-entity>

        {/* Walls */}
        {data.walls.map((wall) => (
          <WallEntity key={wall.id} wall={wall} />
        ))}

        {/* Furniture */}
        {data.furniture.map((item) => (
          <FurnitureEntity key={item.id} item={item} />
        ))}

        {/* Devices (AP/PBX) */}
        {data.devices && data.devices.map((device) => (
          <DeviceEntity key={device.id} device={device} ceilingHeight={ceilingHeight} />
        ))}

        {/* Camera Rig */}
        <a-entity id="rig" position={`${data.width / 2} 0 2`} rotation="0 0 0">
          <a-camera
            look-controls="pointerLockEnabled: true"
            wasd-controls="acceleration: 15"
            position="0 1.6 0">
            <a-cursor color="black" opacity="0.5"></a-cursor>
            <a-text value="WASD to Move" position="0 -0.5 -1" align="center" width="1" color="#000"></a-text>
          </a-camera>
        </a-entity>

      </a-scene>
    </div>
  );
};
