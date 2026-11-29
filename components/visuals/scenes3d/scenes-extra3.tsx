"use client";

// Eight more 3D scenes (batch 3), built in code from primitives like the others: no files, no licenses. Schematic reconstructions; no figure of Jesus or of God the Father (RA-20).
import { Ground, Studio } from "./scenes";
import { Box, Cyl, Mat, type V3 } from "./scenes-extra";

const STONE = "#bdb29a", LIME = "#e0d2b0", WOOD = "#8a5a34", HAIR = "#4a3a2a", WOOL = "#f4efe6", LINEN = "#e9dfc7", WINE = "#7a1f3d", WATERC = "#79b6d6", FIELD = "#c9b27a", GRASSC = "#8aa46a";
const Sheep = ({ p, r = 0 }: { p: V3; r?: number }) => (
  <group position={p} rotation={[0, r, 0]}>
    <mesh position={[0, 0.3, 0]}><sphereGeometry args={[0.28, 12, 10]} /><Mat c={WOOL} /></mesh>
    <mesh position={[0.3, 0.38, 0]}><sphereGeometry args={[0.13, 10, 8]} /><Mat c="#3a2f26" /></mesh>
    {([[-0.12, 0.08], [0.12, 0.08], [-0.12, -0.08], [0.12, -0.08]] as [number, number][]).map(([x, z], i) => <mesh key={i} position={[x, 0.07, z]}><cylinderGeometry args={[0.025, 0.025, 0.14, 6]} /><Mat c="#3a2f26" /></mesh>)}
  </group>
);

// ---------- 1. The sheepfold (Psalm 23, John 10) ----------
export function SheepfoldScene() {
  const wall = Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2; return [Math.cos(a) * 2.6, Math.sin(a) * 2.6, a] as [number, number, number]; }).filter((_, i) => i < 3 || i > 5);
  return (
    <>
      <Studio /><Ground size={22} />
      {wall.map(([x, z, a], i) => <mesh key={i} position={[x, 0.32, z]} rotation={[0, -a, 0]}><boxGeometry args={[0.7, 0.64, 0.5]} /><Mat c={STONE} r={1} /></mesh>)}
      {/* the gate: two posts and a gap, where the shepherd lies down */}
      <Box p={[0, 0.5, -2.6]} s={[0.18, 1.0, 0.18]} c={WOOD} /><Box p={[1.1, 0.5, -2.6]} s={[0.18, 1.0, 0.18]} c={WOOD} />
      <Sheep p={[-0.6, 0, 0.3]} r={0.5} /><Sheep p={[0.4, 0, -0.5]} r={2.4} /><Sheep p={[0.9, 0, 0.9]} r={1.2} /><Sheep p={[-1.2, 0, -0.8]} r={4} /><Sheep p={[0.1, 0, 1.4]} r={3} />
      <group position={[0.55, 0, -3.3]}><mesh position={[0, 0.7, 0]}><capsuleGeometry args={[0.2, 0.7, 6, 10]} /><Mat c="#8c6d4a" /></mesh><mesh position={[0, 1.4, 0]}><sphereGeometry args={[0.17, 10, 8]} /><Mat c="#d9b48a" /></mesh><mesh position={[0.4, 0.85, 0]}><cylinderGeometry args={[0.025, 0.025, 1.7, 6]} /><Mat c={WOOD} /></mesh></group>
      <Cyl p={[-3.6, 0.8, 1.5]} r={0.35} h={1.6} c="#6b8a3a" seg={10} />
    </>
  );
}

