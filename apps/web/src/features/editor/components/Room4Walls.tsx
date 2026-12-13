import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";

type Props = { width: number; depth: number; height: number };
const THICKNESS = 0.05;

export function Room4Walls({ width, depth, height }: Props) {
  const north = useRef<Group>(null);
  const south = useRef<Group>(null);
  const west = useRef<Group>(null);
  const east = useRef<Group>(null);

  useFrame(({ camera }) => {
    const overhead = Math.hypot(camera.position.x, camera.position.z) < (camera.position.y - height / 2) * .28;
    if (north.current) north.current.visible = !overhead && camera.position.z >= 0;
    if (south.current) south.current.visible = !overhead && camera.position.z < 0;
    if (west.current) west.current.visible = !overhead && camera.position.x >= 0;
    if (east.current) east.current.visible = !overhead && camera.position.x < 0;
  });

  return (
    <group>
      <mesh receiveShadow position={[0, -THICKNESS / 2, 0]}>
        <boxGeometry args={[width, THICKNESS, depth]} />
        <meshStandardMaterial color="#b9a084" roughness={0.85} />
      </mesh>
      <group ref={north} position={[0, height / 2, -(depth + THICKNESS) / 2]}>
        <Wall width={width} depth={THICKNESS} height={height} />
      </group>
      <group ref={south} position={[0, height / 2, (depth + THICKNESS) / 2]}>
        <Wall width={width} depth={THICKNESS} height={height} />
      </group>
      <group ref={west} position={[-(width + THICKNESS) / 2, height / 2, 0]}>
        <Wall width={THICKNESS} depth={depth} height={height} />
      </group>
      <group ref={east} position={[(width + THICKNESS) / 2, height / 2, 0]}>
        <Wall width={THICKNESS} depth={depth} height={height} />
      </group>
    </group>
  );
}

function Wall({ width, depth, height }: Props) {
  return (
    <>
      <mesh receiveShadow>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color="#e2d7c5" roughness={0.9} />
      </mesh>
      <mesh position={[0, height / 2, 0]}>
        <boxGeometry args={[width, THICKNESS, depth]} />
        <meshStandardMaterial color="#c6b69f" />
      </mesh>
    </>
  );
}
