export const fields = form => Object.fromEntries(new FormData(form));
export const stamp = value => value.replace("T", " ").slice(0, 16);
export const kg = grams => `${(grams / 1000).toFixed(2)} kg`;

export function wireAction(control, status, effect, refresh) {
  const isForm = control instanceof HTMLFormElement;
  const button = isForm ? control.querySelector('button[type="submit"]') : control;
  if (!button) return;
  control.addEventListener(isForm ? "submit" : "click", async event => {
    event.preventDefault();
    button.disabled = true;
    status.dataset.tone = "busy";
    status.textContent = "正在处理。";
    try {
      await effect();
      await refresh?.();
      status.dataset.tone = "success";
      status.textContent = "已完成。";
    } catch (error) {
      status.dataset.tone = "error";
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}
