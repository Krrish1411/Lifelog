window.addEventListener("error", function (e) {
  var root = document.getElementById("root");
  if (!root || (root.children && root.children.length > 0)) return;

  var box = document.createElement("div");
  box.style.color = "#ef4444";
  box.style.background = "#090d0b";
  box.style.padding = "32px";
  box.style.fontFamily = "sans-serif";
  box.style.minHeight = "100vh";
  box.style.boxSizing = "border-box";

  var heading = document.createElement("h2");
  heading.style.color = "#f87171";
  heading.style.marginBottom = "12px";
  heading.textContent = "LifeLog Startup Warning";

  var desc = document.createElement("p");
  desc.style.color = "#cbd5e1";
  desc.style.fontSize = "14px";
  desc.style.lineHeight = "1.5";
  desc.textContent = "An error occurred while initializing the application:";

  var pre = document.createElement("pre");
  pre.style.background = "#141c18";
  pre.style.padding = "16px";
  pre.style.borderRadius = "12px";
  pre.style.color = "#fca5a5";
  pre.style.fontSize = "12px";
  pre.style.overflow = "auto";
  pre.style.border = "1px solid #2d3b33";
  pre.textContent = String((e && (e.message || e.error)) || "Unknown error");

  box.appendChild(heading);
  box.appendChild(desc);
  box.appendChild(pre);
  root.appendChild(box);
});
