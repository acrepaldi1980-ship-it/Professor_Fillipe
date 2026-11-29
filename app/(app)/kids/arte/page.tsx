"use client";

// Gallery of the Filipe Kids illustrations (for the reviewers and the owner): every piece of art, with its name.
import { Art, ART_IDS } from "@/components/kids/art";

export default function KidsArtGallery() {
  return (
    <main className="mx-auto max-w-3xl p-4">
      <h1 className="mb-3 text-2xl">Filipe Kids: galeria de desenhos</h1>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {ART_IDS.map((id) => (
          <li key={id} className="flex flex-col items-center rounded-2xl p-2" style={{ background: "linear-gradient(#bfe9ff,#e8f7ff)" }}>
            <div className="h-24 w-24"><Art id={id} /></div>
            <span className="text-xs text-black">{id}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}
