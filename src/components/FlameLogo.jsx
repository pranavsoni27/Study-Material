import React from "react";
import { Flame } from "lucide-react";

export default function FlameLogo({ size = 27 }) {
  return <Flame aria-hidden="true" size={size} strokeWidth={1.8} fill="none" className="brand-flame" />;
}
