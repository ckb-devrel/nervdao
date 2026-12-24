import React from "react";
import { Info } from "lucide-react";

// A button, so the keyboard reaches it.
export function TooltipIcon({ id, label }: { id: string; label: string }) {
  return (
    <button type="button" aria-label={label} data-tooltip-id={id}>
      <Info aria-hidden size={16} className="text-gray-400 hover:text-white" />
    </button>
  );
}
