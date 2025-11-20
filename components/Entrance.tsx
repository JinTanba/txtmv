import React from 'react';
import { Furniture } from '../types';

export const Entrance: React.FC<{ item: Furniture }> = ({ item }) => {
    const { position, rotation } = item;
    return (
        <a-entity
            position={`${position.x} ${position.y} ${position.z}`}
            rotation={`0 ${rotation} 0`}
        >
            <a-entity
                gltf-model="url(https://txtmv-ldl-3d-models.s3.ap-northeast-1.amazonaws.com/models/entrance_mainbox.gltf)"
            />
        </a-entity>
    );
};
