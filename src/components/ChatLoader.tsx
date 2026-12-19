"use client";

import dynamic from "next/dynamic";

// The chat lives in the browser (saved in localStorage), so it skips server rendering.
export const ChatLoader = dynamic(() => import("./Chat").then((m) => m.Chat), {
  ssr: false,
  loading: () => <div className="app" aria-busy="true" />,
});
