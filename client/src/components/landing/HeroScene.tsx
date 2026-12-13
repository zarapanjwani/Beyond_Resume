import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * The landing hero in 3D: a resume, a match report and an offer letter fanned in space.
 * The pages are drawn on canvases at runtime (no image files, nothing fetched), lit by
 * plain lights (no remote environment maps), and the loop pauses when the hero is off screen.
 */

const W = 512, H = 680; // texture size, A4-ish ratio
const OXFORD = '#16302B', GILT = '#B8943E', INK = '#14211E', OXBLOOD = '#7A2E2E', PAPER = '#FBFBF8';

function bar(g: CanvasRenderingContext2D, x: number, y: number, w: number, h = 9, c = INK, a = 0.26) {
  g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); g.globalAlpha = 1;
}

function page(draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  // faint paper grain
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(20,33,30,${Math.random() * 0.035})`; g.fillRect(Math.random() * W, Math.random() * H, 1.4, 1.4); }
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function drawResume(g: CanvasRenderingContext2D) {
  g.fillStyle = OXFORD; g.font = '44px "Libre Caslon Display", Georgia, serif'; g.fillText('Aarav Mehta', 48, 92);
  bar(g, 48, 112, 250, 10, INK, 0.3);
  g.fillStyle = GILT; g.fillRect(48, 142, W - 96, 2);
  const section = (y: number, label: string, rows: number[]) => {
    g.fillStyle = OXFORD; g.font = '600 20px "Public Sans Variable", system-ui, sans-serif'; g.fillText(label.toUpperCase(), 48, y);
    rows.forEach((w, i) => bar(g, 48, y + 20 + i * 22, w));
  };
  section(190, 'Experience', [380, 330, 360, 280]);
  section(326, 'Projects', [400, 300, 350]);
  g.fillStyle = OXFORD; g.font = '600 20px "Public Sans Variable", system-ui, sans-serif'; g.fillText('SKILLS', 48, 440);
  ['React', 'SQL', 'Python', 'Figma', 'Node'].forEach((s, i) => {
    const x = 48 + (i % 3) * 140, y = 462 + Math.floor(i / 3) * 46;
    g.fillStyle = '#E4ECE9'; g.beginPath(); g.roundRect(x, y, 124, 34, 17); g.fill();
    g.fillStyle = OXFORD; g.font = '500 17px "Public Sans Variable", system-ui, sans-serif'; g.fillText(s, x + 18, y + 23);
  });
  section(580, 'Education', [360, 240]);
}

function drawReport(g: CanvasRenderingContext2D) {
  g.fillStyle = OXFORD; g.font = '34px "Libre Caslon Display", Georgia, serif'; g.fillText('JD Match', 48, 84);
  bar(g, 48, 104, 200, 9, INK, 0.25);
  const cx = W / 2, cy = 250, r = 104;
  g.lineWidth = 26; g.lineCap = 'round';
  g.strokeStyle = '#ECECE6'; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#28663C'; g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * 0.78); g.stroke();
  g.fillStyle = INK; g.font = '84px "Libre Caslon Display", Georgia, serif'; g.textAlign = 'center'; g.fillText('78', cx, cy + 28); g.textAlign = 'left';
  [0.9, 0.72, 0.84, 0.36].forEach((v, i) => {
    const y = 420 + i * 52;
    bar(g, 48, y, 130, 10, INK, 0.3);
    g.fillStyle = '#ECECE6'; g.beginPath(); g.roundRect(200, y, 260, 10, 5); g.fill();
    g.fillStyle = i === 3 ? '#925C0E' : OXFORD; g.beginPath(); g.roundRect(200, y, 260 * v, 10, 5); g.fill();
  });
}

function drawOffer(g: CanvasRenderingContext2D) {
  g.strokeStyle = GILT; g.lineWidth = 2.5; g.strokeRect(20, 20, W - 40, H - 40);
  g.lineWidth = 1; g.strokeRect(30, 30, W - 60, H - 60);
  g.fillStyle = OXFORD; g.textAlign = 'center';
  g.font = '40px "Libre Caslon Display", Georgia, serif'; g.fillText('Offer of Employment', W / 2, 110);
  g.fillStyle = GILT; g.fillRect(W / 2 - 90, 130, 180, 2);
  g.textAlign = 'left';
  [380, 360, 400, 300, 0, 390, 340, 370, 0, 260].forEach((w, i) => { if (w) bar(g, 60, 180 + i * 26, w, 9, INK, 0.24); });
  // signature
  g.strokeStyle = OXFORD; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath();
  g.moveTo(64, 560); g.bezierCurveTo(90, 520, 110, 590, 140, 552); g.bezierCurveTo(165, 520, 180, 580, 215, 556); g.stroke();
  bar(g, 60, 580, 170, 2, INK, 0.4);
}

function Page({ texture, position, rotation, float = 0, phase = 0 }: { texture: THREE.Texture; position: [number, number, number]; rotation: [number, number, number]; float?: number; phase?: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current || !float) return;
    const t = clock.getElapsedTime() + phase;
    ref.current.position.y = position[1] + Math.sin(t * 0.8) * float;
    ref.current.rotation.z = rotation[2] + Math.sin(t * 0.5) * 0.012;
  });
  const mats = useMemo(() => {
    const edge = new THREE.MeshStandardMaterial({ color: '#EDEDE6', roughness: 0.9 });
    const face = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.82, metalness: 0 });
    const back = new THREE.MeshStandardMaterial({ color: '#F2F2EC', roughness: 0.9 });
    return [edge, edge, edge, edge, face, back];
  }, [texture]);
  useEffect(() => () => mats.forEach((m2) => m2.dispose()), [mats]);
  return (
    <mesh ref={ref} position={position} rotation={rotation} material={mats} castShadow receiveShadow>
      <boxGeometry args={[2.1, 2.1 * (H / W), 0.012]} />
    </mesh>
  );
}

/** The gilt seal on the offer: a coin of brushed gold with a raised rim. */
function Seal({ position }: { position: [number, number, number] }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => { if (ref.current) ref.current.rotation.z = Math.sin(clock.getElapsedTime() * 0.6) * 0.15; });
  return (
    <group ref={ref} position={position} rotation={[Math.PI / 2, 0, 0]}>
      <mesh castShadow><cylinderGeometry args={[0.26, 0.26, 0.05, 48]} /><meshStandardMaterial color={GILT} metalness={0.85} roughness={0.32} /></mesh>
      <mesh position={[0, 0.03, 0]}><torusGeometry args={[0.2, 0.012, 12, 48]} /><meshStandardMaterial color="#E7CD8A" metalness={0.9} roughness={0.25} /></mesh>
      <mesh position={[-0.1, -0.02, 0.3]} rotation={[0.25, 0, 0.35]}><boxGeometry args={[0.09, 0.012, 0.32]} /><meshStandardMaterial color={OXBLOOD} roughness={0.6} /></mesh>
      <mesh position={[0.1, -0.02, 0.3]} rotation={[0.25, 0, -0.35]}><boxGeometry args={[0.09, 0.012, 0.32]} /><meshStandardMaterial color={OXBLOOD} roughness={0.6} /></mesh>
    </group>
  );
}

function Stack({ textures }: { textures: THREE.Texture[] }) {
  const group = useRef<THREE.Group>(null);
  const { pointer } = useThree();
  useFrame(({ clock }, dt) => {
    const g = group.current;
    if (!g) return;
    const t = clock.getElapsedTime();
    // slow turn plus a little lean toward the pointer
    const ty = Math.sin(t * 0.22) * 0.22 + pointer.x * 0.18;
    const tx = -0.12 + pointer.y * -0.08;
    g.rotation.y += (ty - g.rotation.y) * Math.min(1, dt * 2.5);
    g.rotation.x += (tx - g.rotation.x) * Math.min(1, dt * 2.5);
  });
  return (
    <group ref={group}>
      <Page texture={textures[0]!} position={[-0.95, 0.12, -0.35]} rotation={[0, 0.32, 0.09]} float={0.03} phase={0.7} />
      <Page texture={textures[1]!} position={[0.95, 0.02, -0.22]} rotation={[0, -0.3, -0.07]} float={0.035} phase={2.1} />
      <Page texture={textures[2]!} position={[0, -0.08, 0.18]} rotation={[0, 0, -0.025]} float={0.045} />
      <Seal position={[0.62, -0.98, 0.26]} />
    </group>
  );
}

export default function HeroScene({ onReady }: { onReady?: () => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const [textures, setTextures] = useState<THREE.Texture[] | null>(null);

  // Draw the page textures once the fonts are in, so the canvases use Caslon and not a fallback.
  useEffect(() => {
    let alive = true;
    const fonts = ['44px "Libre Caslon Display"', '600 20px "Public Sans Variable"'];
    Promise.all(fonts.map((f) => document.fonts.load(f))).catch(() => undefined).then(() => {
      if (!alive) return;
      setTextures([page(drawResume), page(drawReport), page(drawOffer)]);
    });
    return () => { alive = false; };
  }, []);
  useEffect(() => () => textures?.forEach((t) => t.dispose()), [textures]);

  // Stop rendering when the hero scrolls away.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(([e]) => setVisible(Boolean(e?.isIntersecting)), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={wrap} className="absolute inset-0">
      {textures && (
        <Canvas dpr={[1, 2]} frameloop={visible ? 'always' : 'never'} camera={{ position: [0, 0.1, 5.4], fov: 38 }} gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
          onCreated={() => onReady?.()} shadows aria-hidden>
          <ambientLight intensity={0.75} />
          <hemisphereLight args={['#FFF8E8', '#1A2E2A', 0.55]} />
          <directionalLight position={[3, 4, 5]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} />
          <directionalLight position={[-4, -1, 2]} intensity={0.45} color="#B8943E" />
          <Stack textures={textures} />
        </Canvas>
      )}
    </div>
  );
}
