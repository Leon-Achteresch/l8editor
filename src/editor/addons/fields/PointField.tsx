import { ProjectThumbnail } from "../../project/ProjectThumbnail";
import { Button } from "@/components/ui/button";
import { usePointDrag } from "../hooks/use-point-drag";
import { readPoint } from "../lib/point";
import type { AddonFieldProps } from "../types/addons";

const HEIGHT = 160;

export function PointField({ field, value, items, disabled, picture, onChange }: AddonFieldProps) {
  const [x, y] = readPoint(value);
  const item = items.find((entry) => entry.id === picture);
  const ratio = item?.size ? item.size[0] / item.size[1] : 1;
  const drag = usePointDrag({ point: [x, y], disabled, onChange });
  return <div className="studio-field">
    <span aria-hidden="true">{field.label}</span>
    <div className="addon-point" ref={drag.area} style={{ aspectRatio: ratio, width: `min(100%, ${ratio * HEIGHT}px)` }} onPointerDown={drag.start}>
      {item && <ProjectThumbnail item={item} />}
      <Button type="button" variant="ghost" className="addon-point-dot" style={{ left: `${x * 100}%`, top: `${y * 100}%` }} disabled={disabled}
        aria-label={`${field.label}: ${Math.round(x * 100)} % von links, ${Math.round(y * 100)} % von oben`} aria-description="Mit den Pfeiltasten verschieben" onKeyDown={drag.nudge} />
    </div>
  </div>;
}
