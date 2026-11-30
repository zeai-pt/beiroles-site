/* Interações do site: revelar ao descer, inclinação 3D, frases do Beirolês, barra de progresso. */
(function () {
  "use strict";
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const root = document.documentElement;

  /* Título: letras a subir uma a uma */
  const word = document.querySelector(".title-word");
  if (word && !reduce) {
    const text = word.textContent;
    word.textContent = "";
    [...text].forEach((ch, i) => {
      const s = document.createElement("span");
      s.className = "ch";
      s.textContent = ch;
      s.style.setProperty("--i", i);
      word.appendChild(s);
    });
  }
  requestAnimationFrame(() => root.classList.add("loaded"));

  /* Barra de progresso e barra de topo */
  const bar = document.querySelector(".progress span");
  const topbar = document.querySelector(".topbar");
  let ticking = false;
  function onScroll() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? window.scrollY/max : 0;
    if (bar) bar.style.transform = `scaleX(${p})`;
    if (topbar) topbar.classList.toggle("scrolled", window.scrollY > 40);
    phoneScroll();
    ticking = false;
  }
  window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });

  /* Revelar ao entrar no ecrã */
  const reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !reduce) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    reveals.forEach((el, i) => { el.style.setProperty("--d", (i % 5)*70 + "ms"); io.observe(el); });
  } else {
    reveals.forEach((el) => el.classList.add("in"));
  }

  /* Inclinação 3D com brilho a seguir o rato */
  if (finePointer && !reduce) {
    document.querySelectorAll("[data-tilt]").forEach((el) => {
      const max = el.classList.contains("char") ? 9 : 7;
      let raf = 0;
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left)/r.width, y = (e.clientY - r.top)/r.height;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          el.style.setProperty("--rx", ((0.5 - y)*max*2).toFixed(2) + "deg");
          el.style.setProperty("--ry", ((x - 0.5)*max*2).toFixed(2) + "deg");
          el.style.setProperty("--mx", (x*100).toFixed(1) + "%");
          el.style.setProperty("--my", (y*100).toFixed(1) + "%");
          el.classList.add("tilting");
        });
      });
      el.addEventListener("pointerleave", () => {
        cancelAnimationFrame(raf);
        el.classList.remove("tilting");
        el.style.setProperty("--rx", "0deg");
        el.style.setProperty("--ry", "0deg");
      });
    });

    /* O Beirolês segue o rato em toda a área do topo */
    const hero = document.querySelector(".hero");
    const char = document.querySelector(".char");
    if (hero && char) {
      hero.addEventListener("pointermove", (e) => {
        const x = e.clientX/window.innerWidth - 0.5, y = e.clientY/window.innerHeight - 0.5;
        char.style.setProperty("--ry", (x*16).toFixed(2) + "deg");
        char.style.setProperty("--rx", (-y*8).toFixed(2) + "deg");
      });
    }
  }

  /* Telemóvel: roda com o scroll e com o rato */
  const phone = document.querySelector("[data-phone]");
  const stage = phone && phone.closest(".phone-stage");
  let px = 0, py = 0;
  function phoneScroll() {
    if (!phone || reduce) return;
    const r = stage.getBoundingClientRect();
    const t = Math.max(-1, Math.min(1, (r.top + r.height/2 - window.innerHeight/2)/window.innerHeight));
    phone.style.transform = `rotateX(${(t*14 + py).toFixed(2)}deg) rotateY(${(-18 + t*-16 + px).toFixed(2)}deg) rotateZ(${(4 + t*3).toFixed(2)}deg)`;
  }
  if (stage && finePointer && !reduce) {
    stage.addEventListener("pointermove", (e) => {
      const r = stage.getBoundingClientRect();
      px = ((e.clientX - r.left)/r.width - 0.5)*24;
      py = -((e.clientY - r.top)/r.height - 0.5)*16;
      phoneScroll();
    });
    stage.addEventListener("pointerleave", () => { px = py = 0; phoneScroll(); });
  }
  onScroll();

  /* Frases do Beirolês */
  const quote = document.querySelector("[data-quote]");
  const quotes = [
    "Correr para quê, se a serra não sai do sítio?",
    "As Beiras são melhores do que tu pensas!",
    "Cabelo já não é muito, mas histórias é que não me faltam.",
    "Anda daí, que eu conto-te tudo na newsletter.",
  ];
  if (quote && !reduce) {
    let qi = 0;
    const bubble = quote.parentElement;
    setInterval(() => {
      if (document.hidden) return;
      bubble.classList.add("swap");
      setTimeout(() => {
        qi = (qi + 1) % quotes.length;
        quote.textContent = quotes[qi];
        bubble.classList.remove("swap");
      }, 380);
    }, 5200);
  }
})();

/* Newsletter: envia para o Brevo sem sair da página e mostra a resposta */
(() => {
  const form = document.querySelector("form.signup");
  if (!form || !window.fetch) return;
  const msg = document.createElement("p");
  msg.className = "form-msg";
  msg.setAttribute("role", "status");
  msg.setAttribute("aria-live", "polite");
  form.appendChild(msg);
  const btn = form.querySelector('button[type="submit"]');
  const show = (text, ok) => {
    msg.textContent = text;
    msg.classList.toggle("ok", !!ok);
    msg.classList.toggle("err", !ok);
  };
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = form.querySelector('input[name="EMAIL"]');
    if (email && !email.checkValidity()) { show("Esse email não parece certo. Vê lá outra vez.", false); return; }
    if (btn) { btn.disabled = true; btn.dataset.txt = btn.textContent; btn.textContent = "A enviar…"; }
    show("", true);
    try {
      const url = form.action + (form.action.includes("?") ? "&" : "?") + "isAjax=1";
      const res = await fetch(url, { method: "POST", body: new FormData(form) });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        form.reset();
        show("Obrigado! Ficaste inscrito na newsletter do Beirolês. Se chegar um email a pedir confirmação, é só carregar no botão (vê também no spam).", true);
      } else {
        show("Não consegui inscrever-te agora. Tenta outra vez daqui a pouco.", false);
      }
    } catch (err) {
      show("Não consegui inscrever-te agora. Tenta outra vez daqui a pouco.", false);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = btn.dataset.txt || "Quero receber"; }
    }
  });
})();
