// 3D 보드: 타일 = 건물, 체인 = 같은 색 건물 무리, 본사 = 깃발 단 타워
import { Canvas, ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { CHAIN_BY_ID, COLS, ChainId, ROWS, SAFE_SIZE, TILE_COUNT, tileCol, tileLabel, tileRow } from '../engine/constants';
import { GameState, chainSizes, isPlayable } from '../engine/engine';
import type { Device } from './settings';

const FREE_COLOR = '#8a94a8';
const pos = (tile: number): [number, number] => [tileCol(tile) - (COLS - 1) / 2, tileRow(tile) - (ROWS - 1) / 2];

export interface Board3DProps {
  state: GameState;
  hand: number[];
  selected: number | null;
  onCellClick: (tile: number) => void;
  onChainClick: (chain: ChainId) => void;
  animations: boolean;
  device: Device;
  resetKey: number;
  focus: number | null;
  onLost?: () => void;
}

export default function Board3D(props: Board3DProps) {
  const { device } = props;
  // 화면에서 내려갈 때(2D 전환 등)도 컨텍스트가 정리되며 같은 이벤트가 오므로 구분한다
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return (
    <Canvas
      frameloop="demand"
      shadows={device === 'pc'}
      dpr={device === 'mobile' ? [1, 1.5] : [1, 2]}
      camera={{ fov: 40, position: [0, 13, 11], near: 0.1, far: 100 }}
      gl={{ antialias: device !== 'mobile', powerPreference: 'default' }}
      style={{ touchAction: 'none' }}
      onCreated={({ gl }) => {
        // 그래픽 메모리 부족 등으로 3D가 꺼지면 2D 보드로 바꾼다
        gl.domElement.addEventListener('webglcontextlost', (e) => {
          e.preventDefault();
          if (alive.current) props.onLost?.();
        });
      }}
    >
      <color attach="background" args={['#0b1222']} />
      <fog attach="fog" args={['#0b1222', 24, 48]} />
      <Scene {...props} />
    </Canvas>
  );
}

function Scene({ state, hand, selected, onCellClick, onChainClick, animations, device, resetKey, focus }: Board3DProps) {
  const sizes = useMemo(() => chainSizes(state), [state]);
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera, size, invalidate } = useThree();
  const goal = useRef<THREE.Vector3 | null>(null);

  // 기본 시점: 화면 비율에 맞춰 보드 전체가 보이게 (가로·세로 모두 맞춤)
  useEffect(() => {
    if (size.width < 10 || size.height < 10) return;
    const aspect = size.width / size.height;
    const vfov = ((camera as THREE.PerspectiveCamera).fov * Math.PI) / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    const byWidth = (COLS + 1.2) / 2 / Math.tan(hfov / 2);
    const byHeight = (ROWS + 3) / 2 / Math.tan(vfov / 2);
    const d = Math.max(byWidth, byHeight) * (device === "mobile" ? 1.05 : 1.2);
    camera.position.set(0, d * 0.8, d * 0.6);
    controls.current?.target.set(0, 0, -0.3);
    controls.current?.update();
    goal.current = null;
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, device, Math.round(size.width / 40), Math.round(size.height / 40)]);

  // 모바일: 손패를 고르면 그 칸 쪽으로 카메라가 살짝 이동, 선택을 풀면 제자리로
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (focus === null) goal.current = new THREE.Vector3(0, 0, -0.3);
    else {
      const [x, z] = pos(focus);
      goal.current = new THREE.Vector3(x * 0.35, 0, z * 0.35 - 0.3);
    }
    invalidate();
  }, [focus, invalidate]);

  useFrame(() => {
    const c = controls.current;
    if (!c || !goal.current) return;
    c.target.lerp(goal.current, 0.15);
    c.update();
    if (c.target.distanceTo(goal.current) > 0.01) invalidate();
    else goal.current = null;
  });

  const handSet = new Set(hand);
  const pending = state.merger?.tile ?? (state.found?.tile ?? null);

  return (
    <>
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#c7d2fe', '#0b1222', 0.5]} />
      <directionalLight
        position={[6, 14, 8]}
        intensity={1.5}
        castShadow={device === 'pc'}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
      />
      <Ground onCellClick={onCellClick} />
      {state.cells.map((cell, tile) =>
        cell ? (
          <Building
            key={tile}
            tile={tile}
            chain={cell === 'free' ? null : cell}
            size={cell === 'free' ? 0 : sizes[cell]}
            isHQ={cell !== 'free' && state.hq[cell] === tile}
            delay={animations && state.lastPlaced !== null ? manhattan(tile, state.lastPlaced) * 0.07 : 0}
            animate={animations}
            onChainClick={onChainClick}
            onCellClick={onCellClick}
            isLast={state.lastPlaced === tile}
          />
        ) : null,
      )}
      {hand.map((t) =>
        state.cells[t] ? null : <HandMarker key={`h${t}`} tile={t} playable={isPlayable(state, t)} selected={selected === t} />,
      )}
      {selected !== null && !state.cells[selected] && handSet.has(selected) && <Ghost tile={selected} color="#eac66b" />}
      {pending !== null && !state.cells[pending] && <Ghost tile={pending} color="#f6dc9b" solid />}
      <OrbitControls
        ref={controls as never}
        enablePan={false}
        minPolarAngle={0.15}
        maxPolarAngle={1.2}
        minDistance={7}
        maxDistance={45}
        enableDamping={false}
        makeDefault
      />
    </>
  );
}

