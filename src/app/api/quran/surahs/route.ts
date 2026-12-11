import { NextResponse } from "next/server";
import type { QuranSurahSummary } from "@/lib/quran";

interface AlQuranSurah {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  numberOfAyahs: number;
  revelationType: string;
}

interface AlQuranSurahList {
  code: number;
  status: string;
  data?: AlQuranSurah[];
}

export const revalidate = 86400;

export async function GET() {
  try {
    const response = await fetch("https://api.alquran.cloud/v1/surah", {
      next: { revalidate: 86400 },
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      return NextResponse.json({ error: "upstream_failed" }, { status: 502 });
    }
    const payload = (await response.json()) as AlQuranSurahList;
    if (!Array.isArray(payload.data)) {
      return NextResponse.json({ error: "upstream_failed" }, { status: 502 });
    }
    const surahs: QuranSurahSummary[] = payload.data.map((surah) => ({
      number: surah.number,
      name: surah.name,
      englishName: surah.englishName,
      englishNameTranslation: surah.englishNameTranslation,
      numberOfAyahs: surah.numberOfAyahs,
      revelationType: surah.revelationType,
    }));
    return NextResponse.json({ surahs });
  } catch {
    return NextResponse.json({ error: "upstream_failed" }, { status: 502 });
  }
}
