export interface Sticker {
  id: string;
  label: string;
  src: string;
}

export interface StickerPack {
  id: string;
  nameKey: "chat.stickerPack1" | "chat.stickerPack2";
  stickers: Sticker[];
}

/**
 * Real local sticker images shipped in public/stickers. Nothing is loaded from
 * a third-party sticker API, so these work offline and cannot disappear.
 */
export const STICKER_PACKS: StickerPack[] = [
  {
    id: "study-buddies",
    nameKey: "chat.stickerPack1",
    stickers: [
      {
        id: "study-book",
        label: "Open book",
        src: "/stickers/study-buddies/book.svg",
      },
      {
        id: "study-pencil",
        label: "Pencil",
        src: "/stickers/study-buddies/pencil.svg",
      },
      {
        id: "study-bulb",
        label: "Bright idea",
        src: "/stickers/study-buddies/bulb.svg",
      },
      {
        id: "study-star",
        label: "Star",
        src: "/stickers/study-buddies/star.svg",
      },
    ],
  },
  {
    id: "brave-brain",
    nameKey: "chat.stickerPack2",
    stickers: [
      {
        id: "brave-rocket",
        label: "Rocket",
        src: "/stickers/brave-brain/rocket.svg",
      },
      {
        id: "brave-trophy",
        label: "Trophy",
        src: "/stickers/brave-brain/trophy.svg",
      },
      {
        id: "brave-heart",
        label: "Heart",
        src: "/stickers/brave-brain/heart.svg",
      },
      {
        id: "brave-brain",
        label: "Big brain",
        src: "/stickers/brave-brain/brain.svg",
      },
    ],
  },
];

export function stickerById(id: string | null): Sticker | null {
  if (!id) return null;
  for (const pack of STICKER_PACKS) {
    const sticker = pack.stickers.find((item) => item.id === id);
    if (sticker) return sticker;
  }
  return null;
}
