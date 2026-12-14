"use client";
import { useEffect, useState } from "react";
export default function TimezoneField({ defaultValue }: { defaultValue?: string }) {
  const [tz, setTz] = useState(defaultValue || "UTC");
  useEffect(() => { if (!defaultValue) setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"); }, [defaultValue]);
  return <input type="hidden" name="timezone" value={tz} />;
}
