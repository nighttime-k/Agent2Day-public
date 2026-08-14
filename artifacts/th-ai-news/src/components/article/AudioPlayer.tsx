import { useState, useRef, useEffect } from "react";
import { Play, Pause, Volume2, RotateCcw, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface AudioPlayerProps {
  src?: string | null;
  title?: string;
}

export function AudioPlayer({ src, title = "ฟังเสียงอ่านบทความ" }: AudioPlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      setCurrentTime(0);
    }
    audioRef.current = new Audio();
    if (src) {
      audioRef.current.src = src;
      audioRef.current.load();
    }
  }, [src]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => setCurrentTime(audio.currentTime);
    const handleDurationChange = () => setDuration(audio.duration || 0);
    const handleEnded = () => setIsPlaying(false);
    const handleWaiting = () => setIsLoading(true);
    const handlePlaying = () => {
      setIsLoading(false);
      setIsPlaying(true);
    };

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("durationchange", handleDurationChange);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("waiting", handleWaiting);
    audio.addEventListener("playing", handlePlaying);

    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("durationchange", handleDurationChange);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("waiting", handleWaiting);
      audio.removeEventListener("playing", handlePlaying);
    };
  }, []);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || !src) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play().catch(() => {});
    }
  };

  const skipBackward = () => {
    if (audioRef.current) {
      audioRef.current.currentTime = Math.max(audioRef.current.currentTime - 10, 0);
    }
  };

  const formatTime = (time: number) => {
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
  };

  if (!src) return null;

  return (
    <div className="bg-muted/50 border rounded-xl p-4 flex flex-col sm:flex-row items-center gap-4 shadow-sm w-full">
      <div className="flex items-center gap-3">
        <Button
          size="icon"
          className="h-12 w-12 rounded-full flex items-center justify-center shrink-0 pr-0.5"
          onClick={togglePlay}
          disabled={isLoading}
          aria-label={isPlaying ? "หยุดเสียงอ่านชั่วคราว" : "เล่นเสียงอ่านบทความ"}
        >
          {isLoading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : isPlaying ? (
            <Pause className="h-5 w-5 ml-0.5" />
          ) : (
            <Play className="h-5 w-5 ml-1" />
          )}
        </Button>
        <div className="min-w-0">
          <p className="font-semibold text-sm line-clamp-1">{title}</p>
          <p className="text-xs text-muted-foreground mt-0.5">เสียงอ่านบทความภาษาไทย</p>
        </div>
      </div>

      <div className="flex-1 w-full flex items-center gap-2">
        <span className="text-xs text-muted-foreground min-w-[32px]">{formatTime(currentTime)}</span>
        <input
          type="range"
          min={0}
          max={duration || 100}
          value={currentTime}
          aria-label="ตำแหน่งเวลาเสียงอ่าน"
          onChange={(e) => {
            if (audioRef.current) {
              audioRef.current.currentTime = Number(e.target.value);
            }
          }}
          className="flex-1 accent-primary h-1.5 rounded-lg bg-muted cursor-pointer"
        />
        <span className="text-xs text-muted-foreground min-w-[32px]">{formatTime(duration)}</span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Button variant="ghost" size="icon" onClick={skipBackward} aria-label="ย้อนกลับ 10 วินาที">
          <RotateCcw className="h-4 w-4" />
        </Button>
        <Volume2 className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      </div>
    </div>
  );
}
