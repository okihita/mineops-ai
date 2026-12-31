"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useOps } from "@/components/ops-provider";
import type { ShiftId } from "@/lib/fleet-data";

export default function ShiftSelect() {
  const { state, setShiftId } = useOps();

  return (
    <Select
      value={state.shiftId}
      onValueChange={(value) => setShiftId(value as ShiftId)}
    >
      <SelectTrigger className="w-[228px]" aria-label="Active shift">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="day">Day Shift (06:00 – 18:00)</SelectItem>
        <SelectItem value="night">Night Shift (18:00 – 06:00)</SelectItem>
      </SelectContent>
    </Select>
  );
}