// ---------- 2. The Passover table (Exodus 12) ----------
export function PassoverScene() {
  return (
    <>
      <Studio /><Ground size={14} />
      <Box p={[0, 0.55, 0]} s={[3.2, 0.12, 1.5]} c={WOOD} wood />
      {([[-1.4, -0.6], [1.4, -0.6], [-1.4, 0.6], [1.4, 0.6]] as [number, number][]).map(([x, z], i) => <Box key={i} p={[x, 0.27, z]} s={[0.12, 0.54, 0.12]} c={WOOD} />)}
      <mesh position={[-0.7, 0.72, 0]}><capsuleGeometry args={[0.2, 0.55, 6, 10]} /><Mat c="#c98b5a" /></mesh>
      <Cyl p={[0.5, 0.65, 0.2]} r={0.34} h={0.06} c="#e9d9a8" /><Cyl p={[0.5, 0.7, 0.2]} r={0.3} h={0.04} c="#efe2b8" /><Cyl p={[0.95, 0.65, -0.3]} r={0.2} h={0.08} c="#6b8a3a" />
      <Cyl p={[1.3, 0.7, 0.35]} r={0.1} h={0.2} c="#b9b9c2" m={0.6} />
      {/* the door of the house, with the marked posts and lintel */}
      <Box p={[-3.2, 1.2, -1]} s={[0.25, 2.4, 0.25]} c={WOOD} /><Box p={[-1.9, 1.2, -1]} s={[0.25, 2.4, 0.25]} c={WOOD} /><Box p={[-2.55, 2.4, -1]} s={[1.6, 0.25, 0.25]} c={WOOD} />
      <Box p={[-3.2, 1.9, -0.86]} s={[0.12, 0.35, 0.05]} c="#b3261e" /><Box p={[-1.9, 1.9, -0.86]} s={[0.12, 0.35, 0.05]} c="#b3261e" /><Box p={[-2.55, 2.4, -0.86]} s={[1.4, 0.1, 0.05]} c="#b3261e" />
    </>
  );
}

// ---------- 3. The six stone jars of Cana (John 2) ----------
export function CanaJarsScene() {
  return (
    <>
      <Studio /><Ground size={14} />
      <Box p={[0, 0.06, 0]} s={[8, 0.12, 3.2]} c={LIME} stone />
      {Array.from({ length: 6 }, (_, i) => {
        const x = -3.0 + i * 1.2, wine = i >= 3;
        return (
          <group key={i} position={[x, 0, 0]}>
            <mesh position={[0, 0.7, 0]}><cylinderGeometry args={[0.38, 0.32, 1.3, 20, 1, true]} /><Mat c={STONE} r={1} /></mesh>
            <mesh position={[0, 0.02, 0]}><cylinderGeometry args={[0.32, 0.32, 0.06, 20]} /><Mat c={STONE} r={1} /></mesh>
            <mesh position={[0, 1.25, 0]}><cylinderGeometry args={[0.36, 0.36, 0.04, 20]} /><Mat c={wine ? WINE : WATERC} r={0.2} m={0.1} /></mesh>
          </group>
        );
      })}
      <Cyl p={[3.9, 0.45, 1.2]} r={0.16} h={0.7} c="#a0643a" seg={12} /><Cyl p={[3.9, 0.9, 1.2]} r={0.08} h={0.2} c="#a0643a" seg={12} />
    </>
  );
}

// ---------- 4. The olive press (Gethsemane = "oil press") ----------
export function OlivePressScene() {
  return (
    <>
      <Studio /><Ground size={16} />
      <Cyl p={[0, 0.12, 0]} r={1.5} h={0.24} c={STONE} seg={32} /><Cyl p={[0, 0.3, 0]} r={1.2} h={0.12} c="#9a8f78" seg={32} />
      <mesh position={[0.5, 0.95, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.7, 0.7, 0.34, 28]} /><Mat c={STONE} r={1} /></mesh>
      <Cyl p={[0, 0.9, 0]} r={0.09} h={1.3} c={WOOD} seg={10} />
      <Box p={[0.45, 1.0, 0]} s={[1.6, 0.14, 0.14]} c={WOOD} wood />
      {[[-1.6, 0.18, 1.3], [-1.2, 0.18, 1.6], [-1.9, 0.18, 1.0]].map((p, i) => <Cyl key={i} p={p as V3} r={0.34} h={0.36} c="#a0643a" seg={14} />)}
      {Array.from({ length: 10 }, (_, i) => <mesh key={i} position={[-0.4 + (i % 5) * 0.18, 0.4, 0.5 - Math.floor(i / 5) * 0.2]}><sphereGeometry args={[0.07, 8, 6]} /><Mat c="#3b3a1d" /></mesh>)}
      <Cyl p={[2.6, 1.1, -1.5]} r={0.3} h={2.2} c="#6b8a3a" seg={10} /><Cyl p={[2.6, 0.4, -1.5]} r={0.12} h={0.8} c="#6b5a3a" seg={8} />
    </>
  );
}

