const timerEl = document.getElementById("timer");
const formEl = document.getElementById("exam-form");

if (timerEl && formEl) {
  const endTime = Number(timerEl.dataset.end);

  const tick = () => {
    const remaining = endTime - Date.now();
    if (remaining <= 0) {
      timerEl.textContent = "00:00";
      formEl.submit();
      return;
    }

    const totalSeconds = Math.floor(remaining / 1000);
    const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
    const seconds = String(totalSeconds % 60).padStart(2, "0");
    timerEl.textContent = `${minutes}:${seconds}`;
  };

  tick();
  setInterval(tick, 1000);
}