function manhattan(a: number, b: number) {
  return Math.abs(tileCol(a) - tileCol(b)) + Math.abs(tileRow(a) - tileRow(b));
}

/** 바닥: 좌표가 적힌 대지 한 장 (텍스처 하나로 그려 가볍게) */
function Ground({ onCellClick }: { onCellClick: (t: number) => void }) {
  const tex = useMemo(() => {
    const px = 96;
    const cv = document.createElement('canvas');
    cv.width = COLS * px;
    cv.height = ROWS * px;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#121c33';
    g.fillRect(0, 0, cv.width, cv.height);
    for (let t = 0; t < TILE_COUNT; t++) {
      const x = tileCol(t) * px;
      const y = tileRow(t) * px;
      g.fillStyle = '#1a2643';
      roundRect(g, x + 5, y + 5, px - 10, px - 10, 10);
      g.fill();
      g.fillStyle = '#5b6b8f';
      g.font = `600 ${px * 0.24}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(tileLabel(t), x + px / 2, y + px / 2);
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, []);
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const col = Math.floor(e.point.x + COLS / 2);
    const row = Math.floor(e.point.z + ROWS / 2);
    if (col >= 0 && col < COLS && row >= 0 && row < ROWS) onCellClick(row * COLS + col);
  };
  return (
    <group>
      <mesh position={[0, -0.16, 0]} receiveShadow>
        <boxGeometry args={[COLS + 0.8, 0.3, ROWS + 0.8]} />
        <meshStandardMaterial color="#0e172b" roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]} receiveShadow onClick={click}>
        <planeGeometry args={[COLS, ROWS]} />
        <meshStandardMaterial map={tex} roughness={0.95} />
      </mesh>
    </group>
  );
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

const labelCache = new Map<string, THREE.CanvasTexture>();
function chainLabel(chain: ChainId) {
  const hit = labelCache.get(chain);
  if (hit) return hit;
  const c = CHAIN_BY_ID[chain];
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d')!;
  g.fillStyle = c.color;
  g.beginPath();
  g.arc(64, 64, 58, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = '#ffffff';
  g.stroke();
  g.fillStyle = '#ffffff';
  g.font = 'bold 68px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(c.initial, 64, 68);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  labelCache.set(chain, t);
  return t;
}

function Building({
  tile,
  chain,
  size,
  isHQ,
  delay,
  animate,
  onChainClick,
  onCellClick,
  isLast,
}: {
  tile: number;
  chain: ChainId | null;
  size: number;
  isHQ: boolean;
  delay: number;
  animate: boolean;
  onChainClick: (c: ChainId) => void;
  onCellClick: (t: number) => void;
  isLast: boolean;
}) {
  const [x, z] = pos(tile);
  const height = chain ? 0.5 + Math.min(size, 40) * 0.03 + (isHQ ? 1.0 : 0) : 0.35;
  const color = chain ? CHAIN_BY_ID[chain].color : FREE_COLOR;
  const safe = chain && size >= SAFE_SIZE;
  const mesh = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const flag = useRef<THREE.Sprite>(null);
  const cur = useRef({ h: animate ? 0.01 : height, color: new THREE.Color(color), start: 0 });
  const target = useRef({ h: height, color: new THREE.Color(color) });
  const { invalidate, clock } = useThree();

  useEffect(() => {
    const changed = !target.current.color.equals(new THREE.Color(color));
    target.current = { h: height, color: new THREE.Color(color) };
    cur.current.start = clock.elapsedTime + (changed ? delay : 0);
    if (!animate) {
      cur.current.h = height;
      cur.current.color.set(color);
    }
    invalidate();
  }, [height, color, delay, animate, clock, invalidate]);

  useFrame((st) => {
    const m = mesh.current;
    if (!m || !mat.current) return;
    const c = cur.current;
    const tg = target.current;
    let moving = false;
    if (st.clock.elapsedTime >= c.start) {
      c.h += (tg.h - c.h) * 0.18;
      c.color.lerp(tg.color, 0.15);
      if (Math.abs(tg.h - c.h) > 0.002) moving = true;
      if (Math.abs(c.color.r - tg.color.r) + Math.abs(c.color.g - tg.color.g) + Math.abs(c.color.b - tg.color.b) > 0.004) moving = true;
      if (!moving) {
        c.h = tg.h;
        c.color.copy(tg.color);
      }
    } else moving = true;
    m.scale.y = c.h;
    m.position.y = c.h / 2;
    mat.current.color.copy(c.color);
    if (flag.current) flag.current.position.y = c.h + 0.45;
    if (moving) invalidate();
  });

  const foot = isHQ ? 0.62 : 0.78;
  return (
    <group position={[x, 0, z]}>
      {isLast && (
        <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.5, 0.58, 4, 1, Math.PI / 4]} />
          <meshBasicMaterial color="#eac66b" />
        </mesh>
      )}
      <mesh
        ref={mesh}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          if (chain) onChainClick(chain);
          else onCellClick(tile);
        }}
      >
        <boxGeometry args={[foot, 1, foot]} />
        <meshStandardMaterial
          ref={mat}
          roughness={0.55}
          metalness={0.1}
          emissive={safe ? color : '#000000'}
          emissiveIntensity={safe ? 0.22 : 0}
        />
      </mesh>
      {isHQ && chain && (
        <sprite ref={flag} scale={[0.55, 0.55, 0.55]}>
          <spriteMaterial map={chainLabel(chain)} depthWrite={false} />
        </sprite>
      )}
    </group>
  );
}

function HandMarker({ tile, playable, selected }: { tile: number; playable: boolean; selected: boolean }) {
  const [x, z] = pos(tile);
  return (
    <mesh position={[x, 0.01, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.34, selected ? 0.48 : 0.42, 4, 1, Math.PI / 4]} />
      <meshBasicMaterial color={playable ? '#eac66b' : '#64748b'} transparent opacity={selected ? 1 : 0.7} />
    </mesh>
  );
}

function Ghost({ tile, color, solid }: { tile: number; color: string; solid?: boolean }) {
  const [x, z] = pos(tile);
  const ref = useRef<THREE.Mesh>(null);
  const { invalidate } = useThree();
  useFrame((st) => {
    if (!ref.current) return;
    const s = 0.75 + Math.sin(st.clock.elapsedTime * 4) * 0.08;
    ref.current.position.y = s / 2 + 0.05;
    ref.current.scale.y = s;
    invalidate();
  });
  return (
    <mesh ref={ref} position={[x, 0.4, z]}>
      <boxGeometry args={[0.78, 1, 0.78]} />
      <meshStandardMaterial color={color} transparent opacity={solid ? 0.75 : 0.45} emissive={color} emissiveIntensity={0.4} />
    </mesh>
  );
}
