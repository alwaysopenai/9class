import {
  Atom,
  BookOpen,
  Calculator,
  FlaskConical,
  Leaf,
} from "lucide-react";

export function SubjectIcon({
  slug,
  className = "h-5 w-5",
}: {
  slug: string;
  className?: string;
}) {
  if (slug === "physics") return <Atom className={className} />;
  if (slug === "chemistry") return <FlaskConical className={className} />;
  if (slug === "biology") return <Leaf className={className} />;
  if (slug === "mathematics") return <Calculator className={className} />;
  return <BookOpen className={className} />;
}
