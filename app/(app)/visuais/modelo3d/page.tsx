"use client";

// A single 3D model on its own page (?id=): used to preview and test the models. Dynamic import: the 3D engine is heavy.
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const Model3DView = dynamic(() => import("@/components/visuals/Model3DView"), { ssr: false });

export default function Model3DPage() {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => { setId(new URLSearchParams(window.location.search).get("id")); }, []);
  if (!id) return <main className="p-4"><p className="text-muted">...</p></main>;
  return <main className="mx-auto h-dvh max-w-2xl p-2"><Model3DView modelId={id} /></main>;
}
