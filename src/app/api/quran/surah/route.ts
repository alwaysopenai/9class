import { NextResponse } from "next/server";
import type { QuranAyahData, QuranSurahData } from "@/lib/quran";

interface AlQuranAyah {
  number: number;
  text: string;
  numberInSurah: number;
  audio?: string;
  audioSecondary?: string[];
}

interface AlQuranEdition {
  edition?: { identifier?: string };
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  numberOfAyahs: number;
  revelationType: string;
  ayahs?: AlQuranAyah[];
}

interface AlQuranEditionsResponse {
  code: number;
  status: string;
  data?: AlQuranEdition[];
}

export const revalidate = 86400;

function clean(value: string | undefined): string {
  return (value ?? "").replace(/^\uFEFF/, "").trim();
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const number = Number(searchParams.get("number"));
  if (!Number.isInteger(number) || number < 1 || number > 114) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const editions =
    "quran-uthmani,en.sahih,ur.jalandhry,en.transliteration,ar.alafasy,ur.khan";
  const endpoint = `https://api.alquran.cloud/v1/surah/${number}/editions/${editions}`;

  try {
    const response = await fetch(endpoint, {
      next: { revalidate: 86400 },
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      return NextResponse.json({ error: "upstream_failed" }, { status: 502 });
    }
    const payload = (await response.json()) as AlQuranEditionsResponse;
    if (!Array.isArray(payload.data)) {
      return NextResponse.json({ error: "upstream_failed" }, { status: 502 });
    }

    const byIdentifier = new Map<string, AlQuranEdition>();
    for (const edition of payload.data) {
      const identifier = edition.edition?.identifier;
      if (identifier) byIdentifier.set(identifier, edition);
    }

    const arabic = byIdentifier.get("quran-uthmani");
    const english = byIdentifier.get("en.sahih");
    const urdu = byIdentifier.get("ur.jalandhry");
    const transliteration = byIdentifier.get("en.transliteration");
    const audio = byIdentifier.get("ar.alafasy");
    const audioUrdu = byIdentifier.get("ur.khan");

    if (!arabic?.ayahs || !english?.ayahs || !urdu?.ayahs) {
      return NextResponse.json({ error: "upstream_failed" }, { status: 502 });
    }

    const englishByAyah = new Map(
      english.ayahs.map((ayah) => [ayah.numberInSurah, ayah.text]),
    );
    const urduByAyah = new Map(
      urdu.ayahs.map((ayah) => [ayah.numberInSurah, ayah.text]),
    );
    const transliterationByAyah = new Map(
      (transliteration?.ayahs ?? []).map((ayah) => [
        ayah.numberInSurah,
        ayah.text,
      ]),
    );
    const audioByAyah = new Map(
      (audio?.ayahs ?? []).map((ayah) => [ayah.numberInSurah, ayah.audio]),
    );
    const audioUrduByAyah = new Map(
      (audioUrdu?.ayahs ?? []).map((ayah) => [
        ayah.numberInSurah,
        ayah.audio,
      ]),
    );

    const ayahs: QuranAyahData[] = arabic.ayahs.map((ayah) => ({
      numberInSurah: ayah.numberInSurah,
      text: clean(ayah.text),
      translationEn: clean(englishByAyah.get(ayah.numberInSurah)),
      translationUr: clean(urduByAyah.get(ayah.numberInSurah)),
      transliteration: clean(
        transliterationByAyah.get(ayah.numberInSurah),
      ),
      audio: audioByAyah.get(ayah.numberInSurah) ?? null,
      audioUr: audioUrduByAyah.get(ayah.numberInSurah) ?? null,
    }));

    const surah: QuranSurahData = {
      number: arabic.number,
      name: arabic.name,
      englishName: arabic.englishName,
      englishNameTranslation: arabic.englishNameTranslation,
      numberOfAyahs: arabic.numberOfAyahs,
      revelationType: arabic.revelationType,
      ayahs,
    };
    return NextResponse.json({ surah });
  } catch {
    return NextResponse.json({ error: "upstream_failed" }, { status: 502 });
  }
}
