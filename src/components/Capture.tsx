"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { CHIPS, type Chip } from "@/lib/contract";
import { prepareFile, prepareVideoFrame, type PreparedImage } from "@/lib/client/image";
import { fade, spring, STAGGER_SECONDS } from "@/lib/motion";
import type { CaptureControls, Variant } from "./capture/shared";
import { VariantA } from "./capture/VariantA";
import { VariantB } from "./capture/VariantB";
import { VariantC } from "./capture/VariantC";
import { Icon, Pressable } from "./ui";

interface Props {
  onChip: (chip: Chip) => void;
  onText: (text: string) => void;
  onImage: (image: PreparedImage) => void;
  variant?: Variant;
}

export function Capture({ onChip, onText, onImage, variant = "classic" }: Props) {
  const [text, setText] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [busy, setBusy] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);
  const captureRef = useRef<HTMLInputElement>(null);

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setImageError(false);
    try {
      onImage(await prepareFile(file));
    } catch {
      setImageError(true);
    } finally {
      setBusy(false);
    }
  };

  const openCamera = () => {
    setImageError(false);
    // No camera API (old browser or insecure origin): go straight to the OS camera.
    if (!navigator.mediaDevices?.getUserMedia) captureRef.current?.click();
    else setCameraOpen(true);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (value) onText(value);
  };

  const c: CaptureControls = {
    text,
    setText,
    submit,
    openCamera,
    openUpload: () => uploadRef.current?.click(),
    busy,
    imageError,
    onChip,
  };

  return (
    <div className={`relative flex min-h-0 flex-1 flex-col ${variant === "classic" ? "" : `theme-${variant}`}`}>
      <input ref={uploadRef} type="file" accept="image/*" hidden onChange={handleFile} />
      <input ref={captureRef} type="file" accept="image/*" capture="environment" hidden onChange={handleFile} />

      {variant === "a" ? (
        <VariantA c={c} />
      ) : variant === "b" ? (
        <VariantB c={c} />
      ) : variant === "c" ? (
        <VariantC c={c} />
      ) : (
        <Classic c={c} />
      )}

      <AnimatePresence>
        {cameraOpen ? (
          <CameraView
            onClose={() => setCameraOpen(false)}
            onShot={(img) => {
              setCameraOpen(false);
              onImage(img);
            }}
            onUseSystemCamera={() => captureRef.current?.click()}
            onUpload={() => uploadRef.current?.click()}
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** The first screen as it is live today. */
function Classic({ c }: { c: CaptureControls }) {
  const { text, setText, submit, openCamera, busy, imageError, onChip } = c;
  return (
    <main className="no-scrollbar flex flex-1 flex-col overflow-y-auto px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(3rem,env(safe-area-inset-top))]">
      <p className="text-label text-ink-2">Seen It</p>
      <h1 className="mt-2 text-display text-ink">What did you see?</h1>
      <p className="mt-2 text-body text-ink-2">Show it or describe it. See the videos, and whether it&apos;s worth it.</p>

      <div className="flex min-h-[220px] flex-1 flex-col items-center justify-center gap-5 py-6">
        <div className="relative flex size-[132px] items-center justify-center">
          <span className="pulse-ring absolute inset-0 rounded-full bg-accent/30" />
          <span className="pulse-ring absolute inset-0 rounded-full bg-accent/30 [animation-delay:1.4s]" />
          <Pressable
            scale={0.92}
            onClick={openCamera}
            disabled={busy}
            aria-label="Take a photo"
            className="relative flex size-[104px] items-center justify-center rounded-full bg-accent text-on-accent shadow-e1"
          >
            <Icon name="camera" size={36} strokeWidth={1.6} />
          </Pressable>
        </div>
        <Pressable
          onClick={() => c.openUpload()}
          disabled={busy}
          className="flex h-11 items-center gap-2 rounded-chip bg-surface px-4 text-label text-ink shadow-e1"
        >
          <Icon name="image" size={18} />
          {busy ? "Preparing photo" : "Upload a photo or screenshot"}
        </Pressable>
        <AnimatePresence>
          {imageError ? (
            <motion.p
              role="alert"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={fade}
              className="text-center text-label font-normal text-bad"
            >
              That file couldn&apos;t be read as a photo. Try another one.
            </motion.p>
          ) : null}
        </AnimatePresence>
      </div>

      <p className="text-caption text-ink-3">Or try one</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {CHIPS.map((chip, i) => (
          <motion.li
            key={chip.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...spring.smooth, delay: i * STAGGER_SECONDS }}
          >
            <Pressable
              onClick={() => onChip(chip)}
              className="flex h-10 items-center gap-1.5 rounded-chip bg-surface pl-3 pr-4 text-label text-ink shadow-e1"
            >
              <Icon name={chip.kind === "describe" ? "film" : "search"} size={16} className="text-ink-3" />
              {chip.label}
            </Pressable>
          </motion.li>
        ))}
      </ul>

      <form
        onSubmit={submit}
        className="mt-4 flex h-14 items-center gap-2 rounded-chip bg-surface pl-5 pr-2 shadow-e1 focus-within:ring-2 focus-within:ring-accent"
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Describe what you saw"
          aria-label="Describe what you saw"
          enterKeyHint="search"
          autoComplete="off"
          maxLength={300}
          className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-3"
        />
        <Pressable
          type="submit"
          disabled={!text.trim()}
          aria-label="Search"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink text-bg transition-opacity disabled:opacity-25"
        >
          <Icon name="arrow-up" size={18} />
        </Pressable>
      </form>

    </main>
  );
}

function CameraView({
  onClose,
  onShot,
  onUseSystemCamera,
  onUpload,
}: {
  onClose: () => void;
  onShot: (img: PreparedImage) => void;
  onUseSystemCamera: () => void;
  onUpload: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<"starting" | "live" | "blocked">("starting");

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false })
      .then(async (s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = s;
        await video.play().catch(() => undefined);
        setStatus("live");
      })
      .catch(() => !cancelled && setStatus("blocked"));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const shoot = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    try {
      onShot(await prepareVideoFrame(video));
    } catch {
      setStatus("blocked");
    }
  }, [onShot]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={fade}
      className="absolute inset-0 z-40 flex flex-col bg-black text-white"
      role="dialog"
      aria-label="Camera"
    >
      <video ref={videoRef} playsInline muted className="absolute inset-0 size-full object-cover" />

      <div className="relative flex items-center justify-end px-5 pt-[max(1rem,env(safe-area-inset-top))]">
        <Pressable
          onClick={onClose}
          aria-label="Close camera"
          className="flex size-11 items-center justify-center rounded-full bg-white/15 backdrop-blur-xl"
        >
          <Icon name="close" />
        </Pressable>
      </div>

      <div className="relative flex flex-1 items-center justify-center px-10">
        {status === "blocked" ? (
          <div className="flex flex-col items-center text-center">
            <h2 className="text-heading">The camera isn&apos;t available here</h2>
            <p className="mt-2 text-label font-normal text-white/70">
              Allow camera access in your browser, or use your phone&apos;s camera app instead.
            </p>
            <Pressable
              onClick={onUseSystemCamera}
              className="mt-6 h-12 rounded-chip bg-white px-6 text-label text-black"
            >
              Open phone camera
            </Pressable>
          </div>
        ) : (
          <div className="relative aspect-square w-full max-w-[300px]">
            {(["left-0 top-0 border-l-[3px] border-t-[3px] rounded-tl-[28px]", "right-0 top-0 border-r-[3px] border-t-[3px] rounded-tr-[28px]", "left-0 bottom-0 border-l-[3px] border-b-[3px] rounded-bl-[28px]", "right-0 bottom-0 border-r-[3px] border-b-[3px] rounded-br-[28px]"] as const).map(
              (c) => (
                <span key={c} className={`absolute size-12 border-white ${c}`} />
              ),
            )}
          </div>
        )}
      </div>

      <p className="relative text-center text-label font-normal text-white/80">
        {status === "starting" ? "Starting the camera" : status === "live" ? "Point at the thing you saw" : "\u00a0"}
      </p>
      <div className="relative grid grid-cols-3 items-center px-8 pb-[max(2rem,env(safe-area-inset-bottom))] pt-6">
        <Pressable
          onClick={onUpload}
          aria-label="Upload a photo"
          className="flex size-12 items-center justify-center justify-self-start rounded-control bg-white/15 backdrop-blur-xl"
        >
          <Icon name="image" />
        </Pressable>
        <Pressable
          scale={0.92}
          onClick={shoot}
          disabled={status !== "live"}
          aria-label="Take photo"
          className="flex size-[76px] items-center justify-center justify-self-center rounded-full border-4 border-white disabled:opacity-40"
        >
          <span className="size-[58px] rounded-full bg-white" />
        </Pressable>
      </div>
    </motion.div>
  );
}
