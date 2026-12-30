(function () { var t; try { t = localStorage.getItem("floatboat-theme"); } catch (e) { } document.documentElement.dataset.theme = t || (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"); })();
(function () {
  var mine = (document.currentScript.src.split("?v=")[1] || "").trim(), key = "floatboat-version " + location.pathname; if (!mine || !/^http/.test(location.protocol)) return;
  fetch("version.txt", { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : mine; }).then(function (v) {
    v = v.trim(); if (!/^\w{8}$/.test(v) || v === mine || sessionStorage.getItem(key) === v) return;
    sessionStorage.setItem(key, v); location.reload();
  }).catch(function () { });
})();
