import { useCallback, useEffect, useState } from "react";
import { SceneShop } from "@/components/shop/SceneShop";
import { StillShop } from "@/components/shop/StillShop";
import { isMobileWidth, stillReason } from "@/lib/effect";

export default function Home() {
  const [still, setStill] = useState(() => stillReason() !== null);
  const [mobile, setMobile] = useState(isMobileWidth);

  useEffect(() => {
    const onResize = () => setMobile(isMobileWidth());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.scene = still ? "still" : "loading";
  }, [still]);

  const onFail = useCallback(() => setStill(true), []);

  if (still) return <StillShop mobile={mobile} />;
  return <SceneShop key={mobile ? "phone" : "desk"} mobile={mobile} onFail={onFail} />;
}
