import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { CircleAlert, Eraser, PenLine } from "lucide-react";
import { sq } from "../../lib/messages";
import { Button } from "./Button";
import { TextField } from "./TextField";

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  id?: string;
};

// The backend caps drawn signatures at 60000 characters (MAX_SIGNATURE_ANSWER_LENGTH)
// and typed answers at 5000 (MAX_TEXT_ANSWER_LENGTH), so the drawing is exported as a small JPEG data URL.
const EXPORT_WIDTH = 440;
const EXPORT_HEIGHT = 110;
const FALLBACK_STROKE = "#0f172a";

function exportDataUrl(source: HTMLCanvasElement): string {
  const out = document.createElement("canvas");
  out.width = EXPORT_WIDTH;
  out.height = EXPORT_HEIGHT;
  const ctx = out.getContext("2d");
  if (!ctx) return "";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, EXPORT_WIDTH, EXPORT_HEIGHT);
  ctx.drawImage(source, 0, 0, EXPORT_WIDTH, EXPORT_HEIGHT);
  return out.toDataURL("image/jpeg", 0.5);
}

export function SignaturePad({ label, value, onChange, error, disabled, id }: Props) {
  const generated = useId();
  const canvasId = id ?? `${generated}-pad`;
  const labelId = `${canvasId}-label`;
  const errorId = `${canvasId}-error`;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastEmitted = useRef<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);
  const [typedName, setTypedName] = useState("");

  const describedBy = error ? errorId : undefined;

  useEffect(() => {
    if (value === lastEmitted.current) return;
    lastEmitted.current = value;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (value.startsWith("data:image/")) {
      setHasStroke(true);
      if (!canvas || !ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = value;
      return;
    }
    setHasStroke(false);
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setTypedName(value);
  }, [value]);

  const getPoint = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height,
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (disabled || drawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const pt = getPoint(e);
    ctx.strokeStyle = getComputedStyle(canvas).color || FALLBACK_STROKE;
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    setDrawing(true);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawing || disabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    setHasStroke(true);
  };

  const handlePointerUp = () => {
    if (!drawing) return;
    setDrawing(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = exportDataUrl(canvas);
    if (!url) return;
    lastEmitted.current = url;
    onChange(url);
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setDrawing(false);
    setHasStroke(false);
    lastEmitted.current = typedName;
    onChange(typedName);
  };

  const handleTypedChange = (e: ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    setTypedName(next);
    if (hasStroke) return;
    lastEmitted.current = next;
    onChange(next);
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span id={labelId} className="text-xs font-medium text-text-primary">
        {label}
      </span>
      <div
        className={
          "relative overflow-hidden rounded-md border bg-surface " +
          (error ? "border-feedback-error" : "border-border-strong")
        }
      >
        <canvas
          ref={canvasRef}
          id={canvasId}
          role="img"
          aria-labelledby={labelId}
          aria-describedby={describedBy}
          width={640}
          height={160}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="block h-40 w-full touch-none cursor-crosshair"
        />
        {!hasStroke ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 px-4 text-center text-xs text-text-muted">
            <PenLine aria-hidden="true" className="size-3.5 shrink-0" />
            <span>{sq.form.signatureHint}</span>
          </div>
        ) : null}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 bottom-5 border-b border-dashed border-border"
        />
      </div>
      <div className="flex items-center justify-end">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleClear}
          disabled={disabled || !hasStroke}
        >
          <Eraser aria-hidden="true" className="size-3.5" />
          {sq.form.signatureClear}
        </Button>
      </div>
      <TextField
        label={sq.form.signatureTypedLabel}
        labelClassName="text-xs"
        type="text"
        autoComplete="name"
        disabled={disabled}
        value={typedName}
        onChange={handleTypedChange}
      />
      {error ? (
        <p id={errorId} className="flex items-start gap-2 text-sm text-feedback-destructive">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}