// ---------- 5. The camp of Israel around the Tabernacle (Numbers 2) ----------
export function IsraelCampScene() {
  const tribes: { name: string; at: V3; c: string }[] = [
    { name: "Judá", at: [-4.5, 0, 5.6], c: "#b5603c" }, { name: "Issacar", at: [0, 0, 6.4], c: "#c98b4e" }, { name: "Zebulom", at: [4.5, 0, 5.6], c: "#9a5a32" },
    { name: "Rúben", at: [6.4, 0, -4.5], c: "#a05a3a" }, { name: "Simeão", at: [6.4, 0, 0], c: "#c07a4a" }, { name: "Gade", at: [6.4, 0, 4.5], c: "#b0623a" },
    { name: "Efraim", at: [-4.5, 0, -6.2], c: "#b5703c" }, { name: "Manassés", at: [0, 0, -6.8], c: "#a8683a" }, { name: "Benjamim", at: [4.5, 0, -6.2], c: "#c98b4e" },
    { name: "Dã", at: [-6.4, 0, -4.5], c: "#9a5a32" }, { name: "Aser", at: [-6.4, 0, 0], c: "#b5603c" }, { name: "Naftali", at: [-6.4, 0, 4.5], c: "#a8683a" },
  ];
  return (
    <>
      <Studio /><Ground size={30} />
      <Box p={[0, 0.45, 0]} s={[2.4, 0.9, 1.0]} c={LINEN} /><Box p={[0, 0.2, 2.1]} s={[3.4, 0.4, 2.2]} c="#cdbf9a" />
      {tribes.map((t, i) => (
        <group key={t.name} position={t.at}>
          <mesh position={[0, 0.4, 0]}><coneGeometry args={[0.7, 0.8, 4]} /><Mat c={t.c} /></mesh>
          <mesh position={[0.9, 0.3, 0.1]}><coneGeometry args={[0.5, 0.6, 4]} /><Mat c={t.c} /></mesh>
          <mesh position={[0.1, 1.0, 0]}><boxGeometry args={[0.04, 0.5, 0.04]} /><Mat c={WOOD} /></mesh>
          <mesh position={[0.28, 1.15, 0]}><boxGeometry args={[0.45, 0.28, 0.02]} /><Mat c={["#c0392b", "#2c6fb5", "#2f8f5b", "#c9a227"][i % 4]} /></mesh>
        </group>
      ))}
      {/* Levites right around the tent */}
      {[[-2.4, 0, 0], [2.4, 0, 0], [0, 0, -1.8], [-1.6, 0, 3.8], [1.6, 0, 3.8]].map((p, i) => <mesh key={i} position={[p[0], 0.28, p[2]]}><coneGeometry args={[0.45, 0.56, 4]} /><Mat c="#7a6a50" /></mesh>)}
    </>
  );
}

// ---------- 6. The city gate (Ruth 4: the elders at the gate) ----------
export function CityGateScene() {
  return (
    <>
      <Studio /><Ground size={20} />
      <Box p={[-2.4, 1.6, 0]} s={[2.2, 3.2, 3.2]} c={LIME} stone /><Box p={[2.4, 1.6, 0]} s={[2.2, 3.2, 3.2]} c={LIME} stone />
      <Box p={[0, 3.0, 0]} s={[2.6, 0.5, 3.2]} c={LIME} stone />
      <Box p={[0, 1.3, 1.4]} s={[2.5, 2.6, 0.22]} c={WOOD} wood /><Box p={[0, 1.3, -1.4]} s={[2.5, 2.6, 0.22]} c={WOOD} wood />
      {[-3.4, -1.4, 1.4, 3.4].map((x, i) => <Box key={i} p={[x, 3.4, 0]} s={[0.5, 0.5, 3.2]} c={LIME} stone />)}
      {/* the benches inside the gate chamber where the elders sit, and the ten men */}
      <Box p={[-0.95, 0.25, 0]} s={[0.35, 0.5, 2.4]} c={STONE} stone /><Box p={[0.95, 0.25, 0]} s={[0.35, 0.5, 2.4]} c={STONE} stone />
      {Array.from({ length: 10 }, (_, i) => { const side = i % 2 ? 1 : -1; const z = -1 + Math.floor(i / 2) * 0.5; return <group key={i} position={[side * 0.95, 0, z]}><mesh position={[0, 0.7, 0]}><capsuleGeometry args={[0.12, 0.25, 4, 8]} /><Mat c={["#8c6d4a", "#7a5a3a", "#9a7a54", "#6b5a40"][i % 4]} /></mesh><mesh position={[0, 1.02, 0]}><sphereGeometry args={[0.1, 8, 6]} /><Mat c="#d9b48a" /></mesh></group>; })}
    </>
  );
}

