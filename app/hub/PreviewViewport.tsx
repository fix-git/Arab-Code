import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Laptop, Monitor, Smartphone, Tablet } from "lucide-react";
import { usePreferences } from "../Preferences";

export const previewSizes = {
  phone: [390, 844],
  tablet: [820, 1180],
  laptop: [1366, 768],
  pc: [1920, 1080],
} as const;
type Device = keyof typeof previewSizes;

function screenDevice(): Device {
  // Classify the visible window in CSS pixels, not unreliable device model strings.
  const width = window.innerWidth;
  return width < 600 ? "phone" : width < 1024 ? "tablet" : width < 1600 ? "laptop" : "pc";
}
function subscribe(callback: () => void) {
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
}
const serverDevice = (): Device => "laptop";
const deviceOptions = [
  ["phone", Smartphone, "هاتف", "Phone"],
  ["tablet", Tablet, "تابلت", "Tablet"],
  ["laptop", Laptop, "لابتوب", "Laptop"],
  ["pc", Monitor, "كمبيوتر", "PC"],
] as const;

export function usePreviewWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => setWidth(node.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

export function PreviewViewport({ children }: { children: ReactNode }) {
  const { t } = usePreferences(false);
  const automatic = useSyncExternalStore(subscribe, screenDevice, serverDevice);
  const [manual, setManual] = useState<Device | null>(null);
  const current = manual ?? automatic;
  const { ref, width: available } = usePreviewWidth();
  const [width, height] = previewSizes[current];
  const scale = available ? Math.min(1, available / width) : 1;
  return (
    <div className="ac-device-preview">
      <div className="ac-device-bar">
        <div className="ac-device-list" role="group" aria-label={t("مقاس شاشة المعاينة", "Preview screen size")}>
          {deviceOptions.map(([device, Icon, ar, en]) => (
            <button
              key={device}
              type="button"
              className="ac-soft"
              aria-pressed={current === device}
              onClick={() => setManual(device)}
            >
              <Icon aria-hidden />{t(ar, en)}
            </button>
          ))}
        </div>
        <div className="ac-device-meta">
          <button type="button" className="ac-soft" aria-pressed={!manual} onClick={() => setManual(null)}>
            {t("تلقائي", "Auto")}
          </button>
          <small dir="ltr">{width} × {height}</small>
        </div>
      </div>
      <div className="ac-device-stage" ref={ref} style={{ aspectRatio: width + " / " + height, maxHeight: height }}>
        <div className="ac-device-fit" dir="ltr" style={{ width: width * scale, height: height * scale, visibility: available ? undefined : "hidden" }}>
          <div className="ac-device-viewport" style={{ width, height, transform: `scale(${scale})` }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
