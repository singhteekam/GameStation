import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { games, getGame } from "@/lib/gameRegistry";
import GameLoader from "@/components/game-ui/GameLoader";

// Pre-generate static paths at build time
export function generateStaticParams() {
  return games.map((g) => ({ slug: g.slug }));
}

// Per-game SEO metadata
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const game = getGame(slug);
  if (!game) return { title: "Game not found — GameStation" };

  return {
    title: `${game.title}${game.titleHindi ? ` · ${game.titleHindi}` : ""} — GameStation`,
    description: game.description,
    openGraph: {
      title: game.title,
      description: game.description,
    },
  };
}

export default async function GamePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const game = getGame(slug);
  if (!game) notFound();

  // GameLoader is a Client Component — handles all ssr:false dynamic imports
  return <GameLoader slug={slug} />;
}
