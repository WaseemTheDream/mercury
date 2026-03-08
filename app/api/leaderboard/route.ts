import { NextRequest, NextResponse } from "next/server";
import { kv } from "@vercel/kv";

const KV_KEY = "mercury:leaderboard";
const MAX_ENTRIES = 50;

interface ScoreEntry {
  name: string;
  score: number;
  city: string;
  date: string;
}

async function getScores(): Promise<ScoreEntry[]> {
  try {
    const scores = await kv.get<ScoreEntry[]>(KV_KEY);
    return scores || [];
  } catch {
    // KV not configured — return empty
    return [];
  }
}

async function saveScores(scores: ScoreEntry[]): Promise<void> {
  try {
    await kv.set(KV_KEY, scores);
  } catch {
    // KV not configured — silently fail
  }
}

export async function GET() {
  const scores = await getScores();
  return NextResponse.json({ scores });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { name, score, city } = body;

  if (!name || typeof score !== "number" || score < 0) {
    return NextResponse.json({ error: "Invalid" }, { status: 400 });
  }

  const scores = await getScores();
  scores.push({
    name: String(name).slice(0, 20),
    score,
    city: city || "Unknown",
    date: new Date().toISOString(),
  });

  scores.sort((a, b) => b.score - a.score);
  const trimmed = scores.slice(0, MAX_ENTRIES);
  await saveScores(trimmed);

  return NextResponse.json({ scores: trimmed });
}
