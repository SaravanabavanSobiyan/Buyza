import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

export default function LazyOnVisible({
  children,
  minHeight = 400,
  rootMargin = "400px 0px",
  revealOnHash,
  className = "",
}) {
  const ref = useRef(null);
  const { hash } = useLocation();
  const supported = typeof IntersectionObserver !== "undefined";
  const forced = Boolean(revealOnHash) && hash === `#${revealOnHash}`;
  const [seen, setSeen] = useState(() => !supported || forced);
  const show = seen || forced;

  useEffect(() => {
    if (show) return undefined;
    const element = ref.current;
    if (!element) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { rootMargin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [show, rootMargin]);

  return (
    <div ref={ref} className={className} style={show ? undefined : { minHeight }}>
      {show ? children : null}
    </div>
  );
}
