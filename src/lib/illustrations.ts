/**
 * Your own illustrations go here. Drop a file in /public/illustrations and set its path.
 * While a slot is null, the site shows its word stickers from STAND_INS at the same size.
 */
export const ILLUSTRATIONS = {
  /** Header avatar, normal mood. Square, about 240×240. */
  avatar: null as string | null,
  /** Header avatar while a reply is coming. Square. */
  avatarTyping: null as string | null,
  /** Header avatar after the daily limit. Square. */
  avatarSleepy: null as string | null,
  /** Empty chat, before the first message. About 480×360. */
  empty: null as string | null,
  /** Daily limit reached. About 480×360. */
  limit: null as string | null,
  /** Shown after someone sends a rating. Square, about 200×200. */
  thanks: null as string | null,
};

/** Plain word stickers shown until a drawing exists, so visitors never see an empty box. */
export const STAND_INS: Record<keyof typeof ILLUSTRATIONS, string[]> = {
  avatar: ["M"],
  avatarTyping: ["M"],
  avatarSleepy: ["M"],
  empty: ["Hieee", "Ohk", "Noice"],
  limit: ["By ✌🏼"],
  thanks: ["🫡"],
};

export type IllustrationName = keyof typeof ILLUSTRATIONS;