// ---------- 7. The threshing floor (Ruth 3, 2 Samuel 24) ----------
export function ThreshingFloorScene() {
  return (
    <>
      <Studio /><Ground size={24} />
      <Cyl p={[0, 0.05, 0]} r={4} h={0.1} c={FIELD} seg={48} />
      <mesh position={[0.4, 0.28, 0.2]} rotation={[0, 0.5, 0]}><boxGeometry args={[1.6, 0.14, 0.9]} /><Mat c={WOOD} /></mesh>
      {[0, 1, 2, 3, 4].map((i) => <mesh key={i} position={[0.4 + (i - 2) * 0.3, 0.36, 0.2]} rotation={[0, 0.5, 0]}><boxGeometry args={[0.06, 0.06, 0.9]} /><Mat c="#6b6b72" m={0.4} /></mesh>)}
      {/* heaps of straw and grain, and a winnowing fork */}
      <mesh position={[-2, 0.3, -1.2]}><coneGeometry args={[1.1, 0.6, 14]} /><Mat c="#e0c067" /></mesh>
      <mesh position={[2.1, 0.22, -1.6]}><coneGeometry args={[0.8, 0.44, 14]} /><Mat c="#d9b04a" /></mesh>
      <Box p={[-0.2, 0.9, 1.9]} s={[0.05, 1.7, 0.05]} c={WOOD} />
      {[0, 1, 2].map((i) => <Box key={i} p={[-0.32 + i * 0.12, 1.75, 1.9]} s={[0.03, 0.3, 0.03]} c={WOOD} />)}
      {[[-3.1, 0, 2.2], [3.2, 0, 2.4], [0, 0, -3.4]].map((p, i) => <Cyl key={i} p={[p[0], 0.15, p[2]]} r={0.3} h={0.3} c="#a0643a" seg={12} />)}
      <Cyl p={[4.6, 1.2, 3.4]} r={0.25} h={2.4} c="#6b8a3a" seg={10} />
    </>
  );
}

// ---------- 8. The scriptorium of Qumran ----------
export function QumranScene() {
  return (
    <>
      <Studio /><Ground size={20} />
      <Box p={[0, 0.06, 0]} s={[7, 0.12, 5]} c={LIME} stone />
      <Box p={[-3.4, 1.0, 0]} s={[0.2, 2, 5]} c={STONE} stone /><Box p={[0, 1.0, -2.4]} s={[7, 2, 0.2]} c={STONE} stone />
      {/* the long tables and benches of the scribes */}
      {[-1.2, 0.2, 1.6].map((z, i) => <group key={i}><Box p={[0.4, 0.78, z]} s={[4.4, 0.08, 0.5]} c={LINEN} /><Box p={[0.4, 0.4, z]} s={[4.2, 0.8, 0.08]} c={LIME} stone /><Box p={[0.4, 0.3, z + 0.6]} s={[4.2, 0.1, 0.3]} c={LIME} stone /></group>)}
      {[-1.2, 0.2, 1.6].flatMap((z, i) => [0, 1, 2].map((k) => <mesh key={`${i}-${k}`} position={[-1.2 + k * 1.3, 0.86, z]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.08, 0.08, 0.5, 10]} /><Mat c="#e9d9a8" /></mesh>))}
      {/* the jars of the caves */}
      {[[2.6, 0, -1.8], [3.0, 0, -1.2], [2.4, 0, -1.0]].map((p, i) => <group key={i} position={[p[0], 0, p[2]]}><mesh position={[0, 0.5, 0]}><cylinderGeometry args={[0.26, 0.24, 1.0, 14]} /><Mat c="#b98a5a" /></mesh><mesh position={[0, 1.04, 0]}><cylinderGeometry args={[0.28, 0.28, 0.08, 14]} /><Mat c="#a0763e" /></mesh></group>)}
      <Cyl p={[-4.4, 0.4, 1.5]} r={0.5} h={0.8} c={WATERC} seg={20} />
    </>
  );
}

export const EXTRA_SCENES_3: Record<string, () => React.JSX.Element> = {
  sheepfold: SheepfoldScene, passover_table: PassoverScene, cana_jars: CanaJarsScene, olive_press: OlivePressScene,
  israel_camp: IsraelCampScene, city_gate: CityGateScene, threshing_floor: ThreshingFloorScene, qumran_scriptorium: QumranScene,
};
void GRASSC; void HAIR;
