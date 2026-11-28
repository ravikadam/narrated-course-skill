// Lab plugins. A lesson's lab {kind, title, prompt, firstMove, hint, ...} uses CourseLabs[kind].
// mount(el, lab, record, api): render into el; call api.pass() once the learner succeeds,
// api.status(text, "good"|"bad") for feedback, api.save() after changing record (persisted per lesson).
// Add subject-specific kinds here (a simulator, a code runner, a form-based model).
window.CourseLabs = {
  // lab: {kind:"checklist", tasks:["Do X", "Do Y"]} — learner confirms each real-world step.
  checklist: {
    mount(el, lab, r, api) {
      const done = r.tasks ??= lab.tasks.map(() => false);
      el.innerHTML = lab.tasks.map((t, i) => `<label class="opt"><input type="checkbox" data-i="${i}"${done[i] ? " checked" : ""}><span>${t.replace(/[<>&]/g, "")}</span></label>`).join("");
      el.addEventListener("change", e => {
        done[e.target.dataset.i] = e.target.checked; api.save();
        if (done.every(Boolean)) { api.pass(); api.status("All steps done.", "good"); }
      });
    },
  },
  // lab: {kind:"answer", question:"…", accept:["regex", …], explain:"…"} — free-text answer checked by regex.
  answer: {
    mount(el, lab, r, api) {
      el.innerHTML = `<div class="fields"><label>${lab.question.replace(/[<>&]/g, "")}<input id="lab-answer" style="border:1px solid var(--line);border-radius:6px;padding:8px;background:var(--surface)" autocomplete="off"></label></div>
        <div class="row"><button class="btn primary" type="button" id="lab-go">Check my answer</button></div>`;
      const input = el.querySelector("#lab-answer"); input.value = r.answer || "";
      el.querySelector("#lab-go").addEventListener("click", () => {
        r.answer = input.value; api.save();
        const ok = lab.accept.some(p => new RegExp(p, "i").test(input.value.trim()));
        if (ok) { api.pass(); api.status("Correct. " + (lab.explain || ""), "good"); } else api.status("Not yet. Check the hint and try again.", "bad");
      });
    },
  },
};
