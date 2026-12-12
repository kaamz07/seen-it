"use client";

import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect } from "react";
import type { Chip } from "@/lib/contract";
import type { PreparedImage } from "@/lib/client/image";
import { useSearch } from "@/lib/client/useSearch";
import { fade } from "@/lib/motion";
import { Capture } from "./Capture";
import { Results } from "./Results";

export function App() {
  const { state, runChip, runLive, retry, reset } = useSearch();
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
            <Capture onChip={onChip} onText={onText} onImage={onImage} />
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
