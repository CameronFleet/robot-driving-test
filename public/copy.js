// The only script on the site: it makes the Copy buttons work. Without it, they stay hidden.
for (const button of document.querySelectorAll("[data-copy]")) {
  const from = document.getElementById(button.dataset.copy);
  button.hidden = false;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText((from.value ?? from.textContent).trim());
      button.textContent = "Copied";
    } catch {
      if (from.select) from.select(); else getSelection().selectAllChildren(from);
      button.textContent = "Selected";
    }
    setTimeout(() => { button.textContent = "Copy"; }, 2000);
  });
}
