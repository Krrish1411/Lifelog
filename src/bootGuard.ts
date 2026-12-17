// Startup safety guard: renders a minimal local fallback screen if the bundle throws before React mounts.
if (typeof window !== "undefined") {
  window.addEventListener("error", (e) => {
    const root = document.getElementById("root");
    if (!root || (root.children && root.children.length > 0)) return;

    const box = document.createElement("div");
    box.style.color = "#ef4444";
    box.style.background = "#090A0E";
    box.style.padding = "32px";
    box.style.fontFamily = "system-ui, sans-serif";
    box.style.minHeight = "100dvh";
    box.style.boxSizing = "border-box";

    const heading = document.createElement("h2");
    heading.style.color = "#f87171";
    heading.style.marginBottom = "12px";
    heading.textContent = "LifeLog Startup Warning";

    const desc = document.createElement("p");
    desc.style.color = "#cbd5e1";
    desc.style.fontSize = "14px";
    desc.style.lineHeight = "1.5";
    desc.textContent = "An error occurred while initializing the application:";

    const pre = document.createElement("pre");
    pre.style.background = "#11141B";
    pre.style.padding = "16px";
    pre.style.borderRadius = "12px";
    pre.style.color = "#fca5a5";
    pre.style.fontSize = "12px";
    pre.style.overflow = "auto";
    pre.style.border = "1px solid #232733";
    pre.textContent = String((e && (e.message || e.error)) || "Unknown error");

    box.appendChild(heading);
    box.appendChild(desc);
    box.appendChild(pre);
    root.appendChild(box);
  });
}
