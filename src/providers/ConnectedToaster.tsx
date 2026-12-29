import { useEffect } from "react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { connectToasts } from "@/lib/toast";

export function ConnectedToaster() {
  useEffect(() => connectToasts(toast), []);
  return <Toaster />;
}
