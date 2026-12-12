"use client";

import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useState } from "react";
import type { Chip } from "@/lib/contract";
import type { PreparedImage } from "@/lib/client/image";
import { useSearch } from "@/lib/client/useSearch";
import { fade } from "@/lib/motion";
import { Capture } from "./Capture";
import type { Variant } from "./capture/shared";
import { Results } from "./Results";

/** Set on the preview build only: shows a switcher between first-screen designs. */
const LAB = process.env.NEXT_PUBLIC_VARIANT_LAB === "1";
const VARIANTS: { id: Variant; label: string }[] = [
  { id: "classic", label: "Now" },
  { id: "a", label: "A" },
  { id: "b", label: "B" },
  { id: "c", label: "C" },
];

export function App() {
  const { state, runChip, runLive, retry, reset } = useSearch();
  const [variant, setVariant] = useState<Variant>(LAB ? "c" : "classic");

  useEffect(() => {
    if (!LAB) return;
    const v = new URLSearchParams(window.location.search).get("v") ?? window.localStorage.getItem("seen-it-variant");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the choice lives in the URL, which the server cannot read here
    if (VARIANTS.some((x) => x.id === v)) setVariant(v as Variant);
  }, []);

  const pick = (v: Variant) => {
    setVariant(v);
    window.localStorage.setItem("seen-it-variant", v);
    window.history.replaceState(window.history.state, "", `?v=${v}`);
  };

  const onResults = state.phase !== "idle";

  // The browser back button returns from results to capture.
  useEffect(() => {
    const onPop = () => reset();
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [reset]);

  const enter = () => {
    if (!onResults) window.history.pushState({ seenIt: "results" }, "");
  };
  const back = () => {
    if (window.history.state?.seenIt === "results") window.history.back();
    else reset();
  };

  const onChip = (chip: Chip) => {
    enter();
    runChip(chip.id, chip.query);
  };
  const onText = (text: string) => {
    enter();
    runLive({ text });
  };
  const onImage = (image: PreparedImage) => {
    enter();
    runLive({ imageBase64: image.base64, imageMediaType: image.mediaType }, image.previewUrl);
  };
  const onRename = (name: string) => {
    const base = state.query.request ?? { text: state.query.text ?? undefined };
    runLive({ ...base, nameOverride: name }, state.query.imagePreviewUrl);
  };

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait" initial={false}>
        {onResults ? (
          <motion.div
            key="results"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={fade}
            className="flex min-h-0 flex-1 flex-col"
          >
            <Results state={state} onBack={back} onRetry={retry} onRename={onRename} />
          </motion.div>
        ) : (
          <motion.div
            key="capture"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -16 }}
            transition={fade}
            className="flex min-h-0 flex-1 flex-col"
          >
            {LAB ? (
              <div className="flex shrink-0 items-center justify-between gap-3 bg-black px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-white">
                <span className="text-caption text-white/60">Design preview</span>
                <div className="flex gap-1 rounded-full bg-white/10 p-1">
                  {VARIANTS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => pick(v.id)}
                      aria-pressed={variant === v.id}
                      className={`h-7 min-w-9 rounded-full px-3 text-caption transition-colors ${variant === v.id ? "bg-white text-black" : "text-white/70"}`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <Capture key={variant} onChip={onChip} onText={onText} onImage={onImage} variant={variant} />
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
