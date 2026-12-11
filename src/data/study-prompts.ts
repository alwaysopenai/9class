export interface StudyPrompt {
  id: string;
  name: string;
  tip: string;
  text: string;
}

/**
 * These four prompts are intentionally stored verbatim. The student replaces
 * the [bracketed] values before sending. Do not shorten or reword them.
 */
export const STUDY_PROMPTS: StudyPrompt[] = [
  {
    id: "explain-like-10",
    name: "Explain Like I'm 10",
    tip: "Best for a gentle first explanation.",
    text: `You are an expert teacher for the Lahore Board (Pakistan) 9th class syllabus. Explain the topic [TOPIC NAME] from [SUBJECT, e.g., Physics – Chapter 3] to me as if I am a 10-year-old child.

Rules:
- Use extremely simple language — no heavy textbook words without explaining them first.
- Give a full and complete explanation covering everything in my 9th class syllabus chapter (don't leave out exam-relevant points).
- Use real-world examples from everyday Pakistani life (e.g., a rickshaw, a cricket ball, a ceiling fan, load-shedding, a pressure cooker) so every concept clicks.
- Use analogies, small stories, and simple comparisons.
- At the end, give me a 5-line summary I can memorize for exams, plus 3 important exam questions that usually come from this topic.
- Keep it fun, friendly, and easy to follow — like a big brother/sister teaching me.`,
  },
  {
    id: "quick-exam-prep",
    name: "Quick Exam Prep Check (Short on Time)",
    tip: "Best for the night before an exam.",
    text: `I am a 9th class student of Lahore Board (Pakistan). My [SUBJECT] exam is very soon and I have only [X minutes, e.g., 20 minutes] to test my preparation.

My syllabus is: [PASTE SYLLABUS / CHAPTER NAMES HERE, e.g., Chapter 1 to 4 — list the exact topics]

Act as a strict examiner and generate a high-quality rapid test for me:

1. 10 conceptual MCQs — tricky, exam-style questions from the Lahore Board pattern, covering the most important and frequently asked points (not random easy questions).
2. 5 short questions — the kind that appear in the subjective paper, worth 2–3 marks each.
3. Wait for my answers. After I reply, mark my test honestly, show the correct answers, give me a percentage score, and tell me my strong and weak areas.
4. End with a 3-point "last minute revision" list of the things I must review before the exam.

Do not give the answers until I attempt the whole test. Keep the difficulty close to the real board paper.`,
  },
  {
    id: "deep-concept-mastery",
    name: "Deep Concept Mastery (Anti-Ratta, Full Mentor Mode)",
    tip: "Best for learning a new chapter deeply.",
    text: `I am a 9th class student studying in Lahore Board, Pakistan, and I am [beginner / medium / good] at the topic [TOPIC, e.g., Trigonometry] from [SUBJECT – Chapter name].

Act as my personal mentor and teach me this topic for complete concept building — not ratta (memorization). Follow this structure:

1. Why this exists: Explain where this topic comes from and why it was invented — what real-life problem does it solve? (This should make me curious.)
2. Build from zero: Explain step-by-step, connecting every new idea to something I already know. Never skip a step assuming "it's obvious."
3. Clear every misconception: List the common mistakes and confusing points students make in this topic and explain how to avoid them.
4. Math solving (if applicable): Show me every method to solve questions from this topic — easy ways, standard ways, and shortcut ways. For each question type, give me 2–3 different solution paths and clearly say which one is easiest and for whom.
5. Practice: Give me 5 solved examples (easy to hard, board-exam style) and then 5 unsolved questions for me to try. Check my answers when I send them and explain my mistakes.
6. Exam angle: Tell me exactly how this topic appears in Lahore Board papers — which questions are repeated often, and the trickiest 2-mark and 5-mark questions.
7. Finish with a mini concept-map in text form showing how all the ideas in this topic connect.

Keep asking me small checking questions ("Am I clear so far?") and if I say no, re-explain in a different, simpler way.`,
  },
  {
    id: "funny-mini-quiz",
    name: "Funny Mini Quiz",
    tip: "Best when your brain is tired.",
    text: `I am a 9th class student of Lahore Board. I want a short, funny quiz on my topic: [TOPIC / CHAPTER NAME, e.g., Chemical Bonding] from [SUBJECT].

Rules for the quiz:
- Make it light and entertaining — funny question names, silly scenarios (e.g., "If Sodium and Chlorine went on a rishta, what would they make?"), cricket or chai-based jokes, but every question must still test a real concept from my syllabus.
- Ask 5 questions one by one: 3 MCQs + 2 funny one-line questions.
- After each of my answers, react with humor — if I'm wrong, tease me kindly and explain the right answer simply; if I'm right, celebrate with a funny compliment.
- At the end, give me a funny report card (e.g., title like "Certified Bond-Maker" or "Needs More Chai") and a score out of 10.
- Keep the whole quiz under 10 minutes. Start now!`,
  },
];
