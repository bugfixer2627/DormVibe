import { Line } from "@react-three/drei";
import { type ThreeEvent, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef } from "react";
import * as THREE from "three";

import type { CatalogProduct, SceneItem } from "@/shared/types";

import { useSceneStore } from "../store/sceneStore";
import { footprint } from "../ops/geometry";
import { FurnitureModel } from "./FurnitureModel";

const selectionFootprint: [number, number, number][] = [
  [-.5, 0, -.5], [.5, 0, -.5], [.5, 0, .5], [-.5, 0, .5], [-.5, 0, -.5],
];

type Props = {
  item: SceneItem;
  product: CatalogProduct | undefined;
  roomWidthM: number;
  roomDepthM: number;
};

/**
 * Keeps pointer hit testing on the validated envelope as visual geometry changes.
 * Pointer-down on the floor plane → drag along XZ. Selection is single-click.
 */
export function ItemBox({ item, product, roomWidthM, roomDepthM }: Props) {
  const selectedId = useSceneStore((s) => s.selectedId);
  const select = useSceneStore((s) => s.select);
  const dispatch = useSceneStore((s) => s.dispatch);
  const controls = useThree((s) => s.controls) as { enabled: boolean } | null;

  const { camera, gl, invalidate } = useThree();
  const dragging = useRef(false);
  const plane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const raycaster = useRef(new THREE.Raycaster());
  const offset = useRef(new THREE.Vector3());
  const lastPos = useRef<{ x: number; z: number }>({ x: item.position.x, z: item.position.z });
  const itemRef = useRef<THREE.Group>(null);

  const w = product?.widthM ?? 1.6;
  const d = product?.depthM ?? 0.8;
  const h = product?.heightM ?? 0.8;
  const isSelected = selectedId === item.id;

  useLayoutEffect(() => { invalidate(); }, [invalidate, isSelected]);

  function ndcFromEvent(e: ThreeEvent<PointerEvent>): THREE.Vector2 {
    const rect = gl.domElement.getBoundingClientRect();
    return new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
  }

  function planeIntersect(ndc: THREE.Vector2): THREE.Vector3 | null {
    raycaster.current.setFromCamera(ndc, camera);
    const target = new THREE.Vector3();
    return raycaster.current.ray.intersectPlane(plane.current, target);
  }

  function onPointerDown(e: ThreeEvent<PointerEvent>) {
    if (e.button !== 0) return;
    if (e.pointerType === "touch") return;
    e.stopPropagation();
    select(item.id);
    const { saving, needsReload } = useSceneStore.getState();
    if (item.locked || saving || needsReload || !product) return;
    plane.current.constant = -item.position.y;
    const hit = planeIntersect(ndcFromEvent(e));
    if (!hit) return;
    offset.current.set(item.position.x - hit.x, 0, item.position.z - hit.z);
    dragging.current = true;
    if (controls) controls.enabled = false;
    lastPos.current = { x: item.position.x, z: item.position.z };
    (e.target as Element | null)?.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e: ThreeEvent<PointerEvent>) {
    if (!dragging.current || !product) return;
    const hit = planeIntersect(ndcFromEvent(e));
    if (!hit) return;
    const { width, depth } = footprint(product, item.rotationYRad, item.scale);
    const halfW = (roomWidthM - width) / 2;
    const halfD = (roomDepthM - depth) / 2;
    if (halfW < 0 || halfD < 0) return;
    const x = Math.max(-halfW, Math.min(halfW, hit.x + offset.current.x));
    const z = Math.max(-halfD, Math.min(halfD, hit.z + offset.current.z));
    lastPos.current = { x, z };
    // Visually we update transform via the dispatched op only on release;
    // for live feedback we mutate the group ref directly:
    if (itemRef.current) {
      itemRef.current.position.x = x;
      itemRef.current.position.z = z;
      invalidate();
    }
  }

  function cancelDrag(e: ThreeEvent<PointerEvent>) {
    if (!dragging.current) return;
    dragging.current = false;
    if (controls) controls.enabled = true;
    (e.target as Element | null)?.releasePointerCapture?.(e.pointerId);
    if (itemRef.current) {
      itemRef.current.position.x = item.position.x;
      itemRef.current.position.z = item.position.z;
      invalidate();
    }
  }

  async function onPointerUp(e: ThreeEvent<PointerEvent>) {
    if (!dragging.current) return;
    cancelDrag(e);
    const { x, z } = lastPos.current;
    if (Math.hypot(x - item.position.x, z - item.position.z) < 0.005) return;
    await dispatch({
      op: "MOVE_ITEM",
      itemId: item.id,
      to: { x, y: item.position.y, z },
    });
  }

  useEffect(() => () => {
    if (controls && dragging.current) controls.enabled = true;
  }, [controls]);

  return (
    <group ref={itemRef} position={[item.position.x, item.position.y, item.position.z]}
      rotation={[0, item.rotationYRad, 0]} scale={item.scale}>
      <FurnitureModel product={product} />
      {isSelected && <Line points={selectionFootprint} position={[0, .009, 0]} scale={[w, 1, d]}
        color="#166456" lineWidth={2.25} depthTest={false} depthWrite={false} renderOrder={10} raycast={() => null} />}
      <mesh position={[0, h / 2, 0]}
        onClick={(event) => { event.stopPropagation(); select(item.id); }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove}
        onPointerUp={onPointerUp} onPointerCancel={cancelDrag}>
        <boxGeometry args={[w, h, d]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}
