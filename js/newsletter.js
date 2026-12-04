/* Newsletter: lê as edições publicadas no Supabase e mostra-as no site. */
(function () {
  "use strict";

  var SUPABASE_URL = "https://jtwcqoavdhhozgowfqry.supabase.co";
  var ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp0d2Nxb2F2ZGhob3pnb3dmcXJ5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ5MTY4ODYsImV4cCI6MjExMDQ5Mjg4Nn0.K6g83n_m13z0UKyVfIwC6tvLgFr5v7PRX6fzJOZaBBA";
  var ENDPOINT = SUPABASE_URL + "/rest/v1/newsletters";
  var SELECT = "slug,titulo,assunto,resumo,html,imagem_url,enviada_em";
  var SLUG_OK = /^[A-Za-z0-9][A-Za-z0-9_-]{0,120}$/;

  function headers() {
    return {
      apikey: ANON_KEY,
      Authorization: "Bearer " + ANON_KEY,
      Accept: "application/json"
    };
  }

  function formatDate(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" });
  }

  function safeHttpUrl(value) {
    if (!value) return "";
    try {
      var u = new URL(value, location.origin);
      if (u.protocol === "http:" || u.protocol === "https:") return u.href;
    } catch (e) {}
    return "";
  }

  function sanitizeHtml(html) {
    var raw = html == null ? "" : String(html);
    if (window.DOMPurify) {
      return window.DOMPurify.sanitize(raw, {
        FORBID_TAGS: ["script", "object", "embed", "form", "input", "button", "textarea", "select", "link", "meta", "base", "iframe"],
        ADD_ATTR: ["target"]
      });
    }
    var tmp = document.createElement("div");
    tmp.textContent = raw.replace(/<[^>]*>/g, " ");
    return tmp.innerHTML;
  }

  async function fetchEditions(query) {
    var res = await fetch(ENDPOINT + query, { headers: headers() });
    if (!res.ok) throw new Error("Não foi possível ler as edições.");
    return res.json();
  }

  function setStatus(el, text, isError) {
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || "";
    el.classList.toggle("err", !!isError);
  }

  /* ----- arquivo ----- */
  var list = document.querySelector("[data-newsletter-list]");
  var empty = document.querySelector("[data-newsletter-empty]");
  var status = document.querySelector("[data-newsletter-status]");
  if (list) {
    setStatus(status, "A carregar as edições…", false);
    if (empty) empty.hidden = true;
    fetchEditions("?select=" + SELECT + "&publicada=eq.true&order=enviada_em.desc")
      .then(function (rows) {
        list.replaceChildren();
        if (!rows || !rows.length) {
          setStatus(status, "", false);
          if (empty) empty.hidden = false;
          return;
        }
        if (empty) empty.hidden = true;
        setStatus(status, "", false);
        rows.forEach(function (row) {
          if (!row || !SLUG_OK.test(row.slug || "")) return;
          var a = document.createElement("a");
          a.className = "nl-card";
          a.href = "/newsletter/edicao/?e=" + encodeURIComponent(row.slug);

          var imgUrl = safeHttpUrl(row.imagem_url);
          if (imgUrl) {
            var fig = document.createElement("div");
            fig.className = "nl-card-media";
            var img = document.createElement("img");
            img.src = imgUrl;
            img.alt = "";
            fig.appendChild(img);
            a.appendChild(fig);
          }

          var body = document.createElement("div");
          body.className = "nl-card-body";
          var time = document.createElement("time");
          var dataTxt = formatDate(row.enviada_em);
          if (row.enviada_em) time.dateTime = String(row.enviada_em).slice(0, 10);
          time.textContent = dataTxt;
          var h2 = document.createElement("h2");
          h2.textContent = row.titulo || row.assunto || "Edição da newsletter";
          body.appendChild(time);
          body.appendChild(h2);
          if (row.resumo) {
            var p = document.createElement("p");
            p.textContent = row.resumo;
            body.appendChild(p);
          }
          var more = document.createElement("span");
          more.className = "nl-card-more";
          more.textContent = "Ler a edição";
          body.appendChild(more);
          a.appendChild(body);
          list.appendChild(a);
        });
        if (!list.childElementCount) {
          if (empty) empty.hidden = false;
        }
      })
      .catch(function () {
        if (empty) empty.hidden = true;
        setStatus(status, "Não consegui ir buscar as edições agora. Tenta outra vez daqui a pouco.", true);
      });
  }

  /* ----- edição ----- */
  var article = document.querySelector("[data-newsletter-edicao]");
  var edStatus = document.querySelector("[data-edicao-status]");
  if (article) {
    var slug = new URLSearchParams(location.search).get("e") || "";
    if (!SLUG_OK.test(slug)) {
      setStatus(edStatus, "Não encontrei esta edição. Volta ao arquivo e escolhe outra, ou inscreve-te para receberes as próximas.", true);
      return;
    }
    setStatus(edStatus, "A carregar a edição…", false);
    fetchEditions("?select=" + SELECT + "&slug=eq." + encodeURIComponent(slug) + "&publicada=eq.true&limit=1")
      .then(function (rows) {
        var row = rows && rows[0];
        if (!row) {
          setStatus(edStatus, "Não encontrei esta edição. Volta ao arquivo e escolhe outra, ou inscreve-te para receberes as próximas.", true);
          return;
        }
        setStatus(edStatus, "", false);
        article.hidden = false;

        var titulo = row.titulo || row.assunto || "Edição da newsletter";
        var titleEl = article.querySelector("[data-edicao-titulo]");
        if (titleEl) titleEl.textContent = titulo;
        document.title = titulo + " · Newsletter · O Beirolês";

        var dateEl = article.querySelector("[data-edicao-data]");
        if (dateEl) {
          var dataTxt = formatDate(row.enviada_em);
          dateEl.textContent = dataTxt;
          if (row.enviada_em) dateEl.dateTime = String(row.enviada_em).slice(0, 10);
        }

        var resumoEl = article.querySelector("[data-edicao-resumo]");
        if (resumoEl) {
          if (row.resumo) {
            resumoEl.textContent = row.resumo;
            resumoEl.hidden = false;
          } else {
            resumoEl.hidden = true;
          }
        }

        var imgEl = article.querySelector("[data-edicao-imagem]");
        var imgUrl = safeHttpUrl(row.imagem_url);
        if (imgEl) {
          if (imgUrl) {
            imgEl.src = imgUrl;
            imgEl.alt = "";
            imgEl.hidden = false;
          } else {
            imgEl.removeAttribute("src");
            imgEl.hidden = true;
          }
        }

        var htmlEl = article.querySelector("[data-edicao-html]");
        if (htmlEl) {
          htmlEl.innerHTML = sanitizeHtml(row.html || "");
          htmlEl.querySelectorAll("a[href]").forEach(function (link) {
            var href = link.getAttribute("href") || "";
            if (/^https?:/i.test(href)) {
              link.setAttribute("rel", "noopener noreferrer");
              if (!link.getAttribute("target")) link.setAttribute("target", "_blank");
            }
          });
        }

        var canon = document.querySelector('link[rel="canonical"]');
        if (canon) canon.href = "https://beiroles.pt/newsletter/edicao/?e=" + encodeURIComponent(row.slug);
      })
      .catch(function () {
        article.hidden = true;
        setStatus(edStatus, "Não consegui abrir esta edição agora. Tenta outra vez daqui a pouco.", true);
      });
  }
})();
