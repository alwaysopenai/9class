export interface QuranSurahSummary {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  numberOfAyahs: number;
  revelationType: string;
}

export interface QuranAyahData {
  numberInSurah: number;
  text: string;
  translationEn: string;
  translationUr: string;
  transliteration: string;
  audio: string | null;
  audioUr: string | null;
}

export interface QuranSurahData extends QuranSurahSummary {
  ayahs: QuranAyahData[];
}
