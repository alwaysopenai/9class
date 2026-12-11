import type { TranslationKey } from "./i18n";

export function subjectNameKey(slug: string): TranslationKey {
  switch (slug) {
    case "physics":
      return "subject.physics";
    case "chemistry":
      return "subject.chemistry";
    case "biology":
      return "subject.biology";
    case "mathematics":
      return "subject.mathematics";
    default:
      return "subjects.title";
  }
}

export function subjectDescKey(slug: string): TranslationKey {
  switch (slug) {
    case "physics":
      return "subjectDesc.physics";
    case "chemistry":
      return "subjectDesc.chemistry";
    case "biology":
      return "subjectDesc.biology";
    case "mathematics":
      return "subjectDesc.mathematics";
    default:
      return "subjects.subtitle";
  }
}
